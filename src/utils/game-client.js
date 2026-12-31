import JX3BOX from "@jx3box/jx3box-common/data/jx3box.json";

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "0.0.0.0", "[::1]", "::1"];

export function isClientPreview(runtime = window) {
    return process.env.NODE_ENV === "development" || LOCAL_HOSTS.includes(runtime.location.hostname);
}

// 只在创建 Vuex store 时解析一次。局域网开发预览和本机一样支持公共头切换客户端。
export function resolveGameClient(runtime = window) {
    if (runtime.location.hostname === "origin.jx3box.com") return "origin";
    if (isClientPreview(runtime) && new URLSearchParams(runtime.location.search).get("client") === "origin") return "origin";
    return "std";
}

// 无界属于正式服。全端内容在当前站点打开，指定客户端的内容保留自己的目标站点。
export function getClientRoot(client, siteClient) {
    const target = !client || client === "all" ? siteClient : client;
    return target === "origin" ? JX3BOX.__OriginRoot : JX3BOX.__Root;
}
