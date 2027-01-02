<template>
    <section class="m-search-content">
        <div class="m-search-toolbar">
            <template v-if="!classic">
                <el-select
                    v-if="sources.length > 3"
                    class="u-source-select"
                    aria-label="作品类型"
                    :model-value="scope || 'all'"
                    @change="$emit('scope', $event === 'all' ? '' : $event)"
                >
                    <el-option
                        v-for="source in sources"
                        :key="source.value"
                        :value="source.value || 'all'"
                        :label="source.value ? source.label : '全部作品'"
                    />
                </el-select>
                <div class="m-search-scopes" role="group" aria-label="作品类型">
                    <button
                        v-for="source in sources"
                        :key="source.value"
                        type="button"
                        :aria-pressed="source.value === scope"
                        @click="$emit('scope', source.value)"
                    >
                        {{ source.label }}
                    </button>
                </div>
            </template>
            <div v-else class="u-summary">
                <h2>搜索结果</h2>
                <span v-if="count" class="u-count">约 {{ count.toLocaleString() }} 条</span>
            </div>
            <div v-if="hasFilters" class="u-tools">
                <button v-if="filterCount" class="u-reset" type="button" @click="reset">重置</button>
                <button
                    type="button"
                    class="u-filter"
                    :class="{ 'is-active': expanded || filterCount }"
                    :aria-expanded="expanded"
                    aria-controls="search-filters"
                    @click="expanded = !expanded"
                >
                    <el-icon><Operation /></el-icon>
                    筛选<span v-if="filterCount" class="u-badge">{{ filterCount }}</span>
                </button>
            </div>
        </div>
        <div id="search-filters" v-show="expanded && hasFilters" class="m-search-filter">
            <div v-for="group in groups" :key="group.key" class="m-search-filter__row">
                <span class="u-label">{{ group.label }}</span>
                <el-checkbox-group v-model="filters[group.key]" :aria-label="group.label">
                    <el-checkbox v-for="item in group.options" :key="item.value" :value="item.value">
                        {{ item.label }} <span class="u-total">{{ item.total }}</span>
                    </el-checkbox>
                </el-checkbox-group>
            </div>
            <div class="m-search-filter__row">
                <span class="u-label">时间</span>
                <el-radio-group v-model="filters.days" aria-label="时间">
                    <el-radio v-for="(label, days) in periods" :key="days" :value="Number(days)">{{ label }}</el-radio>
                </el-radio-group>
            </div>
        </div>
        <ResultList :request="request || (classic ? getClassic : getWorks)" :params="params" @loaded="onLoaded">
            <template #default="{ items }">
                <template v-for="item in items" :key="item.mix_id">
                    <slot :item="item">
                        <Post :item="item" :keyword="keyword" :classic="classic" :show-client="false" />
                    </slot>
                </template>
            </template>
            <template #empty>
                没有找到相关{{ classic ? "结果" : "作品" }}
                <el-button v-if="filterCount" link type="primary" @click="reset">清除筛选</el-button>
                <el-button v-else-if="!classic" link type="primary" @click="$emit('classic')">{{ classicLabel }}</el-button>
            </template>
        </ResultList>
        <p v-if="limit && count > limit" class="u-search-limit">仅展示前 {{ limit }} 条结果，可通过筛选缩小范围</p>
    </section>
</template>

<script>
import { Operation } from "@element-plus/icons-vue";
import jx3box from "@jx3box/jx3box-common/data/jx3box.json";
import typeName from "@/assets/data/type.json";
import categories from "@/assets/data/search-category.json";
import { getClassic, getWorks } from "@/service/search";
import Post from "./Post.vue";
import ResultList from "./ResultList.vue";

const commonFields = { author: "作者", category: "分类" };
const emptyFilters = () => ({ name: [], client: [], author: [], category: [], days: 0 });

