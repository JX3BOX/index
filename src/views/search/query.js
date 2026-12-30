// 独立的多页面入口，保留从站内带入的 client 和其他查询参数。
const scopes = {
    all: [],
    post: ["article", "topic", "reply", "macro", "wiki", "collection", "pvx", "exam"],
    box: ["namespace", "author", "team", "app", "race"],
    game: ["equip", "item", "achievement"],
    classic: [],
    wiki: [],
    google: [],
};

export function readSearch(search, defaultClient = "std") {
    const params = new URLSearchParams(search);
    const raw = params.get("type");
    const author = raw === "author" || raw === "user";
    const type = author ? "box" : raw === "works" ? "post" : Object.keys(scopes).includes(raw) ? raw : "all";
    const scope = author ? "author" : params.get("scope");
    return {
        q: (params.get("q") || "").trim(),
        type,
        scope: scopes[type].includes(scope) ? scope : "",
        client: (params.get("client") || defaultClient) === "origin" ? "origin" : "std",
    };
}

export function searchUrl(href, { q, type, scope, client, mock }) {
    const url = new URL(href);
    const params = url.searchParams;
    if (mock === false) params.delete("mock");
    if (q) params.set("q", q);
    else params.delete("q");
    if (type !== "all") params.set("type", type);
    else params.delete("type");
    if (scope) params.set("scope", scope);
    else params.delete("scope");
    if (type === "game" || params.has("client") || client === "origin") params.set("client", client);
    return url.href;
}
