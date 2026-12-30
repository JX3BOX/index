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
            <el-radio-group size="small" :model-value="client" aria-label="游戏版本" @change="$emit('client', $event)">
                <el-radio-button value="std">旗舰</el-radio-button>
                <el-radio-button value="origin">缘起</el-radio-button>
            </el-radio-group>
        </div>
        <section v-for="group in groups" :key="group.value" class="m-search-group">
            <ResultList :request="getGameResults" :params="group.params" :preview="!scope">
                <template #header="{ total }">
                    <div v-if="!scope" class="m-search-group__title">
                        <h2>{{ group.label }}</h2>
                        <button v-if="total" type="button" @click="$emit('scope', group.value)">
                            查看全部 {{ total.toLocaleString() }} 条 <el-icon><ArrowRight /></el-icon>
                        </button>
                    </div>
                </template>
                <template #default="{ items }">
                    <a
                        v-for="item in items"
                        :key="item.id || item.ID"
                        class="m-game-result"
                        :href="getLink(group.value, item)"
                        target="_blank"
                        rel="noopener"
                    >
                        <img :src="iconLink(item.IconID, client)" alt="" class="u-icon" />
                        <div class="u-info">
                            <h3>
                                <Highlight :text="item.Name" :keyword="keyword" />
                                <span v-if="item.TypeLabel" class="u-category">{{ item.TypeLabel }}</span>
                            </h3>
                            <p><Highlight :text="getDescription(group.value, item)" :keyword="keyword" /></p>
                        </div>
                        <span class="u-id">ID {{ item.id || item.ID }}</span>
                    </a>
                </template>
                <template #empty>没有找到相关{{ group.label }}</template>
            </ResultList>
        </section>
    </section>
</template>

<script>
import { ArrowRight } from "@element-plus/icons-vue";
import { extractTextContent, iconLink } from "@jx3box/jx3box-common/js/utils";
import { getPostLink } from "@/utils/common";
import { getGameResults } from "@/service/search";
import ResultList from "./ResultList.vue";
import Highlight from "./Highlight.vue";

export default {
    name: "GameSearch",
    components: { ArrowRight, Highlight, ResultList },
    props: {
        keyword: { type: String, required: true },
        scope: { type: String, required: true },
        client: { type: String, required: true },
    },
    emits: ["scope", "client"],
    data() {
        return {
            kinds: [
                { value: "", label: "全部" },
                { value: "equip", label: "装备" },
                { value: "item", label: "物品" },
                { value: "achievement", label: "成就" },
            ],
        };
    },
    computed: {
        groups() {
            return this.kinds
                .filter(({ value }) => value && (!this.scope || this.scope === value))
                .map((kind) => ({
                    ...kind,
                    params: {
                        kind: kind.value,
                        keyword: this.keyword,
                        client: this.client,
                        per: this.scope ? 10 : 3,
                    },
                }));
        },
    },
    methods: {
        getGameResults,
        iconLink,
        getLink(kind, item) {
            return kind === "achievement"
                ? getPostLink("achievement", item.ID, this.client)
                : getPostLink("item", item.id, this.client);
        },
        getDescription(kind, item) {
            if (kind === "achievement") {
                return [item.Point && `${item.Point} 点`, item.ShortDesc].filter(Boolean).join(" · ");
            }
            const summary = [kind === "equip" && item.Level && `${item.Level} 品`, item.GetType]
                .filter(Boolean)
                .join(" · ");
            // 物品接口还会匹配描述。截取命中处，避免只展示看似不相关的物品名。
            const desc = item.Desc || "";
            const parts = extractTextContent(desc);
            const text = (parts.length ? parts.map((part) => part.text).join(" ") : desc)
                .replace(/\\+n|\\+|<[^>]*>|\s+/g, " ")
                .trim();
            const index = text.toLowerCase().indexOf(this.keyword.toLowerCase());
            if (index < 0) return summary || text;
            return index > 8 ? "…" + text.slice(index - 8) : text;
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
        border-bottom: 1px solid #e8ebf1;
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
    .m-game-result {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 13px 0;
        border-bottom: 1px solid #eff1f5;
        .u-icon {
            width: 44px;
            height: 44px;
            border-radius: 8px;
            background: #f4f5f8;
        }
        .u-info {
            flex: 1;
            min-width: 0;
            h3 {
                color: #202637;
                font-size: 16px;
                font-weight: 600;
            }
            .u-category {
                display: inline-block;
                font-size: 12px;
                font-weight: 400;
                color: #778196;
                margin-left: 8px;
            }
            p {
                color: #727c90;
                font-size: 13px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
        }
        .u-id {
            font-size: 12px;
            color: #828b9e;
        }
        &:hover h3 {
            color: @v4primary;
        }
    }
    .m-search-message {
        padding: 20px 0;
    }
    @media (max-width: 480px) {
        .m-search-scopes {
            gap: 2px;
            button {
                padding: 0 8px;
            }
        }
        .el-radio-button__inner {
            padding: 6px 7px;
        }
    }
}
</style>
