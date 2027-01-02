<script setup>
import { captureException } from "@/utils/observability";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useEventListener } from "@vueuse/core";
import { ElMessage } from "element-plus";
import JX3BOX from "@jx3box/jx3box-common/data/jx3box.json";
import User from "@jx3box/jx3box-common/js/user";
import { checkDecoration, receiveDecoration } from "@/service/cms";

const emit = defineEmits(["close", "enter"]);
const decorationKey = "jx3box-birthday-7";
const decorationTypes = ["atcard", "homebg", "sidebar", "calendar", "comment", "avatar"];
const assetRoot = JX3BOX.__cdn + "design/event/birthday/2026_7th/home/";
const avatarUrl = ref(JX3BOX.default_avatar);
const visible = ref(true);
const ready = ref(false);
const opening = ref(false);
const claiming = ref(false);
const busy = computed(() => !visible.value || opening.value || claiming.value);
let openTimer;

function refreshAvatar() {
    const info = User.isLogin() ? User.getInfo() : null;
    avatarUrl.value = info?.avatar || info?.avatar_origin || JX3BOX.default_avatar;
}

function openTicket() {
    if (!ready.value || busy.value) return;
    opening.value = true;
    openTimer = window.setTimeout(() => {
        visible.value = false;
    }, 720);
}

async function claimGift() {
    if (busy.value) return;
    if (!User.isLogin()) {
        User.toLogin();
        return;
    }
    claiming.value = true;
    try {
        const response = await checkDecoration({ key: decorationKey, type: decorationTypes.join(",") });
        const ownedTypes = response.data.data;
        if (!Array.isArray(ownedTypes)) {
            ElMessage.error("暂时无法查询装扮领取状态，请稍后重试");
            return;
        }
        const missingTypes = decorationTypes.filter((type) => !ownedTypes.includes(type));
        if (missingTypes.length) {
            await receiveDecoration({ key: decorationKey, type: missingTypes.join(",") });
            ElMessage.success("魔盒七周年装扮领取成功");
        } else {
            ElMessage.info("你已经领过这套七周年装扮啦");
        }
        visible.value = false;
    } catch (error) {
        captureException(error, { action: "submit" });
        const data = error?.response?.data || error?.data;
        if (Number(data?.code) === 20025) {
            ElMessage.info("你已经领过这套七周年装扮啦");
            visible.value = false;
        } else {
            ElMessage.error(data?.msg || "领取失败，请稍后重试");
        }
    } finally {
        claiming.value = false;
    }
}

onMounted(refreshAvatar);
useEventListener(window, "focus", refreshAvatar);
useEventListener(window, "storage", refreshAvatar);
onBeforeUnmount(() => window.clearTimeout(openTimer));
</script>

<template>
    <el-dialog
        v-model="visible"
        title="魔盒七周年庆活动入口"
        class="m-birthday-ticket-dialog"
        append-to-body
        align-center
        :show-close="false"
        :close-on-click-modal="false"
        :close-on-press-escape="!busy"
        @closed="emit(opening ? 'enter' : 'close')"
    >
        <div class="m-birthday-ticket" :class="{ 'is-ready': ready, 'is-opening': opening }">
            <div class="ticket-wrap" @animationend.self="ready = true">
                <div class="ticket-float">
                    <button
                        class="ticket"
                        type="button"
                        :aria-label="opening ? '正在打开魔盒七周年游乐园' : '打开魔盒七周年游乐园'"
                        :disabled="!ready || busy"
                        @click="openTicket"
                    >
                        <span class="ticket__half ticket__half--left">
                            <img :src="assetRoot + 'card1.png'" alt="" draggable="false" />
                        </span>
                        <span class="ticket__half ticket__half--right">
                            <img :src="assetRoot + 'card2.png'" alt="" draggable="false" />
                            <span class="ticket__avatar" aria-hidden="true">
                                <img :src="avatarUrl" alt="" draggable="false" @error="avatarUrl = JX3BOX.default_avatar" />
                            </span>
                        </span>
                    </button>
                    <button class="close-btn" type="button" aria-label="关闭七周年票券" :disabled="busy" @click="visible = false">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M6 6l12 12M18 6L6 18" />
                        </svg>
                    </button>
                </div>
                <div class="ticket-actions">
                    <button class="action-btn action-btn--primary" type="button" :disabled="!ready || busy" @click="openTicket">
                        前往乐园
                    </button>
                    <button class="action-btn action-btn--secondary" type="button" :disabled="!ready || busy" @click="claimGift">
                        {{ claiming ? "领取中…" : "直接领奖" }}
                    </button>
                </div>
            </div>
        </div>
    </el-dialog>
