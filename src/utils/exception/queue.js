import { createEventQueue, createQueueStorage } from "@jx3box/jx3box-common/js/analytics.js";

// 复用 common 的持久化、重试和逐条回执。v2 单独序列化诊断字段，避免 v1 白名单丢弃资源位置。
export function createDeliveryQueue({ runtime, base, headersProvider, report = false, resource = false }) {
    const endpoint = base + (report ? "/errors/report" : "/errors/batch");
    const maxEvents = report ? 20 : resource ? 50 : 100;
    let local;
    try {
        local = runtime.localStorage;
    } catch {
        /* 隐私模式下使用内存队列 */
    }
    const storage = createQueueStorage({
        storage: local,
        key: "jx3box:index:" + (report ? "reports" : resource ? "resources" : "errors") + ":v2",
        maxEvents,
        maxBytes: 256 * 1024,
        ttlMs: 7 * 86400000,
    });
    function envelopes(items) {
        const groups = new Map();
        for (const item of items) {
            if (report) {
                groups.set(item.event_id, { ids: [item.event_id], payload: item.payload });
                continue;
            }
            const key = JSON.stringify(item.metadata);
            if (!groups.has(key)) groups.set(key, { ids: [], payload: { ...item.metadata, events: [] } });
            const group = groups.get(key);
            group.ids.push(item.event_id);
            group.payload.events.push(item.payload);
        }
        return groups.values();
    }
    const transport = {
        async send(items) {
            const deliveries = [];
            for (const { ids, payload } of envelopes(items)) {
                let response, body;
                const controller = new AbortController();
                const timer = runtime.setTimeout(() => controller.abort(), 8000);
                try {
                    response = await runtime.fetch(endpoint, {
                        method: "POST",
                        body: JSON.stringify(payload),
                        credentials: "include",
                        signal: controller.signal,
                        headers: { "Content-Type": "application/json", ...headersProvider() },
                    });
                    body = await response.json();
                } catch {
                    // 离线、超时和非 JSON 错页均使用队列退避，保留原事件 ID。
                } finally {
                    runtime.clearTimeout(timer);
                }
                for (const event_id of ids) {
                    const result =
                        body?.code === 0 && response.ok
                            ? report
                                ? body.data
                                : body.data?.items?.find((item) => item.event_id === event_id)
                            : null;
                    const retry = Number(
                        result?.retry_after || body?.data?.retry_after || response?.headers?.get("Retry-After")
                    );
                    const accepted = ["accepted", "duplicate", "ignored_robot"].includes(result?.status);
                    const rejected = [400, 401, 403, 404, 413, 422].includes(response?.status);
                    deliveries.push({
                        event_id,
                        state: accepted ? "accepted" : rejected ? "rejected" : "retry",
                        retry_after_ms: retry > 0 ? Math.min(retry, 3600) * 1000 : 0,
                    });
                }
            }
            return { deliveries };
        },
        sendBeacon(items) {
            if (!runtime.navigator?.sendBeacon) return false;
            let queued = true;
            for (const { payload } of envelopes(items)) {
                const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
                if (!runtime.navigator.sendBeacon(endpoint, blob)) queued = false;
            }
            return queued;
        },
    };
    return createEventQueue({
        runtime,
        storage,
        transport,
        maxEvents,
        // report 仍然一包一请求。离页时允许在总字节预算内发送多包。
        batchSize: 20,
        maxBatchBytes: 44000,
        maxRetries: 5,
        retryBaseMs: 2000,
        flushIntervalMs: 10000,
    });
}
