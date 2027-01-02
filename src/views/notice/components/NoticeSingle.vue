<template>
    <div class="p-notice-detail" :aria-busy="loading">
        <article
            v-if="loading"
            class="m-notice-detail__skeleton bg-white rounded-xl shadow-sm overflow-hidden"
            aria-hidden="true"
        >
            <header class="m-notice-detail__skeleton-header article-header-bg px-8 py-7 md:px-10 md:py-8">
                <div class="m-notice-detail__skeleton-headline flex items-center gap-4 mb-10">
                    <span class="u-detail-skeleton u-detail-skeleton--back"></span>
                    <span class="u-detail-skeleton u-detail-skeleton--type"></span>
                    <span class="u-detail-skeleton u-detail-skeleton--title"></span>
                </div>
                <div class="m-notice-detail__skeleton-meta flex items-center gap-6 pt-6">
                    <span class="u-detail-skeleton u-detail-skeleton--meta"></span>
                    <span class="u-detail-skeleton u-detail-skeleton--meta u-detail-skeleton--meta-short"></span>
                    <span class="u-detail-skeleton u-detail-skeleton--meta u-detail-skeleton--meta-short"></span>
                </div>
            </header>
            <section class="m-notice-detail__skeleton-body p-8 md:p-10">
                <span class="u-detail-skeleton u-detail-skeleton--excerpt"></span>
                <span
                    v-for="item in 8"
                    :key="item"
                    class="u-detail-skeleton u-detail-skeleton--line"
                    :class="{ 'u-detail-skeleton--line-short': item === 3 || item === 8 }"
                ></span>
            </section>
        </article>
        <section class="m-notice-detail__error" v-else-if="loadError">
            <p>{{ $t("notice.single.loadError") }}</p>
            <button type="button" @click="load">{{ $t("notice.retry") }}</button>
        </section>
        <article :data-observe-post="post.ID || post.id" class="m-notice-detail__article bg-white rounded-xl shadow-sm overflow-hidden" v-else>
            <header class="m-notice-detail__header article-header-bg text-white px-8 py-7 md:px-10 md:py-8">
                <div class="m-notice-detail__headline flex items-center gap-4 mb-10">
                    <button
                        class="m-notice-detail__back inline-flex items-center justify-center h-7 min-w-7 px-2 rounded-sm border border-white/20 bg-white/5 hover:bg-white/10 cursor-pointer transition-all"
                        type="button"
                        :title="$t('notice.single.back')"
                        @click="$router.push({ name: 'list' })"
                    >
                        <i class="el-icon-arrow-left text-sm"></i>
                    </button>
                    <span
                        class="m-notice-detail__type inline-flex items-center px-3 py-1 bg-indigo-600 text-white text-sm font-semibold rounded-sm"
                        >{{ showType(post.post_subtype) }}</span
                    >
                    <div class="m-notice-detail__divider h-7 w-1 bg-indigo-500 hidden md:block"></div>
                    <h1
                        class="m-notice-detail__title text-[20px] md:text-[30px] font-bold tracking-tight leading-[1.15] break-words"
                    >
                        {{ post.post_title }}
                    </h1>
                </div>

                <div
                    class="m-notice-detail__meta-row flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-white/15"
                >
                    <div class="m-notice-detail__meta-main flex items-center flex-wrap gap-6 text-slate-300 text-sm">
                        <span class="m-notice-detail__meta-item inline-flex items-center gap-2">
                            <i class="el-icon-time"></i>
                            {{ $t("notice.single.lastUpdated", { date: showDate(post.post_modified) }) }}
                        </span>
                        <span class="m-notice-detail__meta-item inline-flex items-center gap-2" v-if="authorName">
                            <i class="el-icon-user"></i>
                            {{ authorName }}
                        </span>
                        <span class="m-notice-detail__meta-item inline-flex items-center gap-2">
                            <i class="el-icon-view"></i>
                            {{ $t("notice.single.views", { count: formatNumber(stat.views) }) }}
                        </span>
                    </div>

                    <div class="m-notice-detail__admin flex items-center gap-2" v-if="isAdmin">
                        <a
                            class="m-notice-detail__admin-btn inline-flex items-center h-10 px-5 bg-white/5 hover:bg-white/10 border border-white/20 rounded transition-all text-sm text-slate-300"
                            :href="edit_link"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            <i class="el-icon-edit-outline mr-2"></i>{{ $t("notice.single.edit") }}
                        </a>
                        <el-dropdown trigger="click" @command="handleAdminCommand">
                            <button
                                class="m-notice-detail__admin-btn m-notice-detail__admin-btn--ghost inline-flex items-center h-10 px-5 bg-white/5 hover:bg-white/10 border border-white/20 rounded transition-all text-sm text-slate-300"
                                type="button"
                            >
                                <i class="el-icon-setting mr-2"></i>{{ $t("notice.single.more") }}
                                <i class="el-icon-arrow-down ml-2"></i>
                            </button>
                            <template #dropdown>
                                <el-dropdown-menu>
                                    <el-dropdown-item command="openAdminPanel">
                                        <i class="el-icon-setting mr-2"></i>{{ $t("notice.single.manage") }}
                                    </el-dropdown-item>
                                    <el-dropdown-item command="openDesignTask">
                                        <i class="el-icon-upload mr-2"></i>{{ $t("notice.single.push") }}
                                    </el-dropdown-item>
                                </el-dropdown-menu>
                            </template>
                        </el-dropdown>
                    </div>
                </div>
            </header>

            <section class="m-notice-detail__body p-8 md:p-10">
                <p class="m-notice-detail__excerpt" v-if="post.post_excerpt">{{ post.post_excerpt }}</p>

                <div class="m-notice-detail__content" v-if="post._check">
                    <Article :content="content" />
                </div>
                <div class="m-notice-detail__null" v-else>
                    <el-alert :title="null_tip" type="warning" show-icon></el-alert>
                </div>

                <footer
                    class="m-notice-detail__actions mt-12 pt-6 border-t border-slate-100 flex justify-end items-center gap-3"
                >
                    <button
                        class="m-notice-detail__action-btn px-6 py-2 rounded-full border border-slate-200 text-sm hover:bg-slate-50 inline-flex items-center cursor-pointer"
                        :class="{ 'is-active': liked }"
                        @click="toggleLike"
                    >
                        <i class="el-icon-thumb mr-2"></i>{{ $t("notice.single.like", { count: likeCount }) }}
                    </button>
                    <button
                        class="m-notice-detail__action-btn m-notice-detail__action-btn--primary px-6 py-2 rounded-full bg-indigo-600 text-white text-sm hover:bg-indigo-700 inline-flex items-center cursor-pointer"
                        :class="{ 'is-active': starred }"
                        @click="toggleStar"
                    >
                        <i :class="[starred ? 'el-icon-star-on' : 'el-icon-star-off', 'mr-2']"></i
                        >{{ starred ? $t("notice.single.starred") : $t("notice.single.star") }}
                    </button>
                </footer>
            </section>
        </article>

        <section
            class="m-notice-detail__comment bg-white rounded-xl shadow-sm mt-1 p-8"
            ref="commentView"
            v-if="!loading && !loadError"
        >
            <h2 class="m-notice-detail__comment-title text-2xl md:text-3xl font-bold mb-6">
                {{ $t("notice.single.comments") }}
            </h2>
            <div class="m-notice-detail__comment-box" v-if="id && !post.comment">
                <JxComment :id="id" category="post" />
            </div>
            <div class="m-notice-detail__comment-placeholder" v-else>{{ $t("notice.single.commentsClosed") }}</div>
        </section>

        <right-affix
            v-if="!loading && !loadError"
            :key="rightAffixKey"
            class="m-notice-detail__affix"
            :postId="Number(id)"
            :postType="post.post_type"
            :postTitle="post.post_title"
            :showComment="Number(id)"
            @toComment="toComment"
            :style="affixStyle"
        ></right-affix>

        <Admin v-if="!loading && !loadError" class="m-notice-detail__admin-panel" :postId="id" app="notice" />
        <DesignTask v-if="!loading && !loadError" v-model="showDesignTask" :post="designTaskPost" />
    </div>
