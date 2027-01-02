import { $cms, $node } from "@jx3box/jx3box-common/js/api";

let blacklist;
function databaseBlacklist() {
    if (!blacklist) {
        const key = "database_blacklist_buff,database_blacklist_skill,database_blacklist_npc,database_blacklist_doodad";
        blacklist = $cms({ mute: true })
            .get("/api/cms/breadcrumb", { params: { key } })
            .then(({ data }) =>
                Object.fromEntries(
                    data.data.map(({ name, html }) => [
                        name,
                        new Set(
                            (html || "")
                                .split(",")
                                .map((id) => id.trim())
                                .filter(Boolean)
                        ),
                    ])
                )
            )
            .catch((error) => {
                blacklist = null;
                throw error;
            });
    }
    return blacklist;
}

export async function searchDatabase({ keyword, client, kind, per, signal }, page) {
    const key = keyword.trim();
    const params = { strict: false, per, page, include: "parse", [isNaN(key) ? "keyword" : "id"]: key };
    const [response, blocked] = await Promise.all([
        $node({ mute: true }).get("/resource/" + client + "/" + kind + "/list", { params, signal }),
        databaseBlacklist(),
    ]);
    const { list, total, per: size } = response.data.data;
    const excluded = blocked["database_blacklist_" + kind];
    const visible = list.filter((row) => !excluded?.has(String(row.BuffID ?? row.SkillID ?? row.ID)));
    return { list: visible, total, per: size };
}
