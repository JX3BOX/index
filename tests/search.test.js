const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInThisContext } = require("node:vm");
const { transformSync } = require("@babel/core");
const { parse } = require("vue/compiler-sfc");

function loadSource(file, imports = {}, nodeEnv = process.env.NODE_ENV) {
    const source = readFileSync(join(__dirname, "../src", file), "utf8");
    const script = file.endsWith(".vue") ? parse(source).descriptor.script.content : source;
    const { code } = transformSync(script, {
        babelrc: false,
        configFile: false,
        plugins: [require("@babel/plugin-transform-modules-commonjs")],
    });
    const exports = {};
    imports["@/utils/observability"] ||= { captureException() {} };
    if (script.includes('from "./gameRecords"')) {
        imports["./gameRecords"] = loadSource("views/search/gameRecords.js", imports, nodeEnv);
    }
    runInThisContext(`(function(require, exports, localStorage, process) { ${code}\n })`)(
        (id) => imports[id],
        exports,
        imports.localStorage,
        { env: { NODE_ENV: nodeEnv } }
    );
    return exports;
}

const { readSearch, searchUrl } = loadSource("views/search/query.js");

function searchCenter(history = {}, service = {}) {
    return loadSource("views/search/Index.vue", {
        vue: { defineAsyncComponent: (loader) => loader },
        vuex: { mapState: () => ({}) },
        "@element-plus/icons-vue": {},
        "./sparkle": {},
        "./history": history,
        "./query": { readSearch, searchUrl },
        "@/service/search": service,
    }, "production").default;
}

test("游客和登录用户的全部均使用 GS，保留原页签和查询类型", () => {
    const box = loadSource("views/search/Search.vue", { "@element-plus/icons-vue": {} }).default;
    const { resultQuery } = searchCenter().computed;
    for (const loggedIn of [false, true]) {
        const tabs = box.computed.tabs.call({ loggedIn });
        const names = tabs.map((tab) => tab.label);
        assert.deepEqual(names, loggedIn ? ["全部", "作品", "魔盒", "游戏", "旧版"] : ["全部", "作品", "魔盒", "游戏"]);
        for (const type of ["all", "classic", "post", "box", "game"]) {
            const query = readSearch("?q=南宫伯&client=origin&type=" + type);
            const current = box.computed.current.call({ query, tabs, loggedIn });
            assert.equal(current.type, !loggedIn && type === "classic" ? "all" : type);
            const result = resultQuery.call({ type, loggedIn, query });
            assert.deepEqual(result, { ...query, type: type === "all" ? "classic" : type });
            assert.equal(query.type, type);
        }
    }
});

test("CMS 拒绝登录凭据时切回游客搜索，普通网络错误保留原降级策略", async () => {
    let failure;
    const { getSearchAnswer } = loadSource("service/search.js", {
        "@jx3box/jx3box-common/js/api": { $cms: () => ({ post: () => Promise.reject(failure) }) },
    });
    for (failure of [{ data: { code: -1 } }, { data: { code: -3 } }, { response: { status: 401 } }]) {
        assert.deepEqual(await getSearchAnswer("奇遇", "std"), { loginRequired: true });
    }
    failure = new Error("timeout");
    await assert.rejects(getSearchAnswer("奇遇", "std"), /timeout/);
});

test("综合搜索同时展示对比双方，编号仍按服务端证据顺序链接，零条统计保留答案", () => {
    const view = loadSource("views/search/LocalSearch.vue", { "@element-plus/icons-vue": {} }).default;
    const ctx = { ...view.data(), client: "std" };
    const cards = [{ title: "冰心入门", url: "/2" }, { title: "花间入门", url: "/1" }];
    const tools = ["花间", "冰心"].map((keyword) => ({ type: "文章", keyword }));
    view.methods.display.call(ctx, { ...tools[0], client: "std", tools }, { cards, summary: "先看冰心[1]，再看花间[2]。" });
    assert.equal(ctx.status, "文章 · 检索词 花间、冰心");
    const parts = view.computed.summaryParts.call(ctx);
    assert.equal(parts[1].card, cards[0]);
    assert.equal(parts[3].card, cards[1]);
    const plan = { type: "论坛", author: "浮烟", keyword: "浮烟", client: "std" };
    view.methods.display.call(ctx, plan, { cards: [], summary: "共找到 0 条论坛记录。", total: 0, missing: "works" });
    assert.equal(ctx.summary, "共找到 0 条论坛记录。");
    assert.equal(ctx.status, "论坛 · 作者 浮烟");
    assert.equal(ctx.emptyMessage, "");
});

test("重新聚焦不重试失效会话，其他窗口重新登录、退出后同步搜索模式", () => {
    let uid = "8";
    const page = searchCenter({
        isSearchLoggedIn: () => Boolean(uid),
        historyOwner: () => uid,
        SearchHistory: class {
            constructor() { this.owner = uid; }
            sync() {}
        },
    });
    const ctx = { ...page.methods, loggedIn: false, history: { owner: uid, sync() {} } };
    ctx.refreshHistory();
    assert.equal(ctx.loggedIn, false);
    ctx.storageChanged({ key: "token" });
    assert.equal(ctx.loggedIn, true);
    uid = "";
    ctx.storageChanged({ key: "logged_in" });
    assert.equal(ctx.loggedIn, false);
    assert.equal(ctx.history.owner, "");
});

test("默认全部，兼容作品和用户旧链接，跨类型时丢弃不适用的筛选", () => {
    assert.deepEqual(readSearch(""), { q: "", type: "all", scope: "", client: "std" });
    for (const [old, type] of Object.entries({
        all: "all",
        classic: "classic",
        author: "box",
        user: "box",
        wiki: "wiki",
        works: "post",
    })) {
        assert.equal(readSearch("?type=" + old).type, type);
    }
    assert.equal(readSearch("?type=post&scope=bps").scope, "article");
    assert.equal(readSearch("?type=user&scope=topic").scope, "author");
    assert.equal(readSearch("?type=box&scope=topic").scope, "");
    assert.equal(readSearch("?type=box&scope=app").scope, "app");
    assert.equal(readSearch("?type=constructor").type, "all");
});

test("游戏页跟随公共头，保留站内参数和关键词特殊字符", () => {
    const href = "https://origin.jx3box.com/search/?from=top&type=game&q=旧词";
    const query = { q: "奇遇 + & #", type: "game", scope: "equip", client: "std" };
    const next = new URL(searchUrl(href, query, "origin"));
    assert.equal(next.searchParams.get("from"), "top");
    assert.equal(next.searchParams.get("scope"), "item");
    assert.equal(readSearch("?type=game&scope=equip").scope, "item");
    assert.deepEqual(readSearch(next.search, "origin"), { ...query, scope: "item", client: "origin" });
    const home = new URL(searchUrl(next, readSearch("")));
    for (const key of ["q", "scope", "type"]) assert.equal(home.searchParams.has(key), false);
});

test("生产环境以站点域名为准，局域网开发服务接受公共头的客户端参数", () => {
    const prod = loadSource("utils/game-client.js", {}, "production");
    const dev = loadSource("utils/game-client.js", {}, "development");
    const page = (hostname, client) => ({ location: { hostname, search: "?client=" + client } });
    assert.equal(prod.resolveGameClient(page("www.jx3box.com", "origin")), "std");
    assert.equal(prod.resolveGameClient(page("origin.jx3box.com", "std")), "origin");
    assert.equal(dev.resolveGameClient(page("192.168.1.23", "origin")), "origin");
    assert.equal(dev.resolveGameClient(page("192.168.1.23", "std")), "std");
    assert.equal(dev.resolveGameClient(page("localhost", "origin")), "origin");
    assert.equal(prod.resolveGameClient(page("www.jx3box.com", "wujie")), "std");
    assert.equal(dev.resolveGameClient(page("localhost", "all")), "std");
    assert.equal(prod.isClientPreview(page("www.jx3box.com", "origin")), false);
    assert.equal(dev.isClientPreview(page("192.168.1.23", "origin")), true);
});

test("各页使用站点客户端，历史记录中的客户端不能覆盖公共头", () => {
    for (const type of ["game", "classic", "all", "box", "post", "wiki", "google"]) {
        for (const site of ["std", "origin"]) {
            const other = site === "std" ? "origin" : "std";
            const href = "http://localhost/search/?type=game&client=" + other;
            const item = { type, q: "奇遇", client: other, scope: "" };
            const next = new URL(searchUrl(href, item, site));
            assert.equal(next.searchParams.get("client"), site);
            assert.deepEqual(readSearch(next.search, site), { ...item, client: site });
            assert.equal(readSearch(`?type=${type}&client=${other}`, site).client, site);
        }
    }
});

