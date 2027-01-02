const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { transformSync } = require("@babel/core");
const transformModulesCommonjs = require("@babel/plugin-transform-modules-commonjs");

const root = path.resolve(__dirname, "..");
const packageInfo = require(path.join(root, "package.json"));
const installedCommon = require(path.join(root, "node_modules/@jx3box/jx3box-common/package.json"));
const utilitySource = fs.readFileSync(path.join(root, "src/utils/observability.js"), "utf8");
const mainSource = fs.readFileSync(path.join(root, "src/main.js"), "utf8");
const spiderSource = fs.readFileSync(path.join(root, "src/service/spider.js"), "utf8");
const cmsSource = fs.readFileSync(path.join(root, "src/service/cms.js"), "utf8");
const searchSource = fs.readFileSync(path.join(root, "src/service/search.js"), "utf8");
const productionEnv = fs.readFileSync(path.join(root, ".env.production"), "utf8");
const publicIndex = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
const publishedObserverSource = fs.readFileSync(
    path.join(root, "node_modules/@jx3box/jx3box-common/js/observability/client.js"),
    "utf8"
);

assert(require("semver").satisfies(installedCommon.version, packageInfo.dependencies["@jx3box/jx3box-common"]));

assert(mainSource.includes("createIndexPageTracking(router)"));
assert(mainSource.includes("if (pageTrackingPlugin) app.use(pageTrackingPlugin)"));
assert(mainSource.includes("installIndexObserver(app, router)"));
assert(/^VUE_APP_OBSERVABILITY_ENABLED=1$/m.test(productionEnv));
assert(publicIndex.indexOf("errorBootstrap") < publicIndex.indexOf("clarity.ms/tag/"));
assert(publicIndex.includes("clarity.ms/tag/"));
assert(publicIndex.includes("hm.baidu.com/hm.js"));
assert(publishedObserverSource.includes('sessionNamespace: "observability"'));
assert(publishedObserverSource.includes('"jx3box:observability:error-queue:v1"'));
assert(publishedObserverSource.includes('"jx3box:observability:http-queue:v1"'));

assert(utilitySource.includes("setHttpObserver(observer)"));
assert(utilitySource.includes("isTrackingPreview(runtime)"));
assert(utilitySource.includes("installAxiosObserver"));
assert(utilitySource.includes("createHttpObserver"));
assert(spiderSource.includes('serviceKey: "spider"'));
assert.strictEqual((spiderSource.match(/telemetry: false/g) || []).length, 1);
assert.strictEqual((cmsSource.match(/telemetry: false/g) || []).length, 1);
assert(searchSource.includes("function getGsRequest()"));
assert(!searchSource.includes("const gsRequest = $next"));

for (const page of fs.readdirSync(path.join(root, "src/pages"))) {
    if (!page.endsWith(".js")) continue;
    const source = fs.readFileSync(path.join(root, "src/pages", page), "utf8");
    assert(source.includes("installIndexObserver(app,"), page);
    assert(source.indexOf("installIndexObserver(app,") < source.indexOf("app.mount("), page);
    assert(source.indexOf("observer?.mounted()") > source.indexOf("app.mount("), page);
}

const compiled = transformSync(utilitySource, {
    babelrc: false,
    configFile: false,
    plugins: [transformModulesCommonjs],
}).code;

const compiledSearch = transformSync(searchSource, {
    babelrc: false,
    configFile: false,
    plugins: [transformModulesCommonjs],
}).code;

let gsFactoryCalls = 0;
const searchModule = { exports: {} };
vm.runInNewContext(`(function (require, module, exports) { ${compiledSearch}\n})`, { console })(
    (id) => {
        assert.strictEqual(id, "@jx3box/jx3box-common/js/api");
        return {
            $cms() {
                throw new Error("unused in lazy requester test");
            },
            $next(options) {
                gsFactoryCalls += 1;
                assert.strictEqual(options.domain, "https://gs.jx3box.com");
                assert.strictEqual(options.serviceKey, "gs");
                return {
                    get(url, config) {
                        return { url, config };
                    },
                };
            },
        };
    },
    searchModule,
    searchModule.exports
);
assert.strictEqual(gsFactoryCalls, 0, "GS requester must not be created before the host registers Observer");
assert.strictEqual(searchModule.exports.geSearch({ q: "first" }).url, "/api/search");
assert.strictEqual(searchModule.exports.geSearch({ q: "second" }).url, "/api/search");
assert.strictEqual(gsFactoryCalls, 1, "GS requester should be created lazily and reused");

