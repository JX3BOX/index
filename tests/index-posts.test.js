const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const test = require("node:test");
const { transformSync } = require("@babel/core");
const transformModulesCommonjs = require("@babel/plugin-transform-modules-commonjs");
const { parse } = require("@vue/compiler-sfc");

const root = path.resolve(__dirname, "..");
const postsPath = path.join(root, "src/views/index/components/posts.vue");
const source = fs.readFileSync(postsPath, "utf8");
const script = parse(source, { filename: postsPath }).descriptor.script.content;
const compiled = transformSync(script, {
    babelrc: false,
    configFile: false,
    plugins: [transformModulesCommonjs],
}).code;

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
    window: { innerWidth: 1440 },
    location: { search: "", pathname: "/" },
    URLSearchParams,
});

const moduleMocks = {
    "@/utils/observability": { captureException() {} },
    "@/service/index": { getPosts: async () => ({}), getFeedList: async () => ({}) },
    "@/service/community": { getTopicBucket: async () => ({}), getMixLatest: async () => ({}) },
    "@jx3box/jx3box-common/js/utils": {
        ...commonUtilsModule.exports,
        showAvatar: (url) => (url ? `avatar:${url}` : "avatar:default"),
    },
    "@/utils/moment": { showRecently: (val) => val },
    "@jx3box/jx3box-emotion": class {
        constructor(text) {
            this.text = text;
        }
        async _renderHTML() {
            return this.text;
        }
    },
    "@jx3box/jx3box-common/js/user": { isLogin: () => true },
    "@jx3box/jx3box-common/data/jx3box.json": jx3boxData,
};

const mod = { exports: {} };
vm.runInNewContext(compiled, {
    module: mod,
    exports: mod.exports,
    require: (id) => {
        if (Object.prototype.hasOwnProperty.call(moduleMocks, id)) return moduleMocks[id];
        return require(id);
    },
    console,
});

const component = mod.exports.default;

function createContext() {
    const translations = {
        "index.posts.anonymous": "匿名",
        "index.posts.noTitle": "无标题",
        "index.posts.noContent": "暂无内容",
        "index.posts.discussion": "讨论",
        "index.posts.picture": "[图片]",
        "index.posts.reply": "回复",
    };
    return {
        categoryMap: { story: "江湖故事", discuz: "交流分享" },
        $t: (key) => translations[key] ?? key,
        formatCount: component.methods.formatCount,
        br2nl: component.methods.br2nl,
    };
}

test("normalizeFeedItem resolves dbm_pkg and other non-__postType feed links and labels (#5265)", () => {
    const ctx = createContext();

    const dbmPkg = component.methods.normalizeFeedItem.call(ctx, {
        id: 9001,
        post_id: 2778,
        post_type: "dbm_pkg",
        title: "萧玉衡的目标监控数据",
        author_info: { display_name: "萧玉衡", avatar: "https://cdn.jx3box.com/a.png" },
        updated_at: "2026-12-05 15:00:00",
    });
    assert.strictEqual(dbmPkg.link, "/dbm/pkg/2778");
    assert.strictEqual(dbmPkg.typeLabel, "数据包");
    assert.strictEqual(dbmPkg.authorName, "萧玉衡");

    const dbmVpk = component.methods.normalizeFeedItem.call(ctx, {
        id: 9002,
        post_id: 108,
        post_type: "dbm_vpk",
        title: "语音包测试",
        author_info: { display_name: "作者A" },
    });
    assert.strictEqual(dbmVpk.link, "/dbm/vpk/108");
    assert.strictEqual(dbmVpk.typeLabel, "语音包");

    const dbmItem = component.methods.normalizeFeedItem.call(ctx, {
        id: 9003,
        post_id: 456,
        post_type: "dbm_item",
        title: "元数据测试",
        author_info: { display_name: "作者B" },
    });
    assert.strictEqual(dbmItem.link, "/dbm/item/456");
    assert.strictEqual(dbmItem.typeLabel, "元数据");

    const face = component.methods.normalizeFeedItem.call(ctx, {
        id: 9004,
        post_id: 88,
        post_type: "face",
        title: "捏脸分享",
        author_info: { display_name: "作者C" },
    });
    assert.strictEqual(face.link, "/face/88");
    assert.strictEqual(face.typeLabel, "捏脸");

    const pz = component.methods.normalizeFeedItem.call(ctx, {
        id: 9005,
        post_id: 77,
        post_type: "pz",
        title: "配装方案",
        author_info: { display_name: "作者D" },
    });
    assert.strictEqual(pz.link, "/pz/view/77");
    assert.strictEqual(pz.typeLabel, "配装");

    const discuz = component.methods.normalizeFeedItem.call(ctx, {
        id: 9006,
        post_id: 66,
        post_type: "discuz",
        title: "茶馆讨论",
        author_info: { display_name: "作者E" },
    });
    assert.strictEqual(discuz.link, "/community/66");
    assert.strictEqual(discuz.typeLabel, "论坛");
});

