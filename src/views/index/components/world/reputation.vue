<template>
    <div v-if="reputationList.length" class="m-world-block m-world-pet m-world-reputation">
        <el-divider content-position="left">{{ $t("index.world.reputation.divider") }}</el-divider>
        <div class="m-pet">
            <a
                v-for="item in reputationList"
                :key="item.id"
                class="u-item"
                :href="getItemLink(item.id)"
                target="_blank"
            >
                <el-tooltip
                    class="box-item"
                    effect="dark"
                    :disabled="!item.descLines.length"
                    placement="top"
                    popper-class="m-world-reputation-tooltip"
                >
                    <template #content>
                        <div v-for="(line, index) in item.descLines" :key="index">{{ line }}</div>
                    </template>
                    <div class="u-pet">
                        <div class="u-pet-icon" :class="`u-quality-${item.Quality}`">
                            <img :src="iconLink(item.IconID)" :alt="item.Name" />
                        </div>
                        <span class="u-pet-name">{{ item.Name }}</span>
                    </div>
                </el-tooltip>
            </a>
        </div>
    </div>
</template>

<script>
import { captureException } from "@/utils/observability";
import dayjs from "@/utils/day";
import { getHomeReputation, getItems } from "@/service/spider";
import { extractTextContent, iconLink } from "@jx3box/jx3box-common/js/utils";
export default {
    name: "Reputation",
    props: {
        date: {
            type: String,
            default: dayjs.tz().format("YYYY-MM-DD"),
        },
        client: {
            type: String,
            required: true,
        },
    },
    data() {
        return {
            reputation: {},
        };
    },
    computed: {
        reputationList() {
            const list = this.reputation?.list ?? [];
            return list.map((item) => {
                const desc = this.formatDesc(item?.Desc);
                return {
                    ...item,
                    Desc: desc,
                    descLines: this.formatDescLines(desc),
                };
            });
        },
    },
    watch: {
        date: {
            immediate: true,
            handler() {
                if (this.client === "std") {
                    this.loadReputation();
                }
            },
        },
    },
    methods: {
        iconLink,
        getItemLink(id) {
            return `/item/view/${id}`;
        },
        formatDesc(desc) {
            if (!desc || typeof desc !== "string") return "";
            const segments = extractTextContent(desc);
            const raw = segments?.length ? segments.map((seg) => seg?.text ?? "").join("") : desc;
            return raw.replace(/\\r\\n|\\n|\r\n/g, "\n").replace(/\\/g, "").trim();
        },
        formatDescLines(desc) {
            const text = this.formatDesc(desc);
            if (!text) return [];
            return text
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean);
        },
        // 家园声望
        loadReputation() {
            const cache = sessionStorage.getItem(`index_reputation_items`);
            if (cache) {
                try {
                    const obj = JSON.parse(cache);
                    if (obj?.date === this.date) {
                        this.reputation = obj;
                        return;
                    }
                } catch (err) {
                    captureException(err, { action: "load_list" });
                    console.warn("[reputation] failed to parse cache", err);
                    sessionStorage.removeItem(`index_reputation_items`);
                }
            }
            getHomeReputation(this.date, this.$store.state.server).then((res) => {
                const list = res?.data?.data?.list ?? [];
                if (list.length) {
                    const ids = list.map((item) => {
                        return item.item_type_id + "_" + item.item_id;
                    });
                    this.loadItems(ids);
                }
            });
        },
        loadItems(ids) {
            // 读取本地数据
            if (!ids.length) return;
            getItems(ids, this.client).then((res) => {
                const list = res?.data?.list ?? [];
                let newData = {
                    date: this.date,
                    list: list.map((item) => {
                        return {
                            id: item?.id,
                            Name: item?.Name?.replace("声望·", "") ?? "",
                            IconID: item?.IconID,
                            Quality: item?.Quality,
                            Desc: this.formatDesc(item?.Desc),
                        };
                    }),
                };
                this.reputation = newData;
                sessionStorage.setItem(`index_reputation_items`, JSON.stringify(newData));
            });
        },
    },
};
</script>

<style lang="less">
@import "@/assets/css/index/world/pet.less";

.m-world-reputation {
    .u-item {
        width: 100%;
        padding: 0;
    }
}

.m-world-reputation-tooltip {
    max-width: 320px;
    line-height: 1.5;
}
</style>
