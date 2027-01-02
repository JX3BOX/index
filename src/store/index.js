import { getClientRoot, resolveGameClient } from "@/utils/game-client";
import { createStore } from "vuex";

const store = {
    state: () => ({
        client: resolveGameClient(),
        profile: {
            server: "蝶恋花",
        },
        server: "蝶恋花",
        config: {
            index_live_status: 0,
            index_video_status: 0,
            index_live_url: "",
            index_video_url: "",
        },
        timezone: "Asia/Shanghai", // 时区
        showAlert: false,

        type: "all",
        q: "",
    }),
    mutations: {
        setShowAlert(state, payload) {
            state.showAlert = payload;
        },
        changeQuery: function (state, payload) {
            state.q = payload;
        },
        changeType: function (state, payload) {
            state.type = payload;
        },
    },
    getters: {
        siteRoot: (state) => getClientRoot(state.client),
        showAlert: (state) => state.showAlert,
    },
    actions: {},
    modules: {},
};

export default createStore(store);
