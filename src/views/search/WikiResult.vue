<template>
    <GameCard
        :keyword="keyword"
        :kind="kind"
        :href="href"
        :title="item.Name || item.name"
        :id="id"
        :description="description"
        :facts="facts"
    >
        <img v-if="kind === 'quest'" src="https://icon.jx3box.com/icon/1241.png" alt="" class="u-icon" />
        <img v-else :src="iconLink(item.IconID, client)" alt="" class="u-icon" />
    </GameCard>
</template>

<script>
import { extractTextContent, iconLink } from "@jx3box/jx3box-common/js/utils";
import { getPostLink } from "@/utils/common";
import GameCard from "./GameCard.vue";

export default {
    name: "WikiResult",
    components: { GameCard },
    props: {
        item: Object,
        kind: String,
        keyword: String,
        client: String,
    },
    computed: {
        id() {
            return this.item.id || this.item.ID;
        },
        href() {
            return getPostLink(this.kind, this.id, this.client);
        },
        facts() {
            const x = this.item;
            if (this.kind === "quest") return [x.map, x.schoolName, x.level && x.level + " 级"];
            if (this.kind === "achievement") return [x.Point && x.Point + " 点"];
            return [x.TypeLabel || (x.IsEquip && "装备"), x.IsEquip && x.Level && x.Level + " 品"];
        },
        description() {
            const x = this.item;
            const key = (this.keyword || "").toLowerCase();
            const matches = (text) => key && text?.toLowerCase().includes(key);
            if (this.kind === "quest") {
                const target = (x.target || "").replace(/<F\d+\s*([^>]*)>/g, "$1").replace(/<[^>]*>/g, "");
                // 任务百科还会按关联物品和成就召回，摘要并未标明具体是哪一种。
                const related = key && !matches(x.name) && !matches(target) && String(x.id) !== key;
                return [related && "关联检索：" + this.keyword, target]
                    .filter(Boolean)
                    .join(" · ");
            }
            const raw = x.Desc || "";
            const parts = extractTextContent(raw);
            const text = (parts.length ? parts.map((part) => part.text).join(" ") : raw)
                .replace(/\\+n|\\+|<[^>]*>|\s+/g, " ")
                .trim();
            if (this.kind === "achievement") {
                return matches(text) ? text : x.ShortDesc || text;
            }
            return matches(text) ? text : x.GetType || text;
        },
    },
    methods: { iconLink },
};
</script>
