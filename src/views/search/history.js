import User from "@jx3box/jx3box-common/js/user";
import { getMeta, setMeta } from "@/service/user";
import { readSearch } from "./query";

export const HISTORY_KEY = "search_center_history";
const LIMIT = 100;

export function isSearchLoggedIn() {
    try {
        return User.isLogin();
    } catch {
        return false;
    }
}

export function historyOwner() {
    try {
        return isSearchLoggedIn() ? String(User.getInfo().uid || "") : "";
    } catch {
        // 浏览器禁用存储时，当前页仍可搜索。
        return "";
    }
}

function entry(value) {
    if (typeof value?.q !== "string" || !value.q.trim() || value.q.length > 255) return null;
    const { q, type, scope, client } = value;
    return readSearch(new URLSearchParams({ q, type, scope, client }));
}

function parseHistory(raw) {
    if (!raw) return [];
    const entries = JSON.parse(raw);
    if (!Array.isArray(entries)) return [];
    const result = [];
    for (const item of entries) {
        const query = entry(item);
        if (query && !result.some((other) => other.q.toLowerCase() === query.q.toLowerCase())) result.push(query);
        if (result.length === LIMIT) break;
    }
    return result;
}

function applyChange(items, { action, query }) {
    if (action === "clear") return [];
    const rest = items.filter((item) => item.q.toLowerCase() !== query.q.toLowerCase());
    return action === "remove" ? rest : [query, ...rest].slice(0, LIMIT);
}

export class SearchHistory {
    constructor() {
        this.owner = historyOwner();
        this.items = [];
        this.pending = [];
        this.syncing = false;
        this.failed = false;
    }

    change(action, value) {
        const query = entry(value);
        if (action !== "clear" && !query) return;
        const change = { action, query };
        this.items = applyChange(this.items, change);
        if (!this.owner) {
            try {
                if (this.items.length) localStorage.setItem(HISTORY_KEY, JSON.stringify(this.items));
                else localStorage.removeItem(HISTORY_KEY);
            } catch {
                // 隐私浏览或存储已满时只保留本页记录。
            }
            return;
        }

        if (action === "clear") this.pending = [];
        this.pending.push(change);
        return this.sync();
    }

    async sync() {
        if (!this.owner) {
            try {
                this.items = parseHistory(localStorage.getItem(HISTORY_KEY));
            } catch {
                // 本地损坏的记录不影响搜索。
            }
            return;
        }
        if (this.syncing || this.owner !== historyOwner()) return;
        this.syncing = true;
        this.failed = false;
        try {
            // 现有用户 META 按整份列表写入，先合并其他设备的记录，再按操作顺序串行提交。
            const response = await getMeta(HISTORY_KEY);
            if (this.owner !== historyOwner()) return;
            const saved = parseHistory(response.data.data);
            this.items = this.pending.reduce(applyChange, saved);
            while (this.pending.length && this.owner === historyOwner()) {
                const batch = this.pending.slice();
                await setMeta(HISTORY_KEY, JSON.stringify(this.items));
                this.pending = this.pending.filter((change) => !batch.includes(change));
            }
        } catch {
            // 获取失败时不能拿空列表覆盖云端。保留尚未同步的增删，下一次重试。
            this.failed = true;
        } finally {
            this.syncing = false;
        }
    }
}
