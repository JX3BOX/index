<template>
    <div class="m-search-results" :aria-busy="loading">
        <slot name="header" :total="total" />
        <el-skeleton v-if="loading && !items.length" animated :rows="preview ? 2 : 5" />
        <div v-else-if="error && !items.length" class="m-search-message" role="alert">
            搜索暂时不可用
            <el-button link type="primary" @click="load(error.page)">重试</el-button>
        </div>
        <div v-else-if="!items.length" class="m-search-message" role="status">
            <slot name="empty">没有找到相关结果</slot>
        </div>
        <template v-else>
            <slot :items="items" :total="total" />
            <div v-if="!preview && simplePaging" class="m-search-pages is-simple">
                <el-button :disabled="loading || page === 1" @click="changePage(page - 1)">上一页</el-button>
                <span>{{ page }}</span>
                <el-button :disabled="loading || !hasMore" @click="changePage(page + 1)">下一页</el-button>
            </div>
            <div v-else-if="!preview && (nextCursor === undefined ? pageTotal > per : nextCursor)" class="m-search-pages">
                <el-button
                    v-if="nextCursor === undefined ? page * per < pageTotal : nextCursor"
                    text
                    type="primary"
                    :loading="loading"
                    @click="load(page + 1, true)"
                >
                    {{ error ? "加载失败，点击重试" : "加载更多" }}
                </el-button>
                <el-pagination
                    v-if="nextCursor === undefined"
                    layout="prev, pager, next"
                    :pager-count="5"
                    :current-page="page"
                    :total="pageTotal"
                    :page-size="per"
                    @current-change="changePage"
                />
            </div>
        </template>
    </div>
</template>

<script>
import { captureException } from "@/utils/observability";
export default {
    name: "ResultList",
    props: {
        request: { type: Function, required: true },
        params: { type: Object, required: true },
        preview: Boolean,
    },
    emits: ["loaded"],
    data() {
        return {
            simplePaging: false,
            hasMore: false,
            nextCursor: undefined,
            items: [],
            total: 0,
            pageTotal: 0,
            per: 10,
            page: 1,
            loading: false,
            error: null,
            requestId: 0,
        };
    },
    watch: {
        params: {
            immediate: true,
            handler() {
                this.total = 0;
                this.load(1);
            },
        },
    },
    beforeUnmount() {
        this.requestId++;
    },
    methods: {
        async load(page, append = false) {
            const id = ++this.requestId;
            this.loading = true;
            this.error = null;
            if (!append) this.items = [];
            try {
                const params = append && this.nextCursor ? { ...this.params, cursor: this.nextCursor } : this.params;
                const result = await this.request(params, page);
                if (id !== this.requestId) return;
                if (
                    !Array.isArray(result?.list) ||
                    !Number.isInteger(result.total) ||
                    result.total < 0 ||
                    !Number.isInteger(result.per) ||
                    result.per < 1
                ) {
                    throw new Error("搜索结果格式错误");
                }
                this.simplePaging = !!result.simplePaging;
                this.hasMore = !!result.hasMore;
                this.nextCursor = result.nextCursor;
                this.page = page;
                this.items = append ? this.items.concat(result.list) : result.list;
                this.total = result.total;
                this.pageTotal = Math.min(result.total, result.pageLimit ?? result.total);
                this.per = result.per;
                this.$emit("loaded", result);
            } catch (error) {
                captureException(error, { action: "search" });
                if (id === this.requestId) this.error = { page };
            } finally {
                if (id === this.requestId) this.loading = false;
            }
        },
        changePage(page) {
            this.load(page);
            window.scrollTo(0, 0);
        },
    },
};
</script>
