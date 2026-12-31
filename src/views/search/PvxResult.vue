<template>
    <GameCard
        :keyword="keyword"
        :kind="kind"
        :href="href"
        :title="result.title"
        :id="result.id"
        :description="description"
        :facts="[result.tag, result.speed]"
    >
        <img
            v-if="image"
            :src="image"
            alt=""
            class="u-icon"
            @error="imageIndex++"
        />
        <span v-else-if="!['book', 'questsection', 'keju'].includes(kind)" class="u-icon u-entity-icon" aria-hidden="true">
            {{ label }}
        </span>
    </GameCard>
</template>

<script>
import jx3box from "@jx3box/jx3box-common/data/jx3box.json";
import { pvxRecord, pvxDescription } from "./gameRecords";
import { getClientRoot } from "@/utils/game-client";
import GameCard from "./GameCard.vue";

export default {
    name: "PvxResult",
    components: { GameCard },
    props: {
        item: { type: Object, required: true },
        kind: String,
        label: String,
        client: String,
        keyword: String,
    },
    data() {
        return { imageIndex: 0 };
    },
    watch: {
        images() {
            this.imageIndex = 0;
        },
    },
    computed: {
        images() {
            if (this.kind === "emotion") {
                return this.item.previews.slice(0, 3).map((item) => jx3box.__imgPath + "emotion/output/" + item.filename);
            }
            if (this.kind === "reputation") {
                const fallback = "https://icon.jx3box.com/icon/1245.png";
                return this.result.image ? [this.result.image, fallback] : [fallback];
            }
            if (this.kind !== "furniture") return [this.result.image];
            // 家具大全保留 .prefab / .srt 等中间后缀。缘起缺图时尝试同路径的正式服资源。
            const root = jx3box.__imgPath + "homeland/homeland/";
            const path = this.item.Path?.toLowerCase().replace(/\\/g, "/").match(/\/homeland\/(.+)\.tga$/)?.[1];
            const urls = [];
            if (path && path !== "default") {
                if (this.client === "origin") urls.push(root + "origin/" + path + ".png");
                urls.push(root + "std/" + path + ".png");
            }
            urls.push(root + "std/default/default.png");
            return [...new Set(urls)];
        },
        image() {
            return this.images[this.imageIndex];
        },
        result() {
            return pvxRecord(this.kind, this.item, this.client);
        },
        href() {
            return getClientRoot(this.client) + this.result.path;
        },
        description() {
            return pvxDescription(this.kind, this.item, this.result, this.keyword);
        },
    },
};
</script>
