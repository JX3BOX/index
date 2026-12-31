import { getLink } from "@jx3box/jx3box-common/js/utils";
import { getClientRoot } from "@/utils/game-client";

export function getPostLink(type, id, client, siteClient) {
    return getClientRoot(client, siteClient) + getLink(type, id).slice(1);
}
