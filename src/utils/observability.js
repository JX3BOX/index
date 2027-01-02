import { isTrackingPreview } from "@jx3box/jx3box-common/js/page-tracking.js";
import { createIdentity, createUuid } from "@jx3box/jx3box-common/js/analytics.js";
import {
    createHttpObserver,
    createObservabilityTransport,
    createErrorEvent,
    installAxiosObserver,
    getTelemetryEventId,
    normalizeApiRoute,
    resolveOutcome,
    resolveRequestRoute,
} from "@jx3box/jx3box-common/js/observability.js";
import { setHttpObserver } from "@jx3box/jx3box-common/js/api.js";
import { observeSpiderRequests } from "@/service/spider";
import { resolveCmsApiBase, resolveWebEnvironment, resolveWebVersion, createHeadersProvider } from "./analytics";
import { observeConsole, observeCss, reason, resourceSeverity, scriptFrames, vueInfo } from "./exception/diagnostics";
import { createDeliveryQueue } from "./exception/queue";

let active;
const actions = new Set(["search", "open_post", "change_tab", "load_list", "navigate", "submit"]);
const requestObjects = new WeakSet();
const slowApiMs = 3000;
function isExpected(error, depth = 0) {
    return (
        requestObjects.has(error) ||
        (depth < 3 && error?.cause && isExpected(error.cause, depth + 1)) ||
        error?.name === "AxiosError" ||
        error?.name === "HttpRequestError" ||
        error?.isBusinessError ||
        error?.isAxiosError ||
        error?.__CANCEL__ ||
        error?.name === "AbortError" ||
        error?.code === "ERR_CANCELED" ||
        error?.response ||
        (error?.status >= 400 && error.status < 600) ||
        (error?.config && (error.status != null || error.request)) ||
        error?.data?.code != null ||
        (error?.code != null && (error.msg != null || error.data != null)) ||
        error === "cancel" ||
        error === "close"
    );
}

// common 默认对所有结果计算慢次数。这里成功项已逐条过阈值，只将这些项作为慢成功。
// 独立队列避免重放上一版的混合桶。保留 common 的脱敏、分桶、离线重试和回执。
function apiTransport(runtime, endpoint, headersProvider) {
    const transport = createObservabilityTransport({
        kind: "metric",
        runtime,
        endpoint,
        headersProvider,
        credentials: "include",
    });
    const prepare = (items) =>
        items.map((item) => ({
            ...item,
            _metadata: { ...item._metadata, sdk_version: "2.1.0" },
            metric: { ...item.metric, slow_count: item.metric.success_count },
        }));
    return {
        send: (items, context) => transport.send(prepare(items), context),
        sendBeacon: (items) => transport.sendBeacon(prepare(items)),
    };
}
const timestamp = () => new Date().toISOString();

// 部分隐私模式在读取 storage 属性本身时就抛错，common 此时使用页面内存。
function storageRuntime(runtime) {
    try {
        void runtime.localStorage;
        void runtime.sessionStorage;
        return runtime;
    } catch {
        return {
            window: runtime,
            document: runtime.document,
            crypto: runtime.crypto,
            navigator: runtime.navigator,
            setTimeout: runtime.setTimeout.bind(runtime),
            clearTimeout: runtime.clearTimeout.bind(runtime),
        };
    }
}

export function isIndexObserverEnabled(options = {}) {
    return (
        (options.environment || process.env.NODE_ENV) === "production" &&
        /^(1|true|yes|on)$/i.test(String(options.enabled ?? process.env.VUE_APP_OBSERVABILITY_ENABLED))
    );
}

