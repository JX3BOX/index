<template>
    <template v-for="(part, index) in parts" :key="index">
        <mark v-if="index % 2" v-sparkle-hit="[keyword, text]">{{ part }}</mark>
        <template v-else>{{ part }}</template>
    </template>
</template>

<script>
import { sparkleHit } from "./sparkle";

export default {
    directives: { sparkleHit },
    name: "SearchHighlight",
    props: {
        text: { type: String, default: "" },
        keyword: { type: String, required: true },
        leadingChars: Number,
        terms: Array,
    },
    computed: {
        parts() {
            if (!this.keyword) return [this.text];
            const escaped = (this.terms?.length ? this.terms : [this.keyword])
                .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
                .join("|");
            const parts = this.text.split(new RegExp(`(${escaped})`, "gi"));
            // 长签名在窄屏上只显示两行，截取命中处附近的内容。
            if (this.leadingChars && parts.length > 1 && parts[0].length > this.leadingChars) {
                parts[0] = "…" + Array.from(parts[0]).slice(-this.leadingChars).join("");
            }
            return parts;
        },
    },
};
</script>