</template>

<style>
.el-dialog.m-birthday-ticket-dialog {
    width: fit-content;
    max-width: none;
    padding: 0;
    background: transparent;
    box-shadow: none;
}

.m-birthday-ticket-dialog .el-dialog__header {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    padding: 0;
}

.m-birthday-ticket-dialog .el-dialog__body {
    padding: 0;
}
</style>

<style scoped>
.ticket-wrap {
    position: relative;
    width: min(88vw, clamp(360px, 24.792vw, 640px), 72vh);
    aspect-ratio: 476 / 203;
    animation: ticket-fall 1.12s cubic-bezier(0.18, 0.86, 0.26, 1.04) both;
}

.ticket-float {
    position: absolute;
    inset: 0;
    z-index: 2;
    animation: ticket-float 5.2s ease-in-out 1.25s infinite;
}

.ticket {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 16px;
    background: transparent;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    filter: drop-shadow(0 24px 30px rgba(31, 19, 74, 0.42));
    transition: filter 0.35s ease, transform 0.35s ease;
    appearance: none;
}

.ticket:focus-visible {
    outline: 2px solid rgba(255, 247, 210, 0.9);
    outline-offset: 10px;
}

.ticket:hover {
    filter: brightness(1.035) drop-shadow(0 28px 36px rgba(31, 19, 74, 0.5));
}

.ticket:disabled {
    cursor: default;
    opacity: 1;
}

.ticket-actions {
    position: absolute;
    left: 50%;
    top: calc(100% + 22px);
    z-index: 3;
    display: flex;
    align-items: center;
    gap: 12px;
    transform: translate(-50%, 8px);
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.35s ease, transform 0.35s ease;
}

.m-birthday-ticket.is-ready .ticket-actions {
    opacity: 1;
    transform: translate(-50%, 0);
    pointer-events: auto;
    transition-delay: 0.16s;
}

.m-birthday-ticket.is-opening .ticket-actions {
    opacity: 0;
    transform: translate(-50%, 8px);
    pointer-events: none;
    transition-delay: 0s;
}

.action-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 138px;
    height: 46px;
    padding: 0 26px;
    border-radius: 999px;
    font-family: "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif;
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.08em;
    line-height: 1.3;
    white-space: nowrap;
    text-align: center;
    cursor: pointer;
    appearance: none;
    transition: transform 0.2s ease, filter 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease,
        border-color 0.2s ease, color 0.2s ease;
}

.action-btn--primary {
    border: 1px solid rgba(255, 246, 206, 0.8);
    background: linear-gradient(180deg, #fff4c9 0%, #ffdf8b 42%, #eebc55 100%);
    color: #4b2e08;
    text-shadow: 0 1px 0 rgba(255, 255, 255, 0.45);
    box-shadow: 0 12px 30px rgba(29, 17, 70, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.85);
}

.action-btn--primary:hover {
    transform: translateY(-1px);
    filter: brightness(1.035);
    box-shadow: 0 15px 34px rgba(29, 17, 70, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.9);
}

.action-btn--secondary {
    border: 1px solid rgba(255, 226, 150, 0.55);
    background: rgba(13, 10, 28, 0.52);
    color: #ffe8b0;
    text-shadow: 0 1px 8px rgba(0, 0, 0, 0.45);
    box-shadow: 0 10px 26px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.08);
    backdrop-filter: blur(8px);
}

.action-btn--secondary:hover {
    transform: translateY(-1px);
    border-color: rgba(255, 226, 150, 0.8);
    background: rgba(35, 25, 65, 0.78);
    color: #fff0c2;
}

.action-btn:active {
    transform: translateY(0) scale(0.99);
}

.action-btn:disabled {
    cursor: default;
    opacity: 0.78;
    filter: saturate(0.85);
    transform: none;
}

