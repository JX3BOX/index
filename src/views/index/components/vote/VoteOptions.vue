<template>
    <div class="m-quick-vote__options" tabindex="0" role="region" :aria-label="$t('index.vote.title')">
        <ul class="m-quick-vote__list">
            <li v-for="item in items" :key="item.id" class="m-quick-vote__option">
                <span class="u-option">
                    <a
                        v-if="postLink(item)"
                        class="u-name u-link"
                        :href="postLink(item)"
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        {{ item.title }}
                        <CircleCheckFilled
                            v-if="voted.has(String(item.id))"
                            class="u-check"
                            role="img"
                            :aria-label="$t('index.vote.voted')"
                        />
                    </a>
                    <span v-else class="u-name">
                        {{ item.title }}
                        <CircleCheckFilled
                            v-if="voted.has(String(item.id))"
                            class="u-check"
                            role="img"
                            :aria-label="$t('index.vote.voted')"
                        />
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
    computed: {
        total() {
            return this.items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
        },
    },
    methods: {
        postLink(item) {
            return item.content ? `${JX3BOX.__Root}community/${item.content}` : "";
        },
        authorLink(item) {
            return item.user_info?.id ? `${JX3BOX.__Root}author/${item.user_info.id}` : "";
        },
    },
};
</script>
