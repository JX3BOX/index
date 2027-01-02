// 该函数由构建器内联到各入口的第一段脚本，独立于 webpack runtime 和 CDN。
module.exports = function boot(window, document, options) {
    try {
        if (window.__JX_ERROR_BOOT__ || /(?:^|[?&])jx3box_analytics_preview=1(?:&|$)/.test(window.location.search))
            return;
        if (!window.fetch || !window.Promise) return;
        var start = Date.now();
        var current = "html";
        var buffer = [];
        var listener;
        var disabled = false;
        var ready = false;
        var timer;
        var entry = options.entry;
        var path = entry === "index" ? "/" : "/" + entry;
        var id = function () {
            return window.crypto && window.crypto.randomUUID
                ? window.crypto.randomUUID()
                : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
        };
        function sample(percent) {
            var value = Math.random();
            try {
                var key = "jx3box:observability:sample";
                var stored = window.localStorage.getItem(key);
                if (stored && +stored >= 0 && +stored < 1) value = +stored;
                else window.localStorage.setItem(key, String(value));
            } catch (_) {}
            return value * 100 < percent;
        }
        function push(data) {
            if (disabled) return;
            if (listener) listener(data);
            else if (buffer.length < 80) buffer.push(data);
            else if (!data.asset || (!data.ok && /^(script|style)$/.test(data.asset.type))) {
                // 启动前优先保留脚本、样式失败和运行异常。
                var index = buffer.findIndex(function (item) {
                    return item.asset && (item.ok || !/^(script|style)$/.test(item.asset.type));
                });
                if (index >= 0) buffer[index] = data;
            }
        }
        function resource(target, ok) {
            if (!target || !target.tagName) return;
            var type = {
                IMG: "image",
                SCRIPT: "script",
                LINK: "style",
                AUDIO: "audio",
                VIDEO: "video",
                SOURCE: "video",
            }[target.tagName];
            if (!type || (type === "style" && target.rel !== "stylesheet")) return;
            var raw = target.currentSrc || target.src || target.href;
            if (!raw) return;
            var url = new URL(raw, window.location.href);
            if (url.protocol !== "https:" && url.protocol !== "http:") return;
            var host = url.hostname;
            var name = url.pathname;
            if (!/^(?:cdn|img|icon|www)\.jx3box\.com$/.test(host) || url.port) {
                host = "external";
                name = "/external." + { script: "js", style: "css", image: "png", audio: "mp3", video: "mp4" }[type];
            }
            if (
                name.length > 512 ||
                !/^\/(?:[A-Za-z0-9_@.-]+\/){0,18}[A-Za-z0-9_@.-]+\.(?:m?js|css|png|jpe?g|webp|gif|svg|ico|avif|mp[34]|webm|ogg|wav|m4a|flac|mov)$/i.test(
                    name
                ) ||
                /token|password|cookie|secret|authorization|bearer|eyJ[\w-]+\./i.test(name)
            )
                return;
            var asset = { host: host, path: name, type: type };
            if (!ok) {
                var timing =
                    window.performance &&
                    performance.getEntriesByName &&
                    performance.getEntriesByName(raw, "resource").slice(-1)[0];
                if (timing && timing.responseStatus >= 100 && timing.responseStatus < 600)
                    asset.status = timing.responseStatus;
                if (timing && timing.duration >= 0) asset.duration_ms = Math.min(86400000, Math.round(timing.duration));
                var article = target.closest && target.closest("[data-observe-post]");
                var post = article && Number(article.getAttribute("data-observe-post"));
                if (Number.isSafeInteger(post) && post > 0) asset.post_id = post;
            }
            push({ asset: asset, ok: ok });
        }
        function onLoad(event) {
            try {
                var media = /^(AUDIO|VIDEO)$/.test(event.target.tagName);
                if (media === (event.type === "loadeddata")) resource(event.target, true);
            } catch (_) {}
        }
        function onError(event) {
            try {
                if (event.target === window) {
                    // 入口求值失败时 SDK 可能无法挂载。只保留自有脚本的文件名和位置。
                    var location =
                        /^https:\/\/(?:cdn|www)\.jx3box\.com\/(?:static\/)?index\/js\/([\w-][\w.-]{0,154}\.js)(?:[?#].*)?$/i.exec(
                            event.filename || ""
                        );
                    var frame;
                    if (
                        location &&
                        event.lineno > 0 &&
                        event.lineno <= 86400000 &&
                        event.colno > 0 &&
                        event.colno <= 86400000
                    )
                        frame = { file: location[1], line: event.lineno, column: event.colno };
                    push({ error: event.error || new Error("Script error"), source: "window_error", frame: frame });
                } else resource(event.target, false);
            } catch (_) {}
        }
        function onRejection(event) {
            try {
                push({ error: event.reason, source: "unhandledrejection" });
            } catch (_) {}
        }
        function stop() {
            disabled = true;
            window.clearTimeout(timer);
            document.removeEventListener("load", onLoad, true);
            document.removeEventListener("loadeddata", onLoad, true);
            window.removeEventListener("error", onError, true);
            window.removeEventListener("unhandledrejection", onRejection);
            listener = null;
            buffer = [];
        }
        function fallback() {
            var instance = id();
            try {
                var stored =
                    window.localStorage.getItem("jx3box:device_id") || window.localStorage.getItem("device_id");
                if (stored && /^[a-zA-Z0-9_.:-]{1,128}$/.test(stored)) instance = stored;
                else window.localStorage.setItem("jx3box:device_id", instance);
            } catch (_) {}
            var events = [];
            function add(source, severity, diagnostic, name) {
                events.push({
                    event_id: id(),
                    source: source,
                    severity: severity,
                    occurred_at: new Date().toISOString(),
                    error_name: name || (source === "startup" ? "StartupError" : "ResourceError"),
                    message: "Startup",
                    route_pattern: path,
                    diagnostic: diagnostic,
                });
            }
            add("startup", "fatal", { stage: current, reason: "blank" });
            buffer.forEach(function (item) {
                if (events.length >= 10) return;
                if (item.source === "window_error" || item.source === "unhandledrejection") {
                    var name = "Error";
                    try {
                        if (/^(?:Type|Reference|Syntax|Range)Error$/.test(item.error && item.error.name))
                            name = item.error.name;
                    } catch (_) {}
                    add(item.source, "error", item.frame ? { frames: [item.frame] } : {}, name);
                    item.sent = true;
                } else if (item.asset && !item.ok && /^(script|style)$/.test(item.asset.type)) {
                    add("resource", "error", { resource: item.asset });
                    item.sent = true;
                }
            });
            var session = id();
            var mobile = /Mobile|Android|iPhone|iPad|HarmonyOS/i.test(window.navigator.userAgent || "");
            function send(endpoint, payload) {
                payload.instance_id = instance;
                payload.session_id = session;
                payload.release = options.release;
                payload.environment = "production";
                payload.project_key = "index";
                payload.sdk_version = "2.0.0";
                payload.client = mobile ? "mobile_web" : "pc_web";
                payload.platform = "unknown";
                window
                    .fetch(options.base + endpoint, {
                        method: "POST",
                        credentials: "include",
                        keepalive: true,
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(payload),
                    })
                    .catch(function () {});
            }
            send("/errors/batch", { events: events });
            var groups = {};
            buffer.forEach(function (item) {
                if (!item.asset) return;
                var key = item.asset.host + ":" + item.asset.type;
                if (!groups[key])
                    groups[key] = { host: item.asset.host, type: item.asset.type, success: 0, failure: 0 };
                groups[key][item.ok ? "success" : "failure"]++;
                item.counted = true;
            });
            send("/errors/report", {
                report_id: id(),
                route_pattern: path,
                stage: current,
                resources: Object.keys(groups).map(function (key) {
                    return groups[key];
                }),
            });
        }
        function watchdog() {
            if (disabled || current === "rendered") return;
            if (document.hidden || window.navigator.onLine === false || !ready) {
                timer = window.setTimeout(watchdog, 5000);
                return;
            }
            try {
                if (listener) push({ source: "startup", stage: current });
                else fallback();
            } catch (_) {}
        }
        // 元素 load 不经过 window，必须在 document 的捕获阶段统计成功量。
        document.addEventListener("load", onLoad, true);
        document.addEventListener("loadeddata", onLoad, true);
        window.addEventListener("error", onError, true);
        window.addEventListener("unhandledrejection", onRejection);
        timer = window.setTimeout(watchdog, 15000);
        var config = Promise.race([
            window.fetch(options.base + "/errors/config?project_key=index", { credentials: "omit" }).then(function (r) {
                return r.ok ? r.json() : null;
            }),
            new Promise(function (resolve) {
                window.setTimeout(function () {
                    resolve(null);
                }, 5000);
            }),
        ])
            .then(function (body) {
                if (!body || body.code !== 0 || !body.data || !body.data.enabled || !sample(body.data.sample_percent)) {
                    stop();
                    return null;
                }
                ready = true;
                return body.data;
            })
            .catch(function () {
                stop();
                return null;
            });
        window.__JX_ERROR_BOOT__ = {
            entry: entry,
            release: options.release,
            config: config,
            start: start,
            stop: stop,
            stage: function (value) {
                current = value;
                if (value === "rendered") window.clearTimeout(timer);
            },
            attach: function (receive) {
                if (disabled) return;
                listener = receive;
                var pending = buffer;
                buffer = [];
                pending.forEach(receive);
            },
        };
    } catch (_) {
        // 启动采集器不能中断页面脚本。
        if (typeof stop === "function") stop();
    }
};
