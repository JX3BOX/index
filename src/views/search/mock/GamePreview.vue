<template>
    <section class="m-search-game-preview">
        <div class="m-search-toolbar">
            <h2>游戏资料</h2>
            <el-select v-model="selected" aria-label="游戏分类">
                <el-option label="全部分类" value="全部分类" />
                <el-option v-for="group in groups" :key="group.title" :value="group.title" :label="group.title" />
            </el-select>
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
                    :href="link ? destination(link) : null"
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
import GameCards from "./GameCards.vue";
export default {
    name: "GamePreview",
    components: { GameCards, Highlight, TopRight },
    props: { keyword: String },
    data() {
        return { groups, examples, selected: "全部分类" };
    },
    computed: {
        visibleGroups() {
            const visible = this.groups.filter((g) => this.selected === "全部分类" || g.title === this.selected);
            if (!this.keyword) return visible;
            const matches = (card) =>
                [...this.examples[card].items, ...this.examples[card].others].some((o) =>
                    [o.title, o.type, String(o.id || "")].some((text) => text.includes(this.keyword))
                );
            const priority = (g) =>
                g.title.includes(this.keyword) ||
                g.cards?.some(matches) ||
                g.rows?.some(([kind, title]) => kind.includes(this.keyword) || title.includes(this.keyword));
            return visible
                .map((g) => ({ ...g, cards: g.cards?.slice().sort((a, b) => Number(matches(b)) - Number(matches(a))) }))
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
