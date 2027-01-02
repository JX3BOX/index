<template>
    <section class="m-posts-v5 bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden mb-6">
        <div
            class="m-posts-v5__tabs flex items-center justify-between px-6 py-5"
            :aria-label="$t('index.posts.categoryAria')"
        >
            <div class="m-posts-v5__tab-list flex items-center" role="tablist">
                <button
                    v-for="tab in tabs"
                    :key="tab.value"
                    class="u-tab px-5 py-2 text-sm font-black rounded-xl transition-all mr-3 border-0 cursor-pointer"
                    :class="
                        activeTab === tab.value
                            ? 'bg-yellow-400 text-gray-900 shadow-sm'
                            : 'bg-transparent text-gray-400 hover:text-gray-700 hover:bg-gray-100'
                    "
                    :aria-pressed="activeTab === tab.value"
                    @click="changeTab(tab.value)"
                >
                    {{ tab.label }}
                </button>
            </div>
            <a
                href="/community"
                target="_blank"
                rel="noopener noreferrer"
                class="u-more text-xs text-gray-400 hover:text-yellow-600 no-underline flex-shrink-0"
            >
                {{ $t("index.posts.more") }} <el-icon><DArrowRight /></el-icon>
            </a>
        </div>

        <div
            class="m-posts-v5__content"
            :class="{ 'm-posts-v5__content--scroll': activeTab === 'follow' && isLogin && !!displayData.length }"
            :aria-busy="loading"
        >
            <div v-if="loading" class="m-posts-v5__skeleton" aria-hidden="true">
                <div v-for="item in displayLimit" :key="item" class="m-posts-v5__skeleton-item p-6 flex space-x-5">
                    <div class="u-skeleton u-skeleton--avatar flex-shrink-0"></div>
                    <div class="m-posts-v5__skeleton-main flex-1 min-w-0">
                        <div class="m-posts-v5__skeleton-meta flex items-center justify-between mb-3">
                            <div class="flex items-center">
                                <span class="u-skeleton u-skeleton--type mr-3"></span>
                                <span class="u-skeleton u-skeleton--author"></span>
                            </div>
                            <span class="u-skeleton u-skeleton--time"></span>
                        </div>
                        <div
                            class="u-skeleton u-skeleton--title"
                            :class="{ 'u-skeleton--title-short': item % 3 === 0 }"
                        ></div>
                    </div>
                </div>
            </div>

            <template v-else>
                <a
                    v-for="item in displayData"
                    :key="item.key"
                    v-track:click="'index.posts.open'"
                    class="m-posts-v5__item p-6 hover:bg-gray-50 transition-all flex space-x-5 group cursor-pointer no-underline"
                    :href="item.link"
                    :target="target"
                >
                    <div class="relative flex-shrink-0">
                        <div class="m-posts-v5__avatar w-14 h-14 rounded-2xl bg-gray-100 overflow-hidden shadow-inner">
                            <img :src="item.avatar" :alt="item.authorName" class="w-full h-full object-cover" />
                        </div>
                        <!-- <div class="u-badge absolute -bottom-1 -right-1 w-6 h-6 bg-yellow-400 rounded-full border-2 border-white flex items-center justify-center text-xs font-black text-gray-900">
                        {{ item.kind === 'work' ? '作' : '帖' }}
                    </div> -->
                    </div>

                    <div class="flex-1 min-w-0">
                        <div class="flex items-center justify-between mb-2">
                            <div class="flex items-center flex-wrap">
                                <span class="u-type text-xs px-2 py-1 rounded mr-2 mb-1">
                                    {{ item.typeLabel }}
                                </span>
                                <span class="text-xs text-gray-400 mb-1 italic"> @{{ item.authorName }} </span>
                            </div>
                            <time class="text-xs text-gray-300 ml-2">{{ dateFormat(item.time) }}</time>
                        </div>

                        <h4
                            class="m-posts-v5__title text-lg font-bold text-gray-800 mb-3 mt-0 leading-snug group-hover:text-yellow-600 transition-colors"
                            :title="item.title"
                        >
                            {{ item.title }}
                        </h4>

                        <!-- <div class="flex items-center text-xs font-bold text-gray-400">
                        <span class="u-meta mr-6"><i class="el-icon-view mr-1"></i>{{ item.viewText }}</span>
                        <span class="u-meta mr-6"><i class="el-icon-chat-dot-round mr-1"></i>{{ item.replyText }}</span>
                        <span class="u-meta"><i class="el-icon-share mr-1"></i>分享</span>
                    </div> -->
                    </div>
                </a>

                <div
                    v-if="!displayData.length"
                    class="m-posts-v5__null px-6 py-10 text-center text-sm font-bold text-gray-400"
                >
                    {{ $t("index.posts.empty") }}
                </div>
            </template>
        </div>

        <div
            v-if="showFeedLoadMore"
            class="u-load px-6 py-4 border-t border-gray-100 bg-gray-50 text-center cursor-pointer"
            :class="{ 'is-loading': feedLoadingMore }"
            @click="loadMoreFeed"
        >
            {{ feedLoadingMore ? $t("index.posts.loading") : $t("index.posts.loadMore") }}
        </div>
    </section>