export default {
    name: "ContentSearch",
    components: { Operation, Post, ResultList },
    props: {
        keyword: { type: String, required: true },
        classic: Boolean,
        classicLabel: { type: String, default: "试试旧版搜索" },
        request: Function,
        scope: { type: String, required: true },
        sources: {
            type: Array,
            default: () => [
                { value: "", label: "全部" },
                { value: "article", label: "文章" },
                { value: "wiki", label: "百科" },
                { value: "forum", label: "论坛" },
                { value: "appearance", label: "妆容" },
                { value: "exam", label: "考试" },
                { value: "fun", label: "趣味" },
                { value: "collection", label: "小册" },
                { value: "pz", label: "配装" },
                { value: "dbm", label: "插件" },
                { value: "battle", label: "战斗" },
                { value: "legacy", label: "往昔" },
            ],
        },
    },
    emits: ["scope", "classic"],
    data() {
        return {
            periods: { 0: "不限", 7: "近一周", 30: "近一月", 90: "近三月", 180: "近半年", 365: "近一年" },
            expanded: false,
            filters: emptyFilters(),
            distribution: {},
            authorLabels: {},
            count: 0,
            limit: 0,
        };
    },
    computed: {
        hasFilters() {
            return this.classic || this.request || !["pz", "dbm", "battle"].includes(this.scope);
        },
        fields() {
            return this.classic ? { name: "来源", ...commonFields } : commonFields;
        },
        params() {
            const params = { q: this.keyword };
            if (!this.request) params.client = this.$store.state.client;
            if (!this.classic) params.scope = this.scope;
            for (const key of Object.keys(this.fields)) {
                if (this.filters[key].length) params["filter_" + key] = this.filters[key].join(",");
            }
            if (this.filters.days) params.filter_start_time = Math.floor(Date.now() / 1000) - this.filters.days * 86400;
            return params;
        },
        filterCount() {
            return Object.keys(this.fields).reduce((n, key) => n + this.filters[key].length, this.filters.days ? 1 : 0);
        },
        groups() {
            const labels = { author: this.authorLabels, name: typeName, client: jx3box.__clients, category: categories };
            return Object.entries(this.fields)
                .map(([key, label]) => {
                    const options = Object.entries(this.distribution[key] || {})
                        .filter(([value]) => value.trim())
                        .sort((a, b) => b[1] - a[1])
                        .slice(0, key === "name" || (!this.classic && key === "category") ? undefined : 10)
                        .map(([value, total]) => ({ value, total, label: labels[key]?.[value] || value }));
                    return { key, label, options };
                })
                .filter((group) => group.options.length);
        },
    },
    watch: {
        params() {
            this.count = 0;
        },
        scope() {
            this.reset();
            this.distribution = {};
        },
    },
    methods: {
        getClassic,
        getWorks,
        reset() {
            this.filters = emptyFilters();
        },
        onLoaded({ total, distribution, authorLabels }) {
            // 保留完整的可选项，勾选一项后仍能继续多选或取消。
            if (!this.filterCount) {
                this.distribution = distribution;
                this.authorLabels = authorLabels || {};
            }
            // 老接口的分页总数有上限，来源分布提供各来源的估算命中数。
            this.limit = total;
            this.count = Object.values(distribution.name || {}).reduce((sum, n) => sum + n, 0) || total;
        },
    },
};
</script>

<style lang="less">
.m-search-content {
    .m-search-toolbar {
        padding: 22px 0 12px;
        border-bottom: 1px solid var(--line);
    }
    .u-source-select {
        display: none;
        width: 140px;
    }
    .u-search-limit {
        text-align: center;
        color: var(--muted);
        font-size: 13px;
    }
    @media (max-width: 740px), (min-width: 901px) and (max-width: 1060px) {
        .u-source-select {
            display: block;
        }
        .u-source-select + .m-search-scopes {
            display: none;
        }
    }
    .u-summary,
    .u-tools,
    .u-filter {
        display: flex;
        align-items: center;
        gap: 12px;
    }
    .u-summary h2 {
        font-size: 17px;
        font-weight: 600;
        line-height: 24px;
    }
    .u-reset {
        font-size: 13px;
        color: @v4primary;
        padding: 8px 4px;
    }
    .u-filter {
        min-height: 36px;
        padding: 0 13px;
        gap: 7px;
        color: #535d71;
        background: #f4f5f9;
        border-radius: 10px;
        font-size: 14px;
        .el-icon {
            font-size: 16px;
        }
        &.is-active,
        &:hover {
            color: @v4primary;
            background: var(--tint);
        }
        .u-badge {
            font-size: 12px;
            color: #fff;
            background: @v4primary;
            border-radius: 12px;
            min-width: 18px;
            line-height: 18px;
            padding: 0 4px;
        }
    }
    .m-search-filter {
        padding: 14px 20px;
        border-radius: 10px;
        margin: 12px 0 0;
        background: #f7f8fb;
        .m-search-filter__row {
            display: flex;
            align-items: baseline;
            font-size: 13px;
            gap: 8px;
            & + .m-search-filter__row {
                margin-top: 8px;
            }
        }
        .u-label {
            min-width: 55px;
            color: #737d90;
        }
        .el-radio-group,
        .el-checkbox-group {
            flex: 1;
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            column-gap: 16px;
        }
        .el-radio,
        .el-checkbox {
            height: 34px;
            margin: 0;
            max-width: 100%;
        }
        .el-checkbox__label,
        .el-radio__label {
            padding-left: 6px;
            font-size: 13px;
            font-weight: 400;
            text-overflow: ellipsis;
            overflow: hidden;
        }
        .u-total {
            font-size: 12px;
            color: #868fa0;
        }
    }
    @media (max-width: 540px) {
        .m-search-toolbar {
            padding: 16px 0 10px;
            gap: 8px;
        }
        .u-summary,
        .u-tools {
            gap: 8px;
        }
        .u-summary h2 {
            font-size: 16px;
        }
        .u-count {
            font-size: 12px;
        }
        .u-filter {
            padding: 0 10px;
            gap: 5px;
        }
        .m-search-filter {
            padding: 12px;
            .m-search-filter__row {
                flex-direction: column;
                gap: 0;
            }
        }
    }
}
</style>
