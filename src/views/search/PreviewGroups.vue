<template>
    <section v-for="group in visible" :key="group.value" :class="sectionClass">
        <div :class="sectionClass + '__title'">
            <h2>{{ group.label }}</h2>
            <button type="button" @click="$emit('scope', group.value)">
                查看全部<span v-if="group.total"> {{ group.total.toLocaleString() }} 条</span>
                <el-icon><ArrowRight /></el-icon>
            </button>
        </div>
        <slot :group="group" />
    </section>
    <div v-if="pending" class="m-search-message" role="status">正在搜索{{ subject }}…</div>
    <div v-else-if="failed.length" class="m-search-message" role="alert">
        {{ failed.map((group) => group.label).join("、") }}暂时不可用
        <el-button link type="primary" @click="loadPreview(failed)">重试</el-button>
    </div>
    <div v-else-if="!visible.length" class="m-search-message" role="status">没有找到相关{{ subject }}</div>
</template>

<script>
import { ArrowRight } from "@element-plus/icons-vue";
import { runPreview } from "./preview";

export default {
    name: "PreviewGroups",
    components: { ArrowRight },
    props: {
        groups: { type: Array, required: true },
        sectionClass: String,
        subject: String,
    },
    emits: ["scope"],
    data() {
        return { results: {}, cancelPreview: null };
    },
    watch: {
        groups: {
            immediate: true,
            handler(groups) {
                this.cancelPreview?.();
                this.results = {};
                this.loadPreview(groups);
            },
        },
    },
    beforeUnmount() {
        this.cancelPreview?.();
    },
    methods: {
        loadPreview(groups) {
            for (const group of groups) delete this.results[group.value];
            this.cancelPreview = runPreview(groups, (row) => {
                this.results[row.value] = row;
            });
        },
    },
    computed: {
        pending() {
            return this.groups.some((group) => !this.results[group.value]);
        },
        failed() {
            return this.groups.filter((group) => this.results[group.value]?.failed);
        },
        visible() {
            return this.groups
                .map((group) => this.results[group.value])
                .filter((row) => row?.items?.length)
                .sort((a, b) => Number(b.exact) - Number(a.exact));
        },
    },
};
</script>
