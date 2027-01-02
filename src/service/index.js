import store from "@/store";
import { $cms, $team, $next, $pay } from "@jx3box/jx3box-common/js/api";

function getPosts(client = store.state.client, type, per = 5, subtype) {
    let params = {
        client: client,
        per,
    };
    if (!!type) {
        params.type = type;
    }
    if (subtype) params.subtype = subtype;
    return $cms({ mute: true }).get("/api/cms/posts/latest", {
        params: params,
    });
}

function getPostsFree(params) {
    return $cms({ mute: true }).get("/api/cms/posts/latest", {
        params: params,
    });
}

function getTeams(params) {
    return $team({ mute: true }).get("/api/team/public", {
        params: params,
    });
}

function getJokes() {
    return $next({ mute: true }).get(`/api/joke/recommended`);
}

function getItemPrice(params, client) {
    let client_id = client == 'origin' ? 2 : 1
    return $next({ client_id }).get("/api/item-groups/with-prices", {
        params: params,
    });
}

function searchRaids(params) {
    return $cms().get(`/api/cms/team/raids`, {
        params: params,
    });
}

function getBoxCoin(id) {
    return $pay({ mute: true }).get(`api/event/${id}/trigger`);
}

// 获取活动详情
function getEventDetail(id) {
    return $pay({ mute: true }).get(`api/event/${id}/info`);
}

function getFaceList(params) {
    return $next().get(`/api/face`, {
        params: params,
    })
}
function getEmotions(params) {
    return $next().get(`/api/emotions/recommended`, {
        params: params,
    })
}

function getPvxEvents(params = {}) {
    return $cms({ mute: true }).get(`/api/cms/pvx/event`, {
        params: {
            _no_page: 1,
            ...params,
        },
    });
}

// 获取订阅作品流
function getFeedList(params) {
    return $next().get(`/api/next2/rss/news-feed/pull-to-refresh`, { params });
}

export {
    getPosts,
    getTeams,
    getJokes,
    searchRaids,
    getBoxCoin,
    getItemPrice,
    getFaceList,
    getEmotions,
    getPostsFree,
    getEventDetail,
    getPvxEvents,
    getFeedList,
};
