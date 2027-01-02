import { captureException } from "@/utils/observability";
import { getClassic, getWorks, getGameResults } from "@/service/search";
import { searchBox, boxTypes } from "@/service/box-search";
import { searchDatabase } from "@/service/database-search";
import { searchPvx } from "@/service/pvx-search";
import { getClientRoot } from "@/utils/game-client";
import { getPostLink } from "@/utils/common";
import { authorLink } from "@jx3box/jx3box-common/js/utils";
import { gameEntities } from "./query";
import { databaseLink, plainText, pvxDescription, pvxRecord } from "./gameRecords";
import { aliases, appNames, routes } from "./intent/dictionary.mjs";
import { skillId } from "./intent/lexicon.mjs";
import { bestCards } from "./localPlan";

const clean = (value) =>
    String(value || "")
        .replace(/<[^>]+>|\\n|\s+/g, " ")
        .trim()
        .slice(0, 240);
const byName = (name, row) =>
    /^\d+$/.test(name) ? Number(name) === Number(row.id) : row.title.toLowerCase() === name.toLowerCase();

function content(row, client, classic) {
    return {
        title: clean(row.title),
        kind: classic ? "旧版" : row.label || "作品",
        author: clean(row.author),
        detail: clean(row.content || row.subtitle),
        url: row.link && getClientRoot(row.client, client) + row.link.replace(/^\/+/, ""),
    };
}

async function box(scope, args) {
    const { client, keyword } = args;
    const term = scope === "app" && Object.hasOwn(appNames, keyword) ? appNames[keyword] : keyword;
    const { list } = await searchBox({ ...args, keyword: term, scope }, 1);
    return list.map((row) =>
        scope === "author"
            ? {
                  title: row.display_name || "",
                  kind: "作者",
                  id: row.ID,
                  url: new URL(authorLink(row.ID), getClientRoot(client)).href,
                  detail: clean(row.user_bio),
              }
            : { title: row.title || row.key, kind: boxTypes[scope], url: row.url, detail: clean(row.desc) }
    );
}

async function game(kind, args, focus) {
    const { client, keyword } = args;
    const entity = gameEntities(client).find((item) => item.value === kind);
    if (!entity || (kind === "keju" && keyword.length < 2)) return [];
    const request = entity.database ? searchDatabase : entity.wiki || kind === "adventure" ? getGameResults : searchPvx;
    const params = { ...args, kind, per: entity.per || 10, preview: true };
    const id = kind === "skill" && skillId(keyword, client);
    let result = await request(id ? { ...params, keyword: String(id) } : params, 1);
    if (id && !result.list.some((row) => row.Name === keyword || row.SkillName === keyword)) {
        result = await request(params, 1);
    }
    return result.list.slice(0, 20).map((row) => {
        let title, url, detail;
        if (entity.database) {
            title = row.Name || row.SkillName || row.BuffName;
            url = databaseLink(entity, row, client);
            detail = row.parse?.desc || plainText(row.Desc) || [row.Title, row.MapName].filter(Boolean).join(" · ");
        } else if (entity.wiki || kind === "adventure") {
            title = row.szName || row.Name || row.name;
            url = getPostLink(kind, kind === "adventure" ? row.dwID : row.id || row.ID, client);
            detail =
                kind === "adventure"
                    ? focus === "奖励"
                        ? row.szReward
                        : row.szFront
                    : row.ShortDesc ||
                      row.target?.replace(/<F\d+\s*([^>]*)>/g, "$1") ||
                      row.GetType ||
                      plainText(row.Desc) ||
                      row.map;
        } else {
            const record = pvxRecord(kind, row, client);
            title = record.title;
            url = getClientRoot(client) + record.path;
            detail = pvxDescription(kind, row, record, keyword) || record.tag;
        }
        return { title, kind: entity.label, url, detail: clean(detail) };
    });
}

