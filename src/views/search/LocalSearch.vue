<template>
    <section class="m-local-search">
        <div class="u-overview">
            <header>
                <strong><Spark />综合搜索</strong>
                <button type="button" @click="$emit('classic')">
                    查看旧版结果 <el-icon><Right /></el-icon>
                </button>
            </header>
            <div aria-live="polite">
                <p v-if="summary">
                    <template v-for="(part, i) in summaryParts" :key="i">
                        <a
                            v-if="part.card"
                            class="u-citation"
                            :href="part.card.url"
                            target="_blank"
                            rel="noopener"
                            :title="part.card.title"
                            :aria-label="'参考资料 ' + part.text + '，' + part.card.title"
                            >{{ part.text }}</a
                        >
                        <template v-else>{{ part.text }}</template>
                    </template>
                </p>
                <p v-else-if="loading">正在查找相关资料…</p>
                <p v-else-if="!cards.length">{{ emptyMessage }}</p>
                <small
                    >{{ status }}<template v-if="partial"> · 仅展示部分结果</template
                    ><template v-if="failed && cards.length"> · 部分来源暂不可用</template></small
                >
            </div>
        </div>
        <a
            v-for="(card, index) in cards"
            :key="card.url"
            class="u-reference"
            :href="card.url"
            target="_blank"
            rel="noopener"
        >
            <span class="u-number">{{ index + 1 }}</span>
            <div class="u-body">
                <img v-if="card.image" class="u-cover" :src="card.image" alt="" loading="lazy" referrerpolicy="no-referrer" @error="$event.target.hidden = true" />
                <h3>{{ card.title }}</h3>
                <p v-if="card.detail" :class="{ 'is-macro': /\/cast\b/i.test(card.detail) }">{{ card.detail }}</p>
                <div class="u-meta">
                    <span class="u-kind" :data-kind="card.kind">{{ card.kind }}</span>
                    <span v-if="card.author" class="u-author"
                        ><el-icon><User /></el-icon>{{ card.author }}</span
                    >
                </div>
            </div>
            <el-icon class="u-open"><TopRight /></el-icon>
        </a>
    </section>
</template>

<script>
import { captureException } from "@/utils/observability";
import Spark from "./Spark.vue";
import { TopRight, User, Right } from "@element-plus/icons-vue";
import { getSearchAnswer } from "@/service/search";

export default {
    components: { TopRight, User, Right, Spark },
    computed: {
        summaryParts() {
            return this.summary.split(/(\[[1-5]\])/).map((text, i) => {
                const card = i % 2 && this.cards[Number(text[1]) - 1];
                return card ? { text: text[1], card } : { text };
            });
        },
    },
    props: { keyword: String, client: String },
    emits: ["classic", "login-required"],
    data() {
        return {
            controller: new AbortController(),
            cards: [],
            summary: "",
            status: "",
            emptyMessage: "",
            loading: true,
            partial: false,
            failed: false,
        };
    },
    beforeUnmount() {
        this.controller.abort();
    },
    async mounted() {
        const { signal } = this.controller;
        const q = this.keyword.trim();
        try {
            const answer = q.length <= 128 ? await getSearchAnswer(q, this.client, signal).catch((error) => {
                if (!signal.aborted) captureException(error, { action: "search" });
                return null;
            }) : null;
            signal.throwIfAborted();
            if (answer?.loginRequired) {
                this.$emit("login-required");
                return;
            }
            if (answer?.plan && Array.isArray(answer.cards)) {
                this.display(answer.plan, answer);
                return;
            }
            // 正常检索只用 CMS 返回的结果，降级时再加载关键词检索和游戏词表。
            const [{ summaryChoices, composeSummary }, { analyze, planSearch }, { preloadGameNames }, { retrieve }] =
                await Promise.all([
                    import("./localPlan"),
                    import("./intent/plan.mjs"),
                    import("./intent/lexicon.mjs"),
                    import("./localResults"),
                ]);
            signal.throwIfAborted();
            await preloadGameNames();
            signal.throwIfAborted();
            const plan = planSearch(analyze(q, this.client));
            const result = await retrieve(plan, signal);
            signal.throwIfAborted();
            if (result.cards.length) {
                const total = plan.keyword === plan.author ? result.total : undefined;
                result.summary = composeSummary(summaryChoices(result.cards, plan.author), "", plan.author, plan.type, total);
            }
            this.display(plan, result);
        } catch (error) {
            if (!signal.aborted) captureException(error, { action: "search" });
            if (!signal.aborted && !this.cards.length) this.emptyMessage = "检索暂时不可用，请稍后重试。";
        } finally {
            this.loading = false;
        }
    },
    methods: {
        display(plan, result) {
            this.cards = result.cards;
            this.failed = !!result.failed;
            this.partial = !!result.partial;
            this.loading = false;
            const tools = plan.tools?.length > 1 ? plan.tools : [{ ...plan, keyword: result.keyword || plan.keyword }];
            const unique = (values) => [...new Set(values.filter(Boolean))].join("、");
            const types = unique(tools.map(({ type }) => type));
            const authors = unique(tools.map(({ author }) => author));
            const keywords = unique(
                tools.map(({ keyword, author, type }) => keyword !== author && keyword !== type && keyword)
            );
            const client = plan.client === this.client ? "" : plan.client === "origin" ? "怀旧服" : "正式服";
            const period = plan.days
                ? "近" + plan.days + "天"
                : { last: "去年", this: "今年" }[plan.year] || (plan.year ? plan.year + "年" : "");
            this.status = [client, types, authors && "作者 " + authors, period, keywords && "检索词 " + keywords]
                .filter(Boolean)
                .join(" · ");
            // 确认总数为 0 时也有完整答案，不需要再显示通用的空状态。
            if (this.cards.length || result.summary) {
                this.summary = result.summary || "";
            } else if (this.failed) {
                this.emptyMessage = "部分来源暂时无法访问，未找到可展示的结果。";
            } else if (result.missing === "author") {
                this.emptyMessage = "找不到名为「" + plan.author + "」的作者，请检查昵称。";
            } else if (result.missing === "ambiguous") {
                this.emptyMessage = "存在多位同名作者，请指定 UID。";
            } else if (result.missing === "works") {
                this.emptyMessage = "找到了作者，但没有查到与当前条件匹配的作品。";
            } else if (result.missing === "client") {
                this.emptyMessage = "当前客户端暂不支持该类资料。";
            } else {
                this.emptyMessage = "没有找到匹配的资料，试试更短的关键词。";
            }
        },
    },
};
</script>