</template>

<script>
import { captureException } from "@/utils/observability";
import { getPosts, getFeedList } from "@/service/index";
import { getTopicBucket, getMixLatest } from "@/service/community";
import { buildTarget, showAvatar, getLink, getTypeLabel } from "@jx3box/jx3box-common/js/utils";
import { showRecently } from "@/utils/moment";
import JX3_EMOTION from "@jx3box/jx3box-emotion";
import User from "@jx3box/jx3box-common/js/user";
import jx3box from "@jx3box/jx3box-common/data/jx3box.json";
const { __postType, __wikiType, __appType, __gameType, __sourceType } = jx3box;
const communityTypes = {
    discuz: "论坛", // 交流讨论
    story: "论坛", // 江湖故事
    guide: "论坛", // 攻略心得
    help: "论坛", // 求助寻觅
};
const FEED_TYPE_ALIASES = {
    dbm_pkg: "pkg",
    dbm_vpk: "vpk",
    pvxface: "face",
    pvxbody: "body",
    pvxjoke: "joke",
    pvxemotions: "emotion",
    post_collection: "collection",
    question_lib: "question",
    question_paper: "paper",
    bbs: "community",
    discuz: "community",
    story: "community",
    guide: "community",
    help: "community",
    community_topic: "community",
    community_reply: "community",
    community_comment: "community",
    community_discussion_topic: "community",
    community_discussion_topic_reply: "community",
};
const FEED_SPECIAL_ROUTES = {
    dbm_item: {
        label: "元数据",
        buildLink: (id) => `/dbm/item/${id}`,
    },
};
const KNOWN_FEED_TYPES = new Set([
    ...Object.keys(__postType ?? {}),
    ...Object.keys(__wikiType ?? {}),
    ...Object.keys(__appType ?? {}),
    ...Object.keys(__gameType ?? {}),
    ...Object.values(__sourceType ?? {}).flat(),
]);

function isAnonymousPost(item) {
    const flag = item?.anonymous ?? item?.is_anonymous ?? 0;
    return flag === true || Number(flag) === 1;
}

function resolveFeedTarget(item) {
    const rawType = String(item?.post_type ?? "").trim();
    const postId = item?.post_id ?? item?.id ?? "";
    const special = FEED_SPECIAL_ROUTES[rawType];
    if (special) {
        return {
            link: special.buildLink(postId),
            typeLabel: special.label,
        };
    }

    const normalizedType = FEED_TYPE_ALIASES[rawType] ?? rawType;
    const isKnown = KNOWN_FEED_TYPES.has(normalizedType);
    const resolvedType = isKnown ? normalizedType : "community";
    const typeLabel =
        communityTypes[rawType] ?? (isKnown ? getTypeLabel(normalizedType) : getTypeLabel(rawType));

    return {
        link: getLink(resolvedType, postId),
        typeLabel,
    };
}