export function createIndexObserver(router, options = {}) {
    const runtime = options.runtime || window;
    if (!isIndexObserverEnabled(options) || isTrackingPreview(runtime)) return null;
    const boot = runtime.__JX_ERROR_BOOT__;
    if (!boot) return null;
    boot.stage("entry");
    const environment = resolveWebEnvironment(runtime);
    const base = (options.cmsApiBase || resolveCmsApiBase()) + "/system/stat";
    const headersProvider = createHeadersProvider(runtime);
    const meta = {
        project_key: "index",
        environment: "production",
        release: boot.release,
        sdk_version: "2.1.0",
        client: environment.client,
        platform: environment.platform,
        web_version: resolveWebVersion(runtime),
    };
    const prefix = boot.entry === "index" ? "" : "/" + boot.entry;
    const disposers = [boot.stop];
    const pending = new Map();
    const backlog = [];
    const publicRoutes = new Set();
    let crumbs = [];
    let route = prefix || "/";
    let identity, errors, resourceErrors, reports, metrics, stage, renderTimer;
    let destroyed = false,
        enabled = false,
        windowStart = 0,
        lastCriticalResource = -Infinity,
        count = 0,
        resourceCount = 0;

    function listen(target, type, handler, capture = false) {
        target.addEventListener(type, handler, capture);
        disposers.push(() => target.removeEventListener(type, handler, capture));
    }
    function setRoute(to) {
        const path = to?.matched?.slice(-1)[0]?.path || "/";
        route = normalizeApiRoute(prefix + (path === "/" ? "" : path) || "/", { explicit: true });
        if (crumbs[crumbs.length - 1]?.route_pattern !== route) breadcrumb({ action: "navigate" });
    }
    function breadcrumb(fields) {
        crumbs.push({ occurred_at: timestamp(), route_pattern: route, ...fields });
        if (crumbs.length > 10) crumbs.shift();
    }
    function session() {
        return { ...meta, instance_id: identity.getInstanceId(), session_id: identity.getSessionId() };
    }
    function drain() {
        if (!enabled) return;
        for (const { payload, metadata } of pending.values()) {
            const queue = payload.source === "resource" && payload.severity === "warning" ? resourceErrors : errors;
            queue.enqueue({ event_id: payload.event_id, metadata: metadata || session(), payload });
        }
        pending.clear();
        const parts = boot.takeReports();
        if (stage && !parts.length) parts.push({ resources: [], anomalies: [] });
        for (const part of parts) {
            const report_id = createUuid(runtime);
            const payload = {
                ...session(),
                report_id,
                route_pattern: route,
                stage: stage?.name || "delta",
                elapsed_ms: stage?.elapsed,
                ...part,
            };
            reports.enqueue({ event_id: report_id, payload });
            stage = null;
        }
    }
    function flush(beacon = false) {
        if (!enabled) return;
        drain();
        if (beacon) {
            errors.flushBeacon();
            reports.flushBeacon();
            resourceErrors.flushBeacon();
        } else {
            return Promise.all(
                [errors, reports, resourceErrors].map(async (queue) => {
                    const options = { respectRetryAt: true };
                    const result = await queue.flush(options);
                    // common 会复用在途请求。首屏或严重错误若恰在发送中入队，回执后补发一次，遵守退避。
                    if (!destroyed && result.pending) return queue.flush(options);
                    return result;
                })
            ).catch(() => {});
        }
    }
    function captureError(error, context = {}) {
        try {
            if (destroyed || getTelemetryEventId(error) || isExpected(error)) return;
            const kind = reason(error);
            const source = kind === "chunk" ? "chunk" : context.source || "window_error";
            const event_id = createUuid(runtime);
            const event = createErrorEvent(error, {
                event_id,
                occurred_at: timestamp(),
                source,
                severity: context.severity || "error",
                route_pattern: route,
                stack: "",
            });
            if (!event) return;
            // common 仍负责对象去重和错误名白名单，两个 index 专用来源在此补齐。
            if (source === "handled" || source === "console") event.source = source;
            const diagnostic = { reason: kind, online: runtime.navigator.onLine !== false };
            if (context.vue) Object.assign(diagnostic, context.vue);
            if (context.asset) diagnostic.resource = context.asset;
            if (context.stage) Object.assign(diagnostic, { stage: context.stage, reason: context.reason || "blank" });
            const frames = scriptFrames(error?.stack);
            if (!frames.length && context.frame) frames.push(context.frame);
            if (frames.length) {
                diagnostic.frames = frames;
                event.stack = frames.map((f) => "at " + f.file + ":" + f.line + ":" + f.column).join("\n");
            } else event.stack = null;
            if (source === "startup") event.error_name = "StartupError";
            event.diagnostic = diagnostic;
            event.breadcrumbs = crumbs.slice();
            const key = JSON.stringify([
                route,
                source,
                event.error_name,
                kind,
                frames[0],
                diagnostic.component,
                diagnostic.lifecycle,
                diagnostic.stage,
                context.asset?.host,
                context.asset?.path,
                context.asset?.post_id,
            ]);
            const prior = pending.get(key);
            if (prior) {
                prior.payload.occurrence_count = Math.min(10000, prior.payload.occurrence_count + 1);
                return prior.payload.event_id;
            }
            if (Date.now() - windowStart >= 60000) {
                windowStart = Date.now();
                count = 0;
                resourceCount = 0;
            }
            // 图片风暴仍完整累计成功/失败分母，详情只保留有界样本，给启动和运行异常预留容量。
            const lowPriority = source === "resource" && event.severity === "warning";
            if (lowPriority && (resourceCount >= 30 || (!enabled && resourceCount >= 15))) return;
            if ((count >= 100 && source !== "startup") || pending.size >= 40) {
                if (event.severity !== "fatal") return;
                const replace = Array.from(pending).find(([, item]) => item.payload.severity !== "fatal");
                if (!replace) return;
                pending.delete(replace[0]);
            }
            if (lowPriority) resourceCount++;
            else count++;
            pending.set(key, { payload: event, metadata: enabled ? session() : null });
            // 同一批关键脚本连续失败时先发送一包，后续短时合并。白屏和业务致命错误不受该节流影响。
            const urgent =
                event.severity === "fatal" && (source !== "resource" || Date.now() - lastCriticalResource >= 3000);
            if (enabled && (urgent || pending.size >= 20)) {
                if (source === "resource" && urgent) lastCriticalResource = Date.now();
                flush();
            }
            return event_id;
        } catch {
            /* 采集失败与业务错误隔离。 */
        }
    }
    function receive(item) {
        if (destroyed) return;
        if (item.asset) {
            if (!item.counted) boot.countResource(item.asset, item.ok, route);
            if (!item.ok && !item.sent)
                captureError(
                    {},
                    { source: "resource", asset: item.asset, severity: resourceSeverity(item.asset, boot.entry) }
                );
        } else if (item.source === "startup") {
            captureError({}, { source: "startup", stage: item.stage, severity: "fatal" });
        } else if (!item.sent) captureError(item.error, { source: item.source, frame: item.frame });
    }
    function recordHttp(entry) {
        if (destroyed) return;
        if (entry.status >= 400 || !["success", "timeout", "network"].includes(entry.outcome)) return;
        if (entry.outcome === "success" && !(entry.status >= 200 && entry.status < 300)) return;
        if (entry.outcome !== "success" && entry.status) return;
        if (entry.outcome !== "success" || entry.latency_ms >= slowApiMs) {
            if (!enabled) {
                if (backlog.length < 60) backlog.push(entry);
            } else if (metrics) metrics.recordHttp(entry);
        }
        breadcrumb({
            route_pattern: entry.api_route,
            method: entry.http_method,
            duration_ms: Math.min(86400000, Math.round(entry.latency_ms)),
            outcome: entry.outcome === "network" ? "network_error" : entry.outcome,
            ...(entry.status ? { status: entry.status } : {}),
        });
    }
    function observeAxios(instance, opts = {}) {
        if (destroyed) return () => {};
        const skip = (config) =>
            destroyed ||
            config?.skipTelemetry ||
            config?.telemetry === false ||
            /\/system\/stat(?:[/?#]|$)/.test(config?.url || "");
        // common 在同一响应回调中依次调用 recordHttp 和 markHttpObserved。
        // 直接从这次回调的 response 取状态，避免多个并发请求之间串号。
        let observation;
        const detach = installAxiosObserver(
            instance,
            {
                shouldIgnoreRequest: skip,
                recordHttp(entry) {
                    observation = entry;
                },
                markHttpObserved([error, response]) {
                    const entry = observation;
                    observation = null;
                    if (!entry || (error && !error.config && !response)) return;
                    if (error && typeof error === "object") requestObjects.add(error);
                    if (response && typeof response === "object") requestObjects.add(response);
                    const signal = error?.config?.signal;
                    if (error?.name === "TimeoutError" || (signal?.aborted && signal.reason?.name === "TimeoutError"))
                        entry.outcome = "timeout";
                    else if (error?.name === "AbortError" || signal?.aborted || error?.isBusinessError) return;
                    const status = Number(response?.status) || 0;
                    if (!status && entry.outcome === "success") entry.outcome = "network";
                    recordHttp({ ...entry, status });
                },
            },
            {
                ...opts,
                resolveRoute(config) {
                    const template = opts.resolveRoute?.(config);
                    if (template || !publicRoutes.size) return template;
                    const path = normalizeApiRoute(config.url, { explicit: true }).replace(/\/\d+(?=\/|$)/g, "/:id");
                    return publicRoutes.has(path) ? path : undefined;
                },
                classifyResponse:
                    opts.classifyResponse ||
                    ((res) => {
                        const code = res?.data?.code;
                        return code == null || code === 0 || code === 200;
                    }),
                navigator: runtime.navigator,
                captureRequestErrors: false,
            }
        );
        return detach;
    }
    function install(app) {
        disposers.push(observeConsole(runtime, captureError));
        const previous = app.config.errorHandler;
        function handler(error, instance, info) {
            try {
                captureError(error, { source: "vue", vue: vueInfo(instance, info) });
            } catch {}
            if (previous) return previous.apply(this, arguments);
            console.error(error);
        }
        app.config.errorHandler = handler;
        disposers.push(() => {
            if (app.config.errorHandler === handler) app.config.errorHandler = previous;
        });
        if (router) {
            setRoute(router.currentRoute?.value);
            disposers.push(
                router.afterEach((to, from, failure) => {
                    if (!failure) setRoute(to);
                })
            );
            disposers.push(router.onError((error) => captureError(error, { source: "router" })));
        }
        boot.stage("created");
        disposers.push(setHttpObserver(observer), observeSpiderRequests(observer));
        boot.attach(receive);
        boot.config
            .then((config) => {
                if (destroyed) return;
                if (!config) return destroy();
                const sdkRuntime = storageRuntime(runtime);
                identity = createIdentity({ runtime: sdkRuntime, sessionNamespace: "observability" });
                errors = createDeliveryQueue({ runtime, base, headersProvider });
                resourceErrors = createDeliveryQueue({ runtime, base, headersProvider, resource: true });
                reports = createDeliveryQueue({ runtime, base, headersProvider, report: true });
                if (config.api_enabled) {
                    if (Array.isArray(config.api_routes)) {
                        for (const template of config.api_routes.slice(0, 128)) {
                            if (typeof template === "string" && /^\/api\/[a-z0-9_/:-]{1,128}$/.test(template))
                                publicRoutes.add(template);
                        }
                    }
                    try {
                        metrics = createHttpObserver({
                            enabled: true,
                            runtime: sdkRuntime,
                            instanceId: identity.getInstanceId(),
                            projectKey: "index",
                            environment: "production",
                            release: boot.release,
                            webVersion: meta.web_version,
                            ...environment,
                            headersProvider,
                            credentials: "include",
                            metricEndpoint: base + "/api-metrics/batch",
                            metricStorageKey: "jx3box:index:api-health:v3",
                            metricTransport: apiTransport(runtime, base + "/api-metrics/batch", headersProvider),
                            slowThresholdMs: slowApiMs,
                            captureRequestErrors: false,
                        });
                        metrics.start();
                    } catch {
                        metrics?.destroy();
                        metrics = null;
                    }
                }
                enabled = true;
                backlog.splice(0).forEach((entry) => metrics?.recordHttp(entry));
                const interval = runtime.setInterval(() => flush(), 30000);
                disposers.push(() => runtime.clearInterval(interval), observeCss(runtime, receive));
                listen(runtime.document, "visibilitychange", () => (runtime.document.hidden ? flush(true) : flush()));
                listen(runtime, "pagehide", () => flush(true));
                listen(runtime, "online", () => {
                    flush();
                    metrics?.flush();
                });
                listen(
                    runtime.document,
                    "click",
                    (event) => {
                        const el = event.target?.closest?.("[data-observe-action]");
                        const action = el?.getAttribute("data-observe-action");
                        if (actions.has(action)) breadcrumb({ action });
                    },
                    true
                );
                flush();
            })
            .catch(destroy);
    }
    function mounted() {
        if (destroyed) return;
        boot.stage("mounted");
        Promise.resolve(router?.isReady?.())
            .then(() => {
                if (destroyed) return;
                boot.stage("routed");
                function check() {
                    if (destroyed) return;
                    const root = runtime.document.getElementById("app");
                    const visible =
                        root && (root.innerText?.trim() || root.querySelector("img,canvas,svg,video,iframe,input"));
                    if (visible || ["post", "jx3"].includes(boot.entry)) {
                        boot.stage("rendered");
                        stage = { name: "rendered", elapsed: Math.min(86400000, Math.max(0, Date.now() - boot.start)) };
                        flush();
                    } else if (Date.now() - boot.start < 30000) renderTimer = runtime.setTimeout(check, 400);
                }
                renderTimer = runtime.setTimeout(check, 50);
            })
            .catch((error) => captureError(error, { source: "router" }));
    }
    function destroy() {
        destroyed = true;
        enabled = false;
        runtime.clearTimeout(renderTimer);
        disposers.reverse().forEach((fn) => {
            try {
                fn?.();
            } catch {}
        });
        metrics?.destroy();
        errors?.destroy();
        resourceErrors?.destroy();
        reports?.destroy();
        if (active === observer) active = null;
    }
    const observer = {
        install,
        mounted,
        captureError,
        observeAxios,
        recordHttp,
        flush,
        destroy,
        action(name) {
            if (actions.has(name)) breadcrumb({ action: name });
        },
    };
    return observer;
}

export function installIndexObserver(app, router, options = {}) {
    let observer;
    try {
        observer = createIndexObserver(router, options);
        if (!observer) return null;
        app.use(observer);
        active = observer;
        return observer;
    } catch {
        observer?.destroy();
        return null;
    }
}

export function captureException(error, options = {}) {
    try {
        if (!active || isExpected(error)) return;
        active.action(options.action);
        return active.captureError(error, {
            source: "handled",
            severity: options.severity === "fatal" ? "fatal" : "error",
        });
    } catch {
        // 遥测故障不能改变已有 catch 的回退结果。
    }
}

export function observeFetch(url, serviceKey, template, init = {}) {
    const start = Date.now();
    const observer = active;
    function record(response, error) {
        try {
            if (error && typeof error === "object") requestObjects.add(error);
            const timedOut =
                error?.name === "TimeoutError" ||
                (error && init.signal?.aborted && init.signal.reason?.name === "TimeoutError");
            if (!observer || (!timedOut && (error?.name === "AbortError" || init.signal?.aborted))) return;
            const entry = {
                service_key: serviceKey,
                http_method: "GET",
                api_route: resolveRequestRoute({ telemetryRoute: template }),
                _api_route_template: true,
                occurred_at_ms: start,
                latency_ms: Math.max(0, Date.now() - start),
                status: response?.status,
                outcome: timedOut ? "timeout" : resolveOutcome(response, error, { navigator: window.navigator }),
            };
            if (response?.ok && entry.outcome === "success" && entry.latency_ms >= slowApiMs) {
                // 仅接入铭牌的 JSON 请求，副本只判断业务码，不消费业务流，不上报正文。
                response
                    .clone()
                    .json()
                    .then((body) => {
                        if (body?.code == null || body.code === 0) observer.recordHttp(entry);
                    })
                    .catch(() => {});
            } else observer.recordHttp(entry);
        } catch {}
    }
    return fetch(url, init).then(
        (res) => {
            record(res);
            return res;
        },
        (err) => {
            record(null, err);
            throw err;
        }
    );
}
