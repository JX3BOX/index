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
        // 在 80 条启动样本和 SDK 详情限额之前按地址计数。北京时间跨日、换路由、换公告均分开。
        var totals = new Map();
        var anomalies = new Map();
        function countResource(asset, ok, route) {
            if (disabled) return;
            var key = asset.host + ":" + asset.type;
            var group = totals.get(key) || { host: asset.host, type: asset.type, success: 0, failure: 0 };
            var field = ok ? "success" : "failure";
            group[field] = Math.min(10000, group[field] + 1);
            totals.set(key, group);
            if (ok && !(asset.duration_ms > 1000)) return;
            var now = Date.now();
            var day = Math.floor((now + 28800000) / 86400000);
            key = JSON.stringify([key, asset.path, route, asset.post_id, day]);
            var row = anomalies.get(key);
            if (!row) {
                // 限制不同地址的内存占用。已在表中的地址继续累加，详情丢弃不影响计数。
                if (anomalies.size >= 240) return;
                row = {
                    asset: { host: asset.host, path: asset.path, type: asset.type, post_id: asset.post_id },
                    route_pattern: route,
                    first_at: now,
                    failure: 0,
                    slow: 0,
                    slow_ms: 0,
                    max_ms: 0,
                };
                anomalies.set(key, row);
            }
            row.last_at = now;
            if (ok) {
                if (row.slow >= 100000) return;
                row.slow++;
                row.slow_ms += asset.duration_ms;
                row.max_ms = Math.max(row.max_ms, asset.duration_ms);
            } else {
                if (row.failure >= 100000) return;
                row.failure++;
                row.status = asset.status;
            }
        }
        function takeReports(priority) {
            var groups = Array.from(totals.values());
            var rows = Array.from(anomalies.values());
            if (priority) {
                rows.sort(function (a, b) {
                    return (
                        Number(/^(script|style)$/.test(b.asset.type)) - Number(/^(script|style)$/.test(a.asset.type)) ||
                        b.failure + b.slow - (a.failure + a.slow)
                    );
                });
            }
            totals.clear();
            anomalies.clear();
            var reports = [];
            // 最坏路径与路由各 512 字节，分包保持低于服务端 48 KiB。
            while (groups.length || rows.length)
                reports.push({ resources: groups.splice(0, 40), anomalies: rows.splice(0, 24) });
            return reports;
        }
        function push(data) {
            if (data.asset && !listener) {
                countResource(data.asset, data.ok, path);
                data.counted = true;
            }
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
                /token|password|cookie|secret|authorization|bearer|eyJ[\w-]+\.|[\w.-]+@[\w.-]+\.[a-z]{2,}|(?:^|\D)1[3-9]\d{9}(?:\D|$)/i.test(
                    name
                )
            )
                return;
            var asset = { host: host, path: name, type: type };
            try {
                var timing =
                    window.performance &&
                    window.performance.getEntriesByName &&
                    window.performance.getEntriesByName(raw.split("#")[0], "resource").slice(-1)[0];
                if (timing && timing.responseStatus >= 100 && timing.responseStatus < 600)
                    asset.status = timing.responseStatus;
                if (timing && timing.duration >= 0) asset.duration_ms = Math.min(86400000, Math.ceil(timing.duration));
            } catch (_) {}
            try {
                var article = target.closest && target.closest("[data-observe-post]");
                var post = article && Number(article.getAttribute("data-observe-post"));
                if (Number.isSafeInteger(post) && post > 0) asset.post_id = post;
            } catch (_) {}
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
            totals.clear();
            anomalies.clear();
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
                    try {
                        var err = item.error;
                        if (
                            err &&
                            (err.isAxiosError ||
                                err.isBusinessError ||
                                err.__CANCEL__ ||
                                (err.code != null && (err.msg != null || err.data != null)) ||
                                (err.status >= 400 && err.status < 600) ||
                                err.name === "AxiosError" ||
                                err.response ||
                                err.config ||
                                err.name === "AbortError" ||
                                err.code === "ERR_CANCELED" ||
                                (err.data && err.data.code != null))
                        )
                            return;
                        var name = "Error";
                        if (/^(?:Type|Reference|Syntax|Range|Eval|URI|Aggregate)Error$/.test(err && err.name))
                            name = err.name;
                    } catch (_) {
                        // 第三方拒绝对象可能带有抛错的 getter，单项解析失败不能丢掉白屏报告。
                        return;
                    }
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
                payload.sdk_version = "2.1.0";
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
            // 无 SDK 时只走一次 keepalive，给白屏和脚本异常保留浏览器发送额度。
            var report = takeReports(true)[0] || { resources: [], anomalies: [] };
            report.report_id = id();
            report.route_pattern = path;
            report.stage = current;
            send("/errors/report", report);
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
                if (
                    !body ||
                    body.code !== 0 ||
                    !body.data ||
                    body.data.enabled !== true ||
                    !Number.isInteger(body.data.sample_percent) ||
                    body.data.sample_percent < 1 ||
                    body.data.sample_percent > 100 ||
                    !sample(body.data.sample_percent)
                ) {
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
            countResource: countResource,
            takeReports: takeReports,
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
