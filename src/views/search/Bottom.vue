<template>
    <footer class="m-search-footer">
        <a href="/dashboard/feedback" target="_blank" rel="noopener noreferrer">
            <el-icon><ChatDotSquare /></el-icon>
            反馈建议
            <el-icon class="u-external" aria-hidden="true"><TopRight /></el-icon>
        </a>
        <button v-if="closable" type="button" class="u-rail-button" aria-label="收起侧栏" title="收起侧栏" @click="$emit('close')">
            <el-icon><Fold /></el-icon>
        </button>
    </footer>
</template>

<script>
import { ChatDotSquare, Fold, TopRight } from "@element-plus/icons-vue";

export default {
    name: "SearchFooter",
    components: { ChatDotSquare, Fold, TopRight },
    props: { closable: Boolean },
    emits: ["close"],
};
</script>
