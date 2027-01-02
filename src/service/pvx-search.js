import axios from "axios";
import jx3box from "@jx3box/jx3box-common/data/jx3box.json";
import { $next, $node } from "@jx3box/jx3box-common/js/api";

async function get(path, params, signal) {
    const { data } = await $node({ mute: true }).get(path, { params, signal });
    if (data.code) throw Object.assign(new Error(data.msg || "栏目查询失败"), { isBusinessError: true });
    return data;
}

// 在浏览器筛选目录。声望按版本缓存，设计工具两端共享，失败后允许重试。
const catalogs = new Map();
function catalog(key, load) {
    if (!catalogs.has(key)) {
        catalogs.set(
            key,
            load().catch((error) => {
                catalogs.delete(key);
                throw error;
            })
        );
    }
    return catalogs.get(key);
}

async function maps() {
    const { data } = await get("/map", {
        "no-page": 1,
        "field-no-null-only": "Tip",
        fields: "Tip,ID,MapName,MapType",
    });
    return data.list.slice().reverse();
}

async function emotions() {
    const { data } = await axios.get(jx3box.__dataPath + "emotion/output/catalog.json");
    return data.map(({ group_id, group_name, items }) => ({
        group_id, group_name,
        items: (items || []).filter(({ filename }) => filename && !filename.startsWith("http")),
    })).filter((group) => group.items.length);
}

function matchingEmotions(groups, key) {
    const matches = (text) => text?.toLowerCase().includes(key);
    return groups.flatMap(({ group_id, group_name, items }) => {
        const matched = items.filter((item) => matches(item.key));
        if (!matched.length && !matches(group_name)) return [];
        return [{ group_id, group_name, count: items.length, previews: matched.length ? matched : items }];
    });
}

async function reputations(client) {
    const { dlc } = await get("/reputation/menus", { client });
    const sections = await Promise.all(
        dlc
            .slice()
            .reverse()
            .map(async ({ nDlcID, total }) => {
                const { list } = await get("/reputations", { client, dlc: nDlcID, page: 1, per: Math.max(50, total) });
                return list.filter((item) => !item.bHide && item.nDlcID === nDlcID);
            })
    );
    return sections.flat();
}

async function chapters() {
    const { data } = await get("/v2/questsection/menu", { client: "std" });
    return data.flatMap((season) => {
        const list = (season.Chapters || []).filter((chapter) => chapter.Sections?.length);
        const counts = new Map();
        for (const { szTitle } of list) counts.set(szTitle, (counts.get(szTitle) || 0) + 1);
        return list.map(({ szTitle, szTime, Sections }) => ({
            season: season.szTitle,
            chapter: szTitle,
            szTime,
            branch: counts.get(szTitle) > 1 ? Sections[0].szTitle : "",
            sections: Sections,
        }));
    });
}

function matchingSections(list, keyword) {
    const key = keyword.toLowerCase();
    const matches = (text) => text.toLowerCase().includes(key);
    return list.flatMap(({ sections, ...parent }) => {
        const hits = sections.filter((section) => matches(section.szTitle));
        // 小节命中时不额外生成章节行。只命中上级目录时，每章跳转到首节。
        if (!hits.length && (matches(parent.season) || matches(parent.chapter))) hits.push(sections[0]);
        return hits.map(({ nSectionID, szTitle }) => ({ ...parent, nSectionID, szTitle }));
    });
}

function localPage(items, page, per) {
    return { list: items.slice((page - 1) * per, page * per), total: items.length, per };
}

function examArray(value) {
    if (Array.isArray(value)) return value;
    try {
        const parsed = JSON.parse(value);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

// 科举大全两端共用题库。接口一次返回所有题目，只保留最近一次查询供翻页使用。
let lastExam;
async function examQuestions(key, signal) {
    if (key.length < 2) return [];
    if (lastExam?.key === key) return lastExam.items;
    const { data } = await $next({ mute: true }).get("/api/game/exam/search", { params: { key }, signal });
    if (data.code) throw Object.assign(new Error(data.msg || "科举查询失败"), { isBusinessError: true });
    const items = (data.data ?? []).map((item, index) => {
        const answers = examArray(item.answer);
        const options = examArray(item.options);
        // 搜索结果的 id 可能全部为 0，不能用作 Vue 列表键或详情链接。
        return {
            questionKey: key + ":" + index,
            title: item.title,
            answer: options.filter((option, i) => answers.includes(i)).join("、") || "-",
        };
    });
    if (!signal?.aborted) lastExam = { key, items };
    return items;
}

export async function searchPvx({ kind, keyword, client, per, cursor, signal, preview }, page) {
    const params = { client, page, per };
    // 已加载完整目录时，让聚合预览在所有命中里选前三条。共享目录请求不随单次搜索取消。
    const pageOf = (items) => preview ? { list: items, total: items.length, per } : localPage(items, page, per);
    const request = (path, query) => get(path, query, signal);
    switch (kind) {
        case "map": {
            const list = await catalog("map", maps);
            const key = keyword.trim();
            const numeric = /^\d+$/.test(key);
            const matches = list.filter((item) => numeric ? item.ID === Number(key) : item.MapName.includes(key));
            if (!numeric) matches.sort((a, b) => Number(b.MapName === key) - Number(a.MapName === key));
            return pageOf(matches);
        }
        case "emotion": {
            const groups = await catalog("emotion", emotions);
            return pageOf(matchingEmotions(groups, keyword.trim().toLowerCase()));
        }
        case "exterior": {
            // 外观大全为共享目录，使用游标续页，不支持任意跳页。
            const { data } = await request("/api/node/v2/exterior/list", { keyword, limit: per, cursor });
            return { list: data.list, per, total: data.total ?? data.list.length, nextCursor: data.nextCursor };
        }
        case "pet": {
            const data = await request("/pets", { ...params, Name: keyword });
            return { ...data, list: data.list.filter((item) => item.NameFrame || item.Level) };
        }
        case "horse":
            return request("/horses", { ...params, keyword });
        case "furniture":
            return request("/house/furniture", { ...params, name: keyword });
        case "partner": {
            const { data } = await request("/v2/partner/list", { client, keyword });
            return pageOf(data.filter((item) => item.szName));
        }
        case "reputation": {
            const list = await catalog("reputation:" + client, () => reputations(client));
            return pageOf(list.filter((item) => item.szName.includes(keyword)));
        }
        case "questsection": {
            if (client !== "std") return pageOf([]);
            const list = await catalog("questsection", chapters);
            return pageOf(matchingSections(list, keyword));
        }
        case "keju":
            return pageOf(await examQuestions(keyword, signal));
        case "book":
            return request("/books", { ...params, keyword });
        default:
            throw new Error("未知游戏栏目");
    }
}