export default {
    name: "IndexPostsV5",
    data: function () {
        return {
            activeTab: "all",
            target: buildTarget(),
            loading: true,
            worksData: [],
            communityData: [],
            feedData: [],
            categoryList: [],
            displayLimit: 6,
            sourceLimit: 18,
            aggregate: [],

            feedCursor: 0,
            feedCursorTime: "",
            feedPageSize: 10,
            feedHasMore: true,
            feedLoadingMore: false,
        };
    },
    computed: {
        client: function () {
            return this.$store.state.client;
        },
        tabs: function () {
            return [
                { label: this.$t("index.posts.tabs.all"), value: "all" },
                this.isLogin ? { label: this.$t("index.posts.tabs.follow"), value: "follow" } : null,
                { label: this.$t("index.posts.tabs.works"), value: "works" },
                { label: this.$t("index.posts.tabs.community"), value: "community" },
            ].filter(Boolean);
        },
        displayData: function () {
            if (this.activeTab === "follow" && this.isLogin) return this.feedData;
            if (this.activeTab === "works") return this.sortByTime(this.worksData).slice(0, this.displayLimit);
            if (this.activeTab === "community") return this.sortByTime(this.communityData).slice(0, this.displayLimit);
            return this.sortByTime([...this.worksData, ...this.communityData]).slice(0, this.displayLimit);
        },
        moreLink: function () {
            if (this.activeTab === "community") return "/community";
            return "/bbs";
        },
        categoryMap: function () {
            return (this.categoryList || []).reduce((obj, item) => {
                obj[item.mark] = item.name;
                return obj;
            }, {});
        },
        showFeedLoadMore: function () {
            return this.activeTab === "follow" && this.isLogin && !!this.displayData.length && this.feedHasMore;
        },
        isLogin() {
            return User.isLogin();
        },
    },
    methods: {
        changeTab: function (tab) {
            this.activeTab = tab;
        },
        dateFormat: function (val) {
            return val ? showRecently(val) : "--";
        },
        sortByTime: function (list) {
            return [...(list || [])].sort((a, b) => b.timestamp - a.timestamp);
        },
        isCurrentClientItem: function (item, client = this.client) {
            const itemClient = item?.client || item?.topic?.client || "";
            return itemClient === "all" || itemClient === client;
        },
        normalizeFeedItem: function (item) {
            const authorInfo = item?.author_info ?? {};
            const anonymous = isAnonymousPost(item);
            const displayName = anonymous ? "" : authorInfo?.display_name?.trim?.();
            const avatarSrc = anonymous ? "" : authorInfo?.avatar;
            const { link, typeLabel } = resolveFeedTarget(item);
            const time = item?.updated_at ?? item?.created_at;
            const timestamp = new Date(time).getTime() || 0;

            return {
                key: `feed-${item?.id}`,
                kind: "feed",
                reportCategory: item?.post_type,
                typeLabel,
                title: item?.title || this.$t("index.posts.noTitle"),
                authorName: displayName || this.$t("index.posts.anonymous"),
                avatar: showAvatar(avatarSrc, 112),
                time,
                timestamp,
                link,
                banner: item?.banner ?? "",
                viewText: "--",
                replyText: "--",
            };
        },
        normalizeWorkItem: function (item) {
            const link = getLink(item?.post_type, item?.ID);
            const time = item?.post_modified;
            const timestamp = new Date(time).getTime() || 0;
            const anonymous = isAnonymousPost(item);
            const displayName = anonymous ? "" : item?.author_info?.display_name?.trim?.();
            const avatarSrc = anonymous ? "" : item?.author_info?.user_avatar;
            const authorName = displayName || this.$t("index.posts.anonymous");
            const avatar = showAvatar(avatarSrc, 112);

            return {
                key: `work-${item?.ID}`,
                kind: "work",
                reportCategory: item?.post_type,
                typeLabel: communityTypes[item?.post_type] || getTypeLabel(item?.post_type),
                title: item?.post_title || this.$t("index.posts.noTitle"),
                authorName,
                avatar,
                time,
                timestamp,
                link,
                viewText: this.formatCount(item?.views_count ?? item?.post_views),
                replyText: this.formatCount(item?.comment_count ?? item?.comments),
            };
        },
        normalizeCommunityTopic: function (item) {
            const info = item?.ext_user_info ?? {};
            const anonymous = isAnonymousPost(item);
            const displayName = anonymous ? "" : info?.display_name?.trim?.();
            const avatarSrc = anonymous ? "" : info?.avatar;
            const link = getLink("community", item?.id);
            const time = item?.latest_reply_at ?? item?.created_at;
            return {
                key: `topic-${item?.id}`,
                kind: "community",
                reportCategory: "community",
                typeLabel: this.categoryMap[item?.category] || this.$t("index.posts.discussion"),
                title: item?.title || this.$t("index.posts.noContent"),
                authorName: displayName || this.$t("index.posts.anonymous"),
                avatar: showAvatar(avatarSrc, 112),
                time,
                timestamp: new Date(time).getTime() || 0,
                link,
                viewText: this.formatCount(item?.views ?? item?.view_count),
                replyText: this.formatCount(item?.reply_num ?? item?.reply_count),
            };
        },
        async normalizeCommunityReply(item) {
            const topic = item?.topic ?? {};
            const info = item?.ext_user_info ?? {};
            const topicUid = Number(topic?.user_id ?? 0);
            const replyUid = Number(item?.user_id ?? 0);
            const isAnonymousOpReply = isAnonymousPost(topic) && (replyUid === 0 || (topicUid > 0 && replyUid === topicUid));
            const anonymous = isAnonymousPost(item) || isAnonymousOpReply;
            const displayName = anonymous ? "" : info?.display_name?.trim?.();
            const avatarSrc = anonymous ? "" : info?.avatar;
            const text = (item?.content ?? "").replace(/<img[^>]*>/g, this.$t("index.posts.picture"));
            const content = await new JX3_EMOTION(text)._renderHTML();
            const link = getLink("community", topic?.id);
            const time = item?.latest_reply_at ?? item?.created_at;

            return {
                key: `reply-${item?.id ?? topic?.id}-${time}`,
                kind: "community",
                reportCategory: "community",
                typeLabel: this.categoryMap[topic?.category] || this.$t("index.posts.discussion"),
                title: this.br2nl(content || this.$t("index.posts.noContent")),
                authorName: displayName || this.$t("index.posts.anonymous"),
                avatar: showAvatar(avatarSrc, 112),
                time,
                timestamp: new Date(time).getTime() || 0,
                link,
                viewText: "--",
                replyText: this.$t("index.posts.reply"),
            };
        },
        formatCount: function (val) {
            if (val === undefined || val === null || val === "") return "--";
            const n = Number(val);
            if (!Number.isFinite(n)) return "--";
            if (n >= 10000) return `${(n / 10000).toFixed(1)}w`;
            return `${n}`;
        },
        br2nl: function (val) {
            return String(val || "")
                .replace(/<br\s*\/?>/g, " ")
                .replace(/<[^>]+>/g, "")
                .trim();
        },
        getCurrentCursorTime() {
            const date = new Date();
            const pad = (v) => String(v).padStart(2, "0");
            return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
                date.getHours()
            )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
        },
        async loadCategoryList() {
            try {
                const res = await getTopicBucket({ type: "community" });
                this.categoryList = res?.data?.data || [];
            } catch (e) {
                captureException(e, { action: "load_list" });
                this.categoryList = [];
            }
        },
        async loadWorks(client = this.client) {
            const res = await getPosts(client, "", this.sourceLimit);
            if (client !== this.client) return;
            const list = res?.data?.data?.list || [];
            this.worksData = list.map((item) => this.normalizeWorkItem(item));
        },
        async loadCommunity(client = this.client) {
            const res = await getMixLatest({ client });
            if (client !== this.client) return;
            const topicList = (res?.data?.data?.topic_list || []).filter((item) =>
                this.isCurrentClientItem(item, client)
            );
            const replyList = (res?.data?.data?.reply_list || []).filter((item) =>
                this.isCurrentClientItem(item, client)
            );

            const topicData = topicList.map((item) => this.normalizeCommunityTopic(item));
            const replyData = await Promise.all(replyList.map((item) => this.normalizeCommunityReply(item)));

            this.communityData = this.sortByTime([...topicData, ...replyData]).slice(0, this.sourceLimit);
        },
        async loadFeed(reset = false, client = this.client) {
            if (reset) {
                this.feedCursor = 0;
                this.feedCursorTime = "";
                this.feedHasMore = true;
            }
            const cursor = reset ? 0 : this.feedCursor;
            const cursorTime = reset ? this.getCurrentCursorTime() : this.feedCursorTime || this.getCurrentCursorTime();
            const res = await getFeedList({
                client,
                cursor,
                cursor_time: cursorTime,
                pageSize: this.feedPageSize,
            });
            if (client !== this.client) return;
            const list = res?.data?.data?.list || [];
            const page = res?.data?.data?.page || {};
            const normalizedList = list.map((item) => this.normalizeFeedItem(item));
            const pageCursor = Number(page.cursor);
            const pageSize = Number(page.page_size);

            this.feedCursor = Number.isFinite(pageCursor) ? pageCursor : 0;
            this.feedCursorTime = page.cursor_time || "";
            this.feedPageSize = Number.isFinite(pageSize) && pageSize > 0 ? pageSize : this.feedPageSize;
            this.feedHasMore = page.has_more === true;
            this.feedData = reset ? normalizedList : [...this.feedData, ...normalizedList];
        },
        async loadMoreFeed() {
            if (this.feedLoadingMore || !this.feedHasMore) return;

            this.feedLoadingMore = true;
            try {
                await this.loadFeed();
            } finally {
                this.feedLoadingMore = false;
            }
        },
        async loadData() {
            const client = this.client;
            this.loading = true;
            try {
                await this.loadCategoryList();
                const tasks = [this.loadWorks(client), this.loadCommunity(client)];

                if (this.isLogin) {
                    tasks.push(this.loadFeed(true, client));
                }

                const results = await Promise.allSettled(tasks);
                for (const result of results) {
                    if (result.status === "rejected") captureException(result.reason, { action: "load_list" });
                }
            } finally {
                if (client !== this.client) return;
                this.loading = false;
            }
        },
    },
    mounted: function () {
        this.loadData();
    },
    watch: {
        client: function () {
            this.worksData = [];
            this.communityData = [];
            this.feedData = [];
            this.loadData();
        },
    },
};
</script>

