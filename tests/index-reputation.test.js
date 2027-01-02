const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");
const { transformSync } = require("@babel/core");
const transformModulesCommonjs = require("@babel/plugin-transform-modules-commonjs");
const { parse } = require("@vue/compiler-sfc");

const root = path.resolve(__dirname, "..");
const reputationPath = path.join(root, "src/views/index/components/world/reputation.vue");
const source = fs.readFileSync(reputationPath, "utf8");
const script = parse(source, { filename: reputationPath }).descriptor.script.content;
const compiled = transformSync(script, {
    babelrc: false,
    configFile: false,
    plugins: [transformModulesCommonjs],
}).code;

// Lightweight DOMParser matching the subset used by jx3box-common extractTextContent.
class MockDOMParser {
    parseFromString(html) {
        const spans = [];
        const spanRegex = /<span\s+([\s\S]*?)><\/span>/gi;
        let spanMatch;
        while ((spanMatch = spanRegex.exec(html)) !== null) {
            const attrSource = spanMatch[1] ?? "";
            const attributes = [];
            const attrRegex = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
            let attrMatch;
            while ((attrMatch = attrRegex.exec(attrSource)) !== null) {
                attributes.push({
                    name: attrMatch[1].toLowerCase(),
                    value: attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? "",
                });
            }
            spans.push({ attributes });
        }
        return {
            querySelectorAll(selector) {
                return selector === "span" ? spans : [];
            },
        };
    }
}

const jx3boxData = require("@jx3box/jx3box-common/data/jx3box.json");
const commonUtilsPath = require.resolve("@jx3box/jx3box-common/js/utils");
const commonUtilsCode = transformSync(fs.readFileSync(commonUtilsPath, "utf8"), {
    babelrc: false,
    configFile: false,
    plugins: [transformModulesCommonjs],
}).code;

const commonUtilsModule = { exports: {} };
vm.runInNewContext(commonUtilsCode, {
    module: commonUtilsModule,
    exports: commonUtilsModule.exports,
    require: (id) => {
        if (id.includes("jx3box.json")) return jx3boxData;
        if (id.includes("tvmap.json")) return {};
        return require(id);
    },
    console,
    DOMParser: MockDOMParser,
    window: { innerWidth: 1440 },
    location: { search: "", pathname: "/" },
    URLSearchParams,
});

function createStorage() {
    const store = new Map();
    return {
        getItem(key) {
            return store.has(key) ? store.get(key) : null;
        },
        setItem(key, value) {
            store.set(key, String(value));
        },
        removeItem(key) {
            store.delete(key);
        },
    };
}

function loadComponent({ getHomeReputation = async () => ({}), getItems = async () => ({}), sessionStorage = createStorage() } = {}) {
    const dayjsMock = {
        tz: () => ({
            format: () => "2026-12-26",
        }),
    };

    const moduleMocks = {
        "@/utils/observability": { captureException() {} },
        "@/utils/day": dayjsMock,
        "@/service/spider": { getHomeReputation, getItems },
        "@jx3box/jx3box-common/js/utils": commonUtilsModule.exports,
    };

    const warnings = [];
    const mod = { exports: {} };
    vm.runInNewContext(compiled, {
        module: mod,
        exports: mod.exports,
        require: (id) => {
            if (Object.prototype.hasOwnProperty.call(moduleMocks, id)) return moduleMocks[id];
            return require(id);
        },
        sessionStorage,
        console: {
            ...console,
            warn: (...args) => warnings.push(args),
        },
    });

    return { component: mod.exports.default, sessionStorage, warnings };
}

function createContext(component, overrides = {}) {
    return {
        date: "2026-12-26",
        reputation: {},
        $store: { state: { server: "梦江南" } },
        ...component.methods,
        ...overrides,
    };
}

test("formatDesc and formatDescLines clean multi-segment game Text tags (遗失的尊敬)", () => {
    const { component } = loadComponent();
    const ctx = createContext(component);
    const raw =
        '<Text>text="使用：选择提升指定势力一百点声望，获得“纸笺·玉樽”名帖后可选择兑换除滞散。\\\\\\n" font=105 </text>' +
        '<Text>text="此物在手，声望我有！举世尊敬，唾手可得！" font=100 </text>';

    assert.strictEqual(
        ctx.formatDesc(raw),
        "使用：选择提升指定势力一百点声望，获得“纸笺·玉樽”名帖后可选择兑换除滞散。\n此物在手，声望我有！举世尊敬，唾手可得！"
    );
    assert.deepStrictEqual(Array.from(ctx.formatDescLines(raw)), [
        "使用：选择提升指定势力一百点声望，获得“纸笺·玉樽”名帖后可选择兑换除滞散。",
        "此物在手，声望我有！举世尊敬，唾手可得！",
    ]);
});

