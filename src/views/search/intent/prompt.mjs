import { authorCue, defaultHints, unknownAuthor } from "./dictionary.mjs";

// 让 0.5B 模型只做抽取。接口、UID、客户端和时间区间留给程序处理。
export const systemPrompt =
    "提取剑网3搜索条件，只输出一个JSON。按分类参考填写类型。关键词保留完整检索对象，去掉时间、类别、修饰语。";
export const authorInstruction = "作者是明确写作人，不知道则省略。";
export const examples = {
    general: [
        ["请查一下黑白路前置", { 类型: "奇遇", 关键词: "黑白路" }],
        ["缘起太虚剑意一键宏", { 类型: "宏", 关键词: "太虚剑意" }],
        ["去年发的华山讨论帖", { 类型: "论坛", 关键词: "华山" }],
    ],
    author: [
        ["白露发的关于长安的帖子", { 类型: "论坛", 关键词: "长安", 作者: "白露" }],
        ["小鱼近一周发布的毒经宏", { 类型: "宏", 关键词: "毒经", 作者: "小鱼" }],
        ["青石写过的所有文章", { 类型: "文章", 关键词: "青石", 作者: "青石" }],
    ],
};
export const intentLimit = 42;

// 顶层只有一个扁平对象。结束时立即停，避免小模型接着补另一个对象或多余引号。
// 读取当前分词器的输出，不绑定某款模型的 token 编号。最终仍需校验 JSON 和字段。
export function stopAtObject(tokenizer) {
    return [
        (rows) =>
            rows.map((row) =>
                tokenizer
                    .decode([Number(row.at(-1))])
                    .trimEnd()
                    .endsWith("}")
            ),
    ];
}

const user = (question, hint) => ({
    role: "user",
    content: "搜索：" + question.replace(/<\|/g, "＜|") + "\n分类参考：" + hint,
});

// 只传入命中的分类，不传整份词表和规则的解析结果。标注、作者 ID 和后端参数不进入对话。
export function intentMessages(question, { names, cues }, allowedTypes = "") {
    const author = authorCue.test(question) && !unknownAuthor.test(question);
    const hint = cues.find((x) => x.type === "回帖") || cues[0] || names.find((x) => x.type !== "心法");
    const shots = author ? examples.author : examples.general;
    return [
        { role: "system", content: systemPrompt + (author ? authorInstruction : "") },
        ...shots.flatMap(([input, answer]) => [
            user(input, answer.类型),
            { role: "assistant", content: JSON.stringify(answer) },
        ]),
        user(question, allowedTypes || hint?.type || defaultHints.join("、")),
    ];
}

export function summaryPrompt(question, choices) {
    const sources = choices.map((item) => item.index + ". " + item.text).join("\n");
    return "从资料中选择最能回答问题的一条，只输出一个编号。问题：" + question + "\n" + sources;
}
