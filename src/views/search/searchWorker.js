// Worker 入口必须同源。线上由同源 Blob 引导加载 webpack 生成的 CDN 脚本。
export function createSearchWorker(url) {
    if (url.origin === location.origin) return new Worker(url);
    const script = new Blob([`importScripts(${JSON.stringify(url.href)})`], { type: "text/javascript" });
    const entry = URL.createObjectURL(script);
    try {
        return new Worker(entry);
    } finally {
        URL.revokeObjectURL(entry);
    }
}