const test = require("node:test");
const { randomUUID } = require("node:crypto");
const bootstrap = require("../build/error-bootstrap");
const release = "index.1798797000000.0123456789ab";
const base = "https://cms.jx3box.com/api/cms/system/stat";
const tick = () => new Promise(setImmediate);

function setup({
    preview = false,
    enabled = true,
    sample = 100,
    fail = false,
    api = false,
    real = false,
    clock = Date,
    templates = [],
} = {}) {
    const tasks = new Map(),
        listeners = new Map(),
        values = new Map(),
        requests = [],
        metrics = [];
    const storage = {
        getItem: (k) => values.get(k) || null,
        setItem: (k, v) => values.set(k, String(v)),
        removeItem: (k) => values.delete(k),
    };
    function target(key) {
        return {
            addEventListener(name, fn) {
                listeners.set(key + name, fn);
            },
            removeEventListener(name, fn) {
                if (listeners.get(key + name) === fn) listeners.delete(key + name);
            },
        };
    }
    let timer = 0;
    const runtime = {
        ...target(""),
        Error,
        console: { error() {} },
        document: { ...target("document:"), hidden: false, getElementById: () => ({ innerText: "首页" }) },
        location: { href: "https://www.jx3box.com/", search: preview ? "?jx3box_analytics_preview=1" : "" },
        navigator: { onLine: true },
        crypto: { randomUUID },
        localStorage: storage,
        sessionStorage: storage,
        Promise,
        setTimeout(fn, ms) {
            tasks.set(++timer, { fn, ms });
            return timer;
        },
        clearTimeout(id) {
            tasks.delete(id);
        },
        setInterval() {
            return ++timer;
        },
        clearInterval() {},
        async fetch(url, opts) {
            const payload = opts.body && JSON.parse(opts.body);
            requests.push({ url, payload });
            if (!payload) {
                if (fail) throw Error("configuration unavailable");
                return {
                    ok: true,
                    json: async () => ({
                        code: 0,
                        data: { enabled, sample_percent: sample, api_enabled: api, api_routes: templates },
                    }),
                };
            }
            return {
                ok: true,
                json: async () => ({
                    code: 0,
                    data: {
                        status: "accepted",
                        items:
                            payload.metrics?.map(({ metric_id }) => ({ metric_id, status: "accepted" })) ||
                            payload.events?.map((event) => ({
                                event_id: event.event_id,
                                status: "accepted",
                            })),
                    },
                }),
            };
        },
    };
    const modules = {
        "@jx3box/jx3box-common/js/api.js": { setHttpObserver: () => () => {} },
        "@/service/spider": { observeSpiderRequests: () => () => {} },
        "./analytics": {
            resolveCmsApiBase: () => base.replace("/system/stat", ""),
            resolveWebVersion: () => "4.0.0",
            resolveWebEnvironment: () => ({ client: "mobile_web", platform: "ios" }),
            createHeadersProvider: () => () => ({}),
        },
        "@jx3box/jx3box-common/js/observability.js": {
            ...require("@jx3box/jx3box-common/js/observability.js"),
            ...(real
                ? {}
                : {
                      createHttpObserver: () => ({
                          start() {},
                          destroy() {},
                          recordHttp: (entry) => metrics.push(entry),
                      }),
                  }),
        },
    };
    function load(code) {
        const result = {};
        vm.runInNewContext("(function(require,exports){" + code + "\n})", {
            window: runtime,
            Date: clock,
            fetch: (...args) => runtime.fetch(...args),
            console,
            URL,
            AbortController,
            Blob,
            process: { env: { NODE_ENV: "production", VUE_APP_OBSERVABILITY_ENABLED: "1" } },
        })((id) => modules[id] || require(id), result);
        return result;
    }
    for (const name of ["queue", "diagnostics"]) {
        const code = fs.readFileSync(path.join(root, "src/utils/exception", name + ".js"), "utf8");
        modules["./exception/" + name] = load(
            transformSync(code, { babelrc: false, configFile: false, plugins: [transformModulesCommonjs] }).code
        );
    }
    const sdk = load(compiled);
    const app = {
        config: {},
        use(plugin) {
            plugin.install(this);
        },
    };
    const boot = () => bootstrap(runtime, runtime.document, { base, release, entry: "index" });
    const install = (router = null) => sdk.installIndexObserver(app, router, { runtime });
    const events = () => requests.flatMap((r) => r.payload?.events || []);
    return { sdk, runtime, app, boot, install, tasks, listeners, requests, values, events, metrics };
}

