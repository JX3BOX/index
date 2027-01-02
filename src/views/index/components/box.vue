<template>
    <section
        v-if="loading || (data && data.length)"
        class="m-box-v5 m-box bg-white shadow-xs border border-gray-200"
        :aria-busy="loading"
    >
        <div class="m-box-v5__header flex items-center justify-between mb-8">
            <div class="m-box-v5__header-left flex items-center">
                <div class="u-header-icon-wrap">
                    <el-icon class="u-header-icon"><Menu /></el-icon>
                </div>
                <div class="u-header-meta">
                    <a class="u-title" href="/app" target="_blank">{{ $t("index.box.title") }}</a>
                    <mini-bread class="u-subtitle" name="index_notification" />
                </div>
            </div>

            <div class="m-box-v5__header-right flex items-center gap-2">
                <span v-if="loading" class="u-box-skeleton u-box-skeleton--button" aria-hidden="true"></span>
                <template v-else>
                    <button
                        class="u-btn u-btn--ghost"
                        type="button"
                        v-if="!!options.disabled"
                        @click="active"
                    >
                        {{ $t("index.box.customize") }}
                    </button>
                    <template v-else>
                        <button class="u-btn u-btn--light" type="button" :disabled="saving" @click="resetLocal">
                            {{ $t("index.box.reset") }}
                        </button>
                        <button class="u-btn u-btn--dark" type="button" :disabled="saving" @click="save">
                            {{ $t("index.box.save") }}
                        </button>
                    </template>
                </template>
            </div>
        </div>

        <div v-if="loading" class="m-box-v5__list m-box-v5__skeleton-list" aria-hidden="true">
            <div v-for="item in skeletonItemCount" :key="item" class="m-box-v5__skeleton-item">
                <span class="u-box-skeleton u-box-skeleton--icon"></span>
                <span class="u-box-skeleton u-box-skeleton--text"></span>
            </div>
        </div>

        <draggable
            v-else
            class="m-box-v5__list"
            :class="{ isEditMode: !options.disabled }"
            tag="ul"
            v-model="data"
            @change="update"
            item-key="uuid"
            :disabled="options.disabled"
            :animation="options.animation"
        >
            <template #item="{ element: item, index }">
                <li
                    class="m-box-v5__item-wrapper"
                    :class="{
                        'u-lf': computedIsLF(item, index),
                        hidden: !canSee(item.uuid),
                    }"
                    v-show="item.status"
                    @click="onReport(item.href)"
                >
                    <el-tooltip
                        class="item"
                        effect="dark"
                        :content="item.name"
                        :disabled="options.disabled"
                        placement="top"
                        :open-delay="50"
                    >
                        <a
                            v-track:click="options.disabled ? 'index.tools.open' : null"
                            :href="options.disabled ? getBoxHref(item) : null"
                            :target="item.href.startsWith('/') ? target : '_blank'"
                            class="m-box-v5__item group"
                            :class="{ 'u-doing': !item.status }"
                            @click="markAsSeen(item)"
                        >
                            <div class="m-box-v5__icon-box">
                                <img
                                    class="u-pic"
                                    :src="getBoxIcon(item.img)"
                                    :class="{ hidden: !canSee(item.uuid) }"
                                />
                                <span
                                    v-if="item.markText?.trim()"
                                    class="u-mark-label"
                                    :class="{ 'u-mark-label--warning': item.markStyle?.trim() === 'warning' }"
                                >{{ item.markText }}</span>
                                <span v-if="shouldShowMark(item)" class="u-mark-dot"></span>
                            </div>
                            <span class="u-txt">{{ showAbbr ? item.abbr : item.name }}</span>

                            <span class="u-control" @click.stop.prevent>
                                <el-icon
                                    class="u-break"
                                    :title="$t('index.box.tooltip.breakLine')"
                                    :class="{ on: isLF(item.uuid) }"
                                    @click.stop.prevent="cut(item.uuid)"
                                    ><Scissor
                                /></el-icon>
                                <el-icon
                                    class="u-hide"
                                    :title="$t('index.box.tooltip.hide')"
                                    v-if="canSee(item.uuid)"
                                    @click.stop.prevent="hideIt(item.uuid)"
                                    ><Delete
                                /></el-icon>
                                <el-icon
                                    class="u-show"
                                    :title="$t('index.box.tooltip.show')"
                                    v-if="!canSee(item.uuid)"
                                    @click.stop.prevent="showIt(item.uuid)"
                                    ><View
                                /></el-icon>
                            </span>

                            <i class="u-pop" v-if="isEditor && pop[item.uuid]"></i>
                        </a>
                    </el-tooltip>
                </li>
            </template>
        </draggable>

        <div v-if="!loading" class="m-box-v5__footer">
            <button class="u-btn u-btn--light" type="button" v-if="defined" @click="reset">
                {{ $t("index.box.reset") }}
            </button>
            <button class="u-btn u-btn--light" type="button" @click="downBoxSetting" v-if="isLogin">
                {{ $t("index.box.resync") }}
            </button>
        </div>
    </section>