</template>

<script>
import { captureException } from "@/utils/observability";
import User from "@jx3box/jx3box-common/js/user";
import { getPost } from "@/service/cms.js";
import { getStat, postStat } from "@jx3box/jx3box-common/js/stat.js";
import { hasFav, addFav, delFav } from "@jx3box/jx3box-ui/service/fav";
import { showDate } from "@jx3box/jx3box-common/js/moment";
import { editLink } from "@jx3box/jx3box-common/js/utils";
import Article from "@jx3box/jx3box-editor/src/Article.vue";
import JxComment from "@jx3box/jx3box-ui/src/single/Comment.vue";
import RightAffix from "@jx3box/jx3box-ui/src/single/RightAffix.vue";
import Admin from "@jx3box/jx3box-ui/src/bread/Admin.vue";
import DesignTask from "@jx3box/jx3box-ui/src/bread/DesignTask.vue";
import Bus from "@jx3box/jx3box-ui/utils/bus";

export default {
    name: "NoticeSingle",
    components: {
        Article,
        JxComment,
        RightAffix,
        Admin,
        DesignTask,
    },
    data: function () {
        return {
            loading: true,
            loadError: false,
            post: {},
            stat: {},
            liked: false,
            starred: false,
            likeCount: 0,
            favoriteId: false,
            likeStatus: true,
            favoriteLoading: false,
            rightAffixKey: 0,
            affixStyle: {},
            handleAffixFavoriteClick: null,
            showDesignTask: false,
        };
    },
    computed: {
        edit_link: function () {
            return editLink(this.post?.post_type, this.post?.ID);
        },
        content: function () {
            return this.post?.post_content || "";
        },
        null_tip: function () {
            const visibleLabel = this.getVisibleLabel(this.post.visible);
            return this.$t("notice.single.visibilityTip", { visibility: visibleLabel });
        },
        id() {
            return this.$route.params.id;
        },
        isAdmin() {
            return User.isAdmin() || User.isSuperAdmin();
        },
        authorName() {
            return (
                this.post?.author_info?.display_name || this.post?.user_nickname || this.post?.post_author_name || ""
            );
        },
        designTaskPost() {
            return {
                ...this.post,
                subtype: "notice",
            };
        },
    },
    watch: {
        id: {
            immediate: true,
            handler() {
                if (this.id) this.load();
            },
        },
    },
    methods: {
        showDate,
        showType(val) {
            const key =
                {
                    1: "notice.list.tabs.information",
                    2: "notice.list.tabs.notice",
                    3: "notice.list.tabs.feature",
                    4: "notice.list.tabs.message",
                }[val] || "notice.list.tabs.notice";
            return this.$t(key);
        },
        getVisibleLabel(val) {
            const key =
                {
                    0: "notice.single.visibility.public",
                    1: "notice.single.visibility.self",
                    2: "notice.single.visibility.friends",
                    3: "notice.single.visibility.password",
                    4: "notice.single.visibility.paid",
                    5: "notice.single.visibility.fans",
                }[val] || "notice.single.visibility.public";
            return this.$t(key);
        },
        formatNumber(val) {
            const num = ~~val;
            return num.toLocaleString();
        },
        load() {
            this.loading = true;
            this.loadError = false;
            this.liked = false;
            this.likeStatus = true;
            this.starred = false;
            this.favoriteId = false;

            getPost(this.id, this)
                .then((res) => {
                    this.post = res?.data?.data || {};
                    document.title = this.post.post_title || this.$t("pages.notice.single.title");
                })
                .catch((error) => {
                    captureException(error, { action: "load_list" });
                    this.post = {};
                    this.loadError = true;
                    document.title = this.$t("pages.notice.single.title");
                })
                .finally(() => {
                    this.loading = false;
                });

            getStat("notice", this.id).then((res) => {
                this.stat = res?.data || {};
                this.likeCount = ~~(this.stat?.likes || 0);
            });

            this.loadFavoriteStatus();
            postStat("notice", this.id);
        },
        loadFavoriteStatus() {
            if (!this.id) return Promise.resolve();
            return hasFav("notice", this.id)
                .then((res) => {
                    this.favoriteId = res?.id || false;
                    this.starred = !!this.favoriteId;
                })
                .catch((error) => {
                    captureException(error, { action: "load_list" });
                    this.favoriteId = false;
                    this.starred = false;
                });
        },
        toComment() {
            this.$nextTick(() => {
                const element = this.$refs.commentView;
                if (!element) return;
                const offsetTop = element.offsetTop - 74;
                window.scrollTo({
                    top: offsetTop,
                    behavior: "smooth",
                });
            });
        },
        toggleLike() {
            if (!this.likeStatus) return;
            this.liked = true;
            this.likeCount++;
            postStat("notice", this.id, "likes");
            this.likeStatus = false;
        },
        async toggleStar() {
            if (!User.isLogin()) {
                User.toLogin();
                return;
            }
            if (this.favoriteLoading) return;
            this.favoriteLoading = true;

            const action = this.favoriteId
                ? delFav(this.favoriteId)
                : addFav("notice", this.id, this.post?.post_title || "");
            action
                .then(async () => {
                    await this.loadFavoriteStatus();
                    this.rightAffixKey++;
                })
                .catch((error) => {
                    captureException(error, { action: "submit" });
                })
                .finally(() => {
                    this.favoriteLoading = false;
                });
        },
        openAdminPanel() {
            Bus.emit("toggleAdminPanel");
        },
        openDesignTask() {
            this.showDesignTask = true;
        },
        handleAdminCommand(command) {
            if (typeof this[command] === "function") {
                this[command]();
            }
        },
        handleScroll() {
            const top = document.documentElement.scrollTop || document.body.scrollTop || 0;
            if (top > 320) {
                this.affixStyle = { top: "96px" };
            } else {
                this.affixStyle = { top: `${416 - top}px` };
            }
        },
    },
    mounted() {
        document.body.classList.add("is-notice-admin-theme");
        this.handleScroll();
        document.addEventListener("scroll", this.handleScroll);
        this.handleAffixFavoriteClick = (event) => {
            const target = event?.target;
            if (!target || !target.closest) return;
            if (target.closest(".m-notice-detail__affix .w-fav2")) {
                setTimeout(() => {
                    this.loadFavoriteStatus();
                }, 250);
            }
        };
        document.addEventListener("click", this.handleAffixFavoriteClick, true);
    },
    beforeUnmount() {
        document.body.classList.remove("is-notice-admin-theme");
        document.removeEventListener("scroll", this.handleScroll);
        if (this.handleAffixFavoriteClick) {
            document.removeEventListener("click", this.handleAffixFavoriteClick, true);
        }
    },
};
</script>

