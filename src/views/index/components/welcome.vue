<template>
    <div class="m-welcome">
        <el-carousel v-if="banners.length > 1" class="u-calendar-slider" height="100px" :interval="5000" arrow="hover">
            <el-carousel-item v-for="item in banners" :key="item.ID || item.id || item.img">
                <a class="u-calendar-banner" href="/index/download">
                    <img :src="resolveBannerImage(item.img)" alt="" />
                </a>
            </el-carousel-item>
        </el-carousel>
        <a v-else-if="banners.length === 1" class="u-calendar-banner" href="/index/download">
            <img :src="resolveBannerImage(banners[0].img)" alt="" />
        </a>
        <div v-else class="u-pic" :style="{ backgroundImage: `url(${bg})` }"></div>
        <div class="u-download-actions">
            <a aria-label="下载魔盒助手" class="u-download-badge" href="/index/download?tab=desktop" target="_blank" rel="noopener noreferrer">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="2" y="3" width="20" height="14" rx="2"></rect>
                    <path class="u-download-arrow" d="M12 6v8m-3-3 3 3 3-3"></path>
                    <path d="M12 17v4m-4 0h8"></path>
                </svg>
                <span>魔盒助手</span>
            </a>
            <a
                v-track:click="'index.app.download'"
                class="u-download-badge"
                href="/index/download"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="下载魔盒 App"
            >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="5" y="3" width="14" height="18" rx="3"></rect>
                    <path class="u-download-arrow" d="M12 7v7m-3-3 3 3 3-3"></path>
                    <path d="M10 18h4"></path>
                </svg>
                <span>魔盒 App</span>
            </a>
        </div>
        <i class="u-hook u-hook-left"><img src="@/assets/img/index/hook.png" /></i>
        <i class="u-hook u-hook-right"><img src="@/assets/img/index/hook.png" /></i>
        <a v-if="!banners.length" class="u-frame" href="/index/download" aria-label="下载魔盒 App"></a>
    </div>
</template>

<script>
import { captureException } from "@/utils/observability";
import JX3BOX from "@jx3box/jx3box-common/data/jx3box.json";
import { resolveImagePath } from "@jx3box/jx3box-common/js/utils";
import User from "@jx3box/jx3box-common/js/user";
import { getConfigBanner, getUserSkin } from "@/service/cms.js";

const { __cdn } = JX3BOX;

const DEFAULT_CALENDAR_SKIN = `${__cdn}design/skin/default/pc_calendar.png`;
const PC_CALENDAR_SUBTYPE = "pc_calendar";

export default {
    name: "IndexWelcomeV4",
    components: {},
    data: function () {
        return {
            bg: DEFAULT_CALENDAR_SKIN,
            banners: [],
        };
    },
    mounted: function () {
        this.loadCalendarBanner();
    },
    methods: {
        loadCalendarBanner() {
            getConfigBanner({
                client: this.$store.state.client,
                type: "banner",
                subtype: "calendar",
                status: 1,
                page: 1,
                per: 8,
            })
                .then((res) => {
                    const list = res?.data?.data?.list;
                    this.banners = Array.isArray(list) ? list.filter((item) => item?.img) : [];
                    if (!this.banners.length) {
                        this.loadCalendarSkin();
                    }
                })
                .catch((error) => {
                    captureException(error, { action: "load_list" });
                    this.banners = [];
                    this.loadCalendarSkin();
                });
        },
        loadCalendarSkin() {
            this.bg = DEFAULT_CALENDAR_SKIN;
            if (!User.isLogin()) {
                return;
            }

            const uid = User.getInfo()?.uid;
            if (!uid) {
                return;
            }

            getUserSkin({ user_id: uid })
                .then((res) => {
                    const skins = this.getSkinParts(res?.data?.data);
                    const calendarSkin = this.selectSkinPart(skins, PC_CALENDAR_SUBTYPE);
                    const image = this.resolveSkinImage(this.getSkinImage(calendarSkin));
                    if (image) {
                        this.bg = image;
                    }
                })
                .catch((error) => {
                    captureException(error, { action: "load_list" });
                    this.bg = DEFAULT_CALENDAR_SKIN;
                });
        },
        getSkinParts(data) {
            const rows = Array.isArray(data) ? data : Array.isArray(data?.list) ? data.list : [];
            return rows.reduce((list, row) => {
                if (Array.isArray(row?.skins)) {
                    return list.concat(row.skins);
                }
                if (row?.subtype) {
                    list.push(row);
                }
                return list;
            }, []);
        },
        selectSkinPart(skins, subtype) {
            const list = (skins || []).filter((item) => item?.subtype === subtype && this.getSkinImage(item));
            if (!list.length) {
                return null;
            }
            const theme = this.getCurrentTheme();
            return (
                list.find((item) => this.normalizeTheme(item.theme) === "all") ||
                list.find((item) => this.normalizeTheme(item.theme) === theme) ||
                list.find((item) => !item.theme) ||
                null
            );
        },
        getSkinImage(item) {
            return item?.image || item?.img || item?.url || "";
        },
        normalizeTheme(theme) {
            return String(theme || "")
                .trim()
                .toLowerCase();
        },
        getCurrentTheme() {
            const html = document?.documentElement;
            const body = document?.body;
            const theme =
                html?.dataset?.theme ||
                body?.dataset?.theme ||
                localStorage.getItem("__theme") ||
                localStorage.getItem("theme") ||
                "";
            if (String(theme).toLowerCase() === "dark") {
                return "dark";
            }
            if (html?.classList?.contains("dark") || body?.classList?.contains("dark")) {
                return "dark";
            }
            return "light";
        },
        resolveSkinImage(image = "") {
            const raw = String(image || "").trim();
            if (!raw) {
                return "";
            }
            if (/^https?:\/\//i.test(raw) || raw.startsWith("//")) {
                return resolveImagePath(raw);
            }
            const cdnBase = String(__cdn || "https://cdn.jx3box.com/").replace(/\/+$/, "");
            return resolveImagePath(`${cdnBase}/${raw.replace(/^\/+/, "")}`);
        },
        resolveBannerImage(image = "") {
            return resolveImagePath(image);
        },
    },
};
</script>

<style lang="less">
@import "@/assets/css/index/welcome.less";
</style>
