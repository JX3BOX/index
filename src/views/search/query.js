// 独立的多页面入口，保留从站内带入的 client 和其他查询参数。
export const wikiKinds = [
    { value: "achievement", label: "成就", wiki: true },
    { value: "item", label: "物品", wiki: true },
    { value: "quest", label: "任务", wiki: true },
];

export const databaseKinds = [
    { value: "buff", label: "Buff", idField: "BuffID", database: true },
    { value: "skill", label: "技能", idField: "SkillID", database: true },
    { value: "npc", label: "NPC", idField: "ID", database: true },
    { value: "doodad", label: "交互物件", idField: "ID", database: true },
];

const entities = [
    { value: "exterior", label: "外观", idField: "key" },
    { value: "adventure", label: "奇遇", idField: "dwID", per: 8 },
    { value: "pet", label: "宠物", idField: "Index" },
    { value: "horse", label: "坐骑", idField: "ItemID" },
    { value: "furniture", label: "家具", idField: "dwID" },
    { value: "partner", label: "侠客", idField: "dwID" },
    { value: "reputation", label: "声望", idField: "dwForceID" },
    { value: "questsection", label: "剧情", idField: "nSectionID", stdOnly: true },
    { value: "book", label: "书籍", idField: "idKey" },
    { value: "keju", label: "科举", idField: "questionKey" },
    ...wikiKinds,
    ...databaseKinds,
    { value: "map", label: "地图", idField: "ID" },
    { value: "emotion", label: "表情", idField: "group_id" },
];

export function gameEntities(client) {
    return entities.filter((kind) => !kind.stdOnly || client === "std");
}

function availableScope(type, scope, client) {
    if (type === "post" && ["macro", "bps", "pvp", "fb", "tool", "notice"].includes(scope)) return "article";
    if (type === "box" && scope === "race") return "event";
    if (type === "game" && scope === "equip") return "item";
    if (type === "game" && gameEntities(client).some((kind) => kind.value === scope)) return scope;
    return scopes[type]?.includes(scope) ? scope : "";
}

const scopes = {
    all: [],
    post: ["article", "wiki", "forum", "appearance", "exam", "fun", "collection", "pz", "dbm", "battle", "legacy"],
    box: ["author", "team", "namespace", "app", "event"],
    game: [],
    classic: [],
    wiki: [],
    google: [],
};

// 页面跟随公共头。单独解析历史记录时保留记录的客户端。
function searchClient(requested, siteClient) {
    const client = siteClient || requested;
    return client === "origin" ? "origin" : "std";
}

export function readSearch(search, siteClient) {
    const params = new URLSearchParams(search);
    const raw = params.get("type");
    const author = raw === "author" || raw === "user";
    const type = author ? "box" : raw === "works" ? "post" : Object.keys(scopes).includes(raw) ? raw : "all";
    const scope = author ? "author" : params.get("scope");
    const client = searchClient(params.get("client"), siteClient);
    return {
        q: (params.get("q") || "").trim(),
        type,
        scope: availableScope(type, scope, client),
        client,
    };
}

export function searchUrl(href, { q, type, scope, client: requested, mock }, siteClient) {
    const url = new URL(href);
    const params = url.searchParams;
    const client = searchClient(requested, siteClient);
    if (mock === false) params.delete("mock");
    if (q) params.set("q", q);
    else params.delete("q");
    if (type !== "all") params.set("type", type);
    else params.delete("type");
    if (scope && (type === "game" || type === "box")) scope = availableScope(type, scope, client);
    if (scope) params.set("scope", scope);
    else params.delete("scope");
    params.delete("game_client");
    if (type === "game" || params.has("client") || client === "origin") params.set("client", client);
    return url.href;
}
