<template>
    <section class="m-search-versions" aria-label="百科攻略版本">
        <div class="m-search-versions__head">
            <span>攻略版本</span>
            <div class="u-actions">
                <button type="button" aria-label="上一个版本" :disabled="!index" @click="index--">
                    <el-icon><ArrowLeft /></el-icon>
                </button>
                <span aria-live="polite">{{ index + 1 }} / {{ versions.length }}</span>
                <button
                    type="button"
                    aria-label="下一个版本"
                    :disabled="index === versions.length - 1"
                    @click="index++"
                >
                    <el-icon><ArrowRight /></el-icon>
                </button>
            </div>
        </div>
        <Post :item="versions[index]" :keyword="keyword" />
    </section>
</template>
<script>
import { ArrowLeft, ArrowRight } from "@element-plus/icons-vue";
import Post from "../Post.vue";
export default {
    name: "WikiVersions",
    components: { ArrowLeft, ArrowRight, Post },
    props: { keyword: String, versions: Array },
    data() {
        return { index: 0 };
    },
};
</script>
<style lang="less">
.m-search-versions {
    position: relative;
    margin: 22px 0 16px;
    border: 1px solid #e0e4f5;
    background: #fafbff;
    border-radius: 14px;
    padding: 10px 18px 0;
    &::after,
    &::before {
        position: absolute;
        content: "";
        height: 6px;
        bottom: -7px;
        left: 10px;
        right: 10px;
        border-radius: 0 0 12px 12px;
        background: #ebedfc;
    }
    &::before {
        bottom: -13px;
        left: 21px;
        right: 21px;
        background: #f4f5fd;
    }
    &__head,
    .u-actions {
        display: flex;
        align-items: center;
        font-size: 13px;
        color: var(--muted);
    }
    &__head {
        justify-content: space-between;
    }
    .u-actions {
        gap: 10px;
        font-variant-numeric: tabular-nums;
    }
    button {
        display: grid;
        place-items: center;
        width: 34px;
        height: 34px;
        background: var(--tint);
        color: @v4primary;
        border-radius: 9px;
        &:disabled {
            background: transparent;
            color: #b1b9cb;
        }
    }
    .m-search-result {
        border: 0;
        .u-link {
            padding-top: 8px;
        }
    }
}
</style>
