const test = require("node:test");
const assert = require("node:assert/strict");
const { canPreviewVote, getVoteState, isVoteOpen, nextVoteChange } = require("../src/utils/vote.js");

const program = {
    id: 33,
    is_public: 1,
    start_at: "2026-12-28 00:00:00",
    end_at: "2026-12-30 00:00:00",
    default_votes_count: 3,
};

test("按北京时间判断公开投票的起止边界，私密或缺失时间时不展示", () => {
    const start = Date.parse("2026-12-27T16:00:00Z");
    const end = Date.parse("2026-12-29T16:00:00Z");
    assert.equal(isVoteOpen(program, start - 1), false);
    assert.equal(nextVoteChange(program, start - 1), start);
    assert.equal(isVoteOpen(program, start), true);
    assert.equal(isVoteOpen(program, end), true);
    assert.equal(nextVoteChange(program, start), end + 1);
    assert.equal(isVoteOpen(program, end + 1), false);
    assert.equal(isVoteOpen({ ...program, is_public: 0 }, start), false);
    assert.equal(isVoteOpen({ ...program, end_at: "" }, start), false);
    assert.equal(isVoteOpen(null, start), false);
});

test("只有开启 vote_show 且为超级管理员时可预览，预览不改变真实投票时间", () => {
    assert.equal(canPreviewVote("1", true), true);
    assert.equal(canPreviewVote(1, true), true);
    assert.equal(canPreviewVote("1", false), false);
    assert.equal(canPreviewVote("0", true), false);
    assert.equal(canPreviewVote(undefined, true), false);
    assert.equal(isVoteOpen(program, Date.parse("2026-12-27T15:59:59Z")), false);
    assert.equal(isVoteOpen(program, Date.parse("2026-12-28T00:00:00Z")), true);
    assert.equal(isVoteOpen(program, Date.parse("2026-12-30T00:00:00Z")), false);
});

test("合并投票历史和活动详情时统一选项 ID，避免重复扣减余票", () => {
    const detail = {
        ...program,
        latest_vote_history_record: { vote_item_id_list: [21, 22] },
        user_votes: { vote_amount: 2 },
    };
    const state = getVoteState(detail, [{ vote_item_id: "21" }, { vote_item_id: 22 }]);
    assert.deepEqual([...state.voted], ["21", "22"]);
    assert.equal(state.used, 2);
    assert.equal(state.remaining, 1);
    assert.equal(getVoteState(detail, []).remaining, 1);
});

test("重复投给同一选项按实际次数扣票，历史不全时尊重服务端总数", () => {
    const history = [{ vote_item_id: 21 }, { vote_item_id: 21 }];
    assert.equal(getVoteState(program, []).remaining, 3);
    assert.equal(getVoteState(program, history).remaining, 1);
    const exhausted = { ...program, user_votes: { vote_amount: 3 } };
    assert.equal(getVoteState(exhausted, history).remaining, 0);
});

test("每日投票在北京零点重置，不沿用昨日记录或累计票数", () => {
    const daily = {
        ...program,
        is_daily: 1,
        user_votes: { vote_amount: 3 },
        latest_vote_history_record: { vote_item_id_list: [21], daily_date: "2026-12-28" },
    };
    const midnight = Date.parse("2026-12-28T16:00:00Z");
    const history = [{ vote_item_id: 21, created_at: "2026-12-28 23:59:59" }];
    assert.equal(nextVoteChange(daily, midnight - 1), midnight);
    assert.equal(getVoteState(daily, history, midnight - 1).remaining, 2);
    assert.equal(getVoteState(daily, history, midnight).remaining, 3);
    history.push({ vote_item_id: 22, daily_date: "2026-12-29" });
    assert.deepEqual([...getVoteState(daily, history, midnight).voted], ["22"]);
});
