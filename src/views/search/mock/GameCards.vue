<template>
    <div class="m-search-game-cards">
        <div class="m-entity-cards">
            <article
                v-for="o in example.items"
                :key="o.type + o.title"
                class="m-entity"
                :data-kind="o.type"
                :class="'is-' + o.theme"
            >
                <a
                    class="u-whole"
                    :href="href(o.link)"
                    :aria-label="o.title + ' · ' + o.destination"
                    target="_blank"
                    rel="noopener"
                ></a>
                <div class="u-picture"><img loading="lazy" :src="o.image" alt="" /></div>
                <div class="u-body">
                    <div class="u-title">
                        <h2><Highlight :text="o.title" :keyword="keyword" /></h2>
                        <span class="u-type">{{ o.label || o.type }}</span>
                        <span class="u-id" v-if="o.id">ID {{ o.id }}</span>
                    </div>
                    <p v-if="o.desc">{{ o.desc }}</p>
                    <div class="u-facts" v-if="o.facts">
                        <span v-for="fact in o.facts" :key="fact">{{ fact }}</span>
                        <a
                            v-if="o.guide"
                            data-kind="玩家攻略"
                            class="u-guide"
                            :href="href(o.guide)"
                            target="_blank"
                            rel="noopener"
                            >玩家攻略 <el-icon><TopRight /></el-icon
                        ></a>
                    </div>
                </div>
                <span v-if="o.destination" class="u-destination"
                    >{{ o.destination }}<el-icon><TopRight /></el-icon
                ></span>
            </article>
        </div>
        <details v-if="example.alternatives" class="m-variants">
            <summary>另有 {{ example.alternatives.length }} 组同名外观与物品</summary>
            <div v-for="alt in example.alternatives" :key="alt.key">
                <img loading="lazy" :src="alt.image" alt="" />阴阳剑
                <a :href="href('/exterior/?id=pendant_' + alt.key)" target="_blank" rel="noopener"
                    >外观 {{ alt.key }} <el-icon><TopRight /></el-icon
                ></a>
                <a :href="href('/item/view/' + alt.itemId)" target="_blank" rel="noopener"
                    >物品 {{ alt.itemId }} <el-icon><TopRight /></el-icon
                ></a>
            </div>
        </details>
        <section class="m-entity-related" v-if="example.others.length">
            <h3>{{ example.group }}</h3>
            <div class="m-subjects" :style="{ '--count': Math.max(2, example.others.length) }">
                <a
                    v-for="o in example.others"
                    :data-kind="o.type"
                    :key="o.title"
                    :href="href(o.link)"
                    target="_blank"
                    rel="noopener"
                >
                    <img loading="lazy" v-if="o.image" :src="o.image" alt="" />
                    <div v-else class="u-npc">
                        <el-icon><UserFilled /></el-icon>
                    </div>
                    <div>
                        <strong>{{ o.title }}</strong
                        ><span>{{ o.meta }}</span>
                    </div>
                    <el-icon><TopRight /></el-icon>
                </a>
            </div>
        </section>
        <section v-if="example.chain" class="m-entity-related">
            <h3>技能关联 <span>基础效果 · 29 级</span></h3>
            <div class="m-entity-chain">
                <template v-for="(entry, i) in example.chain" :key="entry.id">
                    <div v-if="i" class="u-arrow">
                        <span>{{ i === 1 ? "施放" : "绑定" }}</span
                        ><span>⟶</span>
                    </div>
                    <a :href="href(entry.link)" target="_blank" rel="noopener">
                        <strong>{{ entry.name }}</strong
                        ><span>{{ entry.type }} · {{ entry.id }}</span>
                    </a>
                </template>
            </div>
            <div class="m-entity-more">
                <a :href="href('/app/database/?client=std&type=skill&query=商阳指')" target="_blank" rel="noopener"
                    >查看全部同名技能 <el-icon><TopRight /></el-icon
                ></a>
                <a :href="href('/app/database/?client=std&type=buff&query=商阳指')" target="_blank" rel="noopener"
                    >查看同名 Buff 和各等级 <el-icon><TopRight /></el-icon
                ></a>
            </div>
        </section>
    </div>
