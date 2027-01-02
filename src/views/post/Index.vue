<template>
    <div></div>
</template>

<script>
import { getPost } from "@/service/cms";
import { getAppID } from "@jx3box/jx3box-common/js/utils";
import { getPostLink } from "@/utils/common";
export default {
    name: "post",
    computed: {
        id() {
            return getAppID();
        },
    },
    watch: {
        id: {
            immediate: true,
            handler(val) {
                val && this.loadPost();
            },
        },
    },
    methods: {
        loadPost() {
            getPost(this.id).then((res) => {
                const data = res.data.data;
                let type = data.post_type;
                if (data.post_status === "migration") type = "community";
                else if (type === "post") type = "bbs";
                location.href = getPostLink(type, data.ID, data.client, this.$store.state.client);
            });
        },
    },
};
</script>