test("游戏旧链接和历史记录不能覆盖公共头，刷新后保留站点版本与分类", () => {
    const dev = loadSource("utils/game-client.js", {}, "development");
    for (const site of ["std", "origin"]) {
        const other = site === "std" ? "origin" : "std";
        const query = { q: "奇遇", type: "game", client: other, scope: "item" };
        const legacy = "http://192.168.1.2/search/?type=game&client=" + site + "&game_client=" + other;
        assert.equal(readSearch(new URL(legacy).search, site).client, site);
        const url = new URL(searchUrl(legacy, query, site));
        assert.equal(url.searchParams.has("game_client"), false);
        const reloadedSite = dev.resolveGameClient({ location: url });
        assert.equal(reloadedSite, site);
        assert.deepEqual(readSearch(url.search, reloadedSite), { ...query, client: site });
        const box = new URL(searchUrl(url, { ...query, type: "box", scope: "" }, site));
        assert.equal(box.searchParams.has("game_client"), false);
        assert.equal(readSearch(box.search, site).client, site);
    }
});

test("切换客户端更新旧版查询，重置筛选后仍跟随站点，作品可独立筛选", () => {
    const { reactive, computed } = require("vue");
    const page = loadSource("views/search/All.vue", {
        "@element-plus/icons-vue": {},
        "@/service/search": {},
    }).default;
    const ctx = reactive({
        ...page.data(),
        classic: true,
        keyword: "奇遇",
        $store: { state: { client: "std" } },
        get fields() {
            return page.computed.fields.call(this);
        },
    });
    const params = computed(() => page.computed.params.call(ctx));
    ctx.filters.client = ["origin"];
    assert.equal("client" in ctx.fields, false);
    assert.equal(page.computed.filterCount.call(ctx), 0);
    assert.deepEqual(params.value, { q: "奇遇", client: "std" });
    ctx.$store.state.client = "origin";
    ctx.filters.name = ["wiki"];
    assert.deepEqual(params.value, { q: "奇遇", client: "origin", filter_name: "wiki" });
    page.methods.reset.call(ctx);
    assert.deepEqual(params.value, { q: "奇遇", client: "origin" });
    ctx.classic = false;
    ctx.scope = "article";
    ctx.filters.client = ["std"];
    assert.deepEqual(params.value, { q: "奇遇", scope: "article", client: "origin" });
});

test("全部查询当前客户端适用分类，短词跳过科举，独立奇遇保留分页", () => {
    const game = loadSource("views/search/Game.vue", {
        "./query": loadSource("views/search/query.js"),
        "@/service/pvx-search": {},
        "@/service/database-search": {},
        "@element-plus/icons-vue": {},
        "@jx3box/jx3box-common/js/utils": {},
        "@/utils/common": {},
        "@/service/search": {},
    }).default;
    const ctx = { kinds: game.computed.kinds.call({ client: "std" }), keyword: "阴阳", client: "origin", scope: "" };
    assert.deepEqual(ctx.kinds.map((kind) => kind.label), ["全部", "外观", "奇遇", "宠物", "坐骑", "家具", "侠客", "声望", "剧情", "书籍", "科举", "成就", "物品", "任务", "Buff", "技能", "NPC", "交互物件", "地图", "表情"]);
    assert.deepEqual(game.computed.groups.call(ctx).map((g) => g.value), ctx.kinds.slice(1).map((g) => g.value));
    ctx.kinds = game.computed.kinds.call(ctx);
    assert.equal(game.computed.groups.call(ctx).length, 18);
    assert.equal(game.computed.groups.call({ ...ctx, keyword: "心" }).length, 17);
    const url = new URL(searchUrl("http://localhost/search/", {
        q: "阴阳", type: "game", scope: "adventure", client: "std",
    }, ctx.client));
    ctx.scope = readSearch(url.search, ctx.client).scope;
    assert.deepEqual(game.computed.groups.call(ctx).map((g) => g.params), [
        { kind: "adventure", keyword: "阴阳", client: "origin", per: 8 },
    ]);
});

test("缘起隐藏剧情，旧链接和历史导航回退游戏全部", () => {
    const { gameEntities } = loadSource("views/search/query.js");
    const href = "http://localhost/search/?type=game&scope=questsection&client=std&q=稻香";
    const query = readSearch(new URL(href).search, "std");
    assert.equal(query.scope, "questsection");
    assert.equal(readSearch(new URL(href).search, "origin").scope, "");
    assert.equal(gameEntities("origin").some((kind) => kind.value === "questsection"), false);
    assert.equal(new URL(searchUrl(href, query, "origin")).searchParams.has("scope"), false);
    for (const { value } of gameEntities("std")) {
        const next = searchUrl(href, { ...query, scope: value }, "std");
        assert.equal(readSearch(new URL(next).search, "std").scope, value);
    }
});

test("游戏独立栏目沿用各自参数，外观使用游标，缘起跳过剑侠录", async () => {
    const calls = [];
    const { searchPvx } = loadSource("service/pvx-search.js", {
        "@jx3box/jx3box-common/js/api": {
            $node: () => ({
                get(url, { params }) {
                    calls.push({ url, ...params });
                    return { data: { list: [], data: url.includes("exterior") ? { list: [], nextCursor: 12 } : [] } };
                },
            }),
        },
    });
    const options = { keyword: "风", client: "origin", per: 10 };
    for (const kind of ["pet", "horse", "furniture", "partner", "book", "questsection"]) {
        await searchPvx({ ...options, kind }, 2);
    }
    const result = await searchPvx({ ...options, kind: "exterior", cursor: 42 }, 2);
    assert.equal(result.nextCursor, 12);
    const base = { client: "origin", page: 2, per: 10 };
    assert.deepEqual(calls, [
        { url: "/pets", ...base, Name: "风" },
        { url: "/horses", ...base, keyword: "风" },
        { url: "/house/furniture", ...base, name: "风" },
        { url: "/v2/partner/list", client: "origin", keyword: "风" },
        { url: "/books", ...base, keyword: "风" },
        { url: "/api/node/v2/exterior/list", keyword: "风", limit: 10, cursor: 42 },
    ]);
});

test("声望忽略隐藏项，剧情按资料片和章名过滤并跳转首节，重复查询复用目录", async () => {
    const calls = [];
    const fixtures = {
        "/reputation/menus": { dlc: [{ nDlcID: 1, total: 2 }] },
        "/reputations": { list: [{ nDlcID: 1, szName: "觅宝会" }, { nDlcID: 1, szName: "觅宝", bHide: true }] },
        "/v2/questsection/menu": { data: [{ szTitle: "风起稻香", Chapters: [
            { szTitle: "初遇", Sections: [{ nSectionID: 15, szTitle: "初遇稻香" }, { nSectionID: 16, szTitle: "危机乍起" }] },
        ] }] },
    };
    const { searchPvx } = loadSource("service/pvx-search.js", {
        "@jx3box/jx3box-common/js/api": { $node: () => ({ get(url) {
            calls.push(url);
            return { data: fixtures[url] };
        } }) },
    });
    const find = (kind, keyword) => searchPvx({ kind, keyword, client: "std", per: 10 }, 1);
    assert.equal((await find("reputation", "觅宝")).total, 1);
    assert.equal((await find("reputation", "不存在")).total, 0);
    assert.equal((await find("questsection", "稻香")).list[0].nSectionID, 15);
    assert.equal((await find("questsection", "初遇")).total, 1);
    assert.deepEqual(calls, Object.keys(fixtures));
});

test("剑侠录按首节区分同名章节，小节直达且不重复生成父级", async () => {
    const data = [{ szTitle: "风起稻香", Chapters: [
        { szTitle: "习武入宗门", Sections: [{ nSectionID: 42, szTitle: "初入少林" }] },
        { szTitle: "习武入宗门", Sections: [
            { nSectionID: 68, szTitle: "初入天策" }, { nSectionID: 69, szTitle: "上陵围猎" },
        ] },
    ] }];
    const { searchPvx } = loadSource("service/pvx-search.js", {
        "@jx3box/jx3box-common/js/api": { $node: () => ({ get: () => ({ data: { data } }) }) },
    });
    const find = async (keyword) => (await searchPvx({ kind: "questsection", keyword, client: "std", per: 10 }, 1)).list;
    assert.deepEqual((await find("习武入宗门")).map((item) => item.szTitle), ["初入少林", "初入天策"]);
    assert.deepEqual((await find("入")).map((item) => item.nSectionID), [42, 68]);
    const [item] = await find("围猎");
    const { result } = loadSource("views/search/PvxResult.vue").default.computed;
    const row = result.call({ kind: "questsection", item });
    assert.equal(row.title, "上陵围猎");
    assert.equal(row.desc, "风起稻香 · 习武入宗门 · 初入天策");
    assert.equal(row.path, "pvx/questsection/69");
});