<style lang="less">
.m-posts-v5 {
    .m-posts-v5__tabs {
        background-color: #fff;
        border-bottom: 1px solid #e5e7eb;
    }

    .m-posts-v5__item {
        border-bottom: 1px solid #e5e7eb;

        &:last-of-type {
            border-bottom: 0;
        }
    }

    .u-more {
        .flex(y);
        font-weight: 400;
        letter-spacing: 0.02em;
        transition: color 0.2s ease, transform 0.2s ease;
    }

    .u-more:hover {
        transform: translateX(2px);
    }

    .u-more.is-loading {
        pointer-events: none;
        opacity: 0.6;
        cursor: not-allowed;
        transform: none;
    }

    .m-posts-v5__tabs {
        scrollbar-width: thin;
        overflow-x: auto;
    }

    .m-posts-v5__title {
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
    }

    .m-posts-v5__content--scroll {
        max-height: 36rem;
        overflow-y: auto;
    }

    .m-posts-v5__skeleton-item {
        border-bottom: 1px solid #e5e7eb;

        &:last-child {
            border-bottom: 0;
        }
    }

    .u-skeleton {
        display: block;
        background: linear-gradient(90deg, #f3f4f6 25%, #e5e7eb 37%, #f3f4f6 63%);
        background-size: 400% 100%;
        animation: posts-skeleton-loading 1.4s ease infinite;
    }

    .u-skeleton--avatar {
        width: 3.5rem;
        height: 3.5rem;
        border-radius: 1rem;
    }

    .u-skeleton--type {
        width: 3.25rem;
        height: 1.25rem;
        border-radius: 0.25rem;
    }

    .u-skeleton--author {
        width: 5rem;
        height: 0.75rem;
        border-radius: 999px;
    }

    .u-skeleton--time {
        width: 3.75rem;
        height: 0.75rem;
        border-radius: 999px;
    }

    .u-skeleton--title {
        width: 72%;
        height: 1.25rem;
        border-radius: 0.375rem;
    }

    .u-skeleton--title-short {
        width: 48%;
    }

    @keyframes posts-skeleton-loading {
        0% {
            background-position: 100% 50%;
        }
        100% {
            background-position: 0 50%;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .u-skeleton {
            animation: none;
        }
    }

    .m-posts-v5__avatar {
        transition: all 0.2s ease;
    }

    .m-posts-v5__item:hover {
        .m-posts-v5__avatar {
            transform: translateY(-1px);
            box-shadow: 0 0 0 4px rgba(250, 204, 21, 0.18) inset;
        }
    }

    .u-badge {
        line-height: 1;
    }

    .u-type {
        color: #d97706;
        background-color: #fffbeb;
    }

    .u-load {
        padding: 10px;
        .x;
        .fz(12px);
        color: #bbb;
        //background-color:#fafafa;
        .flex(o);
        &:hover {
            background-color: @bg-gray;
            color: #aaa;
        }
    }
}

@media screen and (max-width: @phone) {
    .m-posts-v5 {
        width: 100%;
        margin-right: 0;
        margin-left: 0;
        box-sizing: border-box;
        border-radius: 1.25rem;

        .m-posts-v5__tabs {
            padding: 1rem;
        }

        .u-tab {
            padding: 0.5rem 0.9rem;
            font-size: 12px;
            margin-right: 0.5rem;
            white-space: nowrap;
        }

        .m-posts-v5__item {
            padding: 1rem;
            gap: 0.75rem;
        }

        .m-posts-v5__title {
            font-size: 1rem;
        }
    }
}
</style>
