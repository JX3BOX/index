const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const { runInThisContext } = require("node:vm");
const { transformSync } = require("@babel/core");
const { parse } = require("vue/compiler-sfc");

function loadSource(file, imports = {}) {
    const source = readFileSync(join(__dirname, "../src", file), "utf8");
    const script = file.endsWith(".vue") ? parse(source).descriptor.script.content : source;
    const { code } = transformSync(script, {
        babelrc: false,
        configFile: false,
        plugins: [require("@babel/plugin-transform-modules-commonjs")],
    });
    const exports = {};
    runInThisContext(`(function(require, exports, localStorage) { ${code}\n })`)(
        (id) => imports[id],
        exports,
        imports.localStorage
    );
    return exports;
}

const { readSearch, searchUrl } = loadSource("views/search/query.js");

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
    assert.equal(readSearch("?type=post&scope=topic").scope, "topic");
    assert.equal(readSearch("?type=user&scope=topic").scope, "author");
    assert.equal(readSearch("?type=box&scope=topic").scope, "");
    assert.equal(readSearch("?type=box&scope=app").scope, "app");
    assert.equal(readSearch("?type=constructor").type, "all");
});

test("切换版本可覆盖缘起域名默认值，保留站内参数和关键词特殊字符", () => {
    const href = "https://origin.jx3box.com/search/?from=top&type=game&q=旧词";
    const query = { q: "奇遇 + & #", type: "game", scope: "equip", client: "std" };
    const next = new URL(searchUrl(href, query));
    assert.equal(next.searchParams.get("from"), "top");
    assert.deepEqual(readSearch(next.search, "origin"), query);
    const home = new URL(searchUrl(next, readSearch("")));
    for (const key of ["q", "scope", "type"]) assert.equal(home.searchParams.has(key), false);
});

test("作品复用站内 UGC 来源，旧版直连 GS，用户以原关键词请求 CMS", async () => {
    const calls = [];
    const requester = () => ({
        get(url, { params }) {
            calls.push({ url, ...params });
            return { data: { data: { hits: null, page: { total: 0, pageSize: 10 } } } };
        },
    });
    const api = loadSource("service/search.js", {
        "@jx3box/jx3box-common/js/api": { $next: requester, $cms: requester },
    });
    const empty = await api.getWorks({ q: "奇遇" }, 1);
    assert.deepEqual(empty.list, []);
    await api.getWorks({ q: "奇遇", scope: "topic" }, 2);
    await api.getClassic({ q: "奇遇", filter_client: "std" }, 3);
    await api.searchUsers({ keyword: "008" }, 1);
    await api.searchUsers({ keyword: "浮烟说" }, 2);
    assert.deepEqual(calls, [
        {
            url: "/api/search",
            q: "奇遇",
            filter_name:
                "wp_post,community_discussion_topic,community_discussion_topic_reply,wp_post_meta,wiki,post_collection,pvxface,pvxbody,pvxjoke,pvxemotions,question_lib,question_paper",
            pageIndex: 1,
        },
        { url: "/api/search", q: "奇遇", filter_name: "community_discussion_topic", pageIndex: 2 },
        { url: "/api/search", q: "奇遇", filter_client: "std", pageIndex: 3 },
        { url: "/api/cms/search/user", q: "008", page: 1 },
        { url: "/api/cms/search/user", q: "浮烟说", page: 2 },
    ]);
});

test("关键词按字面高亮，长签名保留命中上下文", () => {
    const { parts } = loadSource("views/search/Highlight.vue").default.computed;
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
