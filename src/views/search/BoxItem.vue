<template>
    <Author v-if="item.kind === 'author'" :item="item" :keyword="keyword" />
    <a
        v-else
        class="m-search-object"
        :class="'is-' + item.kind"
        :data-kind="item.kind"
        :href="item.url"
        target="_blank"
        rel="noopener"
    >
        <span class="u-art">
            <img v-if="item.image && !broken" :src="item.image" alt="" loading="lazy" @error="broken = true" />
            <el-icon v-else><component :is="icon" /></el-icon>
        </span>
        <span v-if="item.kind === 'namespace'" class="u-info">
            <span class="u-namespace-title">
                <strong><Highlight :text="item.key" :keyword="keyword" /></strong>
                <span class="u-tag">剑网3.com/{{ item.key }}</span>
            </span>
            <span v-if="item.desc" class="u-desc"><Highlight :text="item.desc" :keyword="keyword" /></span>
        </span>
        <template v-else>
            <span class="u-info">
                <strong><Highlight :text="item.title" :keyword="highlightKey" :terms="item.terms" /></strong>
                <span v-if="item.desc" class="u-desc"><Highlight :text="item.desc" :keyword="highlightKey" :terms="item.terms" /></span>
            </span>
            <span v-if="item.badge" class="u-tag">{{ item.badge }}</span>
            <el-icon class="u-arrow"><TopRight /></el-icon>
        </template>
    </a>
</template>

<script>
import { Box, Calendar, Flag, Postcard, TopRight } from "@element-plus/icons-vue";
import Author from "./Author.vue";
import Highlight from "./Highlight.vue";

export default {
    name: "BoxItem",
    components: { Author, Highlight, Box, Calendar, Flag, Postcard, TopRight },
    props: { item: { type: Object, required: true }, keyword: { type: String, required: true } },
    data() {
        return { broken: false };
    },
    computed: {
        highlightKey() {
            return this.item.kind === "app" ? this.keyword.replace(/\s/g, "") : this.keyword;
        },
        icon() {
            return (
                { namespace: "Postcard", team: "Flag", app: "Box", event: "Calendar" }[this.item.kind] ||
                "Box"
            );
        },
    },
};
</script>
