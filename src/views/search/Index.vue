<template>
    <CommonHeader :overlay-enable="true" :traffic-enabled="!trackingPreview && !mock" />
    <div class="p-search" :class="{ 'is-home': home }">
        <el-drawer
            v-if="mobile"
            v-model="drawer"
            direction="ltr"
            size="min(84vw, 288px)"
            class="m-search-drawer"
            :with-header="false"
            title="搜索历史"
        >
            <Sidebar drawer :history="history" :keyword="q" @select="select" @new="start" @close="drawer = false" />
        </el-drawer>
        <LeftSidebar v-else :without-bread="true">
            <Sidebar :history="history" :keyword="q" @select="select" @new="start" />
        </LeftSidebar>
        <div class="m-search-stage">
            <div class="m-search-tools">
                <template v-if="mobile">
                    <button
                        type="button"
                        class="u-rail-button"
                        aria-label="展开搜索历史"
                        title="展开搜索历史"
                        @click="drawer = true"
                    >
                        <el-icon><Expand /></el-icon>
                    </button>
                    <Top />
                </template>
                <div v-if="development" class="u-mock">
                    <label for="search-mock">Mock</label>
                    <el-switch
                        id="search-mock"
                        size="small"
                        :model-value="mock"
                        aria-label="Mock"
                        @change="toggleMock"
                    />
                </div>
            </div>
            <header class="m-search-header m-search-wrap">
                <h1 v-if="home"><Spark />侠士，今天想找什么？</h1>
                <Search ref="search" :query="query" :home="home" @navigate="navigate" />
            </header>
            <main v-if="!home" class="m-search-wrap" @pointerover="sparkleRow" @pointerout="leaveRow">
                <div ref="stars" class="m-search-stars" aria-hidden="true"></div>
                <Showcase v-if="mock" :query="query" :show-namespace="showNamespace" @navigate="navigate" />
                <template v-else>
                    <Namespace v-if="showNamespace" :key="q" :keyword="q" />
                    <LocalSearch
                        v-if="type === 'all'"
                        :key="siteClient + ':' + q"
                        :keyword="q"
                        :client="siteClient"
                        @classic="navigate({ type: 'classic', scope: '' })"
                    />
                    <ContentResults
                        v-else-if="['all', 'post', 'classic'].includes(type)"
                        :key="type + ':' + q"
                        :classic="type !== 'post'"
                        :fallback="type === 'all'"
                        :keyword="q"
                        :scope="scope"
                        @scope="navigate({ scope: $event })"
                        @classic="navigate({ type: 'classic', scope: '' })"
                    />
                    <BoxResults
                        v-else-if="type === 'box'"
                        :keyword="q"
                        :client="siteClient"
                        :scope="scope"
                        @scope="navigate({ scope: $event })"
                    />
                    <Game
                        v-else-if="type === 'game'"
                        :keyword="q"
                        :scope="scope"
                        :client="siteClient"
                        @scope="navigate({ scope: $event })"
                    />
                    <Wiki v-else-if="type === 'wiki'" />
                    <Google v-else-if="type === 'google'" />
                </template>
                <el-backtop :bottom="32" :right="24" />
            </main>
        </div>
    </div>
</template>

<script>
import { defineAsyncComponent } from "vue";
import { mapState } from "vuex";
import { Expand } from "@element-plus/icons-vue";
import { isTrackingPreview } from "@jx3box/jx3box-common/js/page-tracking";
import CommonHeader from "@/components/IndexHeader";
import Top from "./Top.vue";
import Spark from "./Spark.vue";
import Sidebar from "./Sidebar.vue";
import Search from "./Search.vue";
import Namespace from "./Namespace.vue";
import BoxResults from "./Box.vue";
import Game from "./Game.vue";
import ContentResults from "./All.vue";
import Wiki from "./Wiki.vue";
import Google from "./Google.vue";
import { leaveRow, sparkle } from "./sparkle";
import { readSearch, searchUrl } from "./query";
import { HISTORY_KEY, historyOwner, SearchHistory } from "./history";

// 只在本地开发服务引用示例，生产入口没有加载样例的路径。
const Showcase =
    process.env.NODE_ENV === "development" && module.hot
        ? defineAsyncComponent(() => import(/* webpackChunkName: "search-showcase" */ "./mock/Showcase.vue"))
        : null;
const mobileQuery = "(max-width: 900px)";

