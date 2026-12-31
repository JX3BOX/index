<template>
    <Namespace
        v-if="showNamespace"
        :key="query.q"
        :keyword="query.q"
        :example="{ key: '奇遇', desc: '茗伊奇遇查询' }"
    />
    <ContentResults
        v-if="query.type === 'post' || query.type === 'classic'"
        :key="query.type"
        :keyword="query.q"
        :scope="scope"
        :classic="query.type === 'classic'"
        :sources="workScopes"
        :request="contentPreview"
        @scope="scope = $event"
        @classic="navigate('classic')"
    >
        <template v-if="query.type === 'post'" #default="{ item }">
            <Versions v-if="item.versions" :keyword="query.q" :versions="item.versions" />
            <Post v-else :item="item" :keyword="query.q" />
        </template>
    </ContentResults>
    <BoxResults v-else-if="query.type === 'box'" :keyword="query.q" :client="query.client" :examples="objects" />
    <GamePreview
        v-else-if="query.type === 'game'"
        :key="query.q + ':' + query.scope"
        :keyword="query.q"
        :scope="query.scope"
        :client="query.client"
    />
    <section v-else class="m-search-answer">
        <header>
            <Spark />
            <h2>阴阳两界怎么做？</h2>
            <span>示例回答</span>
        </header>
        <p>先检查江湖资历和前置任务。触发后可以按玩家攻略完成任务，再去成就百科核对进度。</p>
        <p>想找奖励的话，点下面的「霸红尘」看坐骑，或者点「阴阳剑」看背部挂件。</p>
        <GameCards :example="adventure" />
        <section class="m-search-section">
            <div class="m-search-section__title">
                <h2>相关作品</h2>
                <button type="button" @click="navigate('post')">
                    查看作品 <el-icon><ArrowRight /></el-icon>
                </button>
            </div>
            <Post v-for="item in featured" :key="item.mix_id" :item="item" keyword="奇遇" />
        </section>
        <section class="m-search-section">
            <div class="m-search-section__title">
                <h2>魔盒入口</h2>
                <button type="button" @click="navigate('box')">
                    查看魔盒 <el-icon><ArrowRight /></el-icon>
                </button>
            </div>
            <BoxItem :item="objects.find((item) => item.kind === 'app')" keyword="奇遇" />
        </section>
    </section>
</template>

<script>
import { ArrowRight } from "@element-plus/icons-vue";
import jx3box from "@jx3box/jx3box-common/data/jx3box.json";
import { getClientRoot } from "@/utils/game-client";
import Namespace from "../Namespace.vue";
import ContentResults from "../All.vue";
import BoxResults from "../Box.vue";
import BoxItem from "../BoxItem.vue";
import Spark from "../Spark.vue";
import Post from "../Post.vue";
import Versions from "./Versions.vue";
import GameCards from "./GameCards.vue";
import GamePreview from "./GamePreview.vue";
import { contentPreview, featured, workScopes } from "./content";
import { examples, destination } from "./game";

const objects = [
    {
        kind: "author",
        ID: 8,
        display_name: "浮烟",
        user_avatar: "https://cdn.jx3box.com/upload/avatar/2026/7/3/8_6095228.png",
    },
    { kind: "team", title: "赤繁", desc: "天鹅坪", url: destination("/team/org/98"), badge: "旗舰" },
    { kind: "namespace", key: "奇遇", desc: "茗伊奇遇查询", url: "https://剑网3.com/奇遇" },
    {
        kind: "app",
        title: "奇遇大全",
        url: "/adventure",
        image: jx3box.__cdn + "logo/logo-light/adventure.svg",
    },
    {
        kind: "event",
        title: "JBSCI期刊 · 2024年",
        desc: "魔盒活动 · 历年期刊",
        url: "/event/jbsci/#/?tab=articles&year=2024",
        image: jx3box.__cdn + "design/cover/cover_event/jbsci0_ce.jpg",
    },
];

export default {
    name: "SearchShowcase",
    components: { Namespace, ContentResults, Post, Versions, BoxResults, BoxItem, Spark, GamePreview, GameCards, ArrowRight },
    props: { showNamespace: Boolean, query: { type: Object, required: true } },
    emits: ["navigate"],
    data() {
        return { workScopes, featured, adventure: examples.阴阳两界, scope: "" };
    },
    computed: {
        objects() {
            return objects.map((item) => ["app", "event"].includes(item.kind)
                ? { ...item, url: new URL(item.url, getClientRoot(this.query.client)).href }
                : item
            );
        },
    },
    watch: {
        query() {
            this.scope = "";
        },
    },
    methods: {
        contentPreview,
        navigate(type) {
            this.$emit("navigate", { type, scope: "" });
        },
    },
};
</script>

<style lang="less">
.m-search-answer {
    padding-top: 30px;
    > header {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 14px;
    }
    .u-search-spark {
        width: 26px;
        height: 26px;
        color: @v4primary500;
    }
    > header h2 {
        font-size: 20px;
        line-height: 1.5;
        font-weight: 600;
    }
    > header span {
        font-size: 12px;
        color: #6e7494;
        background: #f1f2f8;
        padding: 4px 8px;
        border-radius: 6px;
        white-space: nowrap;
    }
    > p {
        font-size: 16px;
        line-height: 1.85;
        color: #394459;
    }
    > p + p {
        margin-top: 5px;
    }
    .m-search-game-cards {
        margin-top: 20px;
    }
    .m-search-section {
        margin-top: 30px;
    }
    @media (max-width: 540px) {
        padding-top: 22px;
        > header {
            gap: 6px;
        }
        > header h2 {
            font-size: 17px;
        }
        > p {
            font-size: 15px;
        }
    }
}
</style>
