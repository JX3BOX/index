<template>
    <section
        v-if="!loading && active"
        class="m-quick-vote rounded-xl bg-white p-5 shadow-xs border border-gray-200 mb-6"
        :aria-label="program?.title || $t('index.vote.title')"
    >
        <div class="m-quick-vote__header">
            <span class="flex items-center text-xs text-gray-800 tracking-widest font-bold">
                <Histogram class="w-4 h-4 mr-2 text-indigo-500" aria-hidden="true" />
                {{ activityName ? activityName + "投票" : $t("index.vote.title") }}
            </span>
            <span class="u-live">{{ $t("index.vote.live") }}</span>
        </div>
        <button v-if="loadError" type="button" class="u-retry" @click="load()">
            {{ loadError }} · {{ $t("index.vote.retry") }}
        </button>
        <VoteOptions
            v-if="program?.vote_items?.length"
            :key="program.id"
            :items="program.vote_items"
            :deadline="deadline"
            :end-at="program.end_at"
            :voted="state.voted"
            :remaining="loggedIn && !loadError ? state.remaining : null"
            :show-sparkles="canVote"
            :preview-sparkles="mockVoting"
            :results="mockVoting || !canVote || state.used > 0"
            :can-vote="mockVoting || !loggedIn || canVote"
            :repeat="mockVoting || allowRepeat"
            :pending="pending"
            @vote="submit"
        />
        <span v-else class="text-slate-500">{{ $t("index.vote.empty") }}</span>
    </section>
</template>

<script>
import { captureException } from "@/utils/observability";
import { Histogram } from "@element-plus/icons-vue";
import { ElMessage } from "element-plus";
import User from "@jx3box/jx3box-common/js/user";
import { getLatestVote, getMyVoteHistory, getVoteProgram, submitVote } from "@/service/vote";
import { needsTeahouseVote, getVoteState, isPublicVote, isVoteOpen, nextVoteChange, voteDate } from "@/utils/vote";
import VoteOptions from "./VoteOptions.vue";

function voteFallback(error) {
    captureException(error, { action: "load_list" });
    return null;
}

function needsItems(program) {
    return program?.vote_item_count > 0 && !program.vote_items?.length;
}

function createMockVote() {
    const works = [
        ["长安城里最后一盏灯", "折柳", 528],
        ["稻香村的旧日来信", "南风知意", 361],
        ["江湖夜雨十年灯", "小楼听雨", 248],
        ["一碗茶汤，半生江湖", "青衫客", 123],
        ["雪落纯阳宫", "云中鹤", 60],
    ];
    return {
        id: "dev-mock",
        title: "茶馆风月录（模拟）",
        is_public: 1,
        start_at: "2020-01-01 00:00:00",
        end_at: "2099-12-30 00:00:00",
        default_votes_count: 3,
        allow_repeat: 0,
        vote_items: works.map(([title, display_name, amount], index) => ({
            id: index + 1,
            title,
            user_info: { display_name },
            amount,
        })),
    };
}

