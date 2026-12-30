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

export function getNamespace(key) {
    return $cms({ mute: true }).get("/api/cms/namespace/key", { params: { key } });
}

export async function searchUsers({ keyword }, page) {
    const cms = $cms({ mute: true });
    try {
        const { data } = await cms.get("/api/cms/search/user", { params: { q: keyword, page } });
        return data.data;
    } catch (error) {
        // 新接口尚未部署的站点保留昵称和 UID 查询，不把网络异常当作无结果。
        if (error.response?.status !== 404) throw error;
        const { data } = await cms.get("/api/cms/user/list", { params: { name: keyword, page } });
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

export async function getClassic(params, page) {
    const { data } = await geSearch({ ...params, pageIndex: page });
    const { hits, distribution, page: pager } = data.data;
    return { list: hits || [], total: pager.total, per: pager.pageSize, distribution: distribution || {} };
}

// 统一作品索引上线前，复用 GS 已收录的作品类型。商城等非 UGC 只在旧版出现。
export function getWorks({ scope, ...params }, page) {
    const sources = workSources[scope] || Object.values(workSources).join(",");
    return getClassic({ ...params, filter_name: sources }, page);
}

export async function getGameResults({ keyword, client, kind, per }, page) {
    const achievement = kind === "achievement";
    const path = achievement ? "/api/node/achievement/search" : "/api/node/item/search";
    const params = { keyword, client, page, per };
    if (!achievement) {
        params.is_equip = kind === "equip" ? 1 : 0;
        params.fields = "id,Name,IconID,TypeLabel,Level,GetType,Desc";
    }
    const { data } = await $node({ mute: true }).get(path, { params });
    const list = achievement ? data.data?.achievements : data.data?.data;
    if (!Array.isArray(list)) throw new Error("游戏数据查询失败");
    // service-node 的普通分页最多开放前一万条。
    return { list, total: data.data.total, pageLimit: 10000, per: data.data.per_page };
}
