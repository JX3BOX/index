import adventures from "@jx3box/jx3box-data/data/serendipity/serendipity.json" with { type: "json" };
import stdSkills from "@jx3box/jx3box-data/data/xf/std/skill_name_id_level.json" with { type: "json" };
import originSkills from "@jx3box/jx3box-data/data/xf/origin/skill_name_id_level.json" with { type: "json" };
import martial from "@jx3box/jx3box-data/data/xf/xf.json" with { type: "json" };
import { aliases, appNames, entities, routes, synonyms } from "./dictionary.mjs";

const longest = (a, b) => b.word.length - a.word.length;
const labels = Object.keys(routes)
    .filter((type) => type !== "综合")
    .flatMap((type) => [type, ...(synonyms[type] || [])].map((word) => ({ word, type })))
    .sort(longest);
const catalogs = new Map();
let additional = {};
let pending;

export function setGameNames(data) {
    additional = data || {};
    catalogs.clear();
}

// 本地构建的可选词表，只含公开名称。缺失或超时时保留项目数据包和手写词典。
export function preloadGameNames() {
    pending ||= fetch((process.env.BASE_URL || "/") + "search-game-names.json", { signal: AbortSignal.timeout(800) })
        .then((response) => (response.ok ? response.json() : null))
        .then(setGameNames)
        .catch(() => {});
    return pending;
}

function catalog(client) {
    if (catalogs.has(client)) return catalogs.get(client);
    const origin = client === "origin";
    const names = new Map();
    // 同一个词落在多类游戏表时不能单凭名字推断类别，如同时有声望和地图的阵营。
    for (const [type, words] of Object.entries(additional[client] || {})) {
        if (routes[type]?.type !== "game" || !Array.isArray(words)) continue;
        for (const word of words) {
            if (typeof word !== "string" || word.length < 3) continue;
            const previous = names.get(word);
            names.set(word, previous ? [type].concat(previous) : type);
        }
    }
    const add = (type, words) => words.filter((word) => word.length >= 2).forEach((word) => names.set(word, type));
    add("技能", Object.keys(origin ? originSkills : stdSkills));
    const edition = origin ? "classic_yq" : "zhcn_hd";
    add(
        "奇遇",
        adventures
            .filter((x) => x.editions.includes(edition) && x.type !== "物品奇遇" && x.type !== "小宠奇遇")
            .map((x) => x.name)
    );
    add("心法", [...Object.keys(martial), ...Object.keys(aliases)]);
    for (const [type, words] of Object.entries(entities)) add(type, words);
    add("应用", Object.keys(appNames));
    const index = new Map();
    for (const [word, type] of names) {
        if (!type) continue;
        const first = word[0].toLowerCase();
        if (!index.has(first)) index.set(first, []);
        index.get(first).push({ word, type });
    }
    catalogs.set(client, index);
    return index;
}

// 只扫描输入中出现的首字，长词优先，避免“侠客岛”中的“侠客”覆盖完整成就名。
export function lookup(input, client = "std") {
    const text = input.toLowerCase();
    const match = (terms) =>
        terms
            .filter(({ word }) => text.includes(word.toLowerCase()))
            .filter(({ word }, i, items) => !items.slice(0, i).some((item) => item.word.includes(word)));
    const index = catalog(client);
    const hints = match(labels);
    const names = match([...new Set(text)].flatMap((first) => index.get(first) || []).sort(longest)).flatMap(
        ({ word, type }) => {
            if (!Array.isArray(type)) return [{ word, type }];
            const options = type.filter((label) =>
                hints.some((hint) => hint.type === label && !word.includes(hint.word))
            );
            return options.length === 1 ? [{ word, type: options[0] }] : [];
        }
    );
    const cues = hints.filter(({ word }) => !names.some((name) => name.word.includes(word) && name.word !== word));
    return { names, cues };
}

// 同名技能可能有几十条测试版、移动端或秘境变体。优先查当前客户端的心法技能 ID。
export function skillId(name, client) {
    const table = client === "origin" ? originSkills : stdSkills;
    return Object.hasOwn(table, name) ? table[name].id : null;
}
