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
        <ResultList v-if="active" :key="active" :request="request" :params="params">
            <template #default="{ items }">
                <section class="m-search-section">
                    <BoxItem v-for="item in items" :key="item.rowKey || item.ID || item.url" :keyword="keyword" :item="item" />
                </section>
            </template>
            <template #empty>没有找到相关{{ types[active] }}</template>
        </ResultList>
        <PreviewGroups
            v-else
            :groups="groups"
            section-class="m-search-section"
            subject="魔盒结果"
            @scope="filter"
            v-slot="{ group }"
        >
            <BoxItem
                v-for="item in group.items"
                :key="item.rowKey || item.ID || item.url"
                :keyword="keyword"
                :item="item"
            />
        </PreviewGroups>
    </section>
</template>

<script>
import PreviewGroups from "./PreviewGroups.vue";
import { boxTypes, searchBox } from "@/service/box-search";
import BoxItem from "./BoxItem.vue";
import ResultList from "./ResultList.vue";

export default {
    name: "BoxResults",
    components: { PreviewGroups, BoxItem, ResultList },
    props: {
        keyword: { type: String, required: true },
        client: { type: String, required: true },
        scope: { type: String, default: "" },
        examples: Array,
    },
    emits: ["scope"],
    data() {
        return { selection: "" };
    },
    computed: {
        active() {
            return this.examples ? this.selection : this.scope;
        },
        types() {
            return { "": "全部", ...boxTypes };
        },
        params() {
            return { keyword: this.keyword, client: this.client, scope: this.active };
        },
        groups() {
            return Object.entries(boxTypes).map(([value, label]) => ({
                value,
                label,
                request: this.request,
                params: { ...this.params, scope: value },
            }));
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
    },
};
</script>
