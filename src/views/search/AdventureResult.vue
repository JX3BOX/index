<template>
    <GameCard
        :keyword="keyword"
        kind="adventure"
        :href="getPostLink('adventure', item.dwID, client)"
        :title="item.szName"
        :id="item.dwID"
        :description="description"
        :badge="category"
    >
        <img :key="image" class="u-icon" :src="image" alt="" @error.once="useFallback" />
    </GameCard>
</template>

<script>
import jx3box from "@jx3box/jx3box-common/data/jx3box.json";
import { getPostLink } from "@/utils/common";
import GameCard from "./GameCard.vue";

const fallback = "https://icon.jx3box.com/icon/4845.png";

export default {
    name: "AdventureResult",
    components: { GameCard },
    props: {
        item: { type: Object, required: true },
        client: { type: String, required: true },
        keyword: String,
    },
    computed: {
        category() {
            if (this.item.nClassify === 1) return "宠物奇遇";
            return this.item.bPerfect ? "绝世奇遇" : "普通奇遇";
        },
        description() {
            return this.item.szFront?.replace(/\\n|[\r\n]+/g, " · ");
        },
        image() {
            if (this.item.image) return this.item.image;
            const { szOpenRewardPath, szRewardType } = this.item;
            if (!szOpenRewardPath) return fallback;
            const path = szOpenRewardPath.toLowerCase().replace(/\\/g, "/").replace(/^ui\/image\/adventure\//, "");
            const root = jx3box.__imgPath + "adventure/adventure/" + this.client + "/";
            // 与奇遇大全的默认阵营和门派展示一致。
            const dir = root + path.slice(0, path.lastIndexOf("/") + 1);
            if (szRewardType === "camp") return dir + "camp_1_open.png";
            if (szRewardType === "school") return dir + "school_2_open.png";
            return root + path.replace(/\.tga$/, ".png");
        },
    },
    methods: {
        getPostLink,
        useFallback({ currentTarget }) {
            if (currentTarget.src !== fallback) currentTarget.src = fallback;
        },
    },
};
</script>