.close-btn {
    position: absolute;
    top: -18px;
    right: -16px;
    z-index: 4;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 1px solid rgba(255, 255, 255, 0.32);
    border-radius: 50%;
    background: rgba(13, 10, 28, 0.55);
    color: rgba(255, 255, 255, 0.9);
    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.22);
    backdrop-filter: blur(8px);
    cursor: pointer;
    appearance: none;
    opacity: 0;
    pointer-events: none;
    transform: translateY(4px) scale(0.92);
    transition: opacity 0.3s ease, transform 0.3s ease, background-color 0.2s ease, border-color 0.2s ease,
        color 0.2s ease;
}

.m-birthday-ticket.is-ready .close-btn {
    opacity: 1;
    pointer-events: auto;
    transform: translateY(0) scale(1);
    transition-delay: 0.12s;
}

.m-birthday-ticket.is-opening .close-btn {
    opacity: 0;
    pointer-events: none;
    transform: translateY(4px) scale(0.92);
    transition-delay: 0s;
}

.close-btn svg {
    width: 16px;
    height: 16px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
}

.close-btn:hover {
    transform: scale(1.08);
    border-color: rgba(255, 226, 150, 0.65);
    background: rgba(30, 22, 55, 0.8);
    color: #ffe6a8;
}

.close-btn:disabled {
    cursor: default;
    opacity: 0.55;
}

.action-btn:focus-visible,
.close-btn:focus-visible {
    outline: 2px solid rgba(255, 240, 190, 0.9);
    outline-offset: 4px;
}

.ticket__half {
    position: absolute;
    top: 0;
    height: 100%;
    display: block;
    overflow: hidden;
    pointer-events: none;
    will-change: transform;
    transition: transform 0.64s cubic-bezier(0.2, 0.82, 0.22, 1);
    transform-origin: 50% 50%;
}

.ticket__half--left {
    left: 0;
    width: 73.9496%;
    border-radius: 16px 0 0 16px;
}

.ticket__half--right {
    left: 74.7899%;
    width: 25.2101%;
    border-radius: 0 16px 16px 0;
}

/* 64 × 64 头像相对于 120 × 203 票根定位，随票根一起旋转。 */
.ticket__avatar {
    position: absolute;
    left: 23.3333%;
    top: 11.3301%;
    width: 53.3333%;
    aspect-ratio: 1;
    overflow: hidden;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 0 0 4px #fff;
    z-index: 2;
}

.ticket__avatar img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: 50% 42%;
}

.ticket__half > img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: fill;
    pointer-events: none;
    user-select: none;
}

/* 两半相对各自宽度平移，保持原稿的撕票角度。 */
.m-birthday-ticket.is-opening .ticket__half--left {
    transform: translate3d(-3.125%, 0, 0);
}

.m-birthday-ticket.is-opening .ticket__half--right {
    transform: translate3d(42.433%, 0, 0) rotate(17.76deg);
}

@keyframes ticket-fall {
    0% {
        opacity: 0;
        transform: translate3d(0, -108vh, 0) rotate(-6deg) scale(0.96);
    }
    12% {
        opacity: 1;
    }
    68% {
        opacity: 1;
        transform: translate3d(0, 14px, 0) rotate(1.1deg) scale(1.012);
    }
    84% {
        transform: translate3d(0, -6px, 0) rotate(-0.35deg) scale(0.998);
    }
    100% {
        opacity: 1;
        transform: translate3d(0, 0, 0) rotate(0deg) scale(1);
    }
}

@keyframes ticket-float {
    0%,
    100% {
        transform: translate3d(0, 0, 0);
    }
    50% {
        transform: translate3d(0, -6px, 0);
    }
}

@media (max-width: 760px) {
    .ticket-wrap {
        width: min(88vw, 72vh);
    }

    .ticket__avatar {
        box-shadow: 0 0 0 3px #fff;
    }

    .ticket-actions {
        top: calc(100% + 18px);
        gap: 10px;
    }

    .action-btn {
        min-width: 126px;
        height: 44px;
        padding: 0 18px;
        font-size: 14px;
    }

    .close-btn {
        top: -14px;
        right: -12px;
        width: 34px;
        height: 34px;
    }

    .close-btn svg {
        width: 14px;
        height: 14px;
    }
}

@media (prefers-reduced-motion: reduce) {
    .ticket-wrap,
    .ticket-float {
        animation-duration: 0.01ms !important;
        animation-delay: 0ms !important;
        animation-iteration-count: 1 !important;
    }

    .ticket__half {
        transition-duration: 0.2s;
    }

    .ticket-actions {
        transition-duration: 0.01ms !important;
    }
}
</style>