<style scoped lang="less">
.m-local-search {
    padding: 24px 0;
    line-height: 1.75;
    overflow-wrap: anywhere;
}
.u-overview {
    padding: 18px 22px;
    border: 1px solid #dfdffc;
    border-radius: 16px;
    background: linear-gradient(115deg, #f4f4ff, #fbfbff 75%);
    header,
    strong,
    button {
        display: flex;
        align-items: center;
    }
    header {
        justify-content: space-between;
        gap: 8px;
    }
    strong {
        gap: 8px;
        font-size: 17px;
        color: #242540;
    }
    .u-search-spark {
        width: 22px;
        height: 22px;
        color: #635bff;
    }
    button {
        gap: 5px;
        background: none;
        border: none;
        padding: 4px 0;
        cursor: pointer;
        font-size: 13px;
        color: #65658a;
        &:hover {
            color: #574ff0;
        }
    }
    p {
        margin: 10px 0 0;
        font-size: 15px;
        line-height: 1.95;
        color: #30354c;
    }
    small {
        display: block;
        margin-top: 10px;
        font-size: 12px;
        color: #717692;
    }
    .u-citation {
        display: inline-block;
        vertical-align: 2px;
        margin: 0 2px;
        min-width: 18px;
        text-align: center;
        font: 600 11px/18px system-ui;
        color: #524be0;
        background: #e5e4ff;
        border-radius: 6px;
        text-decoration: none;
        &:hover,
        &:focus-visible {
            background: #625bff;
            color: white;
        }
    }
    @media (max-width: 600px) {
        padding: 14px;
        strong {
            font-size: 16px;
            gap: 6px;
        }
        p {
            font-size: 14px;
            line-height: 1.85;
        }
        button {
            font-size: 12px;
        }
    }
}
.u-reference {
    .u-cover {
        float: right;
        width: min(26%, 124px);
        aspect-ratio: 16 / 10;
        object-fit: cover;
        margin: 0 0 6px 12px;
        border-radius: 8px;
    }
    display: grid;
    grid-template-columns: 26px minmax(0, 1fr) 16px;
    gap: 12px;
    align-items: start;
    padding: 16px 18px;
    margin-top: 12px;
    border: 1px solid #e5e7f1;
    border-radius: 14px;
    color: inherit;
    text-decoration: none;
    transition: border-color 0.18s, box-shadow 0.18s;
    &:hover,
    &:focus-visible {
        border-color: #b8b6ff;
        box-shadow: 0 4px 16px #514cc610;
        h3,
        .u-open {
            color: #574ff0;
        }
    }
    .u-number {
        background: #efeeff;
        color: #574ff0;
        border-radius: 8px;
        font: 600 13px/26px system-ui;
        text-align: center;
    }
    .u-open {
        margin-top: 5px;
        color: #9299ae;
    }
    h3,
    p {
        margin: 0;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
    }
    h3 {
        font-size: 17px;
        font-weight: 600;
        line-height: 26px;
        color: #20243a;
    }
    p {
        margin-top: 5px;
        font-size: 14px;
        line-height: 1.65;
        color: #606981;
        &.is-macro {
            -webkit-line-clamp: 1;
        }
    }
    .u-meta,
    .u-author {
        display: flex;
        align-items: center;
        gap: 5px;
    }
    .u-meta {
        gap: 12px;
        margin-top: 10px;
        font-size: 12px;
        color: #707892;
    }
    .u-kind {
        flex-shrink: 0;
        padding: 0 8px;
        border-radius: 5px;
        color: #5852cc;
        background: #f1f0ff;
        &[data-kind="论坛"] {
            color: #197968;
            background: #e8f7f3;
        }
        &[data-kind="百科"] {
            color: #3569b6;
            background: #edf4ff;
        }
        &[data-kind="奇遇"] {
            color: #975c13;
            background: #fff4df;
        }
    }
    @media (max-width: 600px) {
        grid-template-columns: 22px minmax(0, 1fr) 14px;
        gap: 8px;
        padding: 13px 12px;
        .u-number {
            line-height: 22px;
        }
        h3 {
            font-size: 16px;
            line-height: 22px;
        }
        p {
            font-size: 13px;
        }
    }
}
</style>
