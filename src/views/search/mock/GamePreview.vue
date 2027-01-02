<template>
    <section class="m-search-game-preview">
        <div class="m-search-toolbar">
            <h2>游戏资料</h2>
            <el-select v-model="selected" aria-label="游戏分类">
                <el-option label="全部分类" value="全部分类" />
                <el-option v-for="kind in gameEntities" :key="kind.value" :label="kind.label" :value="kind.value" />
                <el-option v-for="group in groups" :key="group.title" :value="group.title" :label="group.title" />
            </el-select>
        </div>
        <div v-if="entity" class="m-search-game">
            <DatabaseResult
                v-if="entity.database"
                :entity="entity"
                :item="samples[selected]"
                :keyword="keyword"
                :client="client"
            />
            <WikiResult
                v-else-if="entity.wiki"
                :item="samples[selected]"
                :kind="selected"
                :keyword="keyword"
                :client="client"
            />
            <PvxResult
                v-else-if="samples[selected]"
                :item="samples[selected]"
                :kind="selected"
                :label="entity.label"
                :keyword="keyword"
                :client="client"
            />
            <AdventureResult v-else :item="adventure" :keyword="keyword" :client="client" />
        </div>
        <section v-for="group in visibleGroups" :key="group.title" class="m-search-game-category">
            <h3 v-if="selected === '全部分类'">{{ group.title }}</h3>
            <GameCards v-for="key in group.cards" :key="key" :example="examples[key]" :keyword="keyword" />
            <div v-if="group.rows" class="m-search-records">
                <component
                    v-for="[kind, title, link] in group.rows"
                    :key="kind"
                    :is="link ? 'a' : 'div'"
                    :data-kind="kind"
                    :href="link ? destination(link, client) : null"
                    :target="link ? '_blank' : null"
                    :rel="link ? 'noopener' : null"
                >
                    <div>
                        <span>{{ kind }}</span
                        ><strong><Highlight :text="title" :keyword="keyword" /></strong>
                    </div>
                    <el-icon v-if="link"><TopRight /></el-icon>
                </component>
            </div>
        </section>
    </section>
