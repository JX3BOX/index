<template>
    <article class="m-search-result" :class="{ 'is-classic': classic }" :data-kind="item.name">
        <a class="u-link" :href="url" target="_blank" rel="noopener">
            <h3 class="u-title">
                <span v-if="!classic" class="u-source">{{ source }}</span>
                <span class="u-heading"><Highlight :text="title" :keyword="keyword" /></span>
            </h3>
            <p v-if="snippet" class="u-snippet"><Highlight :text="snippet" :keyword="keyword" :leading-chars="22" /></p>
            <div class="u-meta">
                <span v-if="classic" class="u-source">{{ source }}</span>
                <span v-if="item.author && (item.name !== 'wiki' || item.showAuthor)" class="u-author">
                    <el-icon><User /></el-icon><span>{{ item.author }}</span>
                </span>
                <time v-if="item.updated_at" :datetime="date"
                    ><el-icon v-if="!classic"><Calendar /></el-icon>{{ date }}</time
                >
                <span v-if="client || category" class="u-classification">
                    <span v-if="client" class="u-client i-client" :class="`i-client-${item.client}`">{{ client }}</span>
                    <span v-if="category" class="u-category">{{ category }}</span>
                </span>
            </div>
        </a>
        <el-image
            v-if="cover"
            class="u-cover"
            :src="cover"
            :preview-src-list="[resolveImagePath(item.convert_image)]"
            fit="cover"
            loading="lazy"
            preview-teleported
            alt="预览配图"
            @error="coverFailed = true"
        />
    </article>
</template>

<script>
import { User, Calendar } from "@element-plus/icons-vue";
import { getThumbnail, resolveImagePath } from "@jx3box/jx3box-common/js/utils";
import jx3box from "@jx3box/jx3box-common/data/jx3box.json";
import { getClientRoot } from "@/utils/game-client";
import typeName from "@/assets/data/type.json";
import categories from "@/assets/data/search-category.json";
import Highlight from "./Highlight.vue";

function plainText(value) {
    return String(value || "")
        .replace(/<[^>]*>/g, " ")
        .replace(/&nbsp;|\s+/g, " ")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, "&")
        .trim();
}

export default {
    name: "Post",
    components: { Highlight, User, Calendar },
    props: {
        classic: Boolean,
        showClient: { type: Boolean, default: true },
        item: { type: Object, required: true },
        keyword: { type: String, required: true },
    },
    data() {
        return { coverFailed: false };
    },
    computed: {
        source() {
            const names = { community_discussion_topic: "帖子", community_discussion_topic_reply: "回帖" };
            return this.item.label || names[this.item.name] || typeName[this.item.name] || "内容";
        },
        category() {
            const { category, subcategory } = this.item;
            const labels = [categories[category] || category, subcategory];
            return labels
                .filter((s) => s && !/^\d+$/.test(s) && ![this.source, "通用", "骚图"].includes(s))
                .join(" · ");
        },
        date() {
            return this.item.updated_at?.slice(0, 10);
        },
        client() {
            return this.showClient ? jx3box.__clients[this.item.client] : "";
        },
        title() {
            return plainText(this.item.title) || this.excerpt || this.source;
        },
        excerpt() {
            // 旧索引中的宏正文可能是被截断的 JSON，只展示可读的说明。
            const { name, content, subtitle } = this.item;
            if (name === "macro" || name === "bps") return (content || "").replace(/\s+/g, " ").trim();
            return plainText(name === "wp_post_meta" ? subtitle : content || subtitle);
        },
        snippet() {
            return this.excerpt === this.title ? "" : this.excerpt;
        },
        url() {
            const root = getClientRoot(this.item.client, this.$store.state.client);
            return root + (this.item.link || "").replace(/^\/+/, "");
        },
        cover() {
            if (this.coverFailed || !this.item.convert_image) return "";
            const image = resolveImagePath(this.item.convert_image);
            return image.includes("?") ? image : getThumbnail(image, [288, 176]);
        },
    },
    methods: { resolveImagePath },
};
</script>
