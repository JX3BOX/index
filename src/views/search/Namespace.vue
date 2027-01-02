<template>
    <a v-if="record" class="m-search-namespace" :href="url" target="_blank" rel="noopener">
        <el-icon class="u-icon"><Postcard /></el-icon>
        <div class="u-info">
            <strong>剑网3.com/{{ record.key }}</strong>
            <span v-if="record.desc">{{ record.desc }}</span>
        </div>
        <span class="u-label">铭牌</span>
        <el-icon><TopRight /></el-icon>
    </a>
</template>

<script>
import { captureException } from "@/utils/observability";
import { Postcard, TopRight } from "@element-plus/icons-vue";
import { getNamespace } from "@/service/search";

export default {
    name: "Namespace",
    components: { Postcard, TopRight },
    props: { example: Object, keyword: { type: String, required: true } },
    data() {
        return { record: null, controller: null };
    },
    computed: {
        url() {
            return "https://剑网3.com/" + encodeURIComponent(this.record.key);
        },
    },
    beforeUnmount() {
        this.controller?.abort();
    },
    async created() {
        try {
            if (this.example) {
                if (this.keyword === this.example.key) this.record = this.example;
                return;
            }
            this.controller = new AbortController();
            const { signal } = this.controller;
            const { data } = await getNamespace(this.keyword, signal);
            if (signal.aborted) return;
            const record = data.data;
            if (record?.key?.toLowerCase() === this.keyword.toLowerCase()) this.record = record;
        } catch (error) {
            if (!signal.aborted) captureException(error, { action: "search" });
            // 铭牌独立加载，未命中或不可用时不打断主搜索。
        }
    },
};
</script>

<style lang="less">
.m-search-namespace {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px 18px;
    margin: 24px 0 6px;
    border-radius: 10px;
    background: #f5f6ff;
    border: 1px solid #e0e3ff;
    color: @v4primary;
    font-size: 16px;
    &:hover {
        border-color: @v4primary-bg;
    }
    .u-icon {
        font-size: 25px;
    }
    .u-info {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
        strong,
        span {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        span {
            font-size: 13px;
            color: #646981;
        }
    }
    .u-label {
        font-size: 13px;
    }
    @media (max-width: 640px) {
        margin-top: 16px;
        padding: 12px;
        gap: 8px;
    }
}
</style>