</template>
<script>
import { UserFilled, TopRight } from "@element-plus/icons-vue";
import { destination } from "./game";
import Highlight from "../Highlight.vue";
export default {
    name: "GameCards",
    components: { UserFilled, TopRight, Highlight },
    props: { example: { type: Object, required: true }, keyword: { type: String, default: "" } },
    methods: { href: destination },
};
</script>
<style lang="less">
.m-search-game-cards {
    --line: #e2e6ee;
    --ink: #1c2438;
    --minor: #747f95;
    .m-entity-cards {
        display: grid;
        gap: 14px;
    }
    .m-entity,
    .m-subjects a {
        border: 1px solid var(--line);
        border-radius: 14px;
        display: flex;
        align-items: center;
        background: white;
        transition: border-color 0.15s ease;
        color: var(--ink);
        box-sizing: border-box;
    }
    .m-entity:hover,
    .m-subjects a:hover {
        border-color: #a2a4fa;
        h2,
        .u-destination,
        strong,
        .el-icon {
            color: @v4primary;
        }
    }
    .m-entity {
        position: relative;
        padding: 23px 25px 23px 20px;
        gap: 20px;
        --tag: #4943c3;
        --surface: #f0efff;
        &.is-adventure {
            --tag: #a25915;
            --surface: #fff2dd;
        }
        &.is-achievement {
            --tag: #127362;
            --surface: #e3f6ee;
        }
        &.is-map {
            --tag: #156f78;
            --surface: #e4f5f5;
        }
        &.is-buff {
            --tag: #8b559f;
            --surface: #f7edfb;
        }
        .u-picture {
            width: 110px;
            min-width: 110px;
            position: relative;
            display: grid;
            place-items: center;
            img {
                width: 60px;
                height: 60px;
                object-fit: cover;
                border-radius: 13px;
            }
        }
        &.is-adventure {
            min-height: 163px;
            .u-picture img {
                position: absolute;
                max-width: none;
                width: 144px;
                height: 147px;
                object-fit: contain;
            }
        }
        &.is-school .u-picture img {
            width: 80px;
            height: 80px;
            object-fit: contain;
        }
        &.is-map .u-picture img {
            width: 112px;
            height: 89px;
            border-radius: 9px;
        }
        &.is-achievement .u-picture img {
            width: 58px;
            height: 58px;
        }
        .u-body {
            flex: 1;
            min-width: 0;
        }
        .u-title {
            display: flex;
            align-items: center;
            gap: 10px;
            padding-right: 103px;
            h2 {
                font-weight: 650;
                font-size: 21px;
                line-height: 29px;
                letter-spacing: 0.3px;
            }
        }
        .u-type {
            font-size: 13px;
            white-space: nowrap;
            color: var(--tag);
            background: var(--surface);
            border-radius: 5px;
            padding: 3px 8px;
            line-height: 17px;
            font-weight: 500;
        }
        .u-id {
            font-size: 12px;
            color: #8994a6;
            letter-spacing: 0.25px;
            white-space: nowrap;
        }
        .u-destination {
            position: absolute;
            top: 29px;
            right: 24px;
            color: #758095;
            font-size: 13px;
            display: flex;
            align-items: center;
            gap: 5px;
            .el-icon {
                font-size: 15px;
            }
        }
        &.is-adventure .u-destination {
            top: 37px;
        }
        p {
            font-size: 15px;
            line-height: 1.7;
            color: #46526a;
            margin: 9px 0 0;
        }
        .u-facts {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            color: var(--minor);
            margin-top: 13px;
            font-size: 13px;
            line-height: 20px;
            span {
                display: inline-flex;
                align-items: center;
            }
            span + span::before {
                content: "";
                width: 3px;
                height: 3px;
                background: #b3bdce;
                border-radius: 50%;
                margin: 0 10px;
            }
        }
        &.is-achievement .u-facts span:first-child {
            color: #936322;
            font-weight: 500;
        }
    }
    .m-entity-related {
        margin-top: 28px;
        h3 {
            font-size: 16px;
            line-height: 23px;
            font-weight: 600;
            margin-bottom: 13px;
        }
    }
    .m-subjects {
        display: grid;
        gap: 12px;
        grid-template-columns: repeat(var(--count), minmax(0, 1fr));
        a {
            gap: 13px;
            padding: 18px 17px;
            border-radius: 12px;
        }
        img {
            width: 44px;
            height: 44px;
            border-radius: 8px;
        }
        a > div {
            flex: 1;
            min-width: 0;
        }
        strong,
        span {
            display: block;
        }
        strong {
            font-size: 15px;
            line-height: 22px;
            font-weight: 600;
        }
        span {
            font-size: 13px;
            line-height: 18px;
            color: var(--minor);
            margin-top: 4px;
        }
        .el-icon {
            font-size: 15px;
            color: #9ba6b8;
        }
    }
}
@media (max-width: 800px) {
    .m-search-game-cards {
        .m-entity-cards {
            gap: 11px;
        }
        .m-entity {
            border-radius: 12px;
            gap: 10px;
            padding: 16px 15px;
            align-items: flex-start;
            display: grid;
            grid-template-columns: 48px minmax(0, 1fr);
            grid-template-rows: auto auto auto;
            .u-picture {
                min-width: 0;
                width: 48px;
                height: 48px;
            }
            .u-picture img,
            &.is-achievement .u-picture img,
            &.is-map .u-picture img,
            &.is-school .u-picture img {
                width: 46px;
                height: 46px;
                border-radius: 8px;
            }
            &.is-adventure .u-picture img {
                width: 67px;
                height: 67px;
            }
            .u-body {
                display: contents;
            }
            .u-title {
                gap: 6px;
                align-self: center;
                flex-wrap: wrap;
                padding-right: 0;
                h2 {
                    font-size: 18px;
                    line-height: 23px;
                }
            }
            .u-type {
                font-size: 12px;
                line-height: 16px;
                padding: 2px 6px;
            }
            .u-id {
                font-size: 11px;
            }
            p,
            .u-facts {
                grid-column: 1/-1;
                margin: 0;
                font-size: 14px;
                line-height: 1.65;
            }
            .u-facts {
                font-size: 12px;
                span + span::before {
                    margin: 0 6px;
                }
            }
            .u-destination,
            &.is-adventure .u-destination {
                position: static;
                grid-column: 1/-1;
                justify-self: start;
                font-size: 12px;
                gap: 2px;
            }
            .u-destination .el-icon {
                font-size: 13px;
            }
        }
        .m-entity-related {
            margin-top: 20px;
        }
        .m-subjects {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 9px;
            a {
                gap: 9px;
                padding: 12px 10px;
                border-radius: 10px;
            }
            strong {
                font-size: 14px;
            }
            .el-icon {
                display: none;
            }
            img {
                width: 35px;
                height: 35px;
            }
        }
    }
}
.m-search-game-cards {
    .m-entity {
        .u-whole {
            position: absolute;
            inset: 0;
            z-index: 1;
            border-radius: inherit;
        }
        .u-guide {
            position: relative;
            z-index: 2;
            color: @v4primary;
            display: inline-flex;
            align-items: center;
            gap: 3px;
            padding: 0 6px;
            margin-left: 10px;
            border-left: 1px solid #e1e5ee;
            line-height: 14px;
            padding-left: 12px;
            &:hover {
                text-decoration: underline;
            }
        }
    }
    .m-subjects a .u-npc {
        flex: none;
        width: 44px;
        height: 44px;
        border-radius: 10px;
        display: grid;
        place-items: center;
        background: #eef0f7;
        .el-icon {
            display: flex;
            font-size: 26px;
            color: #7d8ba8;
        }
    }
    .m-entity-related h3 span {
        margin-left: 7px;
        color: var(--minor);
        font-weight: 400;
        font-size: 13px;
    }
    .m-entity-chain {
        display: flex;
        align-items: center;
        border: 1px solid var(--line);
        border-radius: 12px;
        padding: 15px 20px;
        gap: 16px;
    }
    .m-entity-chain a {
        flex: 1;
        text-align: center;
        display: flex;
        flex-direction: column;
        gap: 6px;
        margin: 0;
        padding: 6px;
        color: var(--ink);
        border-radius: 8px;
    }
    .m-entity-chain a:hover {
        background: #f6f6ff;
        color: @v4primary;
    }
    .m-entity-chain strong {
        font-size: 16px;
        font-weight: 600;
    }
    .m-entity-chain span {
        color: var(--minor);
        font-size: 13px;
    }
    .m-entity-chain .u-arrow {
        display: flex;
        align-items: center;
        flex-direction: column;
        gap: 1px;
        span:last-child {
            font-size: 19px;
            line-height: 16px;
            color: #aab2c6;
        }
    }
    .m-entity-more {
        display: flex;
        align-items: center;
        gap: 20px;
        margin-top: 15px;
    }
    .m-entity-more a {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: 13px;
        color: @v4primary;
        &:hover {
            text-decoration: underline;
        }
    }
}
@media (max-width: 800px) {
    .m-search-game-cards {
        .m-entity .u-guide {
            margin-left: 6px;
            padding: 0 0 0 7px;
        }
        .m-subjects a .u-npc {
            width: 34px;
            height: 34px;
        }
        .m-entity-chain {
            padding: 12px 2px;
            gap: 1px;
        }
        .m-entity-chain a {
            padding: 5px 0;
        }
        .m-entity-chain strong {
            font-size: 13px;
        }
        .m-entity-chain span {
            font-size: 11px;
        }
        .m-entity-more {
            gap: 10px;
            flex-wrap: wrap;
            a {
                font-size: 12px;
            }
        }
    }
}
.m-search-game-cards {
    .m-entity.is-exterior {
        --tag: #9b4181;
        --surface: #fbeef8;
    }
    .m-variants {
        margin-top: 15px;
        color: #657495;
        font-size: 14px;
        summary {
            cursor: pointer;
            color: @v4primary;
            display: list-item;
            width: fit-content;
        }
        > div {
            display: flex;
            gap: 16px;
            align-items: center;
            line-height: 24px;
            margin-top: 13px;
        }
        img {
            width: 32px;
            height: 32px;
            border-radius: 5px;
        }
        a {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            color: #46526a;
            &:hover {
                color: @v4primary;
            }
        }
    }
}
@media (max-width: 800px) {
    .m-search-game-cards {
        .m-variants {
            font-size: 12px;
            > div {
                gap: 9px;
                flex-wrap: wrap;
            }
        }
    }
}

.m-search-game-cards {
    & + & {
        margin-top: 26px;
    }
    .m-subjects a {
        min-width: 0;
        overflow-wrap: anywhere;
    }
    .m-subjects img {
        flex: none;
    }
    .m-entity .u-title {
        flex-wrap: wrap;
    }
    .m-entity-chain a {
        min-width: 0;
        overflow-wrap: anywhere;
    }
    @media (min-width: 901px) and (max-width: 1080px) {
        .m-subjects {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
    }
}
</style>