test("normalizeCommunityTopic and normalizeCommunityReply mask anonymous authors (#5255)", async () => {
    const ctx = createContext();

    const anonTopic = component.methods.normalizeCommunityTopic.call(ctx, {
        id: 6658,
        category: "story",
        title: "念无盐「2026茶馆风月录」",
        anonymous: 1,
        user_id: 127733,
        ext_user_info: { display_name: "少侠291CF5", avatar: "https://cdn.jx3box.com/real.png" },
        created_at: "2026-12-01 16:00:00",
    });
    assert.strictEqual(anonTopic.authorName, "匿名");
    assert.strictEqual(anonTopic.avatar, "avatar:default");

    const normalTopic = component.methods.normalizeCommunityTopic.call(ctx, {
        id: 6659,
        category: "story",
        title: "普通帖子",
        anonymous: 0,
        user_id: 123,
        ext_user_info: { display_name: "花晚裳", avatar: "https://cdn.jx3box.com/normal.png" },
        created_at: "2026-12-01 17:00:00",
    });
    assert.strictEqual(normalTopic.authorName, "花晚裳");
    assert.strictEqual(normalTopic.avatar, "avatar:https://cdn.jx3box.com/normal.png");

    const anonReply = await component.methods.normalizeCommunityReply.call(ctx, {
        id: 8001,
        anonymous: 1,
        user_id: 127733,
        content: "匿名回复测试",
        topic: { id: 6658, category: "story", anonymous: 1, user_id: 127733 },
        ext_user_info: { display_name: "少侠291CF5", avatar: "https://cdn.jx3box.com/real.png" },
        created_at: "2026-12-01 18:00:00",
    });
    assert.strictEqual(anonReply.authorName, "匿名");
    assert.strictEqual(anonReply.avatar, "avatar:default");

    const anonOpReply = await component.methods.normalizeCommunityReply.call(ctx, {
        id: 8002,
        anonymous: 0,
        user_id: 0,
        content: "楼主匿名跟帖",
        topic: { id: 6658, category: "story", anonymous: 1, user_id: 0 },
        ext_user_info: { display_name: "少侠291CF5", avatar: "https://cdn.jx3box.com/real.png" },
        created_at: "2026-12-01 18:05:00",
    });
    assert.strictEqual(anonOpReply.authorName, "匿名");
    assert.strictEqual(anonOpReply.avatar, "avatar:default");

    const normalReplyOnAnonTopic = await component.methods.normalizeCommunityReply.call(ctx, {
        id: 8003,
        anonymous: 0,
        user_id: 99999,
        content: "普通路人回复",
        topic: { id: 6658, category: "story", anonymous: 1, user_id: 127733 },
        ext_user_info: { display_name: "倾茶茶", avatar: "https://cdn.jx3box.com/p.png" },
        created_at: "2026-12-01 18:10:00",
    });
    assert.strictEqual(normalReplyOnAnonTopic.authorName, "倾茶茶");
    assert.strictEqual(normalReplyOnAnonTopic.avatar, "avatar:https://cdn.jx3box.com/p.png");
});

test("normalizeWorkItem masks anonymous works with i18n label and default avatar", () => {
    const ctx = createContext();

    const anonWork = component.methods.normalizeWorkItem.call(ctx, {
        ID: 111001,
        post_type: "bbs",
        post_title: "匿名作品测试",
        anonymous: 1,
        post_modified: "2026-12-06 10:00:00",
        author_info: {
            display_name: "神秘侠士",
            user_avatar: "https://cdn.jx3box.com/leak.png",
        },
        views_count: 12,
        comment_count: 3,
    });
    assert.strictEqual(anonWork.authorName, "匿名");
    assert.strictEqual(anonWork.avatar, "avatar:default");

    const normalWork = component.methods.normalizeWorkItem.call(ctx, {
        ID: 111002,
        post_type: "bps",
        post_title: "公开作品测试",
        anonymous: 0,
        post_modified: "2026-12-06 10:05:00",
        author_info: {
            display_name: "秋风言",
            user_avatar: "https://cdn.jx3box.com/author.png",
        },
        views_count: 0,
        comment_count: 0,
    });
    assert.strictEqual(normalWork.authorName, "秋风言");
    assert.strictEqual(normalWork.avatar, "avatar:https://cdn.jx3box.com/author.png");
    assert.strictEqual(normalWork.viewText, "0");
    assert.strictEqual(normalWork.replyText, "0");
});
