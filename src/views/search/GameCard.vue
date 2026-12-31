<template>
    <a class="m-game-result" :data-kind="kind" :href="href" target="_blank" rel="noopener">
        <slot />
        <div class="u-info">
            <div class="u-heading">
                <h3><Highlight :text="title" :keyword="keyword" /></h3>
                <span class="u-category">{{ badge || label }}</span>
                <span v-if="id != null" class="u-id">ID <Highlight :text="String(id)" :keyword="keyword" /></span>
            </div>
            <p v-if="snippet"><Highlight :text="snippet" :keyword="keyword" /></p>
            <div v-if="details.length" class="u-facts">
                <span v-for="fact in details" :key="fact"><Highlight :text="fact" :keyword="keyword" /></span>
            </div>
        </div>
        <span class="u-destination">{{ destination }}<el-icon><TopRight /></el-icon></span>
    </a>
</template>

<script>
import { TopRight } from "@element-plus/icons-vue";
import Highlight from "./Highlight.vue";
import { gameEntities } from "./query";

const entities = gameEntities("std");
const destinations = {
    partner: "红尘侠影",
    questsection: "剑侠录",
    map: "剑三地图库",
    emotion: "剑三表情包",
};

export default {
    name: "GameCard",
    components: { Highlight, TopRight },
    props: {
        kind: String,
        badge: String,
        href: String,
        title: String,
        id: [String, Number],
        keyword: String,
        description: String,
        facts: Array,
    },
    computed: {
        entity() {
            return entities.find((entry) => entry.value === this.kind);
        },
        label() {
            return this.entity.label;
        },
        destination() {
            if (this.entity.database) return "剑三数据库";
            return destinations[this.kind] || this.label + (this.entity.wiki ? "百科" : "大全");
        },
        details() {
            return [...new Set((this.facts || []).filter(Boolean).map(String))];
        },
        snippet() {
            const text = this.description || "";
            if (text.length <= 96 || ["keju", "questsection"].includes(this.kind)) return text;
            // 从命中处附近截取纯文本，让长描述换行且不裁剪星光。
            const key = this.keyword || "";
            const hit = text.toLowerCase().indexOf(key.toLowerCase());
            const chars = Array.from(text);
            const start = Math.max(0, Array.from(text.slice(0, Math.max(0, hit))).length - 20);
            const end = start + Math.max(96, key.length + 20);
            return (start ? "…" : "") + chars.slice(start, end).join("") + (end < chars.length ? "…" : "");
        },
    },
};
</script>

<style lang="less">
.m-search-game {
    .m-search-results {
        container-type: inline-size;
    }
    .m-game-result {
        display: flex;
        align-items: center;
        gap: 18px;
        padding: 16px 20px;
        border: 1px solid #e5e8ef;
        border-radius: 12px;
        background: #fff;
        transition: border-color 0.18s, box-shadow 0.18s;
        & + .m-game-result {
            margin-top: 14px;
        }
        &:hover, &:focus-visible {
            border-color: #ccc9f6;
            box-shadow: 0 3px 12px fade(@v4primary, 7%);
            h3, .u-destination {
                color: @v4primary;
            }
        }
        .u-icon {
            flex: none;
            width: 60px;
            height: 60px;
            object-fit: contain;
            border-radius: 10px;
            background: #f5f6fa;
        }
        &[data-kind="map"] .u-icon {
            width: 84px;
            height: 84px;
        }
        .u-entity-icon {
            display: grid;
            place-items: center;
            color: #747d90;
            font-size: 12px;
        }
        .u-info {
            flex: 1;
            min-width: 0;
            overflow-wrap: anywhere;
        }
        .u-heading, .u-facts, .u-destination {
            display: flex;
            align-items: center;
            gap: 4px 10px;
            flex-wrap: wrap;
        }
        h3 {
            font-size: 18px;
            line-height: 26px;
            color: #202637;
            font-weight: 650;
        }
        .u-heading h3 { margin: 0; }
        .u-category {
            font-size: 12px;
            line-height: 20px;
            padding: 0 7px;
            border-radius: 5px;
            color: #4943c3;
            background: #f0efff;
        }
        &[data-kind="buff"], &[data-kind="pet"], &[data-kind="emotion"] {
            .u-category { color: #8b559f; background: #f7edfb; }
        }
        &[data-kind="adventure"], &[data-kind="item"], &[data-kind="quest"] {
            .u-category { color: #96551a; background: #fff2dd; }
        }
        &[data-kind="map"], &[data-kind="achievement"], &[data-kind="npc"] {
            .u-category { color: #156f78; background: #e4f5f5; }
        }
        .u-id, .u-facts {
            color: #808b9f;
            font-size: 12px;
            line-height: 19px;
        }
        p mark {
            display: inline-block;
            max-width: 100%;
        }
        p {
            color: #566177;
            font-size: 14px;
            line-height: 22px;
            margin: 5px 0 0;
        }
        .u-facts {
            margin-top: 5px;
            span + span::before {
                content: "·";
                margin-right: 10px;
                font-weight: bold;
            }
        }
        .u-destination {
            align-self: flex-start;
            color: #758095;
            gap: 4px;
            font-size: 13px;
            line-height: 26px;
            white-space: nowrap;
        }
    }
    @container (max-width: 570px) {
        .m-game-result {
            display: grid;
            grid-template-columns: auto minmax(0, 1fr);
            gap: 5px 12px;
            padding: 13px;
            .u-icon {
                width: 46px;
                height: 46px;
                align-self: start;
            }
            &[data-kind="map"] .u-icon { width: 56px; height: 56px; }
            .u-heading { gap: 4px 8px; }
            h3 { font-size: 16px; line-height: 23px; }
            p { font-size: 13px; line-height: 21px; }
            .u-destination {
                grid-column: 2;
                font-size: 12px;
                line-height: 18px;
                justify-self: end;
            }
        }
    }
}
</style>