test("生产启用，预览、开发版和无引导脚本页面保持静默", () => {
    const env = setup({ preview: true });
    env.boot();
    assert.equal(env.install(), null);
    assert.equal(env.runtime.__JX_ERROR_BOOT__, undefined);
    assert.equal(env.requests.length, 0);
    assert.equal(env.sdk.isIndexObserverEnabled({ enabled: true, environment: "development" }), false);
    assert.equal(env.sdk.isIndexObserverEnabled({ enabled: false }), false);
    assert.equal(setup().install(), null);
});
test("配置不可用、关闭或未命中稳定采样时移除捕获器并丢弃缓存", async () => {
    for (const opts of [{ fail: true }, { enabled: false }, { sample: 30 }]) {
        const env = setup(opts);
        env.values.set("jx3box:observability:sample", "0.8");
        env.boot();
        env.install();
        env.listeners.get("error")({ target: env.runtime, error: new Error("private") });
        await tick();
        assert.equal(env.requests.length, 1);
        assert.equal(env.listeners.size, 0);
        assert.equal(env.app.config.errorHandler, undefined);
        assert.equal(env.values.size, 1);
    }
});
test("入口脚本不可用仍有白屏上报，过滤地址参数和预加载资源", async () => {
    const env = setup();
    env.boot();
    const dispatch = env.listeners.get("error");
    env.listeners.get("unhandledrejection")({
        reason: {
            get response() {
                throw new Error("private");
            },
        },
    });
    env.listeners.get("unhandledrejection")({ reason: { isBusinessError: true } });
    for (let i = 0; i < 105; i++)
        dispatch({ target: { tagName: "IMG", src: "https://img.jx3box.com/upload/" + i + ".jpg" } });
    dispatch({
        target: { tagName: "SCRIPT", src: "https://cdn.jx3box.com/static/index/js/index.abcdef12.js?token=private" },
    });
    dispatch({
        target: env.runtime,
        error: new SyntaxError("private"),
        filename: "https://cdn.jx3box.com/static/index/js/index.abcdef12.js?private=token",
        lineno: 3,
        colno: 401,
    });
    dispatch({ target: { tagName: "LINK", rel: "preload", href: "https://cdn.jx3box.com/static/index/app.css" } });
    await tick();
    [...env.tasks.values()].find((t) => t.ms === 15000).fn();
    assert.deepEqual(
        env.events().map((e) => e.source),
        ["startup", "resource", "window_error"]
    );
    assert.equal(env.events()[2].diagnostic.frames[0].column, 401);
    assert.equal(env.events()[2].error_name, "SyntaxError");
    assert(!JSON.stringify(env.requests).includes("private"));
    assert.equal(env.events()[0].diagnostic.stage, "html");
    assert.equal(env.requests.find((r) => r.payload?.anomalies)?.payload.anomalies[0].asset.type, "script");
});
test("Vue、Promise、资源和运行异常合并，同一错误跨回调去重，仅保留可信帧和白名单动作", async () => {
    const env = setup();
    env.boot();
    const previous = () => {};
    env.app.config.errorHandler = previous;
    const observer = env.install();
    await tick();
    observer.action("search");
    observer.action("private");
    const error = new TypeError("Cannot read properties of undefined (reading 'private')");
    error.stack =
        "at private (https://cdn.jx3box.com/static/index/js/index.abcde123.js?token=private:1:124)\nat https://example.org/private.js:3:21";
    env.app.config.errorHandler(error, { $options: { name: "Search" } }, "render");
    env.listeners.get("error")({ target: env.runtime, error });
    const emit = env.listeners.get("error");
    for (let i = 0; i < 3; i++) emit({ target: env.runtime, error: new RangeError("private") });
    env.listeners.get("unhandledrejection")({ reason: "private" });
    emit({
        target: {
            tagName: "IMG",
            currentSrc: "https://cdn.jx3box.com/upload/a.webp?token=private",
            closest: () => ({ getAttribute: () => "123" }),
        },
    });
    emit({ target: { tagName: "IMG", src: "https://thirdparty.example/private.png" } });
    await observer.flush();
    const events = env.events();
    assert.equal(events.length, 5);
    const vue = events.find((e) => e.source === "vue");
    assert.equal(vue.diagnostic.component, "Search");
    assert.equal(vue.diagnostic.frames[0].column, 124);
    assert.equal(vue.breadcrumbs.at(-1).action, "search");
    assert.equal(events.find((e) => e.source === "window_error").occurrence_count, 3);
    assert(events.some((e) => e.source === "unhandledrejection"));
    assert(events.some((e) => e.diagnostic.resource?.post_id === 123));
    assert(events.some((e) => e.diagnostic.resource?.host === "external"));
    assert(
        env.requests
            .filter((r) => r.payload)
            .every(
                (r) =>
                    r.payload.project_key === "index" &&
                    r.payload.release === release &&
                    r.payload.client === "mobile_web" &&
                    r.payload.platform === "ios"
            )
    );
    assert(!JSON.stringify(env.requests).includes("private"));
    observer.destroy();
    assert.equal(env.app.config.errorHandler, previous);
    assert.equal(env.listeners.size, 0);
});
test("并发 Axios 状态独立且不改业务语义，不记录请求参数，关闭和自上报路径跳过", async () => {
    const env = setup({ api: true });
    env.boot();
    const observer = env.install();
    await tick();
    const axios = require("axios").create({
        baseURL: "https://cms.jx3box.com",
        adapter: async (config) => {
            const status = config.url.includes("fail") ? 503 : 201;
            const response = { config, status, headers: {}, data: {} };
            if (status === 503) throw Object.assign(new Error("failed"), { config, response });
            return response;
        },
    });
    const detach = observer.observeAxios(axios, { serviceKey: "cms" });
    const results = await Promise.allSettled([
        axios.get("/api/cms/posts/123?private=1"),
        axios.get("/api/cms/fail/321"),
        axios.get("/api/cms/system/stat/errors/batch"),
        axios.get("/skip", { telemetry: false }),
    ]);
    assert.equal(results[1].status, "rejected");
    assert.equal(results[0].value.config.headers["X-JX3BOX-Observer"], undefined);
    assert.equal(results[2].value.config.headers["X-JX3BOX-Observer"], undefined);
    assert.equal(env.metrics.length, 0);
    env.listeners.get("unhandledrejection")({ reason: results[1].reason });
    await observer.flush();
    assert.equal(env.events().length, 0);
    assert(!JSON.stringify(env.metrics).includes("private"));
    detach();
    observer.destroy();
});

