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

function setup({ preview = false, enabled = true, sample = 100, fail = false, api = false } = {}) {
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
                    json: async () => ({ code: 0, data: { enabled, sample_percent: sample, api_enabled: api } }),
                };
            }
            return {
                ok: true,
                json: async () => ({
                    code: 0,
                    data: {
                        status: "accepted",
                        items: payload.events?.map((event) => ({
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
            createHttpObserver: () => ({ start() {}, destroy() {}, recordHttp: (entry) => metrics.push(entry) }),
        },
    };
    function load(code) {
        const result = {};
        vm.runInNewContext("(function(require,exports){" + code + "\n})", {
            window: runtime,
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
    const install = () => sdk.installIndexObserver(app, null, { runtime });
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
    assert.equal(results[0].value.config.headers["X-JX3BOX-Observer"], "index");
    assert.equal(results[2].value.config.headers["X-JX3BOX-Observer"], undefined);
    assert.equal(env.metrics.length, 2);
    assert.equal(env.metrics.find((m) => m.outcome === "success").status, 201);
    assert.equal(env.metrics.find((m) => m.outcome === "http_5xx").status, 503);
    assert(!JSON.stringify(env.metrics).includes("private"));
    detach();
    observer.destroy();
});