test("外观加载更多沿用上页游标，重新搜索清除游标", async () => {
    const list = loadSource("views/search/ResultList.vue").default;
    const calls = [];
    const ctx = {
        ...list.data(),
        params: { keyword: "花" },
        $emit() {},
        request(params, page) {
            calls.push(params);
            return { list: [page], per: 1, total: 2, nextCursor: page === 1 ? 99 : null };
        },
    };
    await list.methods.load.call(ctx, 1);
    await list.methods.load.call(ctx, 2, true);
    assert.deepEqual(ctx.items, [1, 2]);
    assert.equal(ctx.nextCursor, null);
    ctx.params = { keyword: "月" };
    await list.methods.load.call(ctx, 1);
    assert.deepEqual(calls, [{ keyword: "花" }, { keyword: "花", cursor: 99 }, { keyword: "月" }]);
});

test("侠客以 dwID 跳转当前版本的 PVX 详情页", () => {
    const { result, href } = loadSource("views/search/PvxResult.vue", {
        "@/utils/game-client": loadSource("utils/game-client.js", {
            "@jx3box/jx3box-common/data/jx3box.json": require("@jx3box/jx3box-common/data/jx3box.json"),
        }),
    }).default.computed;
    for (const [dwID, szName] of [[1, "康宴别"], [2, "唐小珂"]]) {
        const item = { dwID, szName, id: 99 };
        const row = result.call({ kind: "partner", item });
        for (const [client, host] of [["std", "www"], ["origin", "origin"]]) {
            assert.equal(href.call({ result: row, client }), "https://" + host + ".jx3box.com/pvx/partner/" + dwID);
        }
    }
});

test("科举两端共用 NEXT 题库，按选项索引显示答案，翻页不重复请求", async () => {
    const calls = [];
    const { searchPvx } = loadSource("service/pvx-search.js", {
        "@jx3box/jx3box-common/js/api": {
            $next: () => ({
                get(url, { params }) {
                    calls.push({ url, ...params });
                    const data = params.key === "空题" ? null : [
                        { id: 0, title: "李白甲", options: '["甲","乙"]', answer: "[0]" },
                        { id: 0, title: "李白乙", options: ["甲", "乙", "丙"], answer: [0, 2] },
                        { id: 0, title: "李白丙", options: "invalid", answer: null },
                    ];
                    return { data: { code: 0, data } };
                },
            }),
        },
    });
    const find = (keyword, page, client = "std") => searchPvx({ kind: "keju", keyword, client, per: 1 }, page);
    assert.equal((await find("李", 1)).total, 0);
    const first = await find("李白", 1);
    const second = await find("李白", 2, "origin");
    assert.equal(first.total, 3);
    assert.notEqual(first.list[0].questionKey, second.list[0].questionKey);
    assert.equal(first.list[0].answer, "甲");
    assert.equal(second.list[0].answer, "甲、丙");
    assert.equal((await find("李白", 3)).list[0].answer, "-");
    assert.equal((await find("空题", 1)).total, 0);
    assert.deepEqual(calls, [
        { url: "/api/game/exam/search", key: "李白" },
        { url: "/api/game/exam/search", key: "空题" },
    ]);
});

test("百科独立查询使用公共头版本，物品与全部预览均包含装备，任务读取 byKeyword", async () => {
    const calls = [];
    const api = loadSource("service/search.js", {
        "@jx3box/jx3box-common/js/api": {
            $node: () => ({
                get(url, { params }) {
                    calls.push({ url, ...params });
                    return { data: { data: { achievements: [{ ID: 4 }], data: [{ idKey: 88 }], total: 3, per_page: 1 } } };
                },
                post(url, body, { params }) {
                    calls.push({ url, body, ...params });
                    const list = params.page === 1 ? { byKeyword: [{ id: 806 }] } : {};
                    return { data: { list, total: params.page === 1 ? 1 : 0, per: 10 } };
                },
            }),
        },
    });
    const base = { keyword: "稻香", client: "origin", per: 1 };
    const get = (kind, page = 1, extra = {}) => api.getGameResults({ ...base, kind, ...extra }, page);
    assert.deepEqual((await get("achievement")).list, [{ ID: 4 }]);
    assert.deepEqual(calls[0], { url: "/api/node/achievement/search", ...base, page: 1 });
    assert.equal((await get("item")).nextCursor, 88);
    assert.equal("is_equip" in calls[1], false);
    await get("item", 2, { cursor: 88 });
    assert.equal(calls[2].last_id_key, 88);
    await get("item", 1, { preview: true });
    assert.equal("is_equip" in calls[3], false);
    assert.match(calls[3].fields, /IsEquip/);
    assert.deepEqual((await get("quest")).list, [{ id: 806 }]);
    assert.deepEqual(calls[4], { url: "/quests", ...base, page: 1, body: { filter: null } });
    assert.deepEqual((await get("quest", 2)).list, []);
});

test("百科描述命中优先展示，缘起任务目标保留格式标签内的文字", () => {
    const { description } = loadSource("views/search/WikiResult.vue", {
        "@jx3box/jx3box-common/js/utils": { extractTextContent: () => [] },
    }).default.computed;
    const item = { ShortDesc: "达成条件", Desc: "在稻香村完成任务", GetType: "活动" };
    for (const kind of ["achievement", "item"]) {
        assert.match(description.call({ item, kind, keyword: "稻香" }), /稻香/);
    }
    const quest = { id: 806, name: "护稻香大海居先", target: "找到<F173 刘大海><F174 。>" };
    assert.equal(description.call({ item: quest, kind: "quest", keyword: "稻香" }), "找到刘大海。");
});

test("家具图片保留资源中间扩展名，缘起可回退正式服同图及默认图", () => {
    const { images } = loadSource("views/search/PvxResult.vue", {
        "@jx3box/jx3box-common/data/jx3box.json": { __imgPath: "https://img.jx3box.com/" },
    }).default.computed;
    const item = { Path: "ui\\Image\\Homeland\\Data\\丹心引路.prefab.tga" };
    const urls = images.call({ item, kind: "furniture", client: "origin" });
    assert.deepEqual(urls, ["origin/data/丹心引路.prefab.png", "std/data/丹心引路.prefab.png", "std/default/default.png"]
        .map((path) => "https://img.jx3box.com/homeland/homeland/" + path));
    assert.deepEqual(images.call({ item: {}, kind: "furniture", client: "std" }), [urls[2]]);
});

test("地图库按地图名和完整 ID 搜索，共用目录并按页返回", async () => {
    let calls = 0;
    const { searchPvx } = loadSource("service/pvx-search.js", {
        "@jx3box/jx3box-common/js/api": { $node: () => ({
            get(path, { params }) {
                calls++;
                assert.equal(path, "/map");
                assert.equal(params["field-no-null-only"], "Tip");
                return { data: { data: { list: [{ ID: 653, MapName: "稻香村" }, { ID: 1, MapName: "稻香村·前尘" }] } } };
            },
        }) },
    });
    const find = (keyword, page = 1) => searchPvx({ kind: "map", keyword, client: "std", per: 1 }, page);
    assert.equal((await find("稻香村")).total, 2);
    assert.equal((await find("稻香村")).list[0].ID, 653);
    assert.equal((await find("稻香村", 2)).list[0].ID, 1);
    assert.equal((await find("653")).list[0].MapName, "稻香村");
    assert.equal((await find("65")).total, 0);
    assert.equal(calls, 1);
});

test("表情按组名或单个名称命中，单组只出一行，排除外部文件", async () => {
    const { searchPvx } = loadSource("service/pvx-search.js", {
        axios: { get: async () => ({ data: [{ group_name: "萌鸡", group_id: 1, items: [
            { key: "#b可怜", filename: "1.gif" },
            { key: "#b害羞", filename: "2.gif" },
            { key: "#害羞", filename: "3.gif" },
            { key: "不可用", filename: "https://example.com/4.gif" },
        ] }] }) },
        "@jx3box/jx3box-common/data/jx3box.json": { __dataPath: "/" },
    });
    const find = (keyword) => searchPvx({ kind: "emotion", keyword, per: 10 }, 1);
    assert.equal((await find("萌鸡")).list[0].count, 3);
    const hits = await find("害羞");
    assert.equal(hits.total, 1);
    assert.equal(hits.list[0].previews[0].filename, "2.gif");
    assert.equal((await find("不可用")).total, 0);
});