test("捕获已处理与真实控制台 Error，保留原行为，过滤 HTTP、业务响应、取消和非异常文本", async () => {
    const env = setup();
    const calls = [];
    const previous = (env.runtime.console.error = (...args) => calls.push(args));
    env.boot();
    const observer = env.install();
    await tick();
    const problem = Object.freeze(new TypeError("private is not a function"));
    env.sdk.captureException(problem, { action: "search" });
    env.runtime.console.error("private", problem);
    env.listeners.get("unhandledrejection")({ reason: problem });
    env.runtime.console.error("private");
    env.runtime.console.error("private", new ReferenceError("private is not defined"));
    for (const error of [
        Object.assign(new Error("private"), { isAxiosError: true }),
        Object.assign(new Error("private"), { isBusinessError: true }),
        Object.assign(new Error("private"), { response: { status: 500 } }),
        { data: { code: 400 } },
        new Error("wrapped", { cause: Object.assign(new Error(), { isAxiosError: true }) }),
        { status: 504 },
        { name: "AxiosError" },
        { code: 20025, msg: "private" },
        { name: "AbortError" },
        { code: "ERR_CANCELED" },
    ]) {
        env.sdk.captureException(error);
        env.listeners.get("unhandledrejection")({ reason: error });
    }
    await observer.flush();
    assert.equal(calls.length, 3);
    assert.deepEqual(
        env.events().map((e) => e.source),
        ["handled", "console"]
    );
    assert.equal(env.events()[0].diagnostic.reason, "not_function");
    assert(!JSON.stringify(env.requests).includes("private"));
    observer.destroy();
    assert.equal(env.runtime.console.error, previous);
});