</template>

<script>
import { captureException } from "@/utils/observability";
import _ from "lodash";

// BOX设置
import box from "@/assets/data/box.json";
import { buildTarget } from "@jx3box/jx3box-common/js/utils";
import JX3BOX from "@jx3box/jx3box-common/data/jx3box.json";
import draggable from "vuedraggable";
import User from "@jx3box/jx3box-common/js/user";

import { getMeta, setMeta } from "@/service/user.js";
import { getHelperPnt, getMenu } from "@/service/setting.js";
import Mini_bread from "./mini_bread.vue";

const { __cdn } = JX3BOX;

const KEY = "boxmatrix";
const MARK_SEEN_KEY = "boxmatrix_seen_marks_v1";
const LEGACY_MARK_VERSION = 1;

export default {
    name: "box",
    props: [],
    components: {
        draggable,
        "mini-bread": Mini_bread,
    },
    data: function () {
        return {
            // 数据
            data: [],
            loading: true,

            // 默认
            default_map: {},
            default_data: [],
            default_lf: [],
            default_order: [],

            // 自定义
            order: [],
            hide: [],
            lf: [],

            // UI
            options: {
                disabled: true,
                animation: 150,
            },
            saving: false,
            showAbbr: true,
            seenMarks: {},

            // 云端
            isLogin: User.isLogin(),
            defined: false,

            // 仅管理可见
            isEditor: User.isEditor(),
            pop: {
                cj: false,
                knowledge: false,
                item: false,
            },
        };
    },
    computed: {
        target: function () {
            return buildTarget();
        },
        custom: function () {
            return {
                order: this.order,
                hide: this.hide,
                lf: this.lf,
            };
        },
        setting: function () {
            return JSON.stringify(this.custom);
        },
        client: function () {
            return this.$store.state.client;
        },
        userId: function () {
            return User.getInfo().uid;
        },
        prefix: function () {
            return this.client === "std" ? "www" : "origin";
        },
        skeletonItemCount: function () {
            return this.data.filter((item) => item.status && this.canSee(item.uuid)).length || 12;
        },
    },
    methods: {
        buildRawData(raw, isPro = false) {
            const source = Array.isArray(raw) ? raw : box;
            const default_data = source.filter(
                (item) => (item.client === "all" || item.client === this.client) && (!item.pro_only || isPro)
            );
            this.default_data = default_data;
            this.data = [...default_data];

            const default_map = {};
            const default_lf = [];
            const default_order = [];

            _.each(default_data, (item) => {
                default_map[item.uuid] = item;
                if (item.lf) default_lf.push(item.uuid);
                default_order.push(item.uuid);
            });

            this.default_map = default_map;
            this.default_lf = default_lf;
            this.lf = [...default_lf];
            this.default_order = default_order;
            this.order = [...default_order];
        },
        async init() {
            const [menu, membership] = await Promise.allSettled([
                getMenu("box"),
                this.isLogin && User.isPRO(),
            ]);
            for (const result of [menu, membership]) {
                if (result.status === "rejected") captureException(result.reason, { action: "load_list" });
            }
            this.buildRawData(menu.value?.data?.data?.val, membership.value === true);
            this.getBoxSetting();
            this.loading = false;
        },
        getBoxSetting: function () {
            let val = localStorage.getItem(KEY);
            if (val) {
                try {
                    let data = JSON.parse(val);
                    this.buildData(data);
                } catch (e) {
                    captureException(e, { action: "load_list" });
                    console.log("[getBoxSetting]本地设置数据解析异常", e);
                }
            }
        },
        downBoxSetting: function () {
            getMeta(KEY).then((res) => {
                let val = res.data.data;
                if (val) {
                    try {
                        let data = JSON.parse(val);
                        this.buildData(data);
                        localStorage.setItem(KEY, this.setting);

                        this.$notify({
                            title: this.$t("index.box.notify.successTitle"),
                            message: this.$t("index.box.notify.syncToLocal"),
                            type: "success",
                        });
                    } catch (e) {
                        captureException(e, { action: "load_list" });
                        console.log("[downBoxSetting]远程设置数据解析异常", e);
                    }
                } else {
                    this.$notify({
                        title: this.$t("index.box.notify.infoTitle"),
                        message: this.$t("index.box.notify.noRemote"),
                        type: "info",
                    });
                }
            });
        },
        buildData: function (data) {
            if (!data || typeof data !== "object") return;

            this.data = [...this.default_data];
            this.order = [...this.default_order];
            this.hide = [];
            this.lf = [...this.default_lf];
            this.defined = false;

            const normalizeUuids = (value) => {
                if (!Array.isArray(value)) return [];
                return _.uniq(value.filter((uuid) => typeof uuid === "string" && this.default_map[uuid]));
            };

            if (Array.isArray(data.order)) {
                const savedOrder = normalizeUuids(data.order);
                this.order = savedOrder.concat(_.difference(this.default_order, savedOrder));
                this.data = this.order.map((uuid) => this.default_map[uuid]);
                this.defined = true;
            }
            if (Array.isArray(data.hide)) {
                this.hide = normalizeUuids(data.hide);
                this.defined = true;
            }
            if (Array.isArray(data.lf)) {
                this.lf = normalizeUuids(data.lf);
                this.defined = true;
            }
        },
        active: function () {
            this.options.disabled = false;
        },
        update: function () {
            let order = [];
            this.data.forEach((item) => {
                order.push(item.uuid);
            });
            this.order = order;
            this.defined = true;
        },
        save: async function () {
            if (this.saving) return;
            if (!this.defined) {
                this.options.disabled = true;
                return;
            }

            this.saving = true;
            try {
                const setting = this.setting;
                localStorage.setItem(KEY, setting);
                if (this.isLogin) {
                    await setMeta(KEY, setting);
                }
                this.options.disabled = true;
                this.$notify({
                    title: this.$t("index.box.notify.successTitle"),
                    message: this.$t("index.box.notify.saveSuccess"),
                    type: "success",
                });
            } catch (e) {
                captureException(e, { action: "submit" });
                console.error("[saveBoxSetting]保存设置失败", e);
                this.$notify({
                    title: this.$t("index.box.notify.errorTitle"),
                    message: this.$t("index.box.notify.saveFailed"),
                    type: "error",
                });
            } finally {
                this.saving = false;
            }
        },
        resetLocal: function () {
            this.$confirm(
                this.$t("index.box.notify.resetLocalConfirmText"),
                this.$t("index.box.notify.resetConfirmTitle"),
                {
                    confirmButtonText: this.$t("index.box.notify.resetConfirmBtn"),
                    type: "warning",
                }
            )
                .then(() => {
                    this.data = [...this.default_data];
                    this.order = [...this.default_order];
                    this.lf = [...this.default_lf];
                    this.hide = [];
                    this.defined = true;
                })
                .catch((error) => {
                    captureException(error, { action: "submit" });
                });
        },
        reset: function () {
            this.$alert(this.$t("index.box.notify.resetConfirmText"), this.$t("index.box.notify.resetConfirmTitle"), {
                confirmButtonText: this.$t("index.box.notify.resetConfirmBtn"),
                callback: (action) => {
                    if (action == "confirm") {
                        this.data = [...this.default_data];
                        this.order = [...this.default_order];
                        this.lf = [...this.default_lf];
                        this.hide = [];
                        this.defined = true;
                        this.save();
                    }
                },
            });
        },
        canSee: function (uuid) {
            return !this.hide.includes(uuid);
        },
        hideIt: function (uuid) {
            this.hide.push(uuid);
            this.defined = true;
        },
        showIt: function (uuid) {
            let i = this.hide.indexOf(uuid);
            this.hide.splice(i, 1);
            this.defined = true;
        },
        isLF: function (uuid) {
            return this.lf.includes(uuid);
        },
        computedIsLF: function (item, index) {
            if (this.isLF(item.uuid)) return true;

            for (let i = index - 1; i >= 0; i--) {
                let prev = this.data[i];
                let isPrevVisible = false;

                if (!prev.status) {
                    isPrevVisible = false;
                } else if (!this.canSee(prev.uuid)) {
                    isPrevVisible = !this.options.disabled;
                } else {
                    isPrevVisible = true;
                }

                if (isPrevVisible) {
                    break;
                }

                if (this.isLF(prev.uuid)) {
                    return true;
                }
            }
            return false;
        },
        cut: function (uuid) {
            if (this.isLF(uuid)) {
                let i = this.lf.indexOf(uuid);
                this.lf.splice(i, 1);
            } else {
                this.lf.push(uuid);
            }
            this.defined = true;
        },
        normalizeMarkTime(value) {
            if (value === null || value === undefined || value === "") return 0;

            const numericValue = Number(value);
            const time = Number.isFinite(numericValue) ? numericValue : Date.parse(value);
            return Number.isFinite(time) && time > 0 ? time : 0;
        },
        getMarkVersion(item) {
            if (!item?.hasMark) return 0;
            return this.normalizeMarkTime(item.markTime) || LEGACY_MARK_VERSION;
        },
        loadSeenMarks() {
            try {
                const value = JSON.parse(localStorage.getItem(MARK_SEEN_KEY) || "{}");
                if (!value || typeof value !== "object" || Array.isArray(value)) return;

                this.seenMarks = Object.fromEntries(
                    Object.entries(value).filter(
                        ([uuid, version]) => typeof uuid === "string" && this.normalizeMarkTime(version)
                    )
                );
            } catch (e) {
                captureException(e, { action: "load_list" });
                console.warn("[loadBoxSeenMarks]红点阅读记录解析失败", e);
                this.seenMarks = {};
            }
        },
        shouldShowMark(item) {
            const markVersion = this.getMarkVersion(item);
            const seenVersion = this.normalizeMarkTime(this.seenMarks[item?.uuid]);
            return markVersion > seenVersion;
        },
        markAsSeen(item) {
            if (!this.options.disabled) return;

            const markVersion = this.getMarkVersion(item);
            if (!markVersion || !this.shouldShowMark(item)) return;

            this.seenMarks = {
                ...this.seenMarks,
                [item.uuid]: markVersion,
            };
            try {
                localStorage.setItem(MARK_SEEN_KEY, JSON.stringify(this.seenMarks));
            } catch (e) {
                captureException(e, { action: "load_list" });
                console.warn("[saveBoxSeenMarks]红点阅读记录保存失败", e);
            }
        },
        getPop: function () {
            getHelperPnt().then((res) => {
                let data = res.data.data;
                for (let key in data) {
                    if (key == "achievement") {
                        this.pop.cj += ~~data[key];
                    } else if (key == "team_events_record" || key == "team_race") {
                        this.pop.team = ~~this.pop.team + ~~data[key];
                    } else if (key == "team_verify_log") {
                        this.pop.rank = ~~data[key];
                    } else if (this.pop[key]) {
                        this.pop[key] = ~~data[key];
                    }
                }
            });
        },
        onReport(href) {
            // reportNow({
            //     caller: "index_matrix",
            //     data: {
            //         item: `${this.prefix}:${href}`,
            //     },
            // });
        },
        getBoxHref(item) {
            if (!item.is_dev || !item.href) return item.href;
            try {
                const url = new URL(item.href, "https://test.jx3box.com/");
                if (!["http:", "https:"].includes(url.protocol)) return null;
                return "https://test.jx3box.com" + url.pathname + url.search + url.hash;
            } catch {
                return null;
            }
        },
        getBoxIcon(val) {
            return __cdn + "logo/logo-light/" + (val || "");
        },
    },
    created: function () {
        this.loadSeenMarks();
        this.buildRawData(box);
    },
    mounted: function () {
        this.init();
        // if (this.isEditor) this.getPop();
    },
};
</script>

