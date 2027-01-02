import { $cms, $next, $node } from "@jx3box/jx3box-common/js/api";

export async function reportSearchDemand(q) {
    await $cms({ mute: true }).post("/api/cms/search/demand", { q }, { timeout: 4000 });
}

export async function getSearchAnswer(q, client, signal) {
    try {
        const { data } = await $cms({ mute: true }).post("/api/cms/search/ai", { q, client }, { signal, timeout: 22000 });
        return data?.data;
    } catch (error) {
        // CMS 鉴权失败时公共请求库直接拒绝业务响应，避免继续展示登录用户的综合检索。
        if ([-1, -3].includes(error?.data?.code) || error?.response?.status === 401) return { loginRequired: true };
        throw error;
    }
}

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

export function geSearch(params, signal) {
    return getGsRequest().get("/api/search", { params, signal });
}

async function searchContent({ signal, ...params }, page) {
    const { data } = await geSearch({ ...params, pageIndex: page }, signal);
    const { hits, distribution, page: pager } = data.data;
    return { list: hits || [], total: pager.total, per: pager.pageSize, distribution: distribution || {} };
}

export function getClassic({ client, ...params }, page) {
    // GS 同字段逗号分隔取并集。无界单标内容归正式服，全端内容在两个客户端均可见。
    const filter_client = client === "origin" ? "origin,all" : "std,wujie,all";
    return searchContent({ ...params, filter_client }, page);
}

const publicLists = {
    pz: { endpoint: "/api/cms/app/pz", path: "pz/view/", label: "配装", category: "配装方案", key: "search" },
    dbm: { endpoint: "/api/cms/dbm/pkg", path: "dbm/pkg/", label: "插件", category: "插件数据", key: "_search" },
    battle: { endpoint: "/api/cms/battle/public-list", path: "combat/", label: "战斗", category: "战斗数据", key: "title" },
};

async function publicWorks({ scope, client, q, signal }, page) {
    const { endpoint, path, label, category, key } = publicLists[scope];
    const battle = scope === "battle";
    const pagination = battle ? { pageIndex: page, pageSize: 10 } : { page, per: 10 };
    // 本地 CMS 的配装索引为空，开发时直接使用配装器的公开列表。
    const options = { mute: true };
    if (scope === "pz" && process.env.NODE_ENV === "development" && process.env.VUE_APP_PZ_LOCAL !== "1") {
        options.proxy = false;
        options.domain = "https://cms.jx3box.com";
    }
    const { data } = await $cms(options).get(endpoint, { params: { client, [key]: q, ...pagination }, signal });
    const result = data.data;
    return {
        page,
        per: battle ? result.page.pageSize : result.per,
        total: battle ? result.page.total : result.total ?? (page - 1) * result.per + result.list.length,
        simplePaging: scope === "pz",
        hasMore: scope === "pz" && page * result.per < 100 && (result.has_more ?? page * result.per < result.total),
        distribution: {},
        list: (result.list || []).map((row) => ({
            name: scope,
            mix_id: scope + ":" + row.id,
            convert_image: battle ? row.banner || row.cover : row.pkg_extend?.banner,
            label,
            category,
            title: row.title || row.name || category,
            content: row.desc?.slice(0, 220),
            author: battle ? row.author?.name : row.pz_author_info?.display_name || row.pkg_user?.display_name || row.author,
            updated_at: row.updated_at,
            client: row.client,
            link: path + row.id,
        })),
    };
}

export async function getWorks(params, page) {
    // 独立列表不支持 UID / 时间筛选，带筛选条件的查询交给作品索引。
    if (Object.hasOwn(publicLists, params.scope) && !params.filter_author && !params.filter_start_time) {
        return publicWorks(params, page);
    }
    const { signal, ...filters } = params;
    const { data } = await $cms({ mute: true }).get("/api/cms/search/works", { params: { ...filters, page }, signal });
    return data.data;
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
    if (!Array.isArray(list)) throw Object.assign(new Error("游戏数据查询失败"), { isBusinessError: !!data.code });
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
