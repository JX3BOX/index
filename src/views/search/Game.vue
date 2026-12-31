<template>
    <section class="m-search-game">
        <div class="m-search-toolbar">
            <div class="m-search-scopes" role="group" aria-label="资源类型">
                <button
                    v-for="kind in kinds"
                    :key="kind.value"
                    type="button"
                    :aria-pressed="scope === kind.value"
                    @click="$emit('scope', kind.value)"
                >
                    {{ kind.label }}
                </button>
            </div>
        </div>
        <section v-if="scope" :key="scope" class="m-search-group">
            <ResultList :request="groups[0].request" :params="groups[0].params">
                <template #default="{ items }">
                    <GameRows :group="groups[0]" :items="items" :keyword="keyword" :client="client" />
                </template>
                <template #empty>
                    <template v-if="scope === 'keju' && keyword.length < 2"
                        >请输入至少两个字搜索科举题目</template
                    >
                    <template v-else>没有找到相关{{ groups[0].label }}</template>
                </template>
            </ResultList>
        </section>
        <template v-else>
            <section v-for="group in visible" :key="group.value" class="m-search-group">
                <div class="m-search-group__title">
                    <h2>{{ group.label }}</h2>
                    <button type="button" @click="$emit('scope', group.value)">
                        查看全部<span v-if="group.total">{{ group.total.toLocaleString() }} 条</span>
                        <el-icon><ArrowRight /></el-icon>
                    </button>
                </div>
                <div class="m-search-results">
                    <GameRows :group="group" :items="group.items" :keyword="keyword" :client="client" />
                </div>
            </section>
            <div v-if="pending" class="m-search-message" role="status">正在搜索游戏资料…</div>
            <div v-else-if="failed.length" class="m-search-message" role="alert">
                {{ failed.map((group) => group.label).join("、") }}暂时不可用
                <el-button link type="primary" @click="loadPreview(failed)">重试</el-button>
            </div>
            <div v-else-if="!visible.length" class="m-search-message" role="status">没有找到相关游戏资料</div>
        </template>
    </section>
</template>

<script>
import { ArrowRight } from "@element-plus/icons-vue";
import { getGameResults } from "@/service/search";
import { searchDatabase } from "@/service/database-search";
import { gameEntities } from "./query";
import { searchPvx } from "@/service/pvx-search";
import GameRows from "./GameRows.vue";
import { runPreview } from "./gamePreview";
import ResultList from "./ResultList.vue";

export default {
    name: "GameSearch",
    components: { ArrowRight, GameRows, ResultList },
    props: {
        keyword: { type: String, required: true },
        scope: { type: String, required: true },
        client: { type: String, required: true },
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
                if (!this.scope) this.loadPreview(groups);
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
        kinds() {
            return [{ value: "", label: "全部" }, ...gameEntities(this.client)];
        },
        groups() {
            const kinds = this.scope
                ? this.kinds.filter((kind) => kind.value === this.scope)
                : this.kinds.filter(
                      (kind) => kind.value && (kind.value !== "keju" || this.keyword.trim().length >= 2)
                  );
            return kinds.map((kind) => ({
                ...kind,
                request: kind.database
                    ? searchDatabase
                    : kind.wiki || kind.value === "adventure"
                    ? getGameResults
                    : searchPvx,
                params: {
                    kind: kind.value,
                    ...(!this.scope && { preview: true }),
                    keyword: this.keyword,
                    client: this.client,
                    per: kind.per || 10,
                },
            }));
        },
    },
};
</script>

<style lang="less">
.m-search-game {
    .m-search-toolbar {
        container-type: inline-size;
    }
    .m-search-scopes {
        display: grid;
        width: 100%;
        grid-template-columns: repeat(10, minmax(0, 1fr));
        button {
            padding: 0 4px;
        }
    }
    @container (max-width: 705px) {
        .m-search-scopes {
            grid-template-columns: repeat(7, minmax(0, 1fr));
        }
    }
    @container (max-width: 496px) {
        .m-search-scopes {
            grid-template-columns: repeat(4, minmax(0, 1fr));
        }
    }
    @container (max-width: 278px) {
        .m-search-scopes {
            grid-template-columns: repeat(3, minmax(0, 1fr));
        }
    }
    .m-search-group + .m-search-group {
        margin-top: 26px;
    }
    .m-search-group__title {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 0;
        h2 {
            font-size: 17px;
            font-weight: 600;
        }
        button {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            color: #747d90;
            font-size: 13px;
            &:hover {
                color: @v4primary;
            }
        }
    }
    .m-search-message {
        padding: 20px 0;
    }
    @media (max-width: 480px) {
        .m-search-scopes {
            gap: 2px;
            button {
                padding: 0 2px;
            }
        }
    }
}
</style>
