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
        <PreviewGroups
            v-else
            :groups="groups"
            section-class="m-search-group"
            subject="游戏资料"
            @scope="$emit('scope', $event)"
            v-slot="{ group }"
        >
            <div class="m-search-results">
                <GameRows :group="group" :items="group.items" :keyword="keyword" :client="client" />
            </div>
        </PreviewGroups>
    </section>
</template>

<script>
import PreviewGroups from "./PreviewGroups.vue";
import { getGameResults } from "@/service/search";
import { searchDatabase } from "@/service/database-search";
import { gameEntities } from "./query";
import { searchPvx } from "@/service/pvx-search";
import GameRows from "./GameRows.vue";
import ResultList from "./ResultList.vue";

export default {
    name: "GameSearch",
    components: { PreviewGroups, GameRows, ResultList },
    props: {
        keyword: { type: String, required: true },
        scope: { type: String, required: true },
        client: { type: String, required: true },
    },
    emits: ["scope"],
    computed: {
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
}
</style>
