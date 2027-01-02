// 方案评审用的小样。只引用公开的游戏数据与栏目，不参与产品打包。
import yy from "./assets/yy.png";
import ss from "./assets/ss.png";
import book from "./assets/icon.png";
import school from "./assets/school.png";
import hj from "./assets/hj.png";
import lj from "./assets/lj.png";

import jx3box from "@jx3box/jx3box-common/data/jx3box.json";

export function destination(path, client) {
    if (client === "origin" && path.startsWith("/pvx/partner/")) return new URL(path, jx3box.__OriginRoot).href;
    return new URL(path, jx3box.__Root).href;
}
const mapImage = (id) => jx3box.__imgPath + "map/maps/map_" + id + "_0.png";
const icon = (id) => "https://icon.jx3box.com/icon/" + id + ".png";
const skill = (id, level = 0, type = "skill") =>
    "/app/database/?type=" +
    type +
    "&query=" +
    id +
    "&level=" +
    level +
    "&client=std" +
    (type === "skill" ? "&is_mobile=0" : "");
const kf = (name) => "/bps/raw?subtype=" + encodeURIComponent(name);
const item = (id, iconId, title, meta) => ({
    image: icon(iconId),
    title,
    meta,
    type: "物品",
    link: "/item/view/" + id,
});
function event(name, id, aid, image, desc, others) {
    return {
        items: [
            {
                type: "奇遇",
                title: name,
                label: "绝世奇遇",
                theme: "adventure",
                image,
                facts: ["前置条件", "任务流程"],
                guide: "/adventure/" + id + "#guide",
                desc,
                destination: "奇遇大全",
                link: "/adventure/" + id,
            },
            {
                type: "成就",
                title: name,
                theme: "achievement",
                image: book,
                facts: ["40 点资历", "足迹", "江湖奇遇"],
                desc: "完成奇遇《" + name + "》。",
                id: aid,
                destination: "成就百科",
                link: "/cj/view/" + aid,
            },
        ],
        group: "奇遇奖励",
        others,
    };
}
export const examples = {
    阴阳两界: event(
        "阴阳两界",
        3,
        4607,
        yy,
        "江湖资历达到 3 万点，并完成「日行一善」成就或枫华谷战乱「未完结」任务。",
        [
            { ...item("8_13868", 1897, "霸红尘", "坐骑"), type: "坐骑", link: "/horse/8_13868?type=1" },
            item("5_23673", 1241, "缘定阴阳", "称号"),
            item("8_13791", 6978, "阴阳剑", "背部挂件"),
        ]
    ),
    三山四海: event(
        "三山四海",
        1,
        4605,
        ss,
        "江湖资历达到 2 万点，觅宝会声望达到敬重，并集齐四件指定宝物中的任意两件。",
        [
            item("8_13908", 6979, "葫芦", "宠物"),
            item("8_13797", 6986, "泥人·丢丢", "腰部挂件"),
            item("5_23841", 7007, "举高高", "表情动作"),
            item("8_13798", 6770, "漆夜·栽火莲", "披风"),
        ]
    ),
    阴阳剑: {
        items: [
            {
                type: "外观",
                title: "阴阳剑",
                theme: "exterior",
                image: icon(6978),
                facts: ["背部挂件", "外观编号 395"],
                desc: "来自绝世奇遇「阴阳两界」。",
                destination: "外观大全",
                link: "/exterior/?id=pendant_395",
            },
            {
                type: "物品",
                title: "阴阳剑",
                theme: "item",
                image: icon(6978),
                facts: ["背部挂件", "450 品"],
                id: "8_13791",
                desc: "恍惚中记得这似是一把曾斩向过猛将鬼魂的剑。",
                destination: "物品百科",
                link: "/item/view/8_13791",
            },
        ],
        alternatives: [396, 397, 398, 399].map((id, i) => ({
            key: id,
            image: icon([6977, 6975, 6976, 6975][i]),
            itemId: "8_" + (13792 + i),
        })),
        group: "关联奇遇与成就",
        others: [
            { type: "奇遇", title: "阴阳两界", meta: "绝世奇遇 · 奖励来源", image: yy, link: "/adventure/3" },
            { type: "成就", title: "阴阳两界", meta: "成就 · 40 点资历", image: book, link: "/cj/view/4607" },
        ],
    },
    稻香村: {
        items: [
            {
                type: "地图",
                title: "稻香村",
                image: mapImage(653),
                theme: "map",
                facts: ["淮南道", "野外场景"],
                desc: "任务等级 1–6 级，怪物等级 15–19 级。",
                id: 653,
                destination: "地图工具",
                link: "/app/design/map?mapId=653",
            },
            {
                type: "地图",
                title: "稻香村·前尘",
                image: mapImage(1),
                theme: "map",
                facts: ["淮南道", "野外场景"],
                id: 1,
                destination: "地图工具",
                link: "/app/design/map?mapId=1",
            },
            {
                type: "成就",
                title: "稻香村的亭顶",
                theme: "achievement",
                image: icon(2127),
                facts: ["20 点资历"],
                desc: "跳上稻香村·前尘篱笆外的破亭顶。",
                id: 382,
                destination: "成就百科",
                link: "/cj/view/382",
            },
        ],
        group: "人物与交互物",
        others: [
            {
                type: "NPC",
                title: "刘小刀",
                image: icon(109),
                meta: "NPC · 稻香村村民",
                link: "/app/database/?type=npc&query=300340&client=std",
            },
            {
                type: "交互物",
                title: "宝箱",
                image: icon(10909),
                meta: "交互物 · 稻香村_桃园非梦",
                link: "/app/database/?type=doodad&query=30015&client=std",
            },
        ],
    },
    万花: {
        items: [
            {
                type: "门派",
                title: "万花",
                image: school,
                theme: "school",
                desc: "以笔为兵，兼擅医术。花间游主修混元内功，离经易道以治疗见长。",
                facts: ["花间游", "离经易道"],
                destination: "门派概览",
                link: "/bps/school?schoolId=2",
            },
            {
                type: "地图",
                title: "万花",
                image: mapImage(2),
                theme: "map",
                facts: ["山南东道", "门派地图"],
                desc: "万花谷 · 可采集铜矿、锡矿、芍药、千里香、川贝等。",
                id: 2,
                destination: "地图工具",
                link: "/app/design/map?mapId=2",
            },
            {
                type: "地图",
                title: "万花·乱世",
                image: mapImage(473),
                theme: "map",
                facts: ["村镇地图"],
                id: 473,
                destination: "地图工具",
                link: "/app/design/map?mapId=473",
            },
        ],
        group: "门派心法",
        others: [
            { type: "心法", title: "花间游", image: hj, meta: "混元内功 · 输出", link: kf("花间游") },
            { type: "心法", title: "离经易道", image: lj, meta: "治疗", link: kf("离经易道") },
        ],
    },
    商阳指: {
        items: [
            {
                type: "技能",
                title: "商阳指",
                image: icon(1514),
                theme: "skill",
                facts: ["万花", "点穴截脉", "最高 29 级"],
                id: 180,
                desc: "对目标造成混元内功伤害，并附加持续伤害效果。",
                destination: "剑三数据库",
                link: skill(180),
            },
            {
                type: "Buff",
                title: "商阳指",
                image: icon(1514),
                theme: "buff",
                facts: ["29 级", "每 3 秒生效一次", "共 6 次"],
                id: 666,
                desc: "持续伤害效果，基础持续时间 18 秒，最多叠加 1 层。",
                destination: "剑三数据库",
                link: skill(666, 29, "buff"),
            },
        ],
        group: "技能关联",
        others: [],
        chain: [
            { id: "180", name: "商阳指", type: "技能", link: skill(180) },
            {
                id: "40087",
                name: "商阳指正常DOT",
                type: "子技能",
                link: "/app/database/?type=skill&query=40087&client=std&is_mobile=0",
            },
            { id: "666", name: "商阳指", type: "Buff", link: skill(666, 29, "buff") },
        ],
    },
};