test("formatDesc cleans single-segment game Text tags", () => {
    const { component } = loadComponent();
    const ctx = createContext(component);
    const raw = '<Text>text="使用：提升指定势力五十点声望。\\\\\\n" font=105 </text>';

    assert.strictEqual(ctx.formatDesc(raw), "使用：提升指定势力五十点声望。");
    assert.deepStrictEqual(Array.from(ctx.formatDescLines(raw)), ["使用：提升指定势力五十点声望。"]);
});

test("formatDesc preserves plain text and safely handles empty/nullish inputs", () => {
    const { component } = loadComponent();
    const ctx = createContext(component);

    assert.strictEqual(ctx.formatDesc("提升指定势力一百点声望。"), "提升指定势力一百点声望。");
    assert.deepStrictEqual(Array.from(ctx.formatDescLines("提升指定势力一百点声望。")), ["提升指定势力一百点声望。"]);
    assert.strictEqual(ctx.formatDesc(""), "");
    assert.strictEqual(ctx.formatDesc(null), "");
    assert.strictEqual(ctx.formatDesc(undefined), "");
    assert.deepStrictEqual(Array.from(ctx.formatDescLines(null)), []);
});

test("reputationList formats raw Text tags from legacy sessionStorage cache", () => {
    const raw =
        '<Text>text="使用：选择提升指定势力一百点声望，获得“纸笺·玉樽”名帖后可选择兑换除滞散。\\\\\\n" font=105 </text>' +
        '<Text>text="此物在手，声望我有！举世尊敬，唾手可得！" font=100 </text>';
    const storage = createStorage();
    storage.setItem(
        "index_reputation_items",
        JSON.stringify({
            date: "2026-12-26",
            list: [{ id: "5_1234", Name: "遗失的尊敬", IconID: 123, Quality: 4, Desc: raw }],
        })
    );

    const { component } = loadComponent({ sessionStorage: storage });
    const ctx = createContext(component);
    ctx.loadReputation();

    const list = component.computed.reputationList.call(ctx);
    assert.strictEqual(list.length, 1);
    assert.strictEqual(
        list[0].Desc,
        "使用：选择提升指定势力一百点声望，获得“纸笺·玉樽”名帖后可选择兑换除滞散。\n此物在手，声望我有！举世尊敬，唾手可得！"
    );
    assert.deepStrictEqual(Array.from(list[0].descLines), [
        "使用：选择提升指定势力一百点声望，获得“纸笺·玉樽”名帖后可选择兑换除滞散。",
        "此物在手，声望我有！举世尊敬，唾手可得！",
    ]);
});

test("loadReputation handles corrupt sessionStorage cache safely", async () => {
    const storage = createStorage();
    storage.setItem("index_reputation_items", "{invalid json");

    let called = false;
    const { component, warnings } = loadComponent({
        sessionStorage: storage,
        getHomeReputation: async () => {
            called = true;
            return { data: { data: { list: [] } } };
        },
    });
    const ctx = createContext(component);

    ctx.loadReputation();
    await new Promise((resolve) => setImmediate(resolve));

    assert.strictEqual(storage.getItem("index_reputation_items"), null);
    assert.strictEqual(warnings.length, 1);
    assert.strictEqual(called, true);
});

test("loadItems stores formatted Desc in sessionStorage", async () => {
    const raw = '<Text>text="使用：第一行\\\\\\n" font=105 </text><Text>text="第二行" font=100 </text>';
    const storage = createStorage();
    const { component } = loadComponent({
        sessionStorage: storage,
        getItems: async () => ({
            data: {
                list: [{ id: "5_1", Name: "声望·遗失的尊敬", IconID: 10, Quality: 3, Desc: raw }],
            },
        }),
    });
    const ctx = createContext(component);

    ctx.loadItems(["5_1"]);
    await new Promise((resolve) => setImmediate(resolve));

    const cached = JSON.parse(storage.getItem("index_reputation_items"));
    assert.strictEqual(cached.list[0].Name, "遗失的尊敬");
    assert.strictEqual(cached.list[0].Desc, "使用：第一行\n第二行");
});

test("report.vue does not render active reputation card", () => {
    const reportPath = path.join(root, "src/views/index/components/world/report.vue");
    const reportSource = fs.readFileSync(reportPath, "utf8");
    const template = parse(reportSource, { filename: reportPath }).descriptor.template?.content ?? "";
    const withoutComments = template.replace(/<!--[\s\S]*?-->/g, "");

    assert.strictEqual(/<reputation\b/i.test(withoutComments), false);
});
