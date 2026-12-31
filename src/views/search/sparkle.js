const rows = ".m-game-result, .m-search-result, .m-search-user, .m-search-object, .m-entity, .m-search-records > *";

// 尺寸、水平和垂直位移、延迟、颜色。
const stars = [
    [9, 9, -16, 0, "#f575b5"],
    [6, 20, -8, 75, "#ab83f5"],
    [5, 16, -23, 145, "#ff9eca"],
];

const pending = new WeakMap();
const particles = new WeakMap();
const entering = new WeakSet();

function clear(mark) {
    if (pending.has(mark)) cancelAnimationFrame(pending.get(mark));
    pending.delete(mark);
    particles.get(mark)?.forEach((star) => star.remove());
    particles.delete(mark);
}

function reveal(mark) {
    clear(mark);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const frame = requestAnimationFrame(() => {
        pending.delete(mark);
        const layer = mark.closest("main")?.querySelector(".m-search-stars");
        if (!layer) return;
        const row = mark.closest(rows);
        // 新结果出现在静止的指针下时，浏览器也可能派发 pointerover。
        if (row?.matches(":hover")) entering.add(row);
        play(mark, layer);
    });
    pending.set(mark, frame);
}

export const sparkleHit = {
    mounted: reveal,
    updated(mark, { value, oldValue }) {
        if (value[0] !== oldValue[0] || value[1] !== oldValue[1]) reveal(mark);
    },
    beforeUnmount: clear,
};

export function leaveRow({ target, relatedTarget }) {
    const row = target.closest(rows);
    if (row && !row.contains(relatedTarget)) entering.delete(row);
}

export function sparkle({ target, relatedTarget, pointerType }, layer) {
    const row = target.closest(rows);
    if (!row || row.contains(relatedTarget) || pointerType === "touch" || entering.has(row)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const mark of row.querySelectorAll("mark")) {
        if (pending.has(mark) || play(mark, layer)) break;
    }
}

function play(mark, layer) {
    // 跳过被省略号、多行截断或视口隐藏的命中。
    const rect = mark.getClientRects()[0];
    if (!rect || !document.elementsFromPoint(rect.right - 1, rect.top + rect.height / 2).includes(mark)) return false;
    const origin = layer.getBoundingClientRect();
    clear(mark);
    const group = new Set();
    particles.set(mark, group);
    for (const [size, dx, dy, delay, color] of stars) {
        const star = document.createElement("i");
        Object.assign(star.style, {
            left: rect.right - origin.left - size / 2 + "px",
            top: rect.top - origin.top - size / 2 + "px",
            width: size + "px",
            height: size + "px",
            background: color,
        });
        group.add(star);
        layer.append(star);
        const animation = star.animate(
            [
                { transform: "scale(0.2)", opacity: 0 },
                { transform: "translate(3px, -3px) scale(1)", opacity: 1, offset: 0.25 },
                { transform: "translate(" + dx + "px," + dy + "px) scale(0.3) rotate(40deg)", opacity: 0 },
            ],
            { duration: 700, delay, easing: "ease-out", fill: "both" }
        );
        animation.onfinish = () => {
            star.remove();
            group.delete(star);
            if (!group.size && particles.get(mark) === group) particles.delete(mark);
        };
    }
    return true;
}
