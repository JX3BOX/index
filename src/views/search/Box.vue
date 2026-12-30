<template>
    <section class="m-search-box">
        <div class="m-search-toolbar">
            <div class="m-search-scopes" role="group" aria-label="魔盒分类">
                <button
                    v-for="(label, key) in types"
                    :key="key"
                    type="button"
                    :aria-pressed="active === key"
                    @click="filter(key)"
                >
                    {{ label }}
                </button>
            </div>
        </div>
        <ResultList :key="active" :request="request" :params="params" @loaded="failed = $event.failed || []">
            <template #default="{ items }">
                <section v-for="group in groups(items)" :key="group.kind" class="m-search-section">
                    <div v-if="!active" class="m-search-section__title">
                        <h2>{{ types[group.kind] }}</h2>
                        <button v-if="group.total > group.items.length" type="button" @click="filter(group.kind)">
                            查看全部 {{ group.total }} 条 <el-icon><ArrowRight /></el-icon>
                        </button>
                    </div>
                    <BoxItem v-for="item in group.items" :key="item.ID || item.url" :keyword="keyword" :item="item" />
                </section>
            </template>
            <template #empty>没有找到相关{{ active ? types[active] : "结果" }}</template>
        </ResultList>
        <p v-if="failed.length" class="m-search-partial">
            {{ failed.map((kind) => types[kind]).join("、") }}暂时不可用
            <button type="button" @click="filter(failed[0])">单独重试</button>
        </p>
    </section>
</template>

<script>
import { ArrowRight } from "@element-plus/icons-vue";
import { boxTypes, searchBox } from "@/service/box-search";
import BoxItem from "./BoxItem.vue";
import ResultList from "./ResultList.vue";

export default {
    name: "BoxResults",
    components: { ArrowRight, BoxItem, ResultList },
    props: {
        keyword: { type: String, required: true },
        client: { type: String, required: true },
        scope: { type: String, default: "" },
        examples: Array,
    },
    emits: ["scope"],
    data() {
        return { failed: [], selection: "" };
    },
    computed: {
        active() {
            return this.examples ? this.selection : this.scope;
        },
        types() {
            return { "": "全部", ...boxTypes, ...(this.examples ? { score: "成绩" } : {}) };
        },
        params() {
            return { keyword: this.keyword, client: this.client, scope: this.active };
        },
    },
    watch: {
        params() {
            this.failed = [];
        },
    },
    methods: {
        filter(key) {
            if (this.examples) this.selection = key;
            else this.$emit("scope", key);
        },
        request(params, page) {
            if (!this.examples) return searchBox(params, page);
            const list = this.examples.filter((item) => !params.scope || item.kind === params.scope);
            return { list, total: list.length, per: list.length || 1 };
        },
        groups(items) {
            return Object.keys(this.types)
                .map((kind) => {
                    const records = items.filter((item) => item.kind === kind);
                    return { kind, items: records, total: records[0]?.total || records.length };
                })
                .filter((group) => group.items.length);
        },
    },
};
</script>
