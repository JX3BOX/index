<template>
    <a class="m-search-user" data-kind="author" :href="profileLink(item.ID)" target="_blank" rel="noopener">
        <el-avatar :size="52" :src="showAvatar(item.user_avatar, 'm')">
            <img :src="showAvatar('', 'm')" alt="" />
        </el-avatar>
        <div class="u-info">
            <div class="u-name">
                <h2><Highlight :text="item.display_name || '匿名'" :keyword="keyword" /></h2>
                <span class="u-id" :class="{ 'is-match': isExactUid(item.ID) }">UID {{ item.ID }}</span>
            </div>
            <p v-if="item.user_bio && item.user_bio !== 'null'">
                <Highlight :text="item.user_bio" :keyword="keyword" :leading-chars="18" />
            </p>
        </div>
        <el-icon class="u-more"><ArrowRight /></el-icon>
    </a>
</template>

<script>
import { ArrowRight } from "@element-plus/icons-vue";
import { authorLink, showAvatar } from "@jx3box/jx3box-common/js/utils";
import jx3box from "@jx3box/jx3box-common/data/jx3box.json";
import Highlight from "./Highlight.vue";

export default {
    name: "Author",
    components: { ArrowRight, Highlight },
    props: { keyword: { type: String, required: true }, item: { type: Object, required: true } },
    methods: {
        showAvatar,
        isExactUid(id) {
            return this.keyword.replace(/^0+/, "") === String(id);
        },
        profileLink(id) {
            return new URL(authorLink(id), jx3box.__Root).href;
        },
    },
};
</script>

<style lang="less">
.m-search-user {
    display: flex;
    align-items: center;
    padding: 20px 0;
    gap: 16px;
    border-bottom: 1px solid #edf0f4;
    .el-avatar {
        background-color: #f6f7fa;
    }
    .u-info {
        min-width: 0;
        flex: 1;
        overflow-wrap: anywhere;
    }
    .u-name {
        display: flex;
        align-items: baseline;
        flex-wrap: wrap;
        gap: 10px;
        color: #202637;
        h2 {
            font-size: 17px;
            font-weight: 600;
        }
        .u-id {
            font-size: 13px;
            color: #80899c;
            &.is-match {
                color: @v4primary;
                background: #eeefff;
                padding: 1px 6px;
                border-radius: 4px;
                font-weight: 600;
            }
        }
    }
    p {
        display: -webkit-box;
        overflow: hidden;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        font-size: 14px;
        line-height: 1.6;
        margin-top: 5px;
        color: #616b7b;
    }
    .u-more {
        color: #acb3c0;
    }
    &:hover {
        .u-name,
        .u-more {
            color: @v4primary;
        }
    }
}
</style>
