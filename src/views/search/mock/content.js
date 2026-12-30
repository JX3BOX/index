// 开发预览用的公开条目和示例摘要。仅过滤本地数据，不发起搜索请求。
function post(name, title, link, category, author, updated_at, content = "", client = "std") {
    return { name, title, link, category, author, updated_at, content, client, mix_id: name + link };
}

const article = post(
    "wp_post",
    "奇遇几率增加器",
    "/tool/73748",
    "工具",
    "欧阳二雷",
    "2026-12-25",
    "一个分享奇遇经历和使用心得的魔盒小工具。",
    "all"
);
const topic = {
    ...post(
        "community_discussion_topic",
        "奇遇前置杂烩",
        "/community/topic/6359",
        "guide",
        "深瞳",
        "2026-11-09",
        "整理声望、资历和成就等前置条件，方便在做奇遇之前逐项核对。"
    ),
    convert_image: "https://cdn.jx3box.com/upload/post/2026/8/19/221793_8603459.jpg",
};
const macro = {
    ...post("wp_post_meta", "花间", "/macro/103214", "宏库", "秦江晚", "2025-10-31"),
    subcategory: "花间游",
    subtitle: "花间起手 · 技能顺序与宏说明",
};
const wiki = post(
    "wiki",
    "阴阳两界",
    "/cj/view/4607",
    "成就",
    "赦亡",
    "2026-11-13",
    "前置条件、奇遇触发方式，以及完成任务后如何领取奖励。"
);
const media = [
    post("pvxface", "花朝水", "/face/4099", "成女", "云意", "2024-12-25"),
    post("pvxbody", "无央 · 万灵成女体型", "/body/2388", "成女", "无央", "2023-10-31"),
    post("pvxjoke", "大闸蟹", "/joke/77954", "骚话", "花间王", "2025-10-01", "", "all"),
    {
        ...post("pvxemotions", "花萝水獭", "/emotion/3022", "趣图", "风来吴山", "2025-02-26", "", "all"),
        convert_image: "https://cdn.jx3box.com/upload/emotion/20250225_140284_IZ7CXQSM.jpg",
    },
];
const exams = [
    post("question_lib", "6月28日的本周战功榜中，排名第一的侠士的昵称是？", "/exam/question/1211", "单选题"),
    post("question_paper", "2026年剑网3高考缘起卷", "/exam/paper/145", "剑网3高考", null, null, "", "origin"),
];
const collection = post(
    "post_collection",
    "奇遇宠物集",
    "/collection/474",
    "小册",
    "不真道长",
    "2024-08-18",
    "收录宠物奇缘，按地图查阅触发地点和任务过程。"
);
const reply = post(
    "community_discussion_topic_reply",
    "回复 · 奇遇讨论",
    "/community/topic/6576",
    "交流分享",
    null,
    null,
    "奇遇来奇遇来奇遇四面八方来",
    "all"
);

const classic = [
    topic,
    wiki,
    article,
    macro,
    ...media,
    ...exams,
    collection,
    reply,
    post("mall", "花见 ✿ 评论皮肤", "/vip/mall/352", "评论皮肤", "JX3BOX", "2025-09-30", "会员专享 · 花见系列", "all"),
    post("community", "茶馆", "/community/", "交流分享", null, null, "剑网3玩家的交流与讨论区。", "all"),
];

// 版本按同一百科对象合并，切换时连同署名、摘要和详情地址一起更新。
const stacked = {
    ...wiki,
    versions: [
        ["54822", "赦亡", "2026-11-13", "苍生铸世版本更新后，调整了阅读等级相关的前置说明。"],
        ["54354", "猎弓", "2026-10-30", "补充新版本首日触发的装备情况和玩家记录。"],
        ["52938", "少侠3BFACD", "2026-07-19", "补充灵兽在地图上的位置，方便沿任务路线寻找。"],
    ].map(([id, author, updated_at, content]) => ({
        ...wiki,
        showAuthor: true,
        link: wiki.link + "/" + id,
        author,
        updated_at,
        content,
    })),
};
function example(label, name, title, link, category, content) {
    return { ...post(name, title, link, category, null, null, content), label };
}
const collections = [
    ["article", "文章", [article]],
    ["collection", "小册", [collection]],
    ["macro", "宏", [macro]],
    [
        "topic",
        "帖子",
        [
            topic,
            reply,
            example(
                "点评",
                "community_comment",
                "点评 · 奇遇前置杂烩",
                topic.link,
                "论坛",
                "前置条件按声望和资历分开看，查起来很方便。"
            ),
        ],
    ],
    [
        "wiki",
        "百科",
        [
            stacked,
            example("百科", "wiki", "阴阳剑", "/item/view/8_13791", "物品", "背部挂件的获取途径及相关奇遇。"),
            example("百科", "wiki", "孤照", "/quest/view/31999", "任务", "接取地点、对话顺序与完成条件。"),
            example("百科", "wiki", "裴放后继有人", "/knowledge/view/1921", "通识", "相关人物与江湖故事。"),
            example(
                "百科",
                "wiki",
                "听风吹雪",
                "/app/database/?type=skill&query=2663&client=std",
                "技能",
                "离经易道心法下的技能使用心得。"
            ),
        ],
    ],
    [
        "comment",
        "评论",
        [
            example("作品评论", "post_comment", "评论 · 花间", macro.link, "宏库", "起手这段应该放在哪个技能之前？"),
            example(
                "百科评论",
                "wiki_comment",
                "评论 · 阴阳两界",
                wiki.link,
                "成就",
                "按照攻略上的路线找到了最后一处位置。"
            ),
        ],
    ],
    ["pvx", "休闲", media],
    ["exam", "题库", exams],
];
export const workScopes = [{ value: "", label: "全部" }, ...collections.map(([value, label]) => ({ value, label }))];
export const featured = [topic, collection];

export function contentPreview(params) {
    const rows =
        params.scope === undefined
            ? classic
            : collections.filter(([key]) => !params.scope || key === params.scope).flatMap(([, , posts]) => posts);
    const fields = ["name", "client", "author", "category"];
    const list = rows.filter((item) => {
        if (params.filter_start_time && !(Date.parse(item.updated_at) >= params.filter_start_time * 1000)) return false;
        return fields.every(
            (key) => !params["filter_" + key] || params["filter_" + key].split(",").includes(item[key])
        );
    });
    const distribution = {};
    for (const key of fields) {
        distribution[key] = {};
        for (const row of list) {
            if (row[key]) distribution[key][row[key]] = (distribution[key][row[key]] || 0) + 1;
        }
    }
    return { list, per: list.length || 1, total: list.length, distribution };
}
