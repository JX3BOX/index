<template>
    <aside class="m-search-sidebar" aria-label="搜索历史">
        <div class="m-search-sidebar__head">
            <Top />
        </div>
        <button type="button" class="m-search-new" @click="$emit('new')">
            <el-icon><Plus /></el-icon>
            新搜索
            <kbd>{{ shortcut }}</kbd>
        </button>
        <div class="m-search-sidebar__label">
            <h2>最近搜索</h2>
            <el-popconfirm
                v-if="history.items.length"
                title="清空全部搜索历史？"
                :width="195"
                confirm-button-text="清空"
                cancel-button-text="取消"
                :hide-icon="true"
                @confirm="history.change('clear')"
            >
                <template #reference>
                    <button type="button" aria-label="清空搜索历史" class="u-clear-all">清空</button>
                </template>
            </el-popconfirm>
        </div>
        <div ref="list" class="m-search-history" @scroll.passive="onScroll">
            <p v-if="history.failed" class="u-sync" role="status">
                历史记录同步失败 <button type="button" @click="history.sync()">重试</button>
            </p>
            <p v-else-if="!history.items.length" class="u-empty">
                {{ history.syncing ? "正在同步…" : "暂无搜索记录" }}
            </p>
            <div
                v-for="item in visibleItems"
                :key="item.q"
                class="m-search-history__row"
                :class="{ 'is-active': item.q === keyword }"
            >
                <a :href="itemUrl(item)" :title="item.q" @click.exact.prevent="$emit('select', item)">
                    <el-icon aria-hidden="true"><Clock /></el-icon>
                    <span>{{ item.q }}</span>
                </a>
                <button
                    type="button"
                    class="u-remove"
                    :aria-label="'删除搜索记录 ' + item.q"
                    title="删除"
                    @click="history.change('remove', item)"
                >
                    <el-icon><Close /></el-icon>
                </button>
            </div>
            <button v-if="hasMore" type="button" class="u-earlier" @click="more">查看更早的搜索</button>
        </div>
        <Bottom :closable="drawer" @close="$emit('close')" />
    </aside>
</template>

<script>
import { Clock, Close, Plus } from "@element-plus/icons-vue";
import Bottom from "./Bottom.vue";
import Top from "./Top.vue";
import { searchUrl } from "./query";

const PAGE_SIZE = 20;

export default {
    name: "SearchSidebar",
    components: { Clock, Close, Plus, Bottom, Top },
    props: {
        drawer: Boolean,
        history: { type: Object, required: true },
        keyword: { type: String, default: "" },
    },
    emits: ["close", "new", "select"],
    data() {
        return { shortcut: /Mac/.test(navigator.platform) ? "⌘ K" : "Ctrl K", limit: PAGE_SIZE };
    },
    computed: {
        visibleItems() {
            return this.history.items.slice(0, this.limit);
        },
        hasMore() {
            return this.limit < this.history.items.length;
        },
    },
    watch: {
        keyword() {
            this.limit = PAGE_SIZE;
            this.$refs.list.scrollTop = 0;
        },
        "history.owner"() {
            this.limit = PAGE_SIZE;
        },
    },
    methods: {
        onScroll({ target }) {
            if (target.scrollHeight - target.scrollTop - target.clientHeight < 48) this.more();
        },
        more() {
            if (this.hasMore) this.limit += PAGE_SIZE;
        },
        itemUrl(item) {
            return searchUrl(location.href, { ...item, mock: false }, this.$store.state.client);
        },
    },
};
</script>