test("数据库文字走 keyword、数字走 id，复用名单并按版本查询", async () => {
    let menus = 0;
    const calls = [];
    const { searchDatabase } = loadSource("service/database-search.js", {
        "@jx3box/jx3box-common/js/api": {
            $cms: () => ({ get: async () => {
                menus++;
                return { data: { data: [{ name: "database_blacklist_buff", html: "20043" }] } };
            } }),
            $node: () => ({ get: async (url, { params }) => {
                calls.push({ url, ...params });
                return { data: { data: { list: [{ BuffID: 20043 }, { BuffID: 666 }], total: 2, per: 10 } } };
            } }),
        },
    });
    const find = (kind, keyword, client) => searchDatabase({ kind, keyword, client, per: 10 }, 2);
    const result = await find("buff", " 666 ", "std");
    assert.deepEqual(result.list, [{ BuffID: 666 }]);
    await find("npc", "李白", "origin");
    assert.equal(menus, 1);
    const base = { strict: false, per: 10, page: 2, include: "parse" };
    assert.deepEqual(calls, [
        { url: "/resource/std/buff/list", ...base, id: "666" },
        { url: "/resource/origin/npc/list", ...base, keyword: "李白" },
    ]);
});

test("数据库直达保留零级、技能端别与客户端，NPC 优先使用原图", () => {
    const { computed } = loadSource("views/search/DatabaseResult.vue", {
        "@jx3box/jx3box-common/js/utils": { iconLink: (id) => "https://icon.jx3box.com/icon/" + id + ".png" },
        "@/utils/game-client": { getClientRoot: (client) => "https://" + client + ".jx3box.com/" },
    }).default;
    const ctx = { client: "origin", item: { SkillID: 180, Level: 0, is_mobile: 0 }, entity: { value: "skill", idField: "SkillID" } };
    ctx.mobile = computed.mobile.call(ctx);
    ctx.id = computed.id.call(ctx);
    const url = new URL(computed.href.call(ctx));
    assert.equal(url.host, "origin.jx3box.com");
    assert.deepEqual(Object.fromEntries(url.searchParams), { type: "skill", client: "origin", query: "180", level: "0", is_mobile: "0" });
    ctx.item.is_mobile = 1;
    assert.equal(computed.mobile.call(ctx), 1);
    const npc = { item: { IconID: 243 }, entity: { value: "npc" } };
    const fallback = "https://icon.jx3box.com/icon/109.png";
    assert.deepEqual(computed.images.call(npc), ["https://icon.jx3box.com/icon/243.png", fallback]);
    npc.item.IconID = null;
    assert.deepEqual(computed.images.call(npc), [fallback]);
    assert.deepEqual(computed.images.call({ item: {}, entity: { value: "doodad" } }), ["https://icon.jx3box.com/icon/10909.png"]);
    npc.item.IconID = 109;
    assert.deepEqual(computed.images.call(npc), [fallback]);
});

test("数据库命中别名、备注、描述或地图时保留命中片段", () => {
    const { summary } = loadSource("views/search/DatabaseResult.vue", {
        "@jx3box/jx3box-common/js/utils": {},
    }).default.computed;
    for (const field of ["SkillName", "BuffName", "Title", "Desc", "Remark", "MapName"]) {
        const item = { [field]: "包含关键字", Name: "名称", parse: { desc: "不相关" } };
        assert.equal(summary.call({ item, title: item.Name, keyword: "关键字" }), "包含关键字");
    }
});

test("奇遇按名称和公共头版本请求栏目接口，沿用顶层分页与空列表", async () => {
    const calls = [];
    const data = { list: [], page: 2, per: 10, total: 0, pages: 0 };
    const api = loadSource("service/search.js", {
        "@jx3box/jx3box-common/js/api": {
            $node: () => ({
                get(url, { params }) {
                    calls.push({ url, ...params });
                    return { data };
                },
            }),
        },
    });
    const result = await api.getGameResults({ kind: "adventure", keyword: "风", client: "origin", per: 10 }, 2);
    assert.deepEqual(calls, [{ url: "/serendipities", name: "风", client: "origin", page: 2, per: 10 }]);
    assert.deepEqual(result, data);
});

test("作品请求 CMS 关键词搜索，旧版直连 GS，用户以原关键词请求 CMS", async () => {
    const calls = [];
    const requester = () => ({
        get(url, { params }) {
            calls.push({ url, ...params });
            if(url==="/api/cms/search/works") return {data:{data:{list:[],total:0,per:10}}};
            return { data: { data: { hits: null, page: { total: 0, pageSize: 10 } } } };
        },
    });
    const api = loadSource("service/search.js", {
        "@jx3box/jx3box-common/js/api": { $next: requester, $cms: requester },
    });
    const empty = await api.getWorks({ q: "奇遇", client:"std" }, 1);
    assert.deepEqual(empty.list, []);
    await api.getWorks({ q: "奇遇", scope: "article", client: "origin" }, 2);
    await api.getClassic({ q: "奇遇", client: "std" }, 3);
    await api.getClassic({ q: "奇遇", client: "origin", filter_client: "std", filter_name: "wiki" }, 2);
    await api.searchUsers({ keyword: "008" }, 1);
    await api.searchUsers({ keyword: "浮烟说" }, 2);
    assert.deepEqual(calls, [
        { url: "/api/cms/search/works", q: "奇遇", client:"std", page:1 },
        { url: "/api/cms/search/works", q: "奇遇", client: "origin", scope: "article", page: 2 },
        { url: "/api/search", q: "奇遇", filter_client: "std,wujie,all", pageIndex: 3 },
        { url: "/api/search", q: "奇遇", filter_client: "origin,all", filter_name: "wiki", pageIndex: 2 },
        { url: "/api/cms/search/user", q: "008", page: 1 },
        { url: "/api/cms/search/user", q: "浮烟说", page: 2 },
    ]);
});

test("宠物优先展示真实命中的描述或线索，长文本只保留命中前六字", () => {
    const { description } = loadSource("views/search/PvxResult.vue", {
        "@jx3box/jx3box-common/js/utils": { extractTextContent: () => [] },
    }).default.computed;
    const item = { Name: "衔星梦驹", OutputDes: "获取线索：充值促销", Desc: "披着夜色，循着星光，一不小心就会消失" };
    const summary = (keyword) => description.call({ kind: "pet", item, keyword });
    assert.equal(summary("心"), item.Desc);
    assert.equal(summary("充值"), item.OutputDes);
    assert.equal(summary("衔星"), item.OutputDes);
    const { parts } = loadSource("views/search/Highlight.vue", { "./sparkle": loadSource("views/search/sparkle.js") }).default.computed;
    assert.deepEqual(parts.call({ text: summary("心"), keyword: "心", leadingChars: 6 }), ["…星光，一不小", "心", "就会消失"]);
});

test("关键词按字面高亮，长签名保留命中上下文", () => {
    const { parts } = loadSource("views/search/Highlight.vue", { "./sparkle": loadSource("views/search/sparkle.js") }).default.computed;
    const text = "剑网3😀群里联系 C++[A].";
    assert.deepEqual(parts.call({ text, keyword: "c++[a]", leadingChars: 6 }), ["…😀群里联系 ", "C++[A]", "."]);
    assert.deepEqual(parts.call({ text, keyword: "未命中", leadingChars: 6 }), [text]);
});

test("较早请求晚返回不会覆盖新结果，追加异常保留原页且可重试", async () => {
    const list = loadSource("views/search/ResultList.vue").default;
    const data = (id) => ({ list: [{ id }], total: 42, per: 10 });
    const ctx = { ...list.data(), ...list.methods, $emit() {} };
    let finish;
    ctx.request = () => new Promise((resolve) => (finish = resolve));
    const stale = ctx.load(1);
    ctx.request = () => data(2);
    await ctx.load(1);
    finish(data(1));
    await stale;
    assert.deepEqual(ctx.items, [{ id: 2 }]);

    ctx.request = () => ({ list: null });
    await ctx.load(2, true);
    assert.deepEqual(ctx.error, { page: 2 });
    assert.equal(ctx.page, 1);
    assert.deepEqual(ctx.items, [{ id: 2 }]);
    ctx.request = () => data(3);
    await ctx.load(2, true);
    assert.deepEqual(ctx.items, [{ id: 2 }, { id: 3 }]);
    assert.equal(ctx.error, null);
    assert.equal(ctx.page, 2);
});

test("Mock 保留页签和站内参数，历史记录打开真实搜索", () => {
    const href = "https://www.jx3box.com/search/?from=header&mock=1";
    const history = { q: "奇遇", type: "classic", client: "std" };
    assert.equal(new URL(searchUrl(href, history)).searchParams.get("mock"), "1");
    const real = new URL(searchUrl(href, { ...history, mock: false }));
    assert.equal(real.searchParams.get("from"), "header");
    assert.equal(real.searchParams.has("mock"), false);
    assert.deepEqual(readSearch(real.search), { ...history, scope: "" });
});

test("回车搜索，Shift 换行、选字、长按回车不会重复提交", () => {
    const { onKeydown } = loadSource("views/search/Search.vue", { "@element-plus/icons-vue": {} }).default.methods;
    let sent = 0;
    for (const extra of [
        { key: "a" },
        { shiftKey: true },
        { isComposing: true },
        { keyCode: 229 },
        { repeat: true },
        {},
    ]) {
        onKeydown.call({ submit: () => sent++ }, { key: "Enter", preventDefault() {}, ...extra });
    }
    assert.equal(sent, 1);
});

