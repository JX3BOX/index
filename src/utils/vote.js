// 后台配置的起止时间和每日重置日期均为北京时间。
const DAY = 86400000;
const BEIJING_OFFSET = 8 * 3600000;

export function voteDate(now = Date.now()) {
    return new Date(now + BEIJING_OFFSET).toISOString().slice(0, 10);
}

export function voteTime(value) {
    if (typeof value !== "string" || !value) return NaN;
    const date = value.replace(" ", "T");
    return Date.parse(/T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(date) ? date + "+08:00" : date);
}

export function isPublicVote(program) {
    return !!program?.id && Number(program.is_public) === 1;
}

export function isVoteOpen(program, now = Date.now()) {
    return isPublicVote(program) && voteTime(program.start_at) <= now && now <= voteTime(program.end_at);
}

export function isVoteEnabled(value) {
    return value === "1" || value === 1;
}

// 最新公开接口会提前返回大事件，开票前优先展示同期已开放的茶馆风月录。
export function needsTeahouseVote(latest, now = Date.now()) {
    return Number(latest?.id) === 34 && now < voteTime(latest.start_at);
}

export function nextVoteChange(program, now = Date.now()) {
    const start = voteTime(program?.start_at);
    if (now < start) return start;
    const end = voteTime(program?.end_at) + 1;
    if (Number(program?.is_daily) !== 1) return end;
    const midnight = now + DAY - ((now + BEIJING_OFFSET) % DAY);
    return Math.min(end, midnight);
}

export function getVoteState(program, history, now = Date.now()) {
    const daily = Number(program.is_daily) === 1;
    const today = voteDate(now);
    const inPeriod = (record) => !daily || (record.daily_date || record.created_at || "").startsWith(today);
    const ids = history.filter(inPeriod).map((item) => String(item.vote_item_id));
    const latest = program.latest_vote_history_record;
    const lastIds = latest && inPeriod(latest) ? latest.vote_item_id_list || [] : [];
    const voted = new Set([...ids, ...lastIds.map(String)]);
    const used = Math.max(ids.length, voted.size);
    // 后端每次投票后扣减 vote_amount，每日活动也由后端重置余票。
    const remaining = Math.max(0, Number(program.user_votes?.vote_amount ?? (program.default_votes_count || 0) - used));
    return { voted, used, remaining };
}
