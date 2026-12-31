<template>
    <GameCard
        :keyword="keyword"
        :kind="kind"
        :href="href"
        :title="result.title"
        :id="result.id"
        :description="description"
        :facts="[result.tag, result.speed]"
    >
        <img
            v-if="image"
            :src="image"
            alt=""
            class="u-icon"
            @error="imageIndex++"
        />
        <span v-else-if="!['book', 'questsection', 'keju'].includes(kind)" class="u-icon u-entity-icon" aria-hidden="true">
            {{ label }}
        </span>
    </GameCard>
</template>

<script>
import jx3box from "@jx3box/jx3box-common/data/jx3box.json";
import { iconLink, extractTextContent } from "@jx3box/jx3box-common/js/utils";
import { getClientRoot } from "@/utils/game-client";
import GameCard from "./GameCard.vue";

function plainText(text = "") {
    if (!text) return "";
    const parts = extractTextContent(text);
    return (parts.length ? parts.map((part) => part.text).filter(Boolean).join(" ") : text)
        .replace(/<[^>]*>/g, "")
        .replace(/\\+n|[\r\n]+/g, " · ")
        .trim();
}

export default {
    name: "PvxResult",
    components: { GameCard },
    props: {
        item: { type: Object, required: true },
        kind: String,
        label: String,
        client: String,
        keyword: String,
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
        images() {
            if (this.kind === "emotion") {
                return this.item.previews.slice(0, 3).map((item) => jx3box.__imgPath + "emotion/output/" + item.filename);
            }
            if (this.kind === "reputation") {
                const fallback = "https://icon.jx3box.com/icon/1245.png";
                return this.result.image ? [this.result.image, fallback] : [fallback];
            }
            if (this.kind !== "furniture") return [this.result.image];
            // 家具大全保留 .prefab / .srt 等中间后缀。缘起缺图时尝试同路径的正式服资源。
            const root = jx3box.__imgPath + "homeland/homeland/";
            const path = this.item.Path?.toLowerCase().replace(/\\/g, "/").match(/\/homeland\/(.+)\.tga$/)?.[1];
            const urls = [];
            if (path && path !== "default") {
                if (this.client === "origin") urls.push(root + "origin/" + path + ".png");
                urls.push(root + "std/" + path + ".png");
            }
            urls.push(root + "std/default/default.png");
            return [...new Set(urls)];
        },
        image() {
            return this.images[this.imageIndex];
        },
        result() {
            const x = this.item;
            switch (this.kind) {
                case "map":
                    return {
                        id: x.ID,
                        title: x.MapName,
                        image: jx3box.__imgPath + "map/maps/map_" + x.ID + "_0.png",
                        path: "app/design/map?mapId=" + x.ID,
                        desc: x.Tip,
                    };
                case "emotion":
                    return {
                        title: x.group_name,
                        tag: x.count + " 个表情",
                        path: "app/design/emotion?type=" + encodeURIComponent(x.group_name),
                        desc: x.previews.slice(0, 4).map((item) => item.key).filter(Boolean).join(" · "),
                    };
                case "exterior":
                    return {
                        id: x.key,
                        title: x.name,
                        path: "exterior/?id=" + encodeURIComponent(x.key),
                        image: x.icon_id && iconLink(x.icon_id, "std"),
                        desc: x.description,
                    };
                case "pet":
                    return {
                        id: x.Index,
                        title: x.Name,
                        path: "pet/" + x.Index,
                        image: x.IconID && iconLink(x.IconID, this.client),
                    };
                case "horse":
                    return {
                        id: x.ItemID,
                        title: x.Name,
                        path: "horse/" + x.ItemID + "?type=" + (x.SubType === 15 ? 1 : 2),
                        image: jx3box.__cdn + "design/horse/std/" + x.ID + ".png",
                        tag: x.SubType === 15 ? (x.DetailType === 0 ? "普通坐骑" : "奇趣坐骑") : "马具",
                        desc: x.GetType,
                        speed: x.MoveSpeedDesc,
                    };
                case "furniture":
                    return {
                        id: x.dwID,
                        title: x.szName,
                        path: "furniture/" + x.dwID,
                        desc: [x.szSource, x.szTip].filter(Boolean).join(" · "),
                    };
                case "partner":
                    return {
                        id: x.dwID,
                        title: x.szName,
                        path: "pvx/partner/" + x.dwID,
                        tag: x.Kungfu?.name,
                        image:
                            x.szSmallAvatarPath &&
                            jx3box.__imgPath +
                                x.szSmallAvatarPath
                                    .toLowerCase()
                                    .replace(/^ui\//, "")
                                    .replace(/\.tga$/, ".png"),
                        desc: [x.szNickName, x.szIntroduce].filter(Boolean).join(" · "),
                    };
                case "reputation":
                    return {
                        id: x.dwForceID,
                        title: x.szName,
                        path: "reputation/" + x.dwForceID,
                        tag: x.GroupName,
                        desc: x.szDesc,
                        image:
                            x.szIconPath &&
                            jx3box.__imgPath +
                                "reputation/reputation/std/icon/" +
                                x.szIconPath
                                    .split(/[\\/]/)
                                    .pop()
                                    .toLowerCase()
                                    .replace(/\.tga$/, ".png"),
                    };
                case "questsection":
                    return {
                        id: x.nSectionID,
                        title: x.szTitle,
                        image: "https://icon.jx3box.com/icon/245.png",
                        path: "pvx/questsection/" + x.nSectionID,
                        desc: [x.season, x.chapter, x.branch !== x.szTitle && x.branch, x.szTime]
                            .filter(Boolean)
                            .join(" · "),
                    };
                case "keju":
                    return { title: x.title, path: "keju/", image: "https://icon.jx3box.com/icon/92.png" };
                case "book":
                    return {
                        id: x.idKey,
                        title: x.Name,
                        image: "https://icon.jx3box.com/icon/243.png",
                        path: "book/" + x.idKey,
                        desc: [x.BookName, x.Desc].filter(Boolean).join(" · "),
                    };
                default:
                    return null;
            }
        },
        href() {
            return getClientRoot(this.client) + this.result.path;
        },
        description() {
            if (this.kind === "keju") return this.item.answer ? "答案：" + this.item.answer : "";
            if (this.kind === "map") return plainText(this.result.desc).replace(/(?: · ){2,}/g, " · ").replace(/： · /g, "：");
            if (this.kind !== "pet") return plainText(this.result.desc);
            // /pets 的 Name 同时匹配名称、获取线索和描述，优先展示有命中的摘要。
            const clue = plainText(this.item.OutputDes);
            const keyword = (this.keyword || "").toLowerCase();
            if (clue && clue.toLowerCase().includes(keyword)) return clue;
            const detail = plainText(this.item.Desc);
            return detail.toLowerCase().includes(keyword) ? detail : clue || detail;
        },
    },
};
</script>