test("作者查询在新服务缺失时回退，网络异常不能伪装成空结果", async () => {
    let status = 404;
    const requests = [];
    const { searchUsers } = loadSource("service/search.js", {
        "@jx3box/jx3box-common/js/api": {
            $cms: () => ({
                async get(url, { params }) {
                    requests.push([url, params]);
                    if (url.endsWith("/search/user")) throw { response: { status } };
                    return { data: { data: { list: [{ ID: 8 }], total: 1, per: 10 } } };
                },
            }),
        },
    });
    assert.equal((await searchUsers({ keyword: "008" }, 2)).list[0].ID, 8);
    assert.deepEqual(requests[1], ["/api/cms/user/list", { name: "008", page: 2 }]);
    status = 503;
    await assert.rejects(searchUsers({ keyword: "浮烟" }, 1));
    assert.equal(requests.length, 3);
});

test("团队零命中时的 null 列表正常显示为空", async () => {
    const { searchBox } = loadSource("service/box-search.js", {
        "./search": {},
        "@jx3box/jx3box-common/js/api": {
            $team: () => ({
                get: async () => ({ data: { data: { list: null, page: { total: 0, pageSize: 10 } } } }),
            }),
        },
    });
    const result = await searchBox({ keyword: "宏库", scope: "team", client: "std" }, 1);
    assert.deepEqual(result.list, []);
    assert.equal(result.total, 0);
});

function historyFixture(service = {}) {
    let uid = "";
    const store = new Map();
    const { HISTORY_KEY, SearchHistory } = loadSource("views/search/history.js", {
        "@jx3box/jx3box-common/js/user": { isLogin: () => !!uid, getInfo: () => ({ uid }) },
        "@/service/user": service,
        "./query": { readSearch },
        localStorage: {
            getItem: (k) => store.get(k),
            setItem: (k, v) => store.set(k, v),
            removeItem: (k) => store.delete(k),
        },
    });
    return {
        store,
        key: HISTORY_KEY,
        open(id = "") {
            uid = id;
            return require("vue").reactive(new SearchHistory());
        },
    };
}

test("游客仅存本机，保留最近 100 个去重词和最近使用的页签，滚动每次展示 20 条", async () => {
    let calls = 0;
    const fx = historyFixture({ getMeta: () => calls++, setMeta: () => calls++ });
    const guest = fx.open();
    for (let i = 1; i <= 105; i++) guest.change("add", { q: " 词 " + i + " ", type: "classic" });
    guest.change("add", { q: "词 73", type: "game", client: "origin", scope: "item" });
    const refresh = fx.open();
    await refresh.sync();
    assert.equal(refresh.items.length, 100);
    assert.deepEqual(refresh.items[0], { q: "词 73", type: "game", client: "origin", scope: "item" });
    assert.equal(refresh.items.at(-1).q, "词 6");
    assert.equal(refresh.items.filter((item) => item.q === "词 73").length, 1);
    const sidebar = loadSource("views/search/Sidebar.vue", { "@element-plus/icons-vue": {} }).default;
    const ctx = {
        history: refresh,
        limit: 20,
        get hasMore() {
            return sidebar.computed.hasMore.call(this);
        },
        ...sidebar.methods,
    };
    for (const expected of [20, 40, 60, 80, 100, 100]) {
        assert.equal(sidebar.computed.visibleItems.call(ctx).length, expected);
        ctx.onScroll({ target: { scrollHeight: 1000, clientHeight: 800, scrollTop: 200 } });
    }
    refresh.change("remove", refresh.items[0]);
    assert.equal(JSON.parse(fx.store.get(fx.key)).length, 99);
    refresh.change("clear");
    assert.equal(fx.store.has(fx.key), false);
    assert.equal(calls, 0);
});

test("账号同步先合并远端历史，写入期间的新记录串行保存，游客与账号互不覆盖", async () => {
    const writes = [];
    let finish;
    const fx = historyFixture({
        getMeta: async () => ({ data: { data: JSON.stringify([{ q: "远端记录", type: "classic" }]) } }),
        setMeta: async (key, data) => {
            assert.equal(key, fx.key);
            writes.push(JSON.parse(data).map((item) => item.q));
            if (writes.length === 1) await new Promise((done) => (finish = done));
        },
    });
    fx.open().change("add", { q: "游客记录" });
    const account = fx.open("8");
    const first = account.change("add", { q: "万花" });
    await Promise.resolve();
    account.change("add", { q: "花间游" });
    finish();
    await first;
    assert.deepEqual(writes, [
        ["万花", "远端记录"],
        ["花间游", "万花", "远端记录"],
    ]);
    assert.equal(account.pending.length, 0);
    const guest = fx.open();
    await guest.sync();
    assert.deepEqual(
        guest.items.map((e) => e.q),
        ["游客记录"]
    );
});

test("同步失败时不清空云端，切换账号后不会续写上一账号的操作", async () => {
    let fail = true;
    let writes = 0;
    const fx = historyFixture({
        async getMeta() {
            if (fail) throw new Error("offline");
            return { data: { data: null } };
        },
        async setMeta() {
            writes++;
        },
    });
    const account = fx.open("8");
    await account.change("add", { q: "万花" });
    assert.equal(account.failed, true);
    assert.equal(writes, 0);
    fail = false;
    const retry = account.sync();
    const second = fx.open("9");
    await retry;
    await second.sync();
    assert.equal(writes, 0);
    assert.deepEqual(second.items, []);
});

test("Mock 旧版覆盖所有原有来源，作品按组过滤并聚合百科修订版", () => {
    const { contentPreview } = loadSource("views/search/mock/content.js");
    const old = contentPreview({});
    assert.deepEqual(
        Object.keys(old.distribution.name).sort(),
        Object.keys(require("../src/assets/data/type.json")).sort()
    );
    assert.equal(contentPreview({ filter_name: "wiki,wp_post" }).total, 2);
    assert.equal(contentPreview({ scope: "", filter_name: "mall" }).total, 0);
    const guides = contentPreview({ scope: "wiki" }).list;
    assert.deepEqual(
        guides.map((x) => x.category),
        ["成就", "物品", "任务", "通识", "技能"]
    );
    assert.equal(new Set(guides[0].versions.map((v) => v.link)).size, 3);
});

test("游戏卡片长描述保留靠后的命中，不截断科举答案", () => {
    const { snippet } = loadSource("views/search/GameCard.vue", {
        "@element-plus/icons-vue": {},
        "./query": { gameEntities: () => [] },
    }).default.computed;
    const ctx = { kind: "pet", description: "花".repeat(130) + "爱心" + "叶".repeat(100), keyword: "爱心" };
    assert.match(snippet.call(ctx), /^…花{20}爱心叶+…$/);
    assert.equal(snippet.call({ ...ctx, kind: "keju" }), ctx.description);
});

test("Buff 卡片按真实周期计算时长，保留零等级并忽略缺失时长", () => {
    const { meta } = loadSource("views/search/DatabaseResult.vue").default.computed;
    const ctx = { entity: { value: "buff" }, mobile: null, item: { Level: 0 } };
    assert.deepEqual(meta.call(ctx).filter(Boolean), ["0 级"]);
    ctx.item = { Level: 1, Count: 6, Interval: 48, MaxStackNum: 3 };
    assert.deepEqual(meta.call(ctx).filter(Boolean), ["1 级", "持续 18 秒", "最多 3 层"]);
});

test("游戏预览同时发起各分类，慢请求和错误独立，取消后不再发布旧结果", async () => {
    const { runPreview } = loadSource("views/search/preview.js");
    const started = [];
    const rows = [];
    let release;
    const slow = new Promise((resolve) => { release = resolve; });
    const groups = loadSource("views/search/query.js").gameEntities("std").map((kind, index) => ({
        ...kind,
        params: { keyword: "心" },
        request({ signal }) {
            started.push(signal);
            if (!index) return slow;
            if (index === 1) throw new Error("offline");
            return { list: [], total: 0 };
        },
    }));
    const cancel = runPreview(groups, (row) => rows.push(row));
    assert.equal(started.length, groups.length);
    await Promise.resolve();
    assert.equal(rows.length, groups.length - 1);
    assert.equal(rows.filter((row) => row.failed).length, 1);
    cancel();
    assert.ok(started.every((signal) => signal.aborted));
    release({ list: [{ name: "心" }], total: 1 });
    await Promise.resolve();
    assert.equal(rows.length, groups.length - 1);
});

