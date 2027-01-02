<template>
    <div class="m-quick-vote__options" tabindex="0" role="region" :aria-label="$t('index.vote.title')">
        <svg width="0" height="0" aria-hidden="true" style="position: absolute">
            <defs>
                <path id="quick-vote-shape" d="M10.2879 3.33569C11.0657 2.04735 12.9343 2.04735 13.7121 3.33569L15.5208 6.33126C15.7997 6.79317 16.2534 7.12279 16.7788 7.24529L20.1867 8.03974C21.6524 8.38142 22.2298 10.1585 21.2448 11.2964L18.9548 13.9422C18.6017 14.3502 18.4284 14.8835 18.4743 15.4212L18.7718 18.9077C18.8997 20.4072 17.3881 21.5055 16.0015 20.9204L12.7775 19.5601C12.2804 19.3503 11.7196 19.3503 11.2225 19.5601L7.9985 20.9204C6.61191 21.5055 5.10026 20.4072 5.22822 18.9077L5.52574 15.4211C5.57161 14.8835 5.39832 14.3502 5.0452 13.9422L2.75515 11.2964C1.77024 10.1585 2.34764 8.38142 3.8133 8.03974L7.22116 7.24529C7.74664 7.12279 8.20033 6.79317 8.47922 6.33126L10.2879 3.33569Z" />
                <linearGradient id="quick-vote-star" x1="75%" y1="0%" x2="25%" y2="100%">
                    <stop offset="0%" stop-color="#ffb9e7" />
                    <stop offset="44%" stop-color="#d884d8" />
                    <stop offset="100%" stop-color="#8f7cf1" />
                </linearGradient>
            </defs>
        </svg>
        <ul class="m-quick-vote__list">
            <li v-for="(item, index) in orderedItems" :key="item.id" class="m-quick-vote__option">
                <component
                    :is="authorLink(item) ? 'a' : 'span'"
                    class="u-avatar"
                    v-bind="authorLink(item) ? { href: authorLink(item), target: '_blank', rel: 'noopener noreferrer' } : {}"
                >
                    <img
                        :src="showAvatar(item.user_info?.avatar, 72)"
                        :alt="authorLink(item) ? item.user_info.display_name || String(item.user_info.id) : ''"
                        loading="lazy"
                        @error="fallbackAvatar"
                    />
                </component>
                <span class="u-option">
                    <span class="u-name">
                        <a v-if="postLink(item)" class="u-link" :href="postLink(item)" target="_blank" rel="noopener noreferrer">
                            {{ workTitle(item.title) }}
                        </a>
                        <template v-else>{{ workTitle(item.title) }}</template>
                    </span>
                    <a
                        v-if="item.user_info?.display_name && authorLink(item)"
                        class="u-author u-link"
                        :href="authorLink(item)"
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        <span class="u-at">@</span>{{ item.user_info.display_name }}
                    </a>
                    <span v-else-if="item.user_info?.display_name" class="u-author">
                        <span class="u-at">@</span>{{ item.user_info.display_name }}
                    </span>
                </span>
                <span v-if="results" class="u-amount">
                    <template v-if="item.amount == null">—</template>
                    <i18n-t v-else keypath="index.vote.count" scope="global" :plural="Number(item.amount)">
                        <template #count><strong>{{ item.amount }}</strong></template>
                    </i18n-t>
                </span>
                <span class="u-progress" :style="{ '--vote-share': share(item) }">
                    <button
                        type="button"
                        class="u-submit"
                        :class="{ 'is-voted': voted.has(String(item.id)) }"
                        :disabled="!canVote || pending !== null || (!repeat && voted.has(String(item.id)))"
                        :aria-label="$t('index.vote.voteFor', { title: item.title })"
                        :aria-pressed="voted.has(String(item.id))"
                        :title="voted.has(String(item.id)) && !repeat ? $t('index.vote.voted') : $t('index.vote.voteFor', { title: item.title })"
                        @click="$emit('vote', item)"
                    >
                        <Loading v-if="pending === item.id" class="is-loading" aria-hidden="true" />
                        <Transition name="vote-star">
                            <svg v-if="pending !== item.id" viewBox="0 0 24 24" aria-hidden="true">
                                <use href="#quick-vote-shape" />
                            </svg>
                        </Transition>
                        <span
                            v-if="previewSparkles || (showSparkles && !voted.has(String(item.id)) && pending !== item.id)"
                            class="u-star-trail"
                            :style="{ '--delay': (index % 5) * -0.53 + 's' }"
                            aria-hidden="true"
                        ></span>
                    </button>
                </span>
            </li>
        </ul>
    </div>
    <div v-if="deadline || remaining != null" class="m-quick-vote__footer">
        <span v-if="deadline" class="u-deadline" :title="endAt">
            <Clock aria-hidden="true" />{{ $t("index.vote.deadline", { time: deadline }) }}
        </span>
        <i18n-t v-if="remaining != null" tag="span" class="u-remaining" keypath="index.vote.remaining" scope="global" :plural="remaining">
            <template #count><strong>{{ remaining }}</strong></template>
        </i18n-t>
    </div>
</template>

<script>
import shuffle from "lodash/shuffle";
import { Clock, Loading } from "@element-plus/icons-vue";
import { showAvatar } from "@jx3box/jx3box-common/js/utils";

export default {
    name: "VoteOptions",
    components: { Clock, Loading },
    props: {
        items: { type: Array, required: true },
        voted: { type: Set, required: true },
        remaining: Number,
        showSparkles: Boolean,
        previewSparkles: Boolean,
        deadline: String,
        endAt: String,
        results: Boolean,
        canVote: Boolean,
        repeat: Boolean,
        pending: [Number, String],
    },
    emits: ["vote"],
    data() {
        // 每次挂载只打乱一次，投票后按选项 ID 保留展示顺序。
        const order = shuffle(this.items).map((item, index) => [String(item.id), index]);
        return { itemOrder: new Map(order) };
    },
    computed: {
        orderedItems() {
            const rank = (item) => this.itemOrder.get(String(item.id)) ?? this.itemOrder.size;
            return [...this.items].sort((a, b) => rank(a) - rank(b));
        },
        total() {
            return this.items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
        },
    },
    methods: {
        showAvatar,
        workTitle(title) {
            const name = (title || "").trim();
            return !name || (name.startsWith("《") && name.endsWith("》")) ? name : `《${name}》`;
        },
        fallbackAvatar(event) {
            const fallback = showAvatar("", 72);
            if (event.target.getAttribute("src") !== fallback) event.target.src = fallback;
        },
        share(item) {
            return this.total ? (Number(item.amount || 0) / this.total) * 100 + "%" : "0%";
        },
        postLink(item) {
            return item.content ? `${this.$store.getters.siteRoot}community/${item.content}` : "";
        },
        authorLink(item) {
            return item.user_info?.id ? `${this.$store.getters.siteRoot}author/${item.user_info.id}` : "";
        },
    },
};
</script>
