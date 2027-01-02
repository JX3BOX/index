import {
    authorCue,
    clients,
    focuses,
    genericAuthor,
    navigationCue,
    periods,
    requestPrefix,
    routes,
} from "./dictionary.mjs";
import { lookup } from "./lexicon.mjs";

const includes = (text, word) => text.toLowerCase().includes(word.toLowerCase());
const edge = (text) => text.replace(/^[\s，,。:：、的]+|[\s，,。?!！？:：、的]+$/g, "");
const stripRequest = (text) => edge(text.replace(requestPrefix, ""));

function filters(input, siteClient) {
    let text = input;
    let client = siteClient;
    for (const [value, names] of Object.entries(clients)) {
        const token = names.find((word) => text.includes(word));
        if (token && text !== token) {
            text = text.replace(token, "");
            client = value;
            break;
        }
    }
    let days = 0;
    let year = "";
    // 活动专题名称本身含年份。作品的“去年”是自然年，不等于过去 365 天。
    if (!/活动|大事件|期刊/.test(text)) {
        for (const [value, names] of Object.entries(periods)) {
            const token = new RegExp("(?:最近|过去|近)(" + names.join("|") + ")");
            if (token.test(text)) {
                text = text.replace(token, "");
                days = Number(value);
                break;
            }
        }
        if (!days)
            text = text.replace(/去年|今年|20\d{2}年/, (phrase) => {
                year = phrase === "去年" ? "last" : phrase === "今年" ? "this" : Number(phrase.slice(0, 4));
                return "";
            });
    }
    return { text: stripRequest(text), client, days, year };
}

function splitAuthor(text) {
    // 同一个人名可能是被讨论的人。只有创作关系或显式署名才作为过滤条件。
    const trailing = text.match(
        /^(.+?)(?:里|中|，|,)(?:只看|搜|查|找)?\s*([^的，,。\s]{1,24}?)(回复|写|发|发布|编辑)(?:过|了)?的?$/
    );
    if (trailing && !genericAuthor.test(trailing[2])) {
        return { author: trailing[2], body: edge(trailing[1]), reply: trailing[3] === "回复" };
    }
    const signed = text.match(
        /^(?:作者(?:是|为|[:：])?|UID)\s*([^的，,。\s]{1,24}?)(?:(回复|发布|编辑|写|发)(?:过|了)?)?的(.+)$/i
    );
    if (signed) return { author: signed[1], body: stripRequest(signed[3]), reply: signed[2] === "回复" };
    const named = text.match(/作者(?:是|为|[:：])\s*([^，,。\s]+)/);
    if (named && edge(text.replace(named[0], "")))
        return { author: named[1], body: stripRequest(text.replace(named[0], "")) };
    const by = text.match(
        /^(.{1,24}?)(?:以前|之前|最近|总共|一共|累计|都)?(回复|回|写|发布|发表|编辑|分享|创作|发)(?:过|了|的|一下)(?:的)?(?:哪些|什么|那篇|那条)?(?:有关|关于)?(.*)$/
    );
    if (by && !(by[2] === "发" && /触$/.test(by[1])) && !/是谁|怎么|如何|什么|在哪/.test(by[1])) {
        const author = edge(by[1].replace(/在(?:论坛|社区|魔盒)(?:里|上)?$/, ""));
        return { author: genericAuthor.test(author) ? "" : author, body: edge(by[3]), reply: by[2].startsWith("回") };
    }
    // “甲写乙的帖子”中，写后可以直接接主题。限制作品后缀，避免把普通问句拆成署名。
    const direct = text.match(/^([^的，,。\s]{1,24}?)\s*写\s*(?:关于|有关)?(.+?的(?:帖子|贴子|论坛帖|文章|攻略|作品))$/);
    if (direct && !/(?:怎么|如何|什么|谁|哪|改$|手$|编$|撰$|描$|续$)/.test(direct[1])) {
        return { author: genericAuthor.test(direct[1]) ? "" : direct[1], body: direct[2] };
    }
    const possessive = text.match(/^([^的\s]{1,20})的(作品|个人作品|.+回帖)$/);
    if (possessive) return { author: possessive[1], body: possessive[2] };
    return { author: "", body: text };
}

