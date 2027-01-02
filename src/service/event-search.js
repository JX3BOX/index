import { captureException } from "@/utils/observability";
import { $cms } from "@jx3box/jx3box-common/js/api";
import jx3box from "@jx3box/jx3box-common/data/jx3box.json";
import { getClientRoot } from "@/utils/game-client";

// 活动总览仅列专题入口。期刊和年度大事件的可选年份由各自页面的数据决定。
const catalogs = new Map();
function catalog(path, params) {
    if (!catalogs.has(path)) {
        const request = $cms({ mute: true })
            .get(path, { params })
            .then(({ data }) => {
                if (data.code || !data.data) throw Object.assign(new Error("活动目录不可用"), { isBusinessError: true });
                return data.data;
            })
            .catch((error) => {
                catalogs.delete(path);
                throw error;
            });
        catalogs.set(path, request);
    }
    return catalogs.get(path);
}

async function archiveYears(path) {
    let years;
    if (path === "/event/jbsci") {
        const topics = await catalog("/api/cms/topic", { type: "jbsci", status: 1, _no_cache: 0 });
        years = topics.map((row) => /^(\d{4})SCI$/.exec(row.subtype)?.[1]);
    } else {
        const group = await catalog("/api/cms/menu-group/bigbang_data");
        years = group.menus.map((row) => String(row.year));
    }
    return [...new Set(years.filter((year) => /^\d{4}$/.test(year)))].sort().reverse();
}

function webUrl(path, root) {
    if (!path) return "";
    try {
        const url = new URL(path, root);
        if (url.protocol === "http:" || url.protocol === "https:") return url.href;
    } catch {
        // 未配置或损坏的单条链接不影响其他活动。
    }
    return "";
}

async function eventRows(item, root) {
    const link = webUrl(item.link, root);
    const url = link || new URL("/event", root).href;
    const image = webUrl(item.poster || item.cover, jx3box.__cdn).replace(/^http:/, "https:");
    const path = new URL(url).pathname.replace(/\/$/, "");
    const base = { url, image, title: item.name, rowKey: item.id };
    if (path === "/event/jbsci" || path === "/event/bigbang") {
        // 年份目录临时失败时仍可打开专题首页。
        const years = await archiveYears(path).catch((error) => {
            captureException(error, { action: "search" });
            return [];
        });
        const tab = path === "/event/jbsci" ? "tab=articles&" : "";
        if (years.length) {
            return years.map((year) => ({
                ...base,
                title: item.name + " · " + year + "年",
                rowKey: item.id + ":" + year,
                desc: tab ? "魔盒活动 · 历年期刊" : "魔盒活动 · 历年回顾",
                url: new URL(path + "/#/?" + tab + "year=" + year, url).href,
            }));
        }
    }
    // CMS 的月初日期对应北京时间，UTC 时间可能仍在上一年。
    const year = new Date(Date.parse(item.start_time) + 8 * 3600000).getUTCFullYear();
    const tags = Array.isArray(item.tags) ? item.tags : [];
    const announced = tags.some((tag) => /\d{4}起/.test(tag));
    const desc = [
        "魔盒活动",
        !announced && year && year + "年",
        item.group,
        ...tags,
        item.summary,
        !link && "活动总览",
    ];
    return [{ ...base, desc: desc.filter(Boolean).join(" · ") }];
}

export async function searchEvents({ keyword, client }, page) {
    const data = await catalog("/api/cms/pvx/event", { _no_page: 1 });
    const entries = (Array.isArray(data) ? data : data.list)
        // 与 /event 相同，公开目录中有开始日期的预告也展示。
        .filter((item) => item?.start_time && item.name)
        .sort((a, b) => a.sort - b.sort || Date.parse(a.start_time) - Date.parse(b.start_time));
    const root = getClientRoot(client);
    const rows = await Promise.all(entries.map((item) => eventRows(item, root)));
    const key = keyword.trim().toLowerCase();
    const terms = key.split(/(\d{4})(?:年(?!度))?|\s+/).filter(Boolean);
    const list = rows.flat().filter((row) => {
        const text = (row.title + " " + row.desc).toLowerCase();
        return terms.every((term) => text.includes(term));
    });
    list.sort((a, b) => Number(b.title.toLowerCase() === key) - Number(a.title.toLowerCase() === key));
    const per = 10;
    return {
        list: list.slice((page - 1) * per, page * per).map((row) => ({ ...row, terms })),
        total: list.length,
        per,
    };
}