test("游戏预览只显示有内容的组，完全匹配优先且保持同级顺序", () => {
    const { previewResult } = loadSource("views/search/preview.js");
    const group = { value: "exterior", params: { keyword: "心" } };
    const list = ["甲心", "乙心", "丙心", "心"].map((name) => ({ name }));
    const row = previewResult(group, { list, total: 4, nextCursor: "next" });
    assert.deepEqual(row.items.map((x) => x.name), ["心", "甲心", "乙心"]);
    assert.equal(row.total, null);
    assert.equal(row.exact, true);
    const game = loadSource("views/search/PreviewGroups.vue", {
        "./preview": {}, "@element-plus/icons-vue": {},
    }).default;
    const groups = ["a", "b", "c", "d", "e"].map((value) => ({ value }));
    const a = { items: list, exact: false };
    const b = { ...a };
    const results = { b, e: row, a, c: { items: [] }, d: { failed: true } };
    assert.deepEqual(game.computed.visible.call({ groups, results }), [row, a, b]);
});

test("仅顶层全部和旧版启用置顶铭牌，魔盒保留独立铭牌筛选", () => {
    const { showNamespace } = searchCenter().computed;
    for (const type of ["all", "classic"]) assert.equal(showNamespace.call({ type }), true);
    for (const type of ["game", "post", "box", "wiki", "google"]) assert.equal(showNamespace.call({ type }), false);
    assert.equal(readSearch("?type=box&scope=namespace").scope, "namespace");
});

test("铭牌离开栏目后忽略迟到响应，样例不查询真实铭牌", async () => {
    let resolve;
    let requests = 0;
    const component = loadSource("views/search/Namespace.vue", {
        "@element-plus/icons-vue": {},
        "@/service/search": {
            getNamespace() {
                requests++;
                return new Promise((done) => { resolve = done; });
            },
        },
    }).default;
    const ctx = { ...component.data(), keyword: "奇遇" };
    const loading = component.created.call(ctx);
    component.beforeUnmount.call(ctx);
    assert.ok(ctx.controller.signal.aborted);
    resolve({ data: { data: { key: "奇遇" } } });
    await loading;
    assert.equal(ctx.record, null);
    ctx.example = { key: "奇遇" };
    await component.created.call(ctx);
    assert.equal(ctx.record, ctx.example);
    assert.equal(requests, 1);
});

test("魔盒铭牌按公开名称查询，跨页精确优先、去重并保留短链接", async () => {
    const calls = [];
    const { searchBox, boxTypes } = loadSource("service/box-search.js", {
        "./search": {},
        "@jx3box/jx3box-common/js/api": {
            $cms: () => ({
                get: async (path, { params }) => {
                    calls.push([path, params]);
                    const list = params.page === 1
                        ? Array.from({ length: 10 }, (_, i) => ({ key: "奇遇" + i }))
                        : [{ key: "奇遇", desc: "查询" }, { key: "奇遇0" }];
                    return { data: { data: { list, pages: 2 } } };
                },
            }),
        },
    });
    assert.deepEqual(Object.keys(boxTypes), ["author", "team", "namespace", "app", "event"]);
    const params = { scope: "namespace", keyword: "奇遇" };
    const first = await searchBox(params, 1);
    assert.deepEqual(calls[0], ["/api/cms/namespace", { key: "奇遇", sort: "updated", page: 1, per: 100 }]);
    assert.equal(first.list[0].url, "https://剑网3.com/" + encodeURIComponent("奇遇"));
    assert.equal(first.list[0].kind, "namespace");
    assert.equal(first.list[0].key, "奇遇");
    assert.equal(first.list[0].desc, "查询");
    assert.equal(first.list[1].desc, "");
    assert.equal(first.total, 11);
    assert.equal(first.list.length, 10);
    assert.deepEqual((await searchBox(params, 2)).list.map((item) => item.key), ["奇遇9"]);
});

function applicationSearch(entries) {
    return loadSource("service/box-search.js", {
        "./search": {},
        "@jx3box/jx3box-ui/src/header/box-menu": { loadBoxMenu: async (fallback) => entries || fallback },
        "@jx3box/jx3box-ui/assets/data/box.json": [{ name: "在线配装", abbr: "配 装", img: "pz.png", href: "/pz/" }],
        "@jx3box/jx3box-common/data/jx3box.json": { __cdn: "https://cdn.jx3box.com/" },
        "@/utils/game-client": { getClientRoot: (client) => "https://" + client + ".jx3box.com/" },
    }).searchBox;
}

test("应用按公共头客户端、全名、简称过滤，去重保留同名不同目标", async () => {
    const entry = { label: "技改历史", uuid: "changelog", img: "changelog.svg", href: "/bps/changelog", abbr: "PVE技改" };
    const search = applicationSearch([
        { ...entry, href: "/not-public", status: 0 },
        { ...entry, href: "/private", pro_only: true },
        { ...entry, href: "javascript:void(0)" },
        { ...entry, href: "/std", client: ["std"] },
        { ...entry, client: " STD, ORIGIN " },
        { ...entry, href: "/bps/changelog/" },
        { ...entry, href: "/pvp/changelog", abbr: "PVP技改", client: [] },
    ]);
    const args = { scope: "app", client: "origin", keyword: "技改历史" };
    const result = await search(args, 1);
    assert.deepEqual(result.list.map((item) => item.desc), ["PVE技改", "PVP技改"]);
    const abbreviated = await search({ ...args, keyword: "pvp 技改" }, 1);
    assert.equal(abbreviated.total, 1);
    assert.equal(abbreviated.list[0].url, "https://origin.jx3box.com/pvp/changelog");
    assert.equal(abbreviated.list[0].image, "https://cdn.jx3box.com/logo/logo-light/changelog.svg");
    assert.equal((await search({ ...args, keyword: "changelog" }, 1)).list[0].desc, "changelog");
});

test("应用列表支持精确优先、分页、空态和内置菜单回退", async () => {
    const entries = Array.from({ length: 10 }, (_, i) => ({ label: "配装" + i, href: "/pz/" + i }));
    const search = applicationSearch([...entries, { label: "配装", href: "/pz" }]);
    const params = { scope: "app", client: "std", keyword: "配装" };
    const first = await search(params, 1);
    assert.equal(first.total, 11);
    assert.equal(first.list[0].title, "配装");
    assert.equal((await search(params, 2)).list[0].title, "配装9");
    assert.equal((await search({ ...params, keyword: "无结果" }, 1)).total, 0);
    const fallback = await applicationSearch()(params, 1);
    assert.equal(fallback.list[0].image, "https://cdn.jx3box.com/logo/logo-light/pz.svg");
});

test("魔盒旧赛事链接兼容活动，其他顶层不启用活动筛选", () => {
    assert.equal(readSearch("?type=box&scope=race").scope, "event");
    assert.equal(readSearch("?type=game&scope=event").scope, "");
    const query = { type: "box", scope: "race", q: "期刊", client: "origin" };
    const url = new URL(searchUrl("http://localhost/search/", query));
    assert.equal(url.searchParams.get("scope"), "event");
    assert.equal(url.searchParams.get("client"), "origin");
});

test("活动复用公开目录与专题年份，保留同名不同届次、预告、分页和精确年份跳转", async () => {
    const calls = [];
    const entries = [
        { name: "JBSCI期刊", link: "/event/jbsci" },
        { name: "年度大事件", link: "/event/bigbang" },
        { name: "剑三萌宠节", status: 0, tags: ["2027起"] },
        ...Array.from({ length: 10 }, (_, i) => ({ name: "同名", link: "/rank/", group: i + "月" })),
    ].map((row, id) => ({ id, start_time: "2025-12-31T16:00:00.000Z", poster: "/a.png", ...row }));
    const { searchEvents } = loadSource("service/event-search.js", {
        "@/utils/game-client": { getClientRoot: (c) => "https://" + c + ".jx3box.com/" },
        "@jx3box/jx3box-common/data/jx3box.json": { __cdn: "https://cdn.jx3box.com/" },
        "@jx3box/jx3box-common/js/api": {
            $cms: () => ({
                async get(path, { params }) {
                    calls.push(path);
                    let data;
                    if (path === "/api/cms/pvx/event") {
                        assert.equal(params._no_page, 1);
                        data = { list: entries };
                    } else if (path === "/api/cms/topic") {
                        assert.equal(params.type, "jbsci");
                        data = ["2023SCI", "2023SCI", "2025SCI", "slider"].map((subtype) => ({ subtype }));
                    } else if (path === "/api/cms/menu-group/bigbang_data") {
                        data = { menus: [{ year: "2024" }] };
                    }
                    return { data: { data } };
                },
            }),
        },
    });
    const search = (keyword, page = 1) => searchEvents({ keyword, client: "origin" }, page);
    assert.equal((await search("期刊")).total, 2);
    assert.equal((await search("2023年期刊")).list[0].url, "https://origin.jx3box.com/event/jbsci/#/?tab=articles&year=2023");
    assert.equal((await search("2024年度大事件")).list[0].url, "https://origin.jx3box.com/event/bigbang/#/?year=2024");
    assert.equal((await search("2027")).list[0].url, "https://origin.jx3box.com/event");
    assert.equal((await search("2026")).total, 10);
    assert.equal((await search("不存在")).total, 0);
    const results = [...(await search("活动")).list, ...(await search("活动", 2)).list];
    assert.equal(new Set(results.map((item) => item.rowKey)).size, 14);
    assert.equal(results[0].image, "https://cdn.jx3box.com/a.png");
    assert.equal(calls.length, 3);
});

