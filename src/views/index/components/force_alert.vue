<template>
    <BirthdayTicket v-if="tickets.length" @close="closeTicket" @enter="enterPark" />
    <el-dialog
        :model-value="showAlert"
        class="m-force-alert"
        @close="onClose"
        @closed="$emit('settled')"
        :show-close="false"
        :close-on-click-modal="false"
    >
        <el-carousel :interval="4000" :height="height" :arrow="data.length > 1 ? 'always' : 'never'">
            <el-carousel-item v-for="item in data" :key="item.ID">
                <a :href="item.link" target="_blank">
                    <img class="u-main-img" :src="item.img" alt="" />
                </a>
            </el-carousel-item>
        </el-carousel>
        <div class="u-close" @click="onClose"></div>
    </el-dialog>
</template>

<script>
import { captureException } from "@/utils/observability";
import { defineAsyncComponent } from "vue";
import { mapGetters, mapMutations } from "vuex";
import JX3BOX from "@jx3box/jx3box-common/data/jx3box.json";
import { getConfigBanner } from "@/service/cms";

const parkUrl = new URL("/event/birthday/#/7", JX3BOX.__Root);
const ticketPreview = process.env.NODE_ENV === "development" && new URLSearchParams(location.search).get("birthday7") === "1";

function isBirthdayTicket(item) {
    try {
        const url = new URL(item.link, JX3BOX.__Root);
        return (
            url.origin === parkUrl.origin &&
            url.pathname.replace(/\/?$/, "/") === parkUrl.pathname &&
            url.hash.split("?")[0] === parkUrl.hash
        );
    } catch {
        return false;
    }
}

function markRead(items) {
    for (const item of items) {
        if (item.ID) localStorage.setItem(`force_alert_${item.ID}`, "1");
    }
}

export default {
    name: "force_alert",
    components: {
        BirthdayTicket: defineAsyncComponent(() => import("./birthday7_ticket.vue")),
    },
    emits: ["settled"],
    data: function () {
        return {
            data: [],
            tickets: [],
            height: "600px",
        };
    },
    computed: {
        ...mapGetters(["showAlert"]),
        params() {
            return {
                client: this.$store.state.client,
                type: "alert",
                subtype: "index",
                per: 8,
                status: 1,
            };
        },
    },
    mounted() {
        this.loadEvent();
        this.syncAlertHeight();
        window.addEventListener("resize", this.syncAlertHeight);
    },
    beforeUnmount() {
        window.removeEventListener("resize", this.syncAlertHeight);
    },
    methods: {
        ...mapMutations(["setShowAlert"]),
        syncAlertHeight() {
            const availableWidth = Math.min(1000, window.innerWidth * 0.95);
            const availableHeight = Math.max(120, window.innerHeight - 48);
            const height = Math.min(600, availableWidth * 0.6, availableHeight);
            this.height = `${Math.round(height)}px`;
        },
        enterPark() {
            markRead(this.tickets);
            window.location.assign(this.tickets[0].link);
        },
        closeTicket() {
            markRead(this.tickets);
            this.tickets = [];
            this.showRemainingAlerts();
        },
        showRemainingAlerts() {
            if (this.data.length) this.setShowAlert(true);
            else this.$emit("settled");
        },
        onClose() {
            this.setShowAlert(false);
            markRead(this.data);
        },
        async loadEvent() {
            if (ticketPreview) {
                this.tickets = [{ link: `http://localhost:12028${parkUrl.pathname}${parkUrl.hash}` }];
                return;
            }
            const res = await getConfigBanner(this.params).catch((error) => {
                captureException(error, { action: "load_list" });
                return null;
            });
            const list = res?.data?.data?.list || [];
            for (const item of list) {
                if (localStorage.getItem(`force_alert_${item.ID}`)) continue;
                if (!isBirthdayTicket(item)) {
                    this.data.push(item);
                    continue;
                }
                if (!item.expired_at || Date.parse(item.expired_at) > Date.now()) this.tickets.push(item);
            }
            // 票券与普通公告分别确认已读，全部关闭后再启动首次访问引导。
            if (!this.tickets.length) this.showRemainingAlerts();
        },
    },
};
</script>

<style lang="less">
@import "@/assets/css/index/force_alert.less";
</style>