<style lang="less">
.m-box-v5 {
    border-radius: 3rem;
    padding: 2rem;
    border-color: rgba(226, 232, 240, 0.6);

    .m-box-v5__header-left {
        column-gap: 1rem;
    }

    .u-header-icon-wrap {
        width: 3rem;
        height: 3rem;
        border-radius: 1rem;
        background: #0f172a;
        color: #f59e0b;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
    }

    .u-header-icon {
        font-size: 1.5rem;
        line-height: 1;
    }

    .u-title {
        margin: 0;
        font-size: 1.5rem;
        line-height: 1.2;
        font-weight: 600;
        color: #1e293b;
        letter-spacing: -0.02em;
        text-decoration: none;
    }

    .u-subtitle {
        margin: 0.25rem 0 0;
        font-size: 0.75rem;
        font-weight: 700;
        color: #94a3b8;
        line-height: 1.4;
        .db;
        a {
            color: #94a3b8;
        }
    }

    .u-bread {
        margin-top: 0.35rem;
    }

    .u-btn {
        border: 1px solid #e2e8f0;
        border-radius: 1rem;
        padding: 0.75rem 1.25rem;
        font-size: 0.75rem;
        font-weight: 700;
        line-height: 1;
        transition: all 0.2s ease;
        cursor: pointer;

        &:disabled {
            cursor: not-allowed;
            opacity: 0.6;
        }
    }

    .u-btn--ghost {
        background: #f8fafc;
        color: #475569;

        &:hover {
            background: #f1f5f9;
        }
    }

    .u-btn--dark {
        background: #0f172a;
        border-color: #0f172a;
        color: #f8fafc;

        &:hover {
            opacity: 0.9;
        }
    }

    .u-btn--light {
        background: #fff;
        color: #475569;

        &:hover {
            background: #f8fafc;
        }
    }

    .u-box-skeleton {
        display: block;
        background: linear-gradient(90deg, #f3f4f6 25%, #e5e7eb 37%, #f3f4f6 63%);
        background-size: 400% 100%;
        animation: box-skeleton-loading 1.4s ease infinite;
    }

    .u-box-skeleton--button {
        width: 6rem;
        height: 2.25rem;
        border-radius: 1rem;
    }

    .m-box-v5__skeleton-item {
        display: flex;
        flex-direction: column;
        align-items: center;
        width: 100%;
        max-width: 5.6rem;
        padding: 1rem;
        box-sizing: border-box;
    }

    .u-box-skeleton--icon {
        width: 3.5rem;
        height: 3.5rem;
        margin-bottom: 1rem;
        border-radius: 1rem;
    }

    .u-box-skeleton--text {
        width: 65%;
        height: 10px;
        margin: 2.8px 0;
        border-radius: 999px;
    }

    @keyframes box-skeleton-loading {
        0% {
            background-position: 100% 50%;
        }
        100% {
            background-position: 0 50%;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .u-box-skeleton {
            animation: none;
        }
    }

    .m-box-v5__list {
        margin: 0;
        padding: 0;
        list-style: none;
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(5.6rem, 5.6rem));
        gap: clamp(0.75rem, 1.6vw, 0.8rem);
        justify-content: flex-start;
    }

    .m-box-v5__item-wrapper {
        display: flex;
        justify-content: center;
        width: 100%;
        max-width: 5.6rem;

        &.hidden {
            display: none;
        }

        &.u-lf {
            grid-column-start: 1;
        }
    }

    .m-box-v5__item {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        border-radius: 2rem;
        padding: 1rem;
        width: 100%;
        box-sizing: border-box;
        text-decoration: none;
        // transition: all 0.2s ease;
        cursor: pointer;

        &:hover {
            // background: #f8fafc;
            transform: translateY(-1px);
        }

        &:active {
            transform: scale(0.98);
        }

        &.u-doing {
            opacity: 0.35;
            pointer-events: none;
        }
    }

    .m-box-v5__icon-box {
        position: relative;
        width: 3.5rem;
        height: 3.5rem;
        margin: 0 auto 1rem;
        border-radius: 1rem;
        background: #fff;
        border: 1px solid #f1f5f9;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.2s ease;
    }

    .m-box-v5__item:hover .m-box-v5__icon-box {
        transform: scale(1.06);
        box-shadow: 0 12px 24px rgba(15, 23, 42, 0.12);
    }

    .u-pic {
        width: 2rem;
        height: 2rem;
        display: block;
    }

    .u-txt {
        display: block;
        width: 100%;
        text-align: center;
        font-size: 13px;
        font-weight: 500;
        color: #334155;
        line-height: 1.2;
        letter-spacing: -0.02em;
    }

    .u-mark-label {
        position: absolute;
        bottom: -0.35rem;
        left: 50%;
        transform: translateX(-50%);
        padding: 0 0.35rem;
        border: 1px solid #c4b5fd;
        border-radius: 999px;
        background: #f5f3ff;
        color: #5b21b6;
        font-size: 9px;
        font-weight: 700;
        line-height: 1.4;
        letter-spacing: 0.06em;
        white-space: nowrap;

        &--warning {
            border-color: mix(@v4yellow, white, 65%);
            background: mix(@v4yellow, white, 20%);
            color: darken(@v4yellow, 32%);
        }
    }

    .u-mark-dot {
        position: absolute;
        right: -0.14rem;
        top: -0.14rem;
        width: 0.45rem;
        height: 0.45rem;
        border-radius: 9999px;
        background-color: #ef4444;
        box-shadow: 0 0 0 3px #fff;
        z-index: 2;
        animation: boxDotBlink 1.2s ease-in-out infinite;
    }

    .u-control {
        display: none;
    }

    .m-box-v5__footer {
        margin-top: 1rem;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 0.75rem;
        display: none;
    }

    @keyframes popBlink {
        from {
            opacity: 0.45;
        }
        to {
            opacity: 1;
        }
    }

    @keyframes boxDotBlink {
        0% {
            transform: scale(0.9);
            opacity: 0.55;
        }
        50% {
            transform: scale(1.15);
            opacity: 1;
        }
        100% {
            transform: scale(0.9);
            opacity: 0.55;
        }
    }

    .u-pop {
        position: absolute;
        right: 0.7rem;
        bottom: 0.7rem;
        width: 8px;
        height: 8px;
        border-radius: 9999px;
        background-color: #ef4444;
        animation: popBlink 0.5s infinite ease-in-out;
    }

    .m-box-v5__list.isEditMode {
        .m-box-v5__item-wrapper {
            display: block !important;
        }

        .m-box-v5__item-wrapper.hidden {
            opacity: 0.45;
        }

        .m-box-v5__item {
            border: 1px dashed #cbd5e1;
            background: #fff;
            border-radius: 1.5rem;
            cursor: move;
            padding: 1rem 0.65rem;
            width: 100%;
        }

        .u-control {
            display: block;
            margin-top: 0.45rem;
            font-size: 0.85rem;

            i {
                // padding: 0 4px;
                margin: 0 4px;
                color: #64748b;
                cursor: pointer;

                &:hover {
                    color: @v4primary;
                }
            }

            .u-break.on {
                color: @v4primary;
            }
        }
    }
}

@media screen and (max-width: @phone) {
    .m-box-v5 {
        border-radius: 1.5rem;
        padding: 1.25rem;

        .m-box-v5__header {
            flex-direction: row;
            align-items: center;
            justify-content: space-between;
            gap: 0.75rem;
            margin-bottom: 1.25rem;
        }

        .m-box-v5__header-left {
            min-width: 0;
            flex: 1 1 auto;
        }

        .m-box-v5__header-right {
            width: auto;
            flex: 0 0 auto;
            justify-content: flex-end;
        }

        .m-box-v5__footer {
            width: 100%;
            justify-content: flex-start;
            flex-wrap: wrap;
        }

        .u-btn {
            padding: 0.65rem 0.9rem;
            white-space: nowrap;
        }

        .u-box-skeleton--button {
            width: 4.75rem;
            height: 2rem;
        }

        .u-header-icon-wrap {
            width: 2.5rem;
            height: 2.5rem;
            border-radius: 0.9rem;
        }

        .u-title {
            font-size: 1rem;
        }

        .u-subtitle {
            margin-top: 0.15rem;
            font-size: 0.7rem;
        }

        .m-box-v5__list {
            grid-template-columns: repeat(auto-fill, minmax(4rem, 1fr));
            gap: 0.5rem;
            justify-content: flex-start;
        }

        .m-box-v5__item-wrapper {
            width: 100%;
            max-width: 4rem;
        }

        .m-box-v5__skeleton-item {
            max-width: 4rem;
            padding: 0.75rem 0.45rem;
        }

        .m-box-v5__item {
            border-radius: 1.2rem;
            padding: 0.75rem 0.45rem;
            width: 100%;
        }

        .m-box-v5__icon-box {
            width: 3rem;
            height: 3rem;
            border-radius: 0.85rem;
            margin-bottom: 0.5rem;
        }

        .u-box-skeleton--icon {
            width: 3rem;
            height: 3rem;
            margin-bottom: 0.5rem;
            border-radius: 0.85rem;
        }

        .u-box-skeleton--text {
            margin: 1px 0;
        }

        .u-pic {
            width: 1.5rem;
            height: 1.5rem;
        }

        .u-txt {
            font-size: 10px;
        }
    }
}

@media (hover: none) {
    .m-box-v5 {
        .m-box-v5__item:hover {
            background: transparent;
            transform: none;
        }

        .m-box-v5__item:hover .m-box-v5__icon-box {
            transform: none;
            box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
        }
    }
}
</style>