test("魔盒五类同时启动，保留组内前三条，精确名称、UID 和应用简称优先", async () => {
    const { previewResult, runPreview } = loadSource("views/search/preview.js");
    const started = [];
    const rows = [];
    const samples = {
        author: { display_name: "浮烟", ID: 8 },
        team: { title: "浮烟" },
        namespace: { key: "浮烟" },
        app: { title: "应用", exact: true },
        event: { title: "浮烟" },
    };
    const groups = Object.entries(samples).map(([value, item]) => ({
        value,
        params: { scope: value, keyword: "浮烟" },
        request({ scope }) {
            started.push(scope);
            return { total: 4, list: [{}, {}, {}, item] };
        },
    }));
    runPreview(groups, (result) => rows.push(result));
    assert.deepEqual(started, Object.keys(samples));
    await Promise.resolve();
    assert.equal(rows.length, 5);
    for (const row of rows) {
        assert.equal(row.exact, true);
        assert.equal(row.items.length, 3);
        assert.equal(row.items[0], samples[row.value]);
    }
    const author = { value: "author", params: { scope: "author", keyword: "008" } };
    assert.equal(previewResult(author, { total: 1, list: [samples.author] }).exact, true);
});

test("综合搜索区分作者和主题，限制模型改写范围", async () => {
    const { planSearch, analyze } = await import("../src/views/search/intent/plan.mjs");
    const facts = analyze("浮烟以前写过哪些有关花间的攻略？");
    const plan = planSearch(facts);
    assert.equal(plan.author, "浮烟");
    assert.equal(plan.keyword, "花间");
    assert.equal(plan.type, "文章");
    assert.deepEqual(planSearch(facts, { type: "论坛", keyword: "浮烟" }), plan);
    const adventure = analyze("阴阳两界怎么做？");
    assert.equal(planSearch(adventure).keyword, "阴阳两界");
    assert.equal(planSearch(adventure, { type: "奇遇", keyword: "无关内容" }).keyword, "阴阳两界");
});

test("综合搜索按链接去重，优先精确命中并限制同类数量", () => {
    const { bestCards } = loadSource("views/search/localPlan.js");
    const rows = Array.from({ length: 6 }, (_, i) => ({
        title: "花间攻略" + i, url: "https://example.com/" + i, kind: "文章",
    }));
    const exact = { title: "花间", url: rows[0].url, kind: "百科" };
    const cards = bestCards([...rows, exact, { ...exact, url: "javascript:void(0)" }], "花间");
    assert.equal(cards[0], exact);
    assert.equal(cards.length, 4);
    assert.equal(new Set(cards.map((card) => card.url)).size, 4);
});

test("本地摘要仅使用已有卡片，模型输出无效时回退到首条资料", () => {
    const { summaryChoices, composeSummary } = loadSource("views/search/localPlan.js");
    const choices = summaryChoices([
        { kind: "奇遇", title: "阴阳两界", detail: "江湖资历达到3万点" },
        { kind: "成就", title: "阴阳两界", detail: "完成奇遇《阴阳两界》" },
    ]);
    assert.equal(composeSummary(choices, "99 伪造条件", ""), "奇遇「阴阳两界」：江湖资历达到3万点 [1]。");
    assert.match(composeSummary(choices, "2", ""), /完成奇遇.*\[2\]/);
});

async function localResults(imports = {}) {
    return loadSource("views/search/localResults.js", {
        "./localPlan": loadSource("views/search/localPlan.js"),
        "./query": loadSource("views/search/query.js"),
        "./intent/dictionary.mjs": await import("../src/views/search/intent/dictionary.mjs"),
        "./intent/lexicon.mjs": await import("../src/views/search/intent/lexicon.mjs"),
        ...imports,
    });
}

test("综合搜索将论坛类型与关键词分开，作者筛选使用 UID", async () => {
    const { planSearch, analyze } = await import("../src/views/search/intent/plan.mjs");
    const plan = (q, prediction) => planSearch(analyze(q), prediction);
    const query = plan("浮烟写的南宫伯的帖子");
    assert.equal(query.author, "浮烟");
    assert.equal(query.keyword, "南宫伯");
    assert.deepEqual(query.queries, [{ type: "post", scope: "forum", category: "" }]);
    assert.deepEqual(plan("浮烟发的关于南宫伯的帖子"), query);
    assert.equal(plan("浮烟写的南宫伯的回帖").queries[0].category, "回帖");
    assert.equal(plan("南宫伯的帖子").keyword, "南宫伯");
    assert.equal(plan("南宫伯的帖子").author, "");
    assert.equal(plan("浮烟写的南宫伯的帖子", { type: "论坛", keyword: "南宫" }).keyword, "南宫伯");
    const calls = [];
    const { retrieve } = await localResults({
        "@/service/box-search": { searchBox: async () => ({ list: [{ ID: 8, display_name: "浮烟" }] }) },
        "@/utils/game-client": { getClientRoot: () => "https://www.jx3box.com/" },
        "@jx3box/jx3box-common/js/utils": { authorLink: () => "/author/8" },
        "@/service/search": { getWorks: async (params) => {
            calls.push(params);
            return { list: [{ title: "含南宫伯的标题", label: "论坛", link: "community/topic/639" }] };
        } },
    });
    const { signal } = new AbortController();
    const result = await retrieve(query, signal);
    assert.deepEqual(calls, [{ q: "南宫伯", client: "std", scope: "forum", filter_author: "8", signal }]);
    assert.equal(result.cards[0].kind, "论坛");
    assert.equal(result.failed, false);
});

test("意图类型只映射到可用的作品、魔盒、游戏及旧版入口", async () => {
    const { routes, synonyms } = await import("../src/views/search/intent/dictionary.mjs");
    const { gameEntities } = loadSource("views/search/query.js");
    const { boxTypes } = loadSource("service/box-search.js", { "./search": {} });
    const byTab = (tab) =>
        new Set(
            Object.values(routes)
                .filter((x) => x.type === tab)
                .map((x) => x.scope)
                .filter(Boolean)
        );
    assert.deepEqual(byTab("game"), new Set(gameEntities("std").map((x) => x.value)));
    assert.deepEqual(byTab("box"), new Set(Object.keys(boxTypes)));
    assert.deepEqual(
        byTab("post"),
        new Set([
            "article",
            "wiki",
            "forum",
            "appearance",
            "exam",
            "fun",
            "collection",
            "pz",
            "dbm",
            "battle",
            "legacy",
        ])
    );
    for (const { type, scope } of Object.values(routes)) {
        const query = readSearch("?type=" + type + "&scope=" + scope);
        assert.equal(query.type, type);
        assert.equal(query.scope, scope);
    }
    for (const key of Object.keys(synonyms)) assert.ok(Object.hasOwn(routes, key));
});

test("只查作者的宏时用昵称和宏库分类，明确主题则保留原词，作者丢失或重名不放宽", async () => {
    const { planSearch, analyze } = await import("../src/views/search/intent/plan.mjs");
    const calls = [];
    let list = [{ ID: 8, display_name: "浮烟" }];
    const { retrieve } = await localResults({
        "@/service/box-search": { searchBox: async () => ({ list }) },
        "@/utils/game-client": { getClientRoot: () => "https://www.jx3box.com/" },
        "@jx3box/jx3box-common/js/utils": { authorLink: (id) => "/author/" + id },
        "@/service/search": {
            getWorks: async (params) => {
                calls.push(params);
                return { list: [{ title: "十八手莫问", label: "文章", link: "macro/1234" }] };
            },
        },
    });
    const { signal } = new AbortController();
    const search = (q) => retrieve(planSearch(analyze(q)), signal);
    await search("浮烟写过哪些宏");
    await search("UID 8的冰心宏");
    await search("浮烟回复过的南宫伯的帖子");
    assert.deepEqual(
        calls.map((x) => [x.q, x.filter_author, x.filter_category]),
        [
            ["浮烟", "8", "宏库"],
            ["冰心", "8", "宏库"],
            ["南宫伯", "8", "回帖"],
        ]
    );
    list = [{ ID: 8, display_name: "浮烟说" }];
    assert.equal((await search("浮烟写过哪些宏")).missing, "author");
    list = [8, 9].map((ID) => ({ ID, display_name: "浮烟" }));
    assert.equal((await search("浮烟写过哪些宏")).missing, "ambiguous");
    assert.equal(calls.length, 3);
});