test("启动前图片失败 806 次，超过详情限额仍完整累计，慢成功仅计超过 1 秒，CSS 字体按公开状态归类", async () => {
    const env = setup();
    let callback;
    env.runtime.PerformanceObserver = class {
        constructor(fn) {
            callback = fn;
        }
        observe() {}
        disconnect() {}
    };
    let duration = 1200;
    env.runtime.performance = { getEntriesByName: () => [{ duration }] };
    env.boot();
    const target = { tagName: "IMG", src: "https://img.jx3box.com/upload/test.webp?token=private" };
    for (let i = 0; i < 806; i++) env.listeners.get("error")({ target });
    const observer = env.install();
    await tick();
    for (duration of [1000, 1000.1, 1800]) env.listeners.get("document:load")({ type: "load", target });
    callback({
        getEntries: () =>
            [200, 404, 0].map((responseStatus) => ({
                initiatorType: "css",
                responseStatus,
                duration: 3200,
                name: "https://cdn.jx3box.com/static/icon.woff2?private",
            })),
    });
    await observer.flush();
    const rows = env.requests.flatMap((r) => r.payload?.anomalies || []);
    assert.equal(
        rows.filter((r) => r.asset.type === "image").reduce((n, r) => n + r.failure, 0),
        806
    );
    assert.equal(rows.find((r) => r.asset.type === "image" && r.slow).slow, 2);
    const font = rows.find((r) => r.asset.type === "font");
    assert.equal(font.slow, 1);
    assert.equal(font.failure, 1);
    assert.equal(font.slow_ms, 3200);
    assert(!JSON.stringify(rows).includes("private"));
    observer.destroy();
});

test("慢成功、超时与网络无响应独立计数，忽略取消、离线、HTTP 与业务失败", async () => {
    const env = setup({ api: true, real: true });
    env.boot();
    const observer = env.install();
    await tick();
    const entry = {
        service_key: "cms",
        api_route: "/api/cms/posts/999?private=1",
        http_method: "GET",
        latency_ms: 6000,
    };
    for (const [outcome, status, latency_ms] of [
        ["success", 200, 2999],
        ["success", 201, 3000],
        ["timeout", 0, 10000],
        ["network", 0, 5600],
        ["success", 500],
        ["network", 404],
        ["timeout", 500],
        ["http_4xx", 401],
        ["http_5xx", 503],
        ["business_error", 200],
        ["cancelled", 0],
        ["offline", 0],
    ])
        observer.recordHttp({ ...entry, outcome, status, latency_ms: latency_ms ?? 6000 });
    env.listeners.get("online")();
    await tick();
    const payload = env.requests.find((r) => r.payload?.metrics)?.payload;
    assert.ok(payload);
    assert.equal(payload.sdk_version, "2.1.0");
    assert.equal(payload.metrics.length, 1);
    const [row] = payload.metrics;
    assert.equal(row.request_count, 3);
    assert.equal(row.slow_count, 1);
    assert.equal(row.success_count, 1);
    assert.equal(row.timeout_count, 1);
    assert.equal(row.network_error_count, 1);
    assert.equal(row.latency_sum_ms, 18600);
    assert(!JSON.stringify(payload).includes("private"));
    observer.destroy();
});

test("路由失败、懒加载失败、控制台重入和已处理异常均不影响业务回调", async () => {
    const env = setup();
    let onError,
        afterEach,
        calls = 0;
    env.runtime.console.error = () => {
        calls++;
        env.runtime.console.error(new Error("内部记录不触发采集"));
        return "logged";
    };
    env.boot();
    const observer = env.install({
        currentRoute: { value: { matched: [{ path: "/notice/:id" }] } },
        afterEach(fn) {
            afterEach = fn;
            return () => (afterEach = null);
        },
        onError(fn) {
            onError = fn;
            return () => (onError = null);
        },
    });
    await tick();
    afterEach({ matched: [{ path: "/private" }] }, null, new Error());
    const error = new URIError("private");
    onError(error);
    assert.equal(env.runtime.console.error(error), "logged");
    env.sdk.captureException(error);
    env.listeners.get("unhandledrejection")({ reason: error });
    afterEach({ matched: [{ path: "/search" }] });
    onError(Object.assign(new Error("private"), { name: "ChunkLoadError" }));
    assert.doesNotThrow(() =>
        env.sdk.captureException({
            get response() {
                throw new Error("private");
            },
        })
    );
    await observer.flush();
    assert.equal(calls, 1);
    assert.deepEqual(
        env.events().map((e) => e.source),
        ["router", "chunk"]
    );
    assert.equal(env.events()[0].route_pattern, "/notice/:id");
    assert.equal(env.events()[1].route_pattern, "/search");
    assert.ok(!JSON.stringify(env.requests).includes("private"));
    observer.destroy();
    assert.equal(onError, null);
    assert.equal(afterEach, null);
});