export default {
    name: "QuickVote",
    components: { Histogram, VoteOptions },
    data() {
        return {
            mockVoting: process.env.NODE_ENV === "development",
            program: null,
            loading: true,
            loggedIn: false,
            history: [],
            loadError: "",
            pending: null,
            revision: 0,
            timer: null,
        };
    },
    computed: {
        active() {
            return isVoteOpen(this.program) && !!this.program.vote_items?.length;
        },
        activityName() {
            const title = this.program?.title || "";
            const bracketed = title.match(/「([^」]+)」/);
            return bracketed ? bracketed[1] : title.split(/\s*·\s*/)[0].trim();
        },
        deadline() {
            return this.program.end_at?.slice(5, 16).replace("-", "/").replace("T", " ");
        },
        state() {
            return getVoteState(this.program, this.history);
        },
        allowRepeat() {
            return Number(this.program.allow_repeat) === 1;
        },
        canVote() {
            return this.active && this.loggedIn && !this.loadError && this.state.remaining > 0;
        },
    },
    mounted() {
        this.load();
    },
    beforeUnmount() {
        this.revision++;
        clearTimeout(this.timer);
    },
    methods: {
        async load() {
            const revision = ++this.revision;
            clearTimeout(this.timer);
            this.program = null;
            this.loadError = "";
            this.history = [];
            this.loggedIn = User.isLogin();
            this.loading = true;
            const program = await this.loadProgram(revision);
            if (revision !== this.revision) return;
            const visible = program?.vote_items?.length && isVoteOpen(program);
            if (this.mockVoting && !visible) {
                this.program = createMockVote();
            } else {
                this.program = program;
            }
            this.loading = false;
        },
        async loadProgram(revision) {
            let program = await getLatestVote().catch(voteFallback);
            if (revision !== this.revision || !isPublicVote(program)) return null;

            const now = Date.now();
            let changeAt = nextVoteChange(program, now);
            if (needsTeahouseVote(program, now)) {
                const teahouse = await getVoteProgram(33).catch(voteFallback);
                if (revision !== this.revision) return null;
                if (isPublicVote(teahouse) && nextVoteChange(teahouse, now) > now) {
                    program = teahouse;
                    changeAt = Math.min(changeAt, nextVoteChange(program, now));
                }
            }
            const delay = changeAt - Date.now();
            if (delay > 0) this.timer = setTimeout(this.load, Math.min(delay, 2147483647));
            if (needsItems(program) && isVoteOpen(program, now)) {
                program = await getVoteProgram(program.id).catch(voteFallback);
            }
            if (revision !== this.revision || !isPublicVote(program) || !program.title?.trim()) return null;
            if (!isVoteOpen(program) || !program.vote_items?.length) return program;

            const history = this.loggedIn ? await getMyVoteHistory(program.id).catch(voteFallback) : [];
            if (revision !== this.revision || !isVoteOpen(program)) return null;
            if (!history) this.loadError = this.$t("index.vote.historyError");
            this.history = history || [];
            return program;
        },
        async submit(item) {
            if (!this.program || this.pending !== null) return;
            // 开发环境只在本地模拟提交，保留加载态以便重复预览星星动画。
            if (this.mockVoting) {
                const revision = this.revision;
                this.pending = item.id;
                await new Promise((resolve) => setTimeout(resolve, 200));
                this.pending = null;
                if (revision !== this.revision) return;
                item.amount = Number(item.amount || 0) + 1;
                if (this.program.user_votes?.vote_amount != null) {
                    this.program.user_votes.vote_amount = Math.max(0, this.state.remaining - 1);
                }
                this.history.push({ vote_item_id: item.id, daily_date: voteDate() });
                ElMessage.success(this.$t("index.vote.success"));
                return;
            }
            if (!isVoteOpen(this.program)) return this.load();
            if (!User.isLogin()) return User.toLogin();
            if (!this.loggedIn) return this.load();
            if (!this.canVote) return;
            if (!this.allowRepeat && this.state.voted.has(String(item.id))) return;
            const revision = this.revision;
            const id = this.program.id;
            this.pending = item.id;
            try {
                await submitVote(id, item.id);
                if (revision !== this.revision) return;
                this.history.push({ vote_item_id: item.id, daily_date: voteDate() });
                ElMessage.success(this.$t("index.vote.success"));
                // 投票后才公开结果的活动需要重新获取所有选项的票数。
                const updated = await getVoteProgram(id).catch(voteFallback);
                if (revision !== this.revision) return;
                if (!updated) {
                    this.loadError = this.$t("index.vote.resultsError");
                } else {
                    this.program = isPublicVote(updated) && updated.title?.trim() ? updated : null;
                }
            } catch (error) {
                captureException(error, { action: "submit" });
                if (revision !== this.revision) return;
                const data = error?.response?.data || error?.data;
                ElMessage.error(data?.msg || data?.message || this.$t("index.vote.failed"));
            } finally {
                this.pending = null;
            }
        },
    },
};
</script>

<style lang="less">
@import "@/assets/css/index/vote.less";
</style>