export default {
    name: "SearchCenter",
    components: {
        CommonHeader,
        Top,
        Spark,
        Expand,
        Sidebar,
        Search,
        Namespace,
        BoxResults,
        Game,
        ContentResults,
        LocalSearch: defineAsyncComponent(() => import("./LocalSearch.vue")),
        Wiki,
        Google,
        ...(Showcase ? { Showcase } : {}),
    },
    data() {
        return {
            scope: "",
            mobile: window.matchMedia(mobileQuery).matches,
            drawer: false,
            development: Boolean(Showcase),
            mock: false,
            history: new SearchHistory(),
            trackingPreview: isTrackingPreview(),
        };
    },
    computed: {
        ...mapState(["q", "type"]),
        showNamespace() {
            return this.type === "all" || this.type === "classic";
        },
        siteClient() {
            return this.$store.state.client;
        },
        query() {
            return { q: this.q, type: this.type, scope: this.scope, client: this.siteClient };
        },
        home() {
            return !this.q && !this.mock;
        },
    },
    created() {
        this.syncLocation();
        if (!this.mock) {
            import("./localModel")
                .then(({ preload }) => preload())
                .catch(() => {}); // 预加载失败时，搜索仍可按关键词查询。
        }
        this.history.sync();
        // 公共头通过 GET 表单打开搜索页，刷新与前进后退不重复添加。
        if (!this.mock && this.q && performance.getEntriesByType("navigation")[0]?.type === "navigate") {
            this.history.change("add", this.query);
        }
        window.addEventListener("popstate", this.syncLocation);
        window.addEventListener("resize", this.resize);
        window.addEventListener("keydown", this.shortcut);
        window.addEventListener("storage", this.storageChanged);
        window.addEventListener("focus", this.refreshHistory);
    },
    beforeUnmount() {
        window.removeEventListener("popstate", this.syncLocation);
        window.removeEventListener("resize", this.resize);
        window.removeEventListener("keydown", this.shortcut);
        window.removeEventListener("storage", this.storageChanged);
        window.removeEventListener("focus", this.refreshHistory);
    },
    methods: {
        leaveRow,
        sparkleRow(event) {
            sparkle(event, this.$refs.stars);
        },
        resize() {
            this.mobile = window.matchMedia(mobileQuery).matches;
            if (!this.mobile) this.drawer = false;
        },
        storageChanged(event) {
            if ([null, HISTORY_KEY, "logged_in", "uid"].includes(event.key)) this.refreshHistory();
        },
        refreshHistory() {
            if (this.history.owner !== historyOwner()) this.history = new SearchHistory();
            this.history.sync();
        },
        shortcut(event) {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !event.isComposing) {
                event.preventDefault();
                this.start();
            }
        },
        start() {
            this.drawer = false;
            this.navigate({ q: "", type: "all", scope: "" });
            this.$refs.search.setInput("");
            this.$nextTick(() => this.$refs.search.focus());
        },
        select(item) {
            this.drawer = false;
            this.$refs.search.setInput(item.q);
            this.navigate({ ...item, mock: false });
        },
        toggleMock(enabled) {
            const url = new URL(location.href);
            if (enabled) url.searchParams.set("mock", "1");
            else url.searchParams.delete("mock");
            window.history.replaceState(window.history.state, "", url);
            this.syncLocation();
            window.scrollTo(0, 0);
        },
        syncLocation() {
            const { q, type, scope } = readSearch(location.search, this.siteClient);
            const url = new URL(location.href);
            const invalidScope = ["game", "box"].includes(type) && url.searchParams.has("scope") && scope !== url.searchParams.get("scope");
            if (invalidScope || url.searchParams.has("game_client")) {
                if (invalidScope && scope) url.searchParams.set("scope", scope);
                else if (invalidScope) url.searchParams.delete("scope");
                url.searchParams.delete("game_client");
                window.history.replaceState(window.history.state, "", url);
            }
            this.$store.commit("changeType", type);
            this.$store.commit("changeQuery", q);
            this.scope = scope;
            this.mock = this.development && new URLSearchParams(location.search).get("mock") === "1";
            document.title = q ? `${q} - 魔盒搜索` : "搜索中心 - 剑网3魔盒";
        },
        navigate(change) {
            const url = searchUrl(location.href, { ...this.query, ...change }, this.siteClient);
            if (url !== location.href) {
                window.history.pushState(null, "", url);
                this.syncLocation();
            }
            if (this.q && !this.mock) {
                if (historyOwner() !== this.history.owner) this.refreshHistory();
                this.history.change("add", this.query);
            }
            window.scrollTo(0, 0);
        },
    },
};
</script>

<style lang="less">
@import "@jx3box/jx3box-common/css/preset.css";
@import "@/assets/css/search/layout.less";
@import "@/assets/css/search/post.less";
</style>