test("存储被禁用或 PerformanceObserver 构造失败仍可合并上报，敏感路径不落入资源统计", async () => {
    const env = setup({ api: true, real: true });
    for (const key of ["localStorage", "sessionStorage"]) {
        Object.defineProperty(env.runtime, key, {
            get() {
                throw new Error("storage denied");
            },
        });
    }
    env.runtime.PerformanceObserver = class {
        constructor() {
            throw new Error("unsupported");
        }
    };
    env.runtime.performance = {
        getEntriesByName() {
            throw new Error("unsupported");
        },
    };
    env.boot();
    const observer = env.install();
    await tick();
    env.sdk.captureException(new SyntaxError("private"));
    for (const file of ["foo@example.com.png", "13812345678.png", "token-file.png", "visible.png"]) {
        env.listeners.get("error")({ target: { tagName: "IMG", src: "https://cdn.jx3box.com/upload/" + file } });
    }
    await observer.flush();
    assert.ok(env.events().some((e) => e.source === "handled"));
    assert.deepEqual(
        env.requests.flatMap((r) => r.payload?.anomalies || []).map((r) => r.asset.path),
        ["/upload/visible.png"]
    );
    assert.ok(!/example\.com|13812345678|private|token-file/.test(JSON.stringify(env.requests)));
    observer.destroy();
});

test("Axios 实例只上报网络、超时、业务成功且达到 3 秒的请求，原响应和错误保持不变", async () => {
    const env = setup({ api: true });
    env.boot();
    const observer = env.install();
    await tick();
    let time = Date.now();
    const client = require("axios").create({
        adapter: async (config) => {
            time += 4100;
            const { url } = config;
            if (url === "/timeout") throw Object.assign(new Error("timed out"), { code: "ETIMEDOUT", config });
            if (url === "/network") throw Object.assign(new Error("network"), { config });
            if (url === "/cancel") throw Object.assign(new Error("cancelled"), { code: "ERR_CANCELED", config });
            const status = Number(url.slice(1)) || 200;
            const response = { config, status, data: { code: url === "/business" ? -1 : 0 }, headers: {} };
            if (status >= 400) throw Object.assign(new Error("private"), { response, config });
            return response;
        },
    });
    const detach = observer.observeAxios(client, { serviceKey: "cms", now: () => time });
    for (const key of ["404", "500", "business", "cancel", "network", "timeout", "success"]) {
        const [result] = await Promise.allSettled([client.get("/" + key)]);
        if (result.status === "rejected") {
            assert.ok(result.reason instanceof Error);
            env.sdk.captureException(result.reason);
            env.runtime.console.error(result.reason);
            env.listeners.get("unhandledrejection")({ reason: result.reason });
        } else {
            assert.equal(result.value.data.code, key === "business" ? -1 : 0);
            env.listeners.get("unhandledrejection")({ reason: result.value });
        }
    }
    const signal = AbortSignal.abort(new DOMException("Timeout", "TimeoutError"));
    await assert.rejects(client.get("/deadline", { signal }));
    await assert.rejects(client.get("/aborted", { signal: AbortSignal.abort() }));
    await observer.flush();
    assert.deepEqual(
        env.metrics.map((r) => r.outcome),
        ["network", "timeout", "success", "timeout"]
    );
    assert.equal(env.events().length, 0);
    detach();
    observer.destroy();
});