</template>
<script>
import { TopRight } from "@element-plus/icons-vue";
import Highlight from "../Highlight.vue";
import { groups, examples, destination } from "./game";
import WikiResult from "../WikiResult.vue";
import DatabaseResult from "../DatabaseResult.vue";
import { gameEntities } from "../query";
import PvxResult from "../PvxResult.vue";
import AdventureResult from "../AdventureResult.vue";
import GameCards from "./GameCards.vue";
export default {
    name: "GamePreview",
    components: { DatabaseResult, WikiResult, PvxResult, AdventureResult, GameCards, Highlight, TopRight },
    props: { keyword: String, scope: String, client: String },
    data() {
        return {
            examples,
            selected: gameEntities(this.client).some(
                (kind) => kind.value === this.scope
            )
                ? this.scope
                : "全部分类",
            samples: {
                map: { ID: 653, MapName: "稻香村", Tip: "稻香村，淮南道 · 野外场景" },
                emotion: {
                    group_id: 1, group_name: "萌鸡", count: 18,
                    previews: [{ key: "#b害羞", filename: "萌鸡/1_95__b害羞.gif" }],
                },
                buff: { BuffID: 666, Level: 30, Name: "商阳指", IconID: 23571, Desc: "每3秒受到混元性内功伤害" },
                skill: { SkillID: 180, Level: 0, is_mobile: 0, IconID: 1514, Name: "商阳指", Desc: "恢复5点墨意。" },
                npc: { ID: 142028, Name: "李白", Level: 50, MapName: "世界奇遇" },
                doodad: { ID: 30015, Name: "宝箱", Level: 1, MapName: "稻香村_桃园非梦", BarText: "开启宝箱" },
                achievement: { ID: 4607, Name: "阴阳两界", Point: 40, IconID: 244, Desc: "完成奇遇《阴阳两界》。" },
                item: {
                    id: "8_13795",
                    Name: "阴阳剑",
                    IconID: 6975,
                    Desc: "恍惚中记得这似是一把曾斩向过猛将鬼魂的剑。",
                },
                quest: { id: 31999, name: "孤照", map: "磐渊", level: 48, target: "前往古剑台获得欧冶子剑灵的认可。" },
                exterior: { key: "pendant_399", name: "阴阳剑", icon_id: 6975, description: "奇遇·阴阳两界。" },
                pet: { Index: 338, Name: "瓜皮", IconID: 13303, OutputDes: "获取线索：福地洞天，云中幽谷。" },
                furniture: {
                    dwID: 400000020,
                    szName: "繁花菖蒲",
                    szSource: "端午节活动",
                    Path: "ui/Image/Homeland/data/source/Home/vegetation/Brush/B_M_Iris01_01_HD.srt.tga",
                },
                partner: {
                    dwID: 1,
                    szName: "康宴别",
                    Kungfu: { name: "防御" },
                    szNickName: "易筋经",
                    szSmallAvatarPath: "ui/Image/Partner/SmallAvatar/KangYanBie.tga",
                },
                reputation: {
                    dwForceID: 75,
                    szName: "觅宝会",
                    GroupName: "江湖势力",
                    szIconPath: "icon/mibaohui.tga",
                    szDesc: "游走于大唐各地，专门搜集天下各类宝物的神秘组织。",
                },
                questsection: {
                    nSectionID: 68,
                    season: "风起稻香",
                    chapter: "习武入宗门",
                    szTitle: "初入天策",
                    szTime: "天宝四载",
                },
                keju: { title: "单选题：以下哪个称号的代表人物中包含李白？", answer: "饮中八仙" },
                book: { idKey: "415_1", Name: "仗剑去国", BookName: "太白小传", Desc: "青莲剑仙李白的平生纪事。" },
                horse: {
                    ItemID: "8_13868",
                    ID: 13868,
                    Name: "霸红尘",
                    SubType: 15,
                    DetailType: 0,
                    MoveSpeedDesc: "移动速度提高120%",
                },
            },
        };
    },
    computed: {
        groups() {
            if (this.client === "std") return groups;
            return groups.map((group) =>
                group.title === "图鉴与剧情"
                    ? { ...group, title: "图鉴", rows: group.rows.filter(([kind]) => kind !== "任务章节") }
                    : group
            );
        },
        gameEntities() {
            return gameEntities(this.client);
        },
        entity() {
            return this.gameEntities.find((kind) => kind.value === this.selected);
        },
        adventure() {
            const example = this.examples[this.keyword && "三山四海".includes(this.keyword) ? "三山四海" : "阴阳两界"];
            const { title, desc, image, link } = example.items[0];
            return { dwID: Number(link.split("/").pop()), szName: title, szFront: desc, image, bPerfect: true };
        },
        visibleGroups() {
            const visible = this.groups.filter((g) => this.selected === "全部分类" || g.title === this.selected);
            const matches = (card) =>
                !!this.keyword &&
                [...this.examples[card].items, ...this.examples[card].others].some((o) =>
                    [o.title, o.type, String(o.id || "")].some((text) => text.includes(this.keyword))
                );
            // 每种主卡只展示一组，优先保留匹配项及其完整关联信息。
            const previewCards = (cards) => {
                const types = new Set();
                return cards
                    .slice()
                    .sort((a, b) => Number(matches(b)) - Number(matches(a)))
                    .filter((key) => {
                        const type = this.examples[key].items[0].type;
                        if (types.has(type)) return false;
                        types.add(type);
                        return true;
                    });
            };
            const priority = (g) =>
                g.title.includes(this.keyword) ||
                g.cards?.some(matches) ||
                g.rows?.some(([kind, title]) => kind.includes(this.keyword) || title.includes(this.keyword));
            return visible
                .map((g) => ({ ...g, cards: g.cards && previewCards(g.cards) }))
                .sort((a, b) => Number(!!priority(b)) - Number(!!priority(a)));
        },
    },
    methods: { destination },
};
</script>
<style lang="less">
.m-search-game-preview {
    .m-search-toolbar {
        padding-bottom: 14px;
        border-bottom: 1px solid var(--line);
    }
    .m-search-toolbar h2 {
        font-size: 18px;
        font-weight: 600;
    }
    .el-select {
        width: 160px;
    }
}
.m-search-game-category {
    margin-top: 24px;
    > h3 {
        margin-bottom: 14px;
        font-size: 16px;
        font-weight: 600;
    }
}
.m-search-records {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-top: 16px;
    > * {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 6px;
        padding: 14px 18px;
        background: #f7f8fc;
        color: var(--ink);
        border-radius: 12px;
        line-height: 1.5;
    }
    a:hover {
        color: @v4primary;
        background: var(--tint);
    }
    strong {
        display: block;
        font-size: 15px;
        margin-top: 4px;
        font-weight: 550;
    }
    span,
    .el-icon {
        font-size: 13px;
        color: var(--muted);
    }
    @media (max-width: 540px) {
        grid-template-columns: 1fr;
        gap: 8px;
        > * {
            padding: 12px 15px;
        }
    }
}
</style>