function chooseType({ cues, names }, body, author, reply) {
    if (reply || cues.some((x) => x.type === "回帖")) return "回帖";
    if (!author && names.some((x) => x.type === "应用" && (body === x.word || navigationCue.test(body)))) return "应用";
    const explicit = cues.find((x) => !author || routes[x.type].type === "post");
    if (explicit) return explicit.type;
    if (author || /是谁写/.test(body)) return "作品";
    const entity = names.find((x) => x.type !== "心法");
    return entity?.type || "综合";
}

function trimKeyword(body, cue) {
    let text = body;
    if (cue) {
        const index = text.toLowerCase().indexOf(cue.word.toLowerCase());
        text = text.slice(0, index) + text.slice(index + cue.word.length);
        // “论坛里找…”中的方位词不属于主题，专名“里飞沙”“上阳宫”必须保留首字。
        if (index === 0) text = text.replace(/^[里中上](?=搜|查|找|看|有没有|的)/, "");
    }
    return edge(
        stripRequest(text.replace(/^(?:加入|发布|发过|已发|写的|最新|请看|一下|那篇|哪篇|一篇|一个|个)/, ""))
            .replace(/^(?:适用|能用|可用|适配)的/, "")
            .replace(/^有(.+)(?:吗|么)$/, "$1")
            .replace(/(?:怎么|如何|在哪|有什么|有哪些|是什么|需要什么|能不能|是谁写|还招).*/, "")
            .replace(/(?:相关|这个|这件|这匹马|内容|入口|还|吗|呢|呀|吧|呗)+$/, "")
    );
}

// 提取确定的筛选条件。引号里的字是标题的一部分，不参与客户端、作者、时间和分类判断。
export function analyze(input, siteClient = "std") {
    const question = input.trim();
    const quote = question.match(/[《“「]([^》”」]+)[》”」]/);
    const { text, client, days, year } = filters(quote ? question.replace(quote[0], "《》") : question, siteClient);
    const { author, body, reply } = splitAuthor(text);
    const lexicon = lookup(body, client);
    const type = chooseType(lexicon, body, author, reply);
    const cue = lexicon.cues.find((x) => x.type === type) || (reply && lexicon.cues.find((x) => x.type === "论坛"));
    const entity =
        lexicon.names.find((x) => x.type === type) || lexicon.names.find((x) => x.type !== "应用" && x.type !== "活动");
    const focus = Object.keys(focuses).find((key) => focuses[key].some((word) => body.includes(word))) || "";
    const stripped = trimKeyword(body, cue);
    const exact = entity && (entity.word === stripped || entity.word === body);
    const useEntity = exact || (entity && (focus || !stripped || type === "应用" || /输出循环|说明|资料/.test(body)));
    const keyword =
        quote?.[1] || (useEntity ? entity.word : stripped) || (type === "宏" ? "宏" : author) || body || question;
    // “甲回复了乙的帖子”中，创作关系比后面的“帖子”更具体。
    if (reply) lexicon.cues.unshift({ type: "回帖", word: "回复" });
    return { question, type, keyword, author, client, days, year, focus, lexicon, fixed: Boolean(quote || useEntity) };
}

export function parsePrediction(raw) {
    try {
        const value = JSON.parse(raw);
        if (
            !value ||
            typeof value.类型 !== "string" ||
            !Object.hasOwn(routes, value.类型) ||
            typeof value.关键词 !== "string" ||
            !value.关键词.trim() ||
            (Object.hasOwn(value, "作者") && typeof value.作者 !== "string")
        )
            return null;
        const keys = Object.keys(value);
        // JSON.parse 会悄悄覆盖重复字段，模型偶尔会同时输出两个类型。
        if (
            keys.some((key) => !["类型", "关键词", "作者"].includes(key)) ||
            raw.match(/"(?:类型|关键词|作者)"\s*:/g)?.length !== keys.length
        )
            return null;
        return { type: value.类型, keyword: value.关键词.trim(), author: value.作者?.trim() || "" };
    } catch {
        return null;
    }
}