test("Fetch 保持原始响应体和拒绝原因，慢业务失败、HTTP 和主动撤销不变成其他类型", async () => {
    let now = Date.now();
    class TestClock extends Date {
        static now() {
            return now;
        }
    }
    const env = setup({ api: true, clock: TestClock });
    env.boot();
    const observer = env.install();
    await tick();
    const original = env.runtime.fetch;
    for (const value of [
        new TypeError("private"),
        new DOMException("timed out", "TimeoutError"),
        new DOMException("aborted", "AbortError"),
        ...[
            [200, 0],
            [200, 12],
            [404, 0],
            [502, -1],
        ].map(([status, code]) => new Response(JSON.stringify({ code }), { status })),
    ]) {
        env.runtime.fetch = async () => {
            now += 3500;
            if (value instanceof Response) return value;
            throw value;
        };
        const [result] = await Promise.allSettled([
            env.sdk.observeFetch("/api/cms/namespace/key?key=private", "cms", "/api/cms/namespace/key"),
        ]);
        if (value instanceof Response) {
            assert.equal(result.value, value);
            assert.equal(value.bodyUsed, false);
            await value.json();
        } else {
            assert.equal(result.reason, value);
            env.listeners.get("unhandledrejection")({ reason: value });
        }
        await tick();
    }
    env.runtime.fetch = original;
    await observer.flush();
    assert.deepEqual(
        env.metrics.map((r) => r.outcome),
        ["network", "timeout", "success"]
    );
    assert.equal(env.events().length, 0);
    assert.ok(!JSON.stringify(env.metrics).includes("private"));
    observer.destroy();
});

test("公开模板保留接口名，查询、数字编号、未知深层参数和统计上报均不透传", async () => {
    const templates = ["/api/cms/search/user", "/api/cms/search/works", "/api/next2/vote-program/program/:id/public"];
    const env = setup({ api: true, real: true, templates });
    env.boot();
    const observer = env.install();
    await tick();
    let time = Date.now();
    const client = require("axios").create({
        adapter: async (config) => {
            time += 3100;
            return { status: 200, config, headers: {}, data: { code: 0 } };
        },
    });
    const detach = observer.observeAxios(client, { serviceKey: "cms", now: () => time });
    for (const url of [
        ...templates.slice(0, 2),
        "/api/next2/vote-program/program/67892/public",
        "/api/cms/search/private",
        "/api/cms/system/stat/tracking/v2",
    ]) {
        await client.get(url + "?q=private");
    }
    env.listeners.get("online")();
    await tick();
    const metrics = env.requests.flatMap((r) => r.payload?.metrics || []);
    assert.deepEqual(metrics.map((row) => row.api_route).sort(), [...templates, "/api/cms/search/:id"].sort());
    assert.ok(!/private|67892|tracking/.test(JSON.stringify(metrics)));
    detach();
    observer.destroy();
});

test("资源增量未回执时完成首屏，回执返回后立即续发，不等待下一次定时器", async () => {
    const env = setup();
    const original = env.runtime.fetch;
    let finish;
    const gate = new Promise((resolve) => {
        finish = resolve;
    });
    env.runtime.fetch = async (url, options) => {
        const response = await original(url, options);
        if (options.body && JSON.parse(options.body).stage === "delta") await gate;
        return response;
    };
    env.boot();
    env.listeners.get("document:load")({
        target: { tagName: "SCRIPT", src: "https://cdn.jx3box.com/static/index/js/index.abcdef12.js" },
        type: "load",
    });
    const observer = env.install();
    observer.mounted();
    await tick();
    const stages = () => env.requests.map((r) => r.payload?.stage).filter(Boolean);
    assert.deepEqual(stages(), ["delta"]);
    [...env.tasks.values()].find((t) => t.ms === 50).fn();
    assert.deepEqual(stages(), ["delta"]);
    finish();
    await tick();
    assert.deepEqual(stages(), ["delta", "rendered"]);
    observer.destroy();
});

test("关键脚本连续失败不会形成请求风暴，重复次数仍保留", async () => {
    const env = setup();
    env.boot();
    const observer = env.install();
    await tick();
    const target = { tagName: "SCRIPT", src: "https://cdn.jx3box.com/static/index/js/index.abcdef12.js" };
    for (let i = 0; i < 806; i++) env.listeners.get("error")({ target });
    await observer.flush();
    const groups = env.requests.flatMap((r) => r.payload?.anomalies || []);
    assert.equal(groups.length, 2);
    assert.equal(
        groups.reduce((n, r) => n + r.failure, 0),
        806
    );
    assert.equal(
        env.events().reduce((n, e) => n + e.occurrence_count, 0),
        806
    );
    observer.destroy();
});
