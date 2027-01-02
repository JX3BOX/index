<template>
    <div></div>
</template>

<script>
import { observeFetch, captureException } from "@/utils/observability";
export default {
    name: "Jx3",
    methods: {
        init() {
            // Root
            const jx3box = this.$store.getters.siteRoot;
            const pathname = location.pathname;
            if (pathname == "/") {
                location.href = jx3box;
                return;
            }

            // Namespace
            const bbs = jx3box + "namespace";
            const api = "https://cms.jx3box.com/api/cms/namespace/key";
            const segments = pathname.split("/").filter(Boolean);
            const lastSegment = segments[segments.length - 1] || "";
            const key = decodeURIComponent(lastSegment);
            if (!key) {
                location.href = bbs;
                return;
            }

            observeFetch(`https://next2.jx3box.com/api/summary-any/namespace-${key}`, "next", "/api/summary-any/:id");
            let httpFailure = false;
            observeFetch(`${api}?key=${key}`, "cms", "/api/cms/namespace/key")
                .then((res) => {
                    // 保留原有响应解析和跳转逻辑。HTTP 错页解析失败不再算作前端运行错误。
                    httpFailure = res.status >= 400;
                    return res.json();
                })
                .then((data) => {
                    // console.log("Namespace API response:", data);
                    // return ;
                    if (data && data.code == 0) {
                        const namespace = data.data;
                        if (namespace.source_type == "team") {
                            location.href = jx3box + "team/org/" + namespace.source_id;
                        } else {
                            location.href = namespace.link || bbs;
                        }
                    } else {
                        location.href = bbs + "?namespace=" + key;
                    }
                })
                .catch((err) => {
                    if (!httpFailure) captureException(err, { action: "navigate" });
                    // 网络请求异常时跳转到bbs
                    location.href = bbs + "?namespace=" + key;
                });
        },
    },
    created() {
        this.init();
    },
};
</script>
