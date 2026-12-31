export function bestCards(rows, term) {
    const seen = new Set();
    const counts = {};
    return rows
        .filter((row) => row.title && /^https?:\/\//.test(row.url))
        .sort((a, b) => score(b) - score(a))
        .filter(({ url, kind }) => {
            if (seen.has(url) || counts[kind] >= 3) return false;
            seen.add(url);
            counts[kind] = (counts[kind] || 0) + 1;
            return true;
        })
        .slice(0, 5);

    function score(row) {
        return (
            (row.title === term ? 10 : row.title.includes(term) ? 4 : 0) +
            (row.kind === "奇遇" ? 2 : row.kind === "旧版" ? -2 : 0) +
            (row.detail ? 1 : 0)
        );
    }
}

// 小模型只选资料编号，摘要中的事实、作者和链接均来自已展示的结果。
export function summaryChoices(cards, author) {
    return cards
        .flatMap((card, index) => {
            if (author && card.kind === "作者") return [];
            const raw = card.detail || "";
            const sentence = raw
                .split(/(?<=[。！？])|◆+/)
                .find((part) => part.trim().length >= 8 && part.length <= 110);
            const detail = author || /\/cast|[{}]|https?:|^\d+\./.test(raw) ? "" : sentence?.trim();
            const text = author
                ? "「" + card.title + "」"
                : card.kind + "「" + card.title + "」" + (detail ? "：" + detail : "");
            return [{ index: index + 1, text }];
        })
        .slice(0, 3);
}

export function composeSummary(choices, selection, author, type, total) {
    const chosen = choices.find((item) => item.index === Number(selection));
    const list = author ? choices : [chosen || choices[0]];
    const text = list.map((item) => item.text + " [" + item.index + "]").join("、");
    let prefix = type === "回帖" ? "查到" + author + "在以下主题中的回帖" : "查到" + author + "的相关作品有";
    if (type === "论坛" && Number.isInteger(total)) {
        prefix = `共查到${author}的 ${total} 条论坛记录（含主题和回帖），其中包括`;
    }
    return (author ? prefix : "") + text.replace(/([。！？]) (\[\d\])$/, " $2") + "。";
}
