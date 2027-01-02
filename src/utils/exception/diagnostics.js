const files =
    /https:\/\/(?:cdn|www)\.jx3box\.com\/(?:static\/)?index\/js\/([\w-][\w.-]{0,154}\.js)(?:\?[^)\s]*)?:(\d{1,8}):(\d{1,8})\)?$/i;

export function scriptFrames(stack) {
    const result = [];
    if (typeof stack !== "string") return result;
    for (const row of stack.slice(0, 16384).split("\n").slice(0, 48)) {
        const match = files.exec(row.trim());
        if (!match || !(+match[2] > 0 && +match[3] > 0) || Math.max(+match[2], +match[3]) > 86400000) continue;
        result.push({ file: match[1], line: +match[2], column: +match[3] });
        if (result.length === 8) break;
    }
    return result;
}

export function reason(error) {
    const text = String(error?.message || "").slice(0, 300);
    if (
        error?.name === "ChunkLoadError" ||
        /Loading (?:CSS )?chunk|dynamically imported module|Importing a module script failed/i.test(text)
    )
        return "chunk";
    if (/Cannot read propert(?:ies|y).*undefined|undefined is not an object/i.test(text)) return "undefined_read";
    if (/Cannot read propert(?:ies|y).*null|null is not an object/i.test(text)) return "null_read";
    if (/is not a function/i.test(text)) return "not_function";
    if (/is not defined/i.test(text)) return "not_defined";
    if (/Maximum call stack|too much recursion/i.test(text)) return "recursion";
    if (error?.name === "SyntaxError") return "syntax";
    if (error?.isAxiosError) return "network";
    return undefined;
}

export function vueInfo(instance, info) {
    const name = instance?.$options?.name || instance?.$options?.__name;
    const component = typeof name === "string" && /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(name) ? name : undefined;
    const stage = String(info || "")
        .split("#runtime-")
        .pop();
    const codes = {
        0: "setup",
        1: "render",
        2: "watch",
        3: "watch",
        4: "watch",
        5: "event",
        6: "event",
        8: "directive",
        m: "mounted",
        u: "updated",
        um: "unmounted",
    };
    const lifecycle =
        codes[stage] ||
        ["setup", "render", "watch", "event", "unmounted", "mounted", "updated", "directive"].find((s) =>
            stage.includes(s)
        ) ||
        "other";
    return { component, lifecycle };
}

export function resourceSeverity(asset, entry) {
    if (asset.host === "external" || ["image", "background", "font", "audio", "video"].includes(asset.type))
        return "warning";
    if (asset.type === "script" && asset.path.startsWith("/static/index/js/")) {
        const name = asset.path.split("/").pop().split(".")[0];
        if ([entry, "chunk-vendors", "chunk-common", "runtime"].includes(name)) return "fatal";
    }
    return "error";
}

// CSS 引用没有对应的 DOM error。只统计浏览器确实公开了状态码的条目。
export function observeCss(runtime, receive) {
    if (!runtime.PerformanceObserver) return () => {};
    const observer = new runtime.PerformanceObserver((list) => {
        for (const timing of list.getEntries()) {
            try {
                if (timing.initiatorType !== "css" || !(timing.responseStatus >= 200 && timing.responseStatus < 600))
                    continue;
                const { hostname: host, pathname: path, protocol, port } = new URL(timing.name);
                if (protocol !== "https:" || port || !/^(cdn|img|icon|www)\.jx3box\.com$/.test(host)) continue;
                if (
                    path.length > 512 ||
                    !/^\/(?:[A-Za-z0-9_@.-]+\/){0,18}[A-Za-z0-9_@.-]+\.(?:png|jpe?g|webp|gif|svg|ico|avif|woff2?|ttf|otf|eot)$/i.test(
                        path
                    ) ||
                    /token|password|cookie|secret|authorization|bearer|eyJ[\w-]+\./i.test(path)
                )
                    continue;
                const type = /\.(?:woff2?|ttf|otf|eot)$/i.test(path) ? "font" : "background";
                receive({
                    asset: {
                        host,
                        path,
                        type,
                        status: timing.responseStatus,
                        duration_ms: Math.min(86400000, Math.round(timing.duration)),
                    },
                    ok: timing.responseStatus < 400,
                });
            } catch {
                /* 不可识别的性能条目不进入批次 */
            }
        }
    });
    try {
        observer.observe({ type: "resource", buffered: true });
    } catch {
        observer.disconnect();
    }
    return () => observer.disconnect();
}
