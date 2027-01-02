import { captureException } from "@/utils/observability";
function exact(group, item, key) {
    if (group.params.scope) {
        const title = item.display_name || item.key || item.title;
        const uid = group.value === "author" && item.ID != null && String(item.ID) === key.replace(/^0+/, "");
        return uid || item.exact || title?.trim().toLowerCase() === key;
    }
    const name = item.Name || item.name || item.szName || item.szTitle || item.title || item.group_name;
    const id = group.idField ? item[group.idField] : item.id ?? item.ID;
    const mapName = group.value === "map" ? item.MapName : null;
    return [name, mapName, item.SkillName, item.BuffName, id].some(
        (value) => value != null && String(value).trim().toLowerCase() === key
    );
}

export function previewResult(group, result) {
    const { list, total } = result;
    if (!Array.isArray(list) || !Number.isInteger(total) || total < 0) throw new Error("搜索预览数据异常");
    const key = group.params.keyword.trim().toLowerCase();
    const hits = [];
    const rest = [];
    for (const item of list) (exact(group, item, key) ? hits : rest).push(item);
    return {
        ...group,
        exact: hits.length > 0,
        items: hits.concat(rest).slice(0, 3),
        // 外观有后续游标时，首批条数不代表完整总数。
        total: result.nextCursor && total <= list.length ? null : total,
    };
}

export function runPreview(groups, receive) {
    const controller = new AbortController();
    const { signal } = controller;
    async function load(group) {
        let row;
        try {
            const result = await group.request({ ...group.params, signal }, 1);
            if (signal.aborted) return;
            row = previewResult(group, result);
        } catch (error) {
            if (!signal.aborted) captureException(error, { action: "search" });
            row = { ...group, failed: true };
        }
        if (!signal.aborted) receive(row);
    }
    groups.forEach(load);
    return () => controller.abort();
}
