<template>
    <div class="m-search">
        <form class="m-search-form" role="search" @submit.prevent="submit()">
            <div class="m-search-form__field">
                <el-input
                    ref="input"
                    v-model="input"
                    class="u-input"
                    type="textarea"
                    resize="none"
                    :autosize="{ minRows: home ? 2 : 1, maxRows: 6 }"
                    name="q"
                    autocomplete="off"
                    enterkeyhint="search"
                    :aria-label="current.placeholder"
                    :placeholder="current.placeholder"
                    @keydown="onKeydown"
                />
                <button v-if="input" class="u-clear" type="button" aria-label="清空搜索" @click="clear">
                    <el-icon><CircleCloseFilled /></el-icon>
                </button>
            </div>
            <div class="m-search-form__actions">
                <nav class="m-search-tabs" aria-label="搜索类型">
                    <a
                        v-for="tab in tabs"
                        :key="tab.type"
                        class="u-tab"
                        data-observe-action="change_tab"
                        :class="{ 'is-active': tab.type === current.type }"
                        :aria-current="tab.type === current.type ? 'page' : undefined"
                        :href="tabUrl(tab.type)"
                        @click.exact.prevent="switchTab(tab.type)"
                    >
                        <el-icon aria-hidden="true">
                            <svg
                                v-if="tab.type === 'game'"
                                viewBox="0 0 24 24"
                                style="transform: scale(1.12)"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.45"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                            >
                                <path
                                    d="M8 3.5h8c3 0 4 2.5 4.6 6l1.2 7.5c.6 4-2.3 4.8-4 2.8L15.4 17H8.6l-2.4 2.8c-1.7 2-4.6 1.2-4-2.8l1.2-7.5c.6-3.5 1.6-6 4.6-6Z"
                                />
                                <path d="M6 10.5h4m-2-2v4M15 11.5h.2M18 9.5h.2" />
                            </svg>
                            <component v-else :is="tab.icon" />
                        </el-icon>
                        {{ tab.label }}
                    </a>
                </nav>
                <el-button
                    class="u-submit"
                    native-type="submit"
                    data-observe-action="search"
                    type="primary"
                    aria-label="搜索"
                    title="回车搜索，Shift + 回车换行"
                >
                    <el-icon><Top /></el-icon>
                </el-button>
            </div>
        </form>
        <!--
        <div v-if="home" class="m-search-examples">
            <span>试试搜</span>
            <button v-for="word in current.examples" :key="word" type="button" @click="submit(word)">
                {{ word }}
            </button>
        </div>
        -->
    </div>
</template>

<script>
import { Box, CircleCloseFilled, Collection, Files, Top } from "@element-plus/icons-vue";
import Spark from "./Spark.vue";
import { searchUrl } from "./query";

const tabs = [
    {
        type: "all",
        label: "全部",
        icon: "Spark",
        placeholder: "搜索剑三与魔盒的一切",
        examples: ["阴阳两界", "花间游", "宏库", "稻香村"],
    },
    {
        type: "post",
        label: "作品",
        icon: "Collection",
        placeholder: "搜索用户的创作（文章、主题、百科等……）",
        examples: ["奇遇", "稻香村", "花间游", "白皮书"],
    },
    {
        type: "box",
        label: "魔盒",
        icon: "Box",
        placeholder: "搜索魔盒的实体（作者、团队、应用等……）",
        examples: ["宏库", "浮烟", "奇遇", "年度大事件"],
    },
    {
        type: "game",
        label: "游戏",
        placeholder: "搜索游戏的实体（物品、成就、奇遇等……）",
        examples: ["阴阳两界", "三山四海", "商阳指", "万花"],
    },
    {
        type: "classic",
        label: "旧版",
        icon: "Files",
        placeholder: "使用旧版搜索查找全站内容…",
        examples: ["一键宏", "捏脸", "小册", "奇遇"],
    },
];

export default {
    name: "SearchBox",
    components: { Box, CircleCloseFilled, Collection, Files, Top, Spark },
    props: {
        query: { type: Object, required: true },
        home: Boolean,
        loggedIn: Boolean,
    },
    emits: ["navigate"],
    data() {
        return { input: this.query.q };
    },
    computed: {
        tabs() {
            return this.loggedIn ? tabs : tabs.filter((tab) => tab.type !== "classic");
        },
        current() {
            // 游客从旧链接或历史进入 type=classic 时仍高亮「全部」。
            const fallback = this.loggedIn ? tabs[tabs.length - 1] : tabs[0];
            return this.tabs.find((tab) => tab.type === this.query.type) || fallback;
        },
    },
    watch: {
        "query.q"(q) {
            this.input = q;
        },
    },
    methods: {
        onKeydown(event) {
            if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.keyCode === 229) return;
            event.preventDefault();
            if (!event.repeat) this.submit();
        },
        focus() {
            this.$refs.input.focus();
        },
        setInput(value) {
            this.input = value;
        },
        submit(word = this.input) {
            this.input = word.trim();
            if (!this.input) return this.focus();
            this.$emit("navigate", { q: this.input });
            this.$refs.input.blur();
        },
        clear() {
            this.input = "";
            this.$emit("navigate", { q: "", scope: "" });
            this.focus();
        },
        tabUrl(type) {
            const query = { ...this.query, q: this.input.trim(), type, scope: "" };
            return searchUrl(location.href, query, this.$store.state.client);
        },
        switchTab(type) {
            this.input = this.input.trim();
            this.$emit("navigate", { type, q: this.input, scope: "" });
        },
    },
};
</script>
