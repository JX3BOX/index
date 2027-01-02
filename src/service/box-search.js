import { $cms, $team } from "@jx3box/jx3box-common/js/api";
import { resolveImagePath } from "@jx3box/jx3box-common/js/utils";
import jx3box from "@jx3box/jx3box-common/data/jx3box.json";
import { loadBoxMenu } from "@jx3box/jx3box-ui/src/header/box-menu";
import menu from "@jx3box/jx3box-ui/assets/data/box.json";
import { getClientRoot } from "@/utils/game-client";
import { searchEvents } from "./event-search";
import { searchUsers } from "./search";

export const boxTypes = { author: "作者", team: "团队", namespace: "铭牌", app: "应用", event: "活动" };

function pageOf(list) {
    return { list, total: list.length, per: list.length || 1 };
}

// 公开列表按 key 模糊匹配、按更新时间排序。同名记录共用短链接，排序去重后再分页。
async function namespaces({ keyword, signal }, page) {
    const key = keyword.trim();
    if (!key) return pageOf([]);
    const term = key.toLowerCase();
    const records = new Map();
    const cms = $cms({ mute: true });
    let pages = 1;
    for (let current = 1; current <= pages; current++) {
        const { data } = await cms.get("/api/cms/namespace", {
            signal,
            params: { key, sort: "updated", page: current, per: 100 },
        });
        const { list } = data.data;
        if (!list.length) break;
        pages = data.data.pages ?? 1;
        for (const item of list) {
            const name = item.key.toLowerCase();
            if (!name.includes(term) || records.has(name)) continue;
            records.set(name, {
                key: item.key,
                desc: item.desc || "",
                url: "https://剑网3.com/" + encodeURIComponent(item.key),
                exact: name === term,
            });
        }
    }
    const items = [...records.values()].sort((a, b) => Number(b.exact) - Number(a.exact));
    const per = 10;
    return { list: items.slice((page - 1) * per, page * per), total: items.length, per };
}

function appName(value) {
    return String(value || "").replace(/\s/g, "").toLowerCase();
}

async function applications({ keyword, client }, page) {
    // 与公共头共享线上矩阵、会话缓存及请求失败时的内置菜单。
    const source = await loadBoxMenu(menu);
    const key = appName(keyword);
    const matches = new Map();
    for (const item of source) {
        if (!item?.href || (item.status != null && !item.status) || item.pro_only) continue;
        const clients = String(item.client || "").toLowerCase().split(",").map((c) => c.trim()).filter(Boolean);
        if (clients.length && !clients.includes("all") && !clients.includes(client)) continue;

        const title = item.label || item.name || item.abbr;
        if (!title) continue;
        const names = [title, item.abbr, item.name, item.uuid].filter(Boolean);
        const hit = names.find((name) => appName(name).includes(key));
        if (!hit) continue;
        let url;
        try {
            url = new URL(item.href, getClientRoot(client));
        } catch {
            continue;
        }
        if (!["https:", "http:"].includes(url.protocol)) continue;

        // 同名的 PVE / PVP 技改入口共用图标和 key，按目标地址去重。
        const target = url.origin + url.pathname.replace(/\/$/, "") + url.search + url.hash;
        const exact = names.some((name) => appName(name) === key);
        if (matches.has(target) && (!exact || matches.get(target).exact)) continue;
        const abbr = item.abbr?.replace(/\s/g, "");
        const alias = hit !== title ? hit.replace(/\s/g, "") : abbr;
        const icon = item.img?.replace(/\.png$/i, ".svg");
        matches.set(target, {
            title,
            url: url.href,
            desc: alias && !appName(title).includes(appName(alias)) ? alias : "",
            image: icon ? jx3box.__cdn + "logo/logo-light/" + icon : "",
            exact,
        });
    }
    const items = [...matches.values()].sort((a, b) => Number(b.exact) - Number(a.exact));
    const per = 10;
    return { list: items.slice((page - 1) * per, page * per), total: items.length, per };
}

async function teams({ keyword, client, signal }, page) {
    const { data } = await $team({ mute: true }).get("/api/team/public", {
        signal,
        params: { name: keyword, client, pageIndex: page, pageSize: 10 },
    });
    const { list, page: pager } = data.data;
    // 团队接口零命中时返回 null。
    if (pager.total === 0 && list === null) return pageOf([]);
    return {
        total: pager.total,
        per: pager.pageSize,
        list: list.map((team) => ({
            title: team.name,
            image: team.logo ? resolveImagePath(team.logo) : "",
            desc: [team.server, team.status === 1 && "已认证", Number(team.recruit) === 1 && "招募中"]
                .filter(Boolean)
                .join(" · "),
            url: getClientRoot(client) + "team/org/" + team.ID,
        })),
    };
}

const queries = {
    author: searchUsers,
    team: teams,
    namespace: namespaces,
    app: applications,
    event: (args, page) => searchEvents(args, page),
};

export async function searchBox({ scope, ...args }, page) {
    const result = await queries[scope](args, page);
    return { ...result, list: result.list.map((item) => ({ ...item, kind: scope })) };
}