// 与作品筛选保持一致，滚动区间以秒计算，自然年按北京时间取边界。
export function timeWindow({ days, year }, now = Date.now()) {
    if (days) return { start: Math.floor(now / 1000) - days * 86400 };
    if (!year) return {};
    const current = new Date(now + 8 * 3600000).getUTCFullYear();
    const value = year === "last" ? current - 1 : year === "this" ? current : year;
    const start = (n) => Date.UTC(n, 0, 1, -8) / 1000;
    return { start: start(value), end: start(value + 1) };
}

async function works(query, args, plan, authorId) {
    const classic = query.type === "classic";
    const params = { q: args.keyword, client: args.client, signal: args.signal };
    if (!classic) params.scope = query.scope;
    if (authorId) params.filter_author = String(authorId);
    if (query.category) params.filter_category = query.category;
    const { start, end } = timeWindow(plan);
    if (start) params.filter_start_time = start;
    // 作品 API 目前只有起始时间。跨年筛选时再查后续页，避免把今年的作品算到去年。
    const cards = [];
    let total;
    let partial = false;
    for (let page = 1; page <= 5; page++) {
        args.signal.throwIfAborted();
        const result = await (classic ? getClassic : getWorks)(params, page);
        if (!end) total = result.total;
        for (const row of result.list) {
            if (end && !(Date.parse(row.updated_at) < end * 1000)) continue;
            cards.push(content(row, args.client, classic));
        }
        if (!end || cards.length >= 5 || !result.list.length || page * result.per >= result.total) break;
        partial = page === 5;
    }
    return { cards, partial, total };
}

const defaults = [
    routes.作品,
    routes.作者,
    routes.应用,
    routes.团队,
    routes.奇遇,
    routes.成就,
    routes.物品,
    routes.任务,
];

export async function retrieve(plan, signal) {
    const { keyword, client, author, queries, focus } = plan;
    const args = { keyword, client, signal };
    const all = queries[0].type === "all";
    signal.throwIfAborted();
    if (queries[0].type === "game" && !gameEntities(client).some((item) => item.value === queries[0].scope)) {
        return { cards: [], missing: "client" };
    }
    let authorId;
    if (author) {
        // 无法唯一解析作者时不放宽成全站查询，也不拿昵称传给 UID 筛选。
        const matches = (await box("author", { ...args, keyword: author })).filter((row) => byName(author, row));
        if (matches.length !== 1 || !matches[0].id)
            return { cards: [], missing: matches.length ? "ambiguous" : "author" };
        authorId = matches[0].id;
        // 接口必填 q，匹配标题或作者。只问某人的全部宏时，不要求标题里还出现“宏”。
        if (keyword === author || (plan.type === "宏" && keyword === "宏")) {
            args.keyword = matches[0].title || author;
        }
    }
    let total;
    let partial = false;
    async function execute(query) {
        signal.throwIfAborted();
        if (query.type === "game") return game(query.scope, args, focus);
        if (query.type === "box") {
            const list = await box(query.scope, args);
            return all && query.scope === "author" ? list.filter((row) => byName(keyword, row)) : list;
        }
        const result = await works(query, args, plan, authorId);
        if (!all && queries.length === 1) total = result.total;
        if (result.partial) partial = true;
        return result.cards;
    }
    const requests = all ? (plan.days || plan.year ? [routes.作品] : defaults) : queries;
    const results = await Promise.allSettled(requests.map(execute));
    signal.throwIfAborted();
    const rows = results.flatMap((result) => result.value || []);
    for (const result of results) {
        if (result.status === "rejected") captureException(result.reason, { action: "search" });
    }
    let failed = results.some((result) => result.status === "rejected");
    if (all && rows.length < 3 && !plan.days && !plan.year) {
        try {
            rows.push(...(await execute(routes.旧版)));
        } catch (error) {
            if (!signal.aborted) captureException(error, { action: "search" });
            failed = true;
        }
    }
    if (!rows.length && !failed && keyword !== author && Object.hasOwn(aliases, keyword) && !plan.expanded) {
        return retrieve({ ...plan, keyword: aliases[keyword], expanded: true }, signal);
    }
    return {
        cards: bestCards(rows, keyword),
        total,
        failed,
        partial,
        keyword,
        missing: author && !rows.length && !failed ? "works" : "",
    };
}