<style lang="less">
.p-notice-detail {
    display: flex;
    flex-direction: column;
    gap: 16px;

    .article-header-bg {
        background-color: #1a202c;
        background-image: linear-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255, 255, 255, 0.05) 1px, transparent 1px);
        background-size: 20px 20px;
    }

    .m-notice-detail__skeleton-headline {
        min-height: 36px;
    }

    .m-notice-detail__skeleton-meta {
        border-top: 1px solid rgba(255, 255, 255, 0.15);
    }

    .u-detail-skeleton {
        display: block;
        border-radius: 4px;
        background: linear-gradient(90deg, #eef2f7 25%, #dfe6ef 37%, #eef2f7 63%);
        background-size: 400% 100%;
        animation: detail-skeleton-loading 1.4s ease infinite;
    }

    .m-notice-detail__skeleton-header .u-detail-skeleton {
        background: linear-gradient(90deg, #303744 25%, #434b59 37%, #303744 63%);
        background-size: 400% 100%;
    }

    .u-detail-skeleton--back {
        width: 32px;
        height: 28px;
        flex-shrink: 0;
    }

    .u-detail-skeleton--type {
        width: 64px;
        height: 28px;
        flex-shrink: 0;
    }

    .u-detail-skeleton--title {
        width: min(62%, 580px);
        height: 32px;
    }

    .u-detail-skeleton--meta {
        width: 180px;
        height: 14px;
    }

    .u-detail-skeleton--meta-short {
        width: 96px;
    }

    .u-detail-skeleton--excerpt {
        width: 100%;
        height: 68px;
        margin-bottom: 32px;
    }

    .u-detail-skeleton--line {
        width: 100%;
        height: 16px;
        margin-bottom: 18px;
    }

    .u-detail-skeleton--line-short {
        width: 58%;
        margin-bottom: 32px;
    }

    @keyframes detail-skeleton-loading {
        0% {
            background-position: 100% 50%;
        }
        100% {
            background-position: 0 50%;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .u-detail-skeleton {
            animation: none;
        }
    }

    .m-notice-detail__type {
        white-space: nowrap;
        word-break: keep-all;
        writing-mode: horizontal-tb;
    }

    .m-notice-detail__excerpt {
        margin-bottom: 1.25rem;
        padding: 0.875rem 1rem;
        border-left: 4px solid #3b82f6;
        background: #f8fafc;
        color: #475569;
        line-height: 1.8;
        font-size: 15px;
    }

    .m-notice-detail__meta-item {
        font-size: 14px;
        color: #a8b0c1;
    }

    .m-notice-detail__meta-item i {
        font-size: 14px;
    }

    .m-notice-detail__content {
        font-size: 15px;
        line-height: 1.8;
        color: #475569;

        :deep(p) {
            margin-bottom: 1.5rem;
            line-height: 1.8;
            font-size: 15px;
            color: #475569;
        }

        :deep(h1),
        :deep(h2),
        :deep(h3),
        :deep(h4) {
            color: #1f2937;
        }
    }

    .m-notice-detail__comment-placeholder {
        border-radius: 10px;
        border: 1px dashed #ced5e5;
        background: #f8faff;
        padding: 16px;
        font-size: 14px;
        color: #69758d;
        line-height: 1.7;
    }

    .m-notice-detail__admin-btn {
        .pointer;
    }

    .m-notice-detail__action-btn.is-active {
        border-color: #3b82f6;
        color: #3b82f6;
    }

    .m-notice-detail__action-btn--primary.is-active {
        background: #1d4ed8;
        border-color: #1d4ed8;
        color: #fff;
    }

    .m-notice-detail__affix {
        z-index: 5;
        right: 24px !important;
        left: auto !important;
        margin-left: 0 !important;
        transform: none !important;
    }

    .m-notice-detail__affix.c-right-affix.is-close {
        right: 24px !important;
        transform: none !important;
    }

    .m-notice-detail__admin-panel {
        top: 64px !important;
    }
}

.m-notice-detail__error {
    padding: 100px 24px;
    border-radius: 12px;
    background: #fff;
    text-align: center;
    color: #8491a8;

    p {
        margin: 0 0 16px;
    }

    button {
        padding: 8px 20px;
        border: 1px solid @v4primary;
        border-radius: 4px;
        background: #fff;
        color: @v4primary;
        cursor: pointer;
    }
}

@media screen and (max-width: 768px) {
    .p-notice-detail {
        gap: 12px;

        .m-notice-detail__article {
            border-radius: 12px;
        }

        .m-notice-detail__header {
            padding: 14px 12px 16px !important;
        }

        .m-notice-detail__skeleton-header {
            padding: 14px 12px 16px !important;
        }

        .m-notice-detail__skeleton-headline {
            display: grid !important;
            grid-template-columns: auto auto 1fr;
            gap: 8px !important;
            margin-bottom: 12px !important;
        }

        .u-detail-skeleton--title {
            grid-column: 1 / -1;
            width: 88%;
            height: 24px;
        }

        .m-notice-detail__skeleton-meta {
            flex-wrap: wrap;
            gap: 8px 12px !important;
            padding-top: 12px !important;
        }

        .m-notice-detail__skeleton-body {
            padding: 14px !important;
        }

        .m-notice-detail__headline {
            display: grid;
            grid-template-columns: auto auto 1fr;
            align-items: center !important;
            column-gap: 8px !important;
            row-gap: 8px !important;
            margin-bottom: 12px !important;
        }

        .m-notice-detail__back {
            height: 32px;
            min-width: 32px;
            padding: 0 8px;
            border-radius: 6px;
        }

        .m-notice-detail__title {
            grid-column: 1 / -1;
            margin: 0;
            letter-spacing: 0;
        }

        .m-notice-detail__meta-row {
            display: flex !important;
            flex-direction: column;
            align-items: flex-start;
            gap: 12px;
            padding-top: 12px !important;
        }

        .m-notice-detail__meta-main {
            width: 100%;
            display: flex;
            flex-wrap: wrap;
            column-gap: 12px !important;
            row-gap: 6px !important;
        }

        .m-notice-detail__meta-item,
        .m-notice-detail__meta-item i {
            font-size: 12px !important;
        }

        .m-notice-detail__admin {
            width: 100%;
            margin-top: 0;
            display: flex;
            align-items: center;
            gap: 8px;
        }

        .m-notice-detail__admin-btn {
            height: 34px !important;
            padding: 0 14px !important;
            font-size: 13px !important;
            border-radius: 6px;
        }

        .m-notice-detail__body,
        .m-notice-detail__comment {
            padding: 14px !important;
        }

        .m-notice-detail__excerpt {
            padding: 10px 12px;
            margin-bottom: 14px;
            font-size: 14px;
            line-height: 1.75;
        }

        .m-notice-detail__content {
            min-width: 0;
            font-size: 14px;
            line-height: 1.75;
            overflow-wrap: anywhere;

            p {
                font-size: 14px;
                line-height: 1.75;
                margin-bottom: 1rem;
            }

            // 公告正文允许运营侧通过内联样式编排多列内容；手机端强制收拢为单列，
            // 避免 Grid 子项的 min-content 宽度被外层 overflow 隐式裁掉。
            [style*="grid-template-columns:repeat"],
            [style*="grid-template-columns: repeat"] {
                grid-template-columns: minmax(0, 1fr) !important;
                gap: 24px;

                > * {
                    min-width: 0;
                }
            }

            img,
            video,
            iframe {
                max-width: 100%;
            }

            img,
            video {
                height: auto;
            }
        }

        .m-notice-detail__actions {
            margin-top: 14px !important;
            padding-top: 12px !important;
            gap: 8px;
        }

        .m-notice-detail__action-btn {
            height: 34px;
            padding: 0 12px !important;
            font-size: 13px !important;
        }

        .m-notice-detail__comment-title {
            font-size: 20px !important;
            margin-bottom: 12px !important;
        }

        .m-notice-detail__comment-placeholder {
            padding: 12px;
            font-size: 13px;
        }

        .m-notice-detail__affix {
            display: none !important;
        }
    }
}
</style>
