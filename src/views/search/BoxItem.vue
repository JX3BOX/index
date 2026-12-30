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
        <span class="u-info">
            <strong><Highlight :text="item.title" :keyword="keyword" /></strong>
            <span v-if="item.desc" class="u-desc"><Highlight :text="item.desc" :keyword="keyword" /></span>
        </span>
        <span v-if="item.badge" class="u-tag">{{ item.badge }}</span>
        <el-icon class="u-arrow"><TopRight /></el-icon>
    </a>
</template>

<script>
import { Box, Flag, Medal, Postcard, TopRight, Trophy } from "@element-plus/icons-vue";
import Author from "./Author.vue";
import Highlight from "./Highlight.vue";

export default {
    name: "BoxItem",
    components: { Author, Highlight, Box, Flag, Medal, Postcard, TopRight, Trophy },
    props: { item: { type: Object, required: true }, keyword: { type: String, required: true } },
    data() {
        return { broken: false };
    },
    computed: {
        icon() {
            return (
                { namespace: "Postcard", team: "Flag", app: "Box", race: "Trophy", score: "Medal" }[this.item.kind] ||
                "Box"
            );
        },
    },
};
</script>
