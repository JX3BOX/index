import { $cms, $next, $node } from "@jx3box/jx3box-common/js/api";

const workSources = {
    article: "wp_post",
    topic: "community_discussion_topic",
    reply: "community_discussion_topic_reply",
    macro: "wp_post_meta",
    wiki: "wiki",
    collection: "post_collection",
    pvx: "pvxface,pvxbody,pvxjoke,pvxemotions",
    exam: "question_lib,question_paper",
};

export function getNamespace(key, signal) {
    return $cms({ mute: true }).get("/api/cms/namespace/key", { params: { key }, signal });
}

export async function searchUsers({ keyword, signal }, page) {
    const cms = $cms({ mute: true });
    try {
        const { data } = await cms.get("/api/cms/search/user", { signal, params: { q: keyword, page } });
        return data.data;
    } catch (error) {
        // 新接口尚未部署的站点保留昵称和 UID 查询，不把网络异常当作无结果。
        if (error.response?.status !== 404) throw error;
        const { data } = await cms.get("/api/cms/user/list", { signal, params: { name: keyword, page } });
        return data.data;
    }
}

export function getWiki(keyword, page) {
    return $cms().get("/api/cms/wiki/post", { params: { _search: keyword, page } });
}

// Cj、Item 旧组件使用 helper v2，保留原有响应结构。
function getLegacyResource(path, keyword, page) {
    return $cms().get(path, {
        headers: { Accept: "application/prs.helper.v2+json" },
        params: { keyword, page },
    });
}

export function getCj(keyword, page) {
    return getLegacyResource("api/achievement/search", keyword, page);
}

export function getItem(keyword, page) {
    return getLegacyResource("api/item/search", keyword, page);
}

let gsRequest;

function getGsRequest() {
    if (!gsRequest) gsRequest = $next({ domain: "https://gs.jx3box.com", serviceKey: "gs", mute: true });
    return gsRequest;
}

export function geSearch(params) {
    return getGsRequest().get("/api/search", { params });
}

async function searchContent(params, page) {
    const { data } = await geSearch({ ...params, pageIndex: page });
    const { hits, distribution, page: pager } = data.data;
    return { list: hits || [], total: pager.total, per: pager.pageSize, distribution: distribution || {} };
}

export function getClassic({ client, ...params }, page) {
    // GS 同字段逗号分隔取并集。无界单标内容归正式服，全端内容在两个客户端均可见。
    const filter_client = client === "origin" ? "origin,all" : "std,wujie,all";
    return searchContent({ ...params, filter_client }, page);
}

// 统一作品索引上线前，复用 GS 已收录的作品类型。商城等非 UGC 只在旧版出现。
export function getWorks({ scope, ...params }, page) {
    const sources = workSources[scope] || Object.values(workSources).join(",");
    return searchContent({ ...params, filter_name: sources }, page);
}

export async function getGameResults({ keyword, client, kind, per, preview, cursor, signal }, page) {
    // 奇遇大全不传 type 时合并绝世、普通和宠物奇遇，分页字段在响应顶层。
    if (kind === "adventure") {
        const { data } = await $node({ mute: true }).get("/serendipities", {
            signal,
            params: { name: keyword, client, page, per },
        });
        return data;
    }
    if (kind === "quest") {
        const { data } = await $node({ mute: true }).post("/quests", { filter: null }, {
            signal,
            params: { keyword, client, page, per },
        });
        const list = data.list?.byKeyword ?? (data.total === 0 ? [] : null);
        return { list, total: data.total, per: data.per };
    }
    const achievement = kind === "achievement";
    const path = achievement ? "/api/node/achievement/search" : "/api/node/item/search";
    const params = { keyword, client, page, per };
    if (!achievement) {
        if (cursor) params.last_id_key = cursor;
        params.fields = "id,idKey,Name,IconID,TypeLabel,IsEquip,Level,GetType,Desc";
    }
    const { data } = await $node({ mute: true }).get(path, { params, signal });
    const list = achievement ? data.data?.achievements : data.data?.data;
    if (!Array.isArray(list)) throw new Error("游戏数据查询失败");
    if (kind === "item" && !preview) {
        // 物品百科游标翻页时，total 是该游标后的剩余条数（包含当前页）。
        const remaining = data.data.total;
        const size = data.data.per_page;
        const nextCursor = remaining > list.length ? list[list.length - 1]?.idKey : null;
        return { list, total: remaining + (page - 1) * size, per: size, nextCursor };
    }
    // service-node 的普通分页最多开放前一万条。
    return { list, total: data.data.total, pageLimit: 10000, per: data.data.per_page };
}
