<template>
    <GameCard
        :keyword="keyword"
        :kind="entity.value"
        :href="href"
        :title="title"
        :id="id"
        :description="summary"
        :facts="meta"
    >
        <img v-if="image" :key="image" :src="image" alt="" class="u-icon" @error="imageIndex++" />
        <span v-else class="u-icon u-entity-icon u-database-label" aria-hidden="true">{{ entity.label }}</span>
    </GameCard>
</template>

<script>
import { iconLink } from "@jx3box/jx3box-common/js/utils";
import { getClientRoot } from "@/utils/game-client";
import GameCard from "./GameCard.vue";

function text(value) {
    return (value || "")
        .replace(/<[^>]*>/g, " ")
        .replace(/\\n|\s+/g, " ")
        .trim();
}

export default {
    name: "DatabaseResult",
    components: { GameCard },
    props: {
        item: { type: Object, required: true },
        entity: { type: Object, required: true },
        keyword: String,
        client: String,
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
        id() {
            return this.item[this.entity.idField];
        },
        mobile() {
            const value = this.item.is_mobile;
            return this.entity.value === "skill" && [0, 1, "0", "1"].includes(value) ? Number(value) : null;
        },
        href() {
            const params = new URLSearchParams({ type: this.entity.value, client: this.client, query: this.id });
            if (this.item.Level != null) params.set("level", this.item.Level);
            if (this.mobile != null) params.set("is_mobile", this.mobile);
            return getClientRoot(this.client) + "app/database?" + params;
        },
        images() {
            const images = [];
            if (Number(this.item.IconID) > 0) images.push(iconLink(this.item.IconID, this.client));
            if (this.entity.value === "npc") images.push("https://icon.jx3box.com/icon/109.png");
            if (this.entity.value === "doodad") images.push("https://icon.jx3box.com/icon/10909.png");
            return [...new Set(images)];
        },
        image() {
            return this.images[this.imageIndex];
        },
        title() {
            return this.item.Name || this.item.SkillName || this.item.BuffName || this.entity.label;
        },
        meta() {
            const device = this.mobile === null ? "" : this.mobile ? "移动端" : "PC";
            const { Level, Count, Interval, MaxStackNum } = this.item;
            const facts = [Level != null && Level + " 级", device];
            if (this.entity.value === "buff") {
                // 数据库以帧为单位，16 帧为 1 秒。
                if (Count > 0 && Interval > 0) facts.push("持续 " + (Count * Interval) / 16 + " 秒");
                if (MaxStackNum > 1) facts.push("最多 " + MaxStackNum + " 层");
            }
            return facts;
        },
        summary() {
            const x = this.item;
            const keyword = (this.keyword || "").toLowerCase();
            const fields = [x.SkillName, x.BuffName, x.Title, x.MapName, x.parse?.desc, x.Desc, x.Remark];
            // 某些关键词仅存在于技能原始描述的标记内，保留可见的原文片段。
            if (isNaN(keyword) && !this.title.toLowerCase().includes(keyword)) {
                const hit = fields.find((value) => value?.toLowerCase().includes(keyword));
                if (hit) {
                    const cleaned = text(hit);
                    return cleaned.toLowerCase().includes(keyword) ? cleaned : hit;
                }
            }
            if (this.entity.value === "npc" || this.entity.value === "doodad") {
                return [x.Title, x.MapName, x.BarText].filter(Boolean).join(" · ");
            }
            return (
                text(x.parse?.desc || x.Desc) ||
                [x.SkillName, x.BuffName, x.Remark].find((v) => v && v !== this.title) ||
                ""
            );
        },
    },
};
</script>
