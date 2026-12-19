<template>
    <div ref="viewport" class="m-quick-vote__options" tabindex="0" role="region" :aria-label="$t('index.vote.title')">
        <ul ref="list" class="m-quick-vote__list">
            <li v-for="item in rows" :key="item.id" class="m-quick-vote__option">
                <span class="u-option">
                    <a
                        v-if="postLink(item)"
                        class="u-name u-link"
                        :href="postLink(item)"
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        <CircleCheckFilled
                            v-if="voted.has(String(item.id))"
                            class="u-check"
                            role="img"
                            :aria-label="$t('index.vote.voted')"
                        />
                        {{ item.title }}
                    </a>
                    <span v-else class="u-name">
                        <CircleCheckFilled
                            v-if="voted.has(String(item.id))"
                            class="u-check"
                            role="img"
                            :aria-label="$t('index.vote.voted')"
                        />
                        {{ item.title }}
                    </span>
                    <a
                        v-if="item.user_info?.display_name && authorLink(item)"
                        class="u-author u-link"
                        :href="authorLink(item)"
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        @{{ item.user_info.display_name }}
                    </a>
                    <span v-else-if="item.user_info?.display_name" class="u-author">
                        @{{ item.user_info.display_name }}
                    </span>
                </span>
                <span v-if="results" class="u-amount">
                    {{ item.amount == null ? "—" : $t("index.vote.count", { count: item.amount }) }}
                </span>
                <button
                    v-if="canVote && (repeat || !voted.has(String(item.id)))"
                    type="button"
                    class="u-submit"
                    :disabled="pending !== null"
                    :aria-label="$t('index.vote.voteFor', { title: item.title })"
                    @click="$emit('vote', item)"
                >
                    <Loading v-if="pending === item.id" class="is-loading" aria-hidden="true" />
                    <template v-else>{{ $t("index.vote.submit") }}</template>
                </button>
                <span v-if="results" class="u-progress" aria-hidden="true">
                    <span :style="{ width: total ? (item.amount / total) * 100 + '%' : '0%' }"></span>
                </span>
            </li>
        </ul>
    </div>
</template>

<script>
import { CircleCheckFilled, Loading } from "@element-plus/icons-vue";
import JX3BOX from "@jx3box/jx3box-common/data/jx3box.json";

export default {
    name: "VoteOptions",
    components: { CircleCheckFilled, Loading },
    props: {
        items: { type: Array, required: true },
        voted: { type: Set, required: true },
        results: Boolean,
        canVote: Boolean,
        repeat: Boolean,
        pending: [Number, String],
    },
    emits: ["vote"],
    data() {
        return {
            rows: this.items.slice(),
            timer: null,
            animation: null,
        };
    },
    computed: {
        total() {
            return this.items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
        },
    },
    watch: {
        items(items) {
            this.animation?.cancel();
            this.animation = null;
            this.rows = items.slice();
        },
    },
    mounted() {
        this.timer = setInterval(this.rotate, 1000);
    },
    beforeUnmount() {
        clearInterval(this.timer);
        this.animation?.cancel();
    },
    methods: {
        rotate() {
            if (this.rows.length < 2 || this.animation || this.pending != null || document.hidden) return;
            const { viewport, list } = this.$refs;
            if (viewport.scrollTop || viewport.matches(":hover, :focus-within")) return;
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

            // 用相邻两项的间距兼容标题换行，动画结束后再把首项移到队尾。
            const [first, second] = list.children;
            const distance = second.getBoundingClientRect().top - first.getBoundingClientRect().top;
            this.animation = list.animate(
                [{ transform: "translateY(0)" }, { transform: `translateY(-${distance}px)` }],
                { duration: 350, easing: "ease-in-out" }
            );
            this.animation.onfinish = () => {
                this.rows.push(this.rows.shift());
                this.animation = null;
            };
        },
        postLink(item) {
            return item.content ? `${JX3BOX.__Root}community/${item.content}` : "";
        },
        authorLink(item) {
            return item.user_info?.id ? `${JX3BOX.__Root}author/${item.user_info.id}` : "";
        },
    },
};
</script>