test("时间筛选以北京时间划分自然年，跨页只收录指定年份，结果不完整时有标记", async () => {
    const { planSearch, analyze } = await import("../src/views/search/intent/plan.mjs");
    const calls = [];
    const { retrieve, timeWindow } = await localResults({
        "@/utils/game-client": { getClientRoot: () => "https://www.jx3box.com/" },
        "@/service/search": {
            getWorks: async (params, page) => {
                calls.push(params);
                const updated_at = page === 3 ? "2024-12-31T15:59:59Z" : "2024-12-31T16:00:00Z";
                return { total: 8, per: 1, list: [{ title: "花间攻略", updated_at, link: "bps/" + page }] };
            },
        },
    });
    const now = Date.parse("2024-12-31T16:10:00Z");
    const window = timeWindow({ year: "last" }, now);
    assert.deepEqual(window, {
        start: Date.parse("2023-12-31T16:00:00Z") / 1000,
        end: Date.parse("2024-12-31T16:00:00Z") / 1000,
    });
    assert.deepEqual(timeWindow({ days: 7 }, now), { start: now / 1000 - 7 * 86400 });
    const result = await retrieve(planSearch(analyze("2024年的花间攻略")), new AbortController().signal);
    assert.equal(result.partial, true);
    assert.equal(calls.length, 5);
    assert.equal(calls[0].filter_start_time, window.start);
    assert.deepEqual(
        result.cards.map((x) => x.url),
        ["https://www.jx3box.com/bps/3"]
    );
});

test("综合搜索精确技能 ID 无有效匹配时重试原名，详情链接保留端别和等级", async () => {
    const { planSearch, analyze } = await import("../src/views/search/intent/plan.mjs");
    const calls = [];
    const { retrieve } = await localResults({
        "@/utils/game-client": { getClientRoot: () => "https://www.jx3box.com/" },
        "@jx3box/jx3box-common/js/utils": { extractTextContent: () => [] },
        "@/service/database-search": {
            searchDatabase: async ({ keyword }) => {
                calls.push(keyword);
                return {
                    list: [{ Name: calls.length === 1 ? "同名变体" : "商阳指", SkillID: 180, Level: 0, is_mobile: 0 }],
                };
            },
        },
    });
    const result = await retrieve(planSearch(analyze("商阳指")), new AbortController().signal);
    assert.deepEqual(calls, ["180", "商阳指"]);
    assert.match(result.cards[0].url, /query=180&level=0&is_mobile=0/);
});

test("单个来源失败仍返回其他卡片，取消查询时不再发起检索", async () => {
    const { planSearch, analyze } = await import("../src/views/search/intent/plan.mjs");
    const calls = [];
    const { retrieve } = await localResults({
        "@/utils/common": { getPostLink: (kind, id) => "https://www.jx3box.com/" + kind + "/" + id },
        "@/service/search": {
            getGameResults: async ({ kind }) => {
                calls.push(kind);
                return { list: [{ dwID: 3, szName: "阴阳两界", szFront: "前置" }] };
            },
            getWorks: async ({ scope }) => {
                calls.push(scope);
                if (scope === "wiki") throw Error("服务离线");
                return { list: [] };
            },
        },
    });
    const controller = new AbortController();
    const query = planSearch(analyze("阴阳两界怎么触发"));
    const result = await retrieve(query, controller.signal);
    assert.equal(result.cards[0].url, "https://www.jx3box.com/adventure/3");
    assert.equal(result.failed, true);
    controller.abort();
    await assert.rejects(retrieve(query, controller.signal), { name: "AbortError" });
    assert.deepEqual(calls, ["adventure", "wiki", "article"]);
});

test("心法俗称仅在无命中时重试一次，失败时不切换到无关接口", async () => {
    const { planSearch, analyze } = await import("../src/views/search/intent/plan.mjs");
    const calls = [];
    const { retrieve } = await localResults({
        "@/service/search": {
            getWorks: async (params) => {
                calls.push(params.q);
                return { list: [] };
            },
        },
    });
    await retrieve(planSearch(analyze("奶花攻略")), new AbortController().signal);
    assert.deepEqual(calls, ["奶花", "离经易道"]);
});

test("模型试运行失败保留旧版，切换成功才清理专属缓存，拒绝损坏的文件", async (t) => {
    // 用小文件模拟 OPFS，写入关闭前保留原始内容。
    function directory(entries = new Map()) {
        const get = (name, options, create) => {
            if (!entries.has(name) && options?.create) entries.set(name, create());
            if (!entries.has(name)) throw new DOMException(name, "NotFoundError");
            return entries.get(name);
        };
        return {
            kind: "directory",
            entries: () => entries.entries(),
            removeEntry: async (name) => entries.delete(name),
            getDirectoryHandle: async (name, opts) => get(name, opts, () => directory()),
            getFileHandle: async (name, opts) => get(name, opts, () => {
                let file = new Blob();
                return {
                    getFile: async () => file,
                    createWritable: async () => {
                        const chunks = [];
                        return new WritableStream({
                            write: (chunk) => chunks.push(chunk),
                            close: () => { file = new Blob(chunks); },
                        });
                    },
                };
            }),
        };
    }
    const digest = require("node:crypto").createHash("sha256").update("abc").digest("hex");
    const legacyModel = { version: "v1", files: [["test", 3, digest]], dtype: "q4" };
    const { activateModel } = loadSource("views/search/localModelStore.js", {
        "./localModelConfig": { legacyModel },
    });
    const root = directory();
    const original = "jx3box-qwen-q4-22942cb7";
    await root.getDirectoryHandle("unrelated", { create: true });
    const old = await root.getDirectoryHandle(original, { create: true });
    const file = await old.getFileHandle("test", { create: true });
    await new Blob(["abc"]).stream().pipeTo(await file.createWritable());
    const initialize = async (model) => model.version;
    assert.equal(await activateModel(root, legacyModel, initialize), "v1");
    const target = { ...legacyModel, version: "v2" };
    {
        t.mock.method(console, "warn", () => {});
        assert.equal(await activateModel(root, target, async (model) => {
            if (model.version === "v2") throw new Error("试运行失败");
            return model.version;
        }), "v1");
        assert.equal(await root.getDirectoryHandle(original), old);
        await assert.rejects(root.getDirectoryHandle("jx3box-search-model-v2"), { name: "NotFoundError" });
    }
    assert.equal(await activateModel(root, target, async (model) => {
        assert.equal(await root.getDirectoryHandle(original), old);
        return model.version;
    }), "v2");
    await assert.rejects(root.getDirectoryHandle(original), { name: "NotFoundError" });
    assert.ok(await root.getDirectoryHandle("unrelated"));
    const current = await root.getDirectoryHandle("jx3box-search-model-v2");
    const corrupt = await current.getFileHandle("test");
    await new Blob(["bad"]).stream().pipeTo(await corrupt.createWritable());
    const location = Object.getOwnPropertyDescriptor(globalThis, "location");
    try {
        globalThis.location = { origin: "http://localhost" };
        t.mock.method(globalThis, "fetch", async () => new Response("bad"));
        await assert.rejects(activateModel(root, { ...target, baseUrl: "/test/" }, initialize), /模型文件校验失败/);
    } finally {
        if (location) Object.defineProperty(globalThis, "location", location);
        else delete globalThis.location;
    }
});

test("所有页签同词重复提交逐次计数，筛选、预览和空词不计，统计失败不阻塞", async (t) => {
    const calls = [];
    const service = loadSource("service/search.js", {
        "@jx3box/jx3box-common/js/api": {
            $cms: () => ({
                post(url, body) {
                    calls.push([url, body]);
                    return Promise.reject(new Error("offline"));
                },
            }),
        },
    });
    const page = searchCenter({ historyOwner: () => 0 }, service);
    const previous = { location: globalThis.location, window: globalThis.window };
    t.after(() => Object.assign(globalThis, previous));
    globalThis.window = { scrollTo() {}, history: { pushState() {} } };
    for (const loggedIn of [true, false]) {
        for (const type of ["all", "post", "box", "game", "classic", "wiki", "google"]) {
            const query = { q: "测试", type, client: "std", scope: "" };
            globalThis.location = { href: searchUrl("https://example.org/search", query) };
            const vm = { ...page.methods, ...query, query, loggedIn, history: { owner: 0, change() {} }, syncLocation() {} };
            vm.navigate({ q: query.q });
            vm.navigate({ q: query.q });
            vm.navigate({ scope: "author" });
            vm.navigate({ q: "" });
            vm.trackingPreview = true;
            vm.navigate({ q: query.q });
            assert.deepEqual(calls.splice(0), [1, 2].map(() => ["/api/cms/search/demand", { q: query.q }]));
        }
    }
    await new Promise(resolve => setImmediate(resolve));
});