const shortName = (text) => /^[\u4e00-\u9fa5a-zA-Z0-9·]{1,5}$/.test(text);

export function shouldInfer({ question, type, keyword, fixed, author }) {
    if (fixed || question.length > 128) return false;
    // 简短专名和已明确的分类不允许被覆盖，这些查询不用占用推理队列。
    if (type === "综合") return question !== keyword || keyword.length > 5;
    return !shortName(keyword) || (!author && authorCue.test(question));
}

function signedBy(question, name) {
    if (name.length < 2 || name.length > 24 || genericAuthor.test(name)) return false;
    const index = question.indexOf(name);
    if (index < 0) return false;
    const before = question.slice(0, index);
    const after = question.slice(index + name.length);
    return (
        (/(?:出自|作者[是为：:]?)\s*$/.test(before) && /^($|[，。\s])/.test(after)) ||
        (/由\s*$/.test(before) && /^\s*(?:撰写|投稿|发表|编辑|分享)/.test(after))
    );
}

function refine(facts, prediction) {
    const { author, question, lexicon, type, keyword } = facts;
    if (!prediction || !shouldInfer(facts) || !Object.hasOwn(routes, prediction.type)) return facts;
    const next = prediction.keyword;
    // 作者必须有原文中的署名关系，后续还要由作者接口唯一确认 UID。
    if (
        prediction.author &&
        prediction.author !== author &&
        (author || routes[prediction.type].type !== "post" || !signedBy(question, prediction.author))
    )
        return facts;
    // 只允许原文里的检索词，不丢掉已知实体或切换到旧版。
    if (
        next === (author || prediction.author) ||
        typeof next !== "string" ||
        next.length < 2 ||
        !includes(question, next) ||
        !includes(keyword, next) ||
        lexicon.cues.some((cue) => cue.word === next) ||
        lexicon.names.some((name) => includes(keyword, name.word) && !includes(next, name.word))
    )
        return facts;
    if (type !== "综合" && type !== prediction.type) return facts;
    if (prediction.type === "旧版" || (author && routes[prediction.type].type !== "post")) return facts;
    if (
        next !== keyword &&
        (shortName(keyword) ||
            /·|！|英雄|普通|挑战/.test(keyword.replace(next, "")) ||
            Object.values(focuses).some((words) => words.includes(next)))
    )
        return facts;
    return { type: prediction.type, keyword: next, author: author || prediction.author || "" };
}

export function planSearch(facts, prediction = null) {
    const { client, days, year, focus } = facts;
    const { type, keyword, author } = refine(facts, prediction);
    const source = routes[type];
    const queries = [source];
    const isQuestion = Boolean(source.type === "game" && focus);
    if (isQuestion) queries.push(routes.百科, routes.文章);
    const intent = isQuestion
        ? "question"
        : source.type === "post"
        ? "search_works"
        : type === "应用"
        ? "navigation"
        : "search";
    return { intent, type, keyword, author, client, days, year, focus, queries };
}

// 不调用本地作者或类别识别。只校验工具参数并补齐筛选条件。
export function toolPlan(question, siteClient, selection) {
    if (!selection || !Object.hasOwn(routes, selection.type)) return null;
    const { tool, type, keyword, author = "" } = selection;
    const group = routes[type].type;
    const tools = { post: "search_works", game: "search_game", box: "search_box", classic: "search_classic", all: "search_all" };
    if (tools[group] !== tool || typeof keyword !== "string" || !keyword.trim() || !includes(question, keyword)) return null;
    if (typeof author !== "string" || (author && (group !== "post" || !includes(question, author)))) return null;
    if (group === "classic" && !question.includes("旧版")) return null;
    const { client, days, year, text } = filters(question.replace(/[《“「][^》”」]+[》”」]/g, "《》"), siteClient);
    const focus = Object.keys(focuses).find((key) => focuses[key].some((word) => text.includes(word))) || "";
    return planSearch({ type, keyword, author, client, days, year, focus });
}
