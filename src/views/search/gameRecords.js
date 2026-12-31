// 综合检索与游戏页签共用同一份详情链接及展示字段。
import jx3box from "@jx3box/jx3box-common/data/jx3box.json";
import { iconLink, extractTextContent } from "@jx3box/jx3box-common/js/utils";
import { getClientRoot } from "@/utils/game-client";

export function skillDevice(entity, item) {
    const value = item.is_mobile;
    return entity.value === "skill" && [0, 1, "0", "1"].includes(value) ? Number(value) : null;
}

export function databaseLink(entity, item, client) {
    const mobile = skillDevice(entity, item);
    const params = new URLSearchParams({ type: entity.value, client: client, query: item[entity.idField] });
    if (item.Level != null) params.set("level", item.Level);
    if (mobile != null) params.set("is_mobile", mobile);
    return getClientRoot(client) + "app/database?" + params;
}

export function pvxRecord(kind, x, client) {
    switch (kind) {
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
                desc: x.previews
                    .slice(0, 4)
                    .map((item) => item.key)
                    .filter(Boolean)
                    .join(" · "),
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
                image: x.IconID && iconLink(x.IconID, client),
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
                desc: [x.season, x.chapter, x.branch !== x.szTitle && x.branch, x.szTime].filter(Boolean).join(" · "),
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
}

export function plainText(text = "") {
    if (!text) return "";
    const parts = extractTextContent(text);
    return (
        parts.length
            ? parts
                  .map((part) => part.text)
                  .filter(Boolean)
                  .join(" ")
            : text
    )
        .replace(/<[^>]*>/g, "")
        .replace(/\\+n|[\r\n]+/g, " · ")
        .trim();
}

export function pvxDescription(kind, item, result, keyword) {
    if (kind === "keju") return item.answer ? "答案：" + item.answer : "";
    if (kind === "map")
        return plainText(result.desc)
            .replace(/(?: · ){2,}/g, " · ")
            .replace(/： · /g, "：");
    if (kind !== "pet") return plainText(result.desc);
    // /pets 的 Name 同时匹配名称、获取线索和描述，优先展示有命中的摘要。
    const clue = plainText(item.OutputDes);
    const key = (keyword || "").toLowerCase();
    if (clue && clue.toLowerCase().includes(key)) return clue;
    const detail = plainText(item.Desc);
    return detail.toLowerCase().includes(key) ? detail : clue || detail;
}
