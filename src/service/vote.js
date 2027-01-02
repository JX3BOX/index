import { $next } from "@jx3box/jx3box-common/js/api";

const base = "/api/next2/vote-program/program";

export async function getLatestVote() {
    const { data } = await $next({ mute: true }).get(`${base}/public/latest`);
    return data.data;
}

export async function getVoteProgram(id) {
    const { data } = await $next({ mute: true }).get(`${base}/${id}/public`);
    return data.data;
}

export async function getMyVoteHistory(id) {
    const { data } = await $next({ mute: true }).get(`${base}/${id}/my-vote-history`);
    return data.data?.list || [];
}

export function submitVote(id, itemId) {
    return $next({ mute: true }).post(`${base}/${id}/vote`, { vote_id_list: [itemId] });
}
