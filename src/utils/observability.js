import { isTrackingPreview } from "@jx3box/jx3box-common/js/page-tracking.js";
import { createIdentity, createUuid } from "@jx3box/jx3box-common/js/analytics.js";
import {
    createHttpObserver,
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
import { observeCss, reason, resourceSeverity, scriptFrames, vueInfo } from "./exception/diagnostics";
import { createDeliveryQueue } from "./exception/queue";

let active;
const actions = new Set(["search", "open_post", "change_tab", "load_list", "navigate", "submit"]);
const isExpected = (err) => err?.code === "ERR_CANCELED" || [401, 403, 422].includes(err?.response?.status);
const timestamp = () => new Date().toISOString();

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
        sdk_version: "2.0.0",
        client: environment.client,
        platform: environment.platform,
        web_version: resolveWebVersion(runtime),
    };
    const prefix = boot.entry === "index" ? "" : "/" + boot.entry;
    const disposers = [boot.stop];
    const pending = new Map();
    const resources = new Map();
    const backlog = [];
    let crumbs = [];
    let route = prefix || "/";
    let identity, errors, resourceErrors, reports, metrics, stage, renderTimer;
    let destroyed = false,
        enabled = false,
        windowStart = 0,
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
        if (stage || resources.size) {
            const report_id = createUuid(runtime);
            const payload = {
                ...session(),
                report_id,
                route_pattern: route,
                stage: stage?.name || "delta",
                elapsed_ms: stage?.elapsed,
                resources: Array.from(resources.values()),
            };
            reports.enqueue({ event_id: report_id, payload });
            resources.clear();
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
                [errors, reports, resourceErrors].map((queue) => queue.flush({ respectRetryAt: true }))
            ).catch(() => {});
        }
    }
    function captureError(error, context = {}) {
        if (destroyed || getTelemetryEventId(error) || isExpected(error)) return;
        try {
            const kind = reason(error);
            const source =
                kind === "chunk"
                    ? "chunk"
                    : error?.isAxiosError
                    ? "request_unhandled"
                    : context.source || "window_error";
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
            const requestId = error?.response?.headers?.["x-request-id"] || error?.headers?.["x-request-id"];
            if (typeof requestId === "string" && /^[\da-f-]{36}$/i.test(requestId)) event.request_id = requestId;
            event.diagnostic = diagnostic;
            event.breadcrumbs = crumbs.slice();
            const key = JSON.stringify([
                route,
                source,
                event.error_name,
                kind,
                frames[0],
                diagnostic.component,
                diagnostic.stage,
                context.asset?.host,
                context.asset?.path,
                context.asset?.post_id,
                event.request_id,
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
            if (count >= 100 || pending.size >= 40) {
                if (event.severity !== "fatal") return;
                const replace = Array.from(pending).find(([, item]) => item.payload.severity !== "fatal");
                if (!replace) return;
                pending.delete(replace[0]);
            }
            if (lowPriority) resourceCount++;
            else count++;
            pending.set(key, { payload: event, metadata: enabled ? session() : null });
            if (enabled && (event.severity === "fatal" || pending.size >= 20)) flush();
            return event_id;
        } catch {
            /* 采集失败与业务错误隔离。 */
        }
    }
    function receive(item) {
        if (destroyed) return;
        if (item.asset) {
            const { host, type } = item.asset;
            const key = host + ":" + type;
            const bucket = resources.get(key) || { host, type, success: 0, failure: 0 };
            const field = item.ok ? "success" : "failure";
            if (!item.counted) {
                bucket[field] = Math.min(bucket[field] + 1, 10000);
                resources.set(key, bucket);
            }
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
        if (!enabled) {
            if (backlog.length < 60) backlog.push(entry);
        } else if (metrics) metrics.recordHttp(entry);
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
            /\/system\/stat\/(?:errors|api-metrics)(?:\/|$)/.test(config?.url || "");
        // 只给 CMS 添加关联标记，其他域名沿用原 CORS 行为。
        const mark = instance.interceptors.request.use((config) => {
            try {
                const url = new URL(config.url, config.baseURL || runtime.location.href);
                if (
                    enabled &&
                    metrics &&
                    !skip(config) &&
                    opts.serviceKey === "cms" &&
                    url.origin === new URL(base).origin
                )
                    config.headers["X-JX3BOX-Observer"] = "index";
            } catch {}
            return config;
        });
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
                markHttpObserved([, response]) {
                    const entry = observation;
                    observation = null;
                    if (entry) recordHttp({ ...entry, status: Number(response?.status) || 0 });
                },
            },
            { ...opts, navigator: runtime.navigator, captureRequestErrors: false }
        );
        return () => {
            detach();
            instance.interceptors.request.eject(mark);
        };
    }
    function install(app) {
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
                identity = createIdentity({ runtime, sessionNamespace: "observability" });
                errors = createDeliveryQueue({ runtime, base, headersProvider });
                resourceErrors = createDeliveryQueue({ runtime, base, headersProvider, resource: true });
                reports = createDeliveryQueue({ runtime, base, headersProvider, report: true });
                if (config.api_enabled) {
                    metrics = createHttpObserver({
                        enabled: true,
                        runtime,
                        projectKey: "index",
                        environment: "production",
                        release: boot.release,
                        webVersion: meta.web_version,
                        ...environment,
                        headersProvider,
                        credentials: "include",
                        metricEndpoint: base + "/api-metrics/batch",
                        captureRequestErrors: false,
                    });
                    metrics.start();
                }
                enabled = true;
                backlog.splice(0).forEach((entry) => metrics?.recordHttp(entry));
                const interval = runtime.setInterval(() => flush(), 10000);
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
    active?.action(options.action);
    return active?.captureError(error, { severity: options.severity === "fatal" ? "fatal" : "error" });
}

export function observeFetch(url, serviceKey, template, init = {}) {
    const start = Date.now();
    const observer = active;
    function record(response, error) {
        try {
            observer?.recordHttp({
                service_key: serviceKey,
                http_method: "GET",
                api_route: resolveRequestRoute({ telemetryRoute: template }),
                occurred_at_ms: start,
                latency_ms: Math.max(0, Date.now() - start),
                status: response?.status,
                outcome: resolveOutcome(response, error, { navigator: window.navigator }),
            });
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
