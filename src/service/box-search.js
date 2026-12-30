import { $team } from "@jx3box/jx3box-common/js/api";
import { resolveImagePath } from "@jx3box/jx3box-common/js/utils";
import jx3box from "@jx3box/jx3box-common/data/jx3box.json";
import { loadBoxMenu } from "@jx3box/jx3box-ui/src/header/box-menu";
import menu from "@jx3box/jx3box-ui/assets/data/box.json";
import { getNamespace, searchUsers } from "./search";

export const boxTypes = { namespace: "铭牌", author: "作者", team: "团队", app: "应用", race: "赛事" };

function root(client) {
    return client === "origin" ? jx3box.__OriginRoot : jx3box.__Root;
}

function pageOf(list) {
    return { list, total: list.length, per: list.length || 1 };
}

async function namespace({ keyword }) {
    const { data } = await getNamespace(keyword);
    const item = data.data;
    if (item?.key?.toLowerCase() !== keyword.toLowerCase()) return pageOf([]);
    return pageOf([
        {
            title: "剑网3.com/" + item.key,
            desc: item.desc,
            url: "https://剑网3.com/" + encodeURIComponent(item.key),
        },
    ]);
}

async function applications({ keyword, client }) {
    const source = await loadBoxMenu(menu);
    const key = keyword.toLowerCase().replace(/\s/g, "");
    const matches = [];
    for (const item of source) {
        const clients = Array.isArray(item.client) ? item.client : String(item.client || "all").split(",");
        if (item.status === false || item.pro_only || (!clients.includes("all") && !clients.includes(client))) continue;
        const title = item.label || item.name;
        const names = [title, item.abbr, item.uuid].filter(Boolean).map((s) => s.toLowerCase().replace(/\s/g, ""));
        if (!item.href || !title || !names.some((name) => name.includes(key))) continue;
        const url = new URL(item.href, root(client));
        if (!["https:", "http:"].includes(url.protocol)) continue;
        matches.push({
            title,
            url: url.href,
            desc: item.name && item.name !== title ? item.name : "",
            image: jx3box.__cdn + "logo/logo-dark/" + item.img,
            exact: names.includes(key),
        });
    }
    return pageOf(matches.sort((a, b) => Number(b.exact) - Number(a.exact)));
}

async function teams({ keyword, client }, page) {
    const { data } = await $team({ mute: true }).get("/api/team/public", {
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
            url: root(client) + "team/org/" + team.ID,
        })),
    };
}

async function races({ keyword, client }) {
    const { data } = await $team({ mute: true }).get("/api/team/rank/events", {
        params: { pageIndex: 1, pageSize: 100 },
    });
    const results = data.data.list.filter(
        (race) =>
            race.visible &&
            race.slug &&
            race.client === client &&
            ("秘境百强 " + race.name + " " + race.slug).toLowerCase().includes(keyword.toLowerCase())
    );
    return pageOf(
        results.map((race) => ({
            title: race.name,
            desc: "秘境百强 · " + (race.status === 1 ? "进行中" : "历届赛事"),
            url: root(client) + "rank/#/" + race.slug + "/rank",
        }))
    );
}

const queries = { namespace, author: searchUsers, team: teams, app: applications, race: races };

export async function searchBox({ scope, keyword, client }, page) {
    const args = { keyword, client };
    if (scope) {
        const result = await queries[scope](args, page);
        return { ...result, list: result.list.map((item) => ({ ...item, kind: scope })) };
    }
    const kinds = Object.keys(queries);
    const results = await Promise.allSettled(kinds.map((kind) => queries[kind](args, 1)));
    if (results.every((res) => res.status === "rejected")) throw new Error("魔盒搜索暂时不可用");
    const list = [];
    const failed = [];
    results.forEach((res, index) => {
        const kind = kinds[index];
        if (res.status === "rejected") {
            failed.push(kind);
            return;
        }
        const { list: hits, total } = res.value;
        list.push(...hits.slice(0, 3).map((item) => ({ ...item, kind, total })));
    });
    return { ...pageOf(list), failed };
}