// 详情不完整的对象只给出所属栏目，未提供入口的样例只读。
export const groups = [
    { title: "收集与奇遇", cards: ["阴阳两界", "三山四海"] },
    {
        title: "物品与外观",
        cards: ["阴阳剑"],
        rows: [
            ["装备", "金箍棒 · 棍类", "/item/view/6_1"],
            ["装备套装", "南皇套装 · 部件与套装效果"],
            ["附魔", "武器附魔 · 内功攻击"],
            ["五彩石", "会心 · 会效 · 破防"],
            ["五行石与精炼", "六级五行石 · 强化装备"],
        ],
    },
    {
        title: "人物与世界",
        cards: ["稻香村"],
        rows: [
            ["任务", "孤照", "/quest/view/31999"],
            ["任务链", "稻香村 · 新手引导"],
            ["探索点", "稻香村的亭顶", "/cj/view/382"],
            ["碑铭", "碑文拓印 · 纯阳宫"],
            ["NPC 商店", "杂货商 · 日常用品"],
            ["商城商品", "背部挂件 · 同款外观", "/exterior/?id=pendant_395"],
        ],
    },
    {
        title: "门派与武学",
        cards: ["万花", "商阳指"],
        rows: [
            ["秘籍", "花间游 · 秘籍大全", "/bps/recipe?subtype=花间游"],
            ["奇穴", "花间游 · 奇穴模拟器", "/macro/talent"],
            ["镇派", "万花 · 镇派模拟器", "/macro/talent2"],
            ["武学套路", "点穴截脉", "/bps/raw?subtype=花间游"],
            ["技能事件与调息", "商阳指 · 施放与持续效果", "/app/database/?type=skill&query=180&client=std"],
            ["脚本和公共依赖", "商阳指 · 技能关联"],
        ],
    },
    {
        title: "副本与掉落",
        rows: [
            ["秘境／副本", "大阳津", "/fb/story?fb_name=大阳津"],
            ["首领", "烛鳞官", "/fb/drop?fb_name=大阳津&mapid=844&boss=烛鳞官"],
            ["首领技能与阶段", "烛鳞官 · 第一阶段"],
            ["掉落", "大阳津 · 首领掉落", "/fb/drop?fb_name=大阳津&mapid=844&boss=烛鳞官"],
            ["百战异闻录", "首领图鉴", "/fb/baizhan?tab=boss"],
            ["八荒衡鉴", "秘技一览", "/fb/bahuang?tab=arcane"],
        ],
    },
    {
        title: "图鉴与剧情",
        rows: [
            ["跟宠", "瓜皮", "/pet/338"],
            ["声望势力", "觅宝会", "/reputation/"],
            ["侠客", "康宴别", "/pvx/partner/1"],
            ["书籍篇章", "初日", "/book/48_3"],
            ["任务章节", "风起稻香", "/pvx/questsection/1"],
        ],
    },
    {
        title: "家园和生活技艺",
        rows: [
            ["家具", "繁花菖蒲", "/furniture/400000020"],
            ["家具套装", "庭院花景 · 陈设组合"],
            ["家园地图", "广陵邑", "/homeland/maps?map_id=455"],
            ["宅地", "广陵邑 · 临水地块", "/homeland/maps?map_id=455"],
            ["生活技艺配方", "烹饪 · 菜谱", "/pvg/manufacture?tab=cooking"],
            ["采集资源", "万花谷 · 芍药", "/app/design/map?mapId=2"],
            ["花卉与花价", "菖蒲 · 花卉一览", "/homeland/flower"],
        ],
    },
    {
        title: "竞技与阵营",
        rows: [
            ["扬刀大会卡牌", "技能卡牌", "/pvp/arenatower"],
            ["扬刀大会回合", "第三回合 · 阵容", "/pvp/arenatower"],
            ["绝境战场道具与技能", "龙门绝境 · 心法技能", "/pvp/desert"],
            ["阵营据点", "昆仑 · 阵营沙盘", "/pvp/sandbox"],
        ],
    },
    {
        title: "玩法与知识",
        rows: [
            ["公共日常", "茶馆奇缘 · 日常任务"],
            ["资料片", "苍生铸世", "/topic/cangshengzhushi"],
            ["玩法与术语", "裴放后继有人", "/knowledge/view/1921"],
            ["科举题目", "科举 · 江湖常识", "/keju/"],
            ["游戏节日与限时玩法", "花朝节 · 节日玩法"],
            ["图标与素材", "技能图标 · 商阳指", "/app/design/icon"],
            ["游戏表情", "表情图鉴", "/app/design/emotion"],
            ["时效资料", "今日大战 · 日历示例"],
        ],
    },
];
