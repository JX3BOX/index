<template>
    <a class="m-search-logo" :href="homepage" aria-label="返回剑网3魔盒首页">
        <svg class="u-mark" viewBox="0 0 240 240" fill="currentColor" aria-hidden="true">
            <!-- 沿用 logo_v2 的外框，镜像右侧以补齐原中心图案穿过的缺口。 -->
            <path
                d="M37.5 60.81l13.44 7.76a5 5 0 0 0 5 0L110 37.36a20 20 0 0 1 20 0l54.06 31.21a5 5 0 0 0 5 0l13.44-7.76a5 5 0 0 0 0-8.66L130 10.3a20 20 0 0 0-20 0L37.5 52.15a5 5 0 0 0 0 8.66Z"
            />
            <path
                v-for="side in [1, -1]"
                :key="side"
                :transform="side === -1 ? 'translate(240 0) scale(-1 1)' : undefined"
                d="M212.5 78.13l-13.43 7.76a5 5 0 0 0-2.5 4.33v62.43a20 20 0 0 1-10 17.32L132.5 201.18a5 5 0 0 0-2.5 4.33V221a5 5 0 0 0 7.5 4.33L210 183.5a20 20 0 0 0 10-17.32V82.46C220 77.7 216.63 75.75 212.5 78.13Z"
            />
            <path
                class="u-star"
                d="M116 57Q120 46 124 57C132 94 143 105 180 113Q191 117 180 121C143 129 132 140 124 177Q120 188 116 177C108 140 97 129 60 121Q49 117 60 113C97 105 108 94 116 57Z"
            />
        </svg>
        <span>搜索中心</span>
    </a>
</template>

<script>
import jx3box from "@jx3box/jx3box-common/data/jx3box.json";

export default {
    name: "SearchLogo",
    data() {
        return { homepage: jx3box.__Root };
    },
};
</script>
