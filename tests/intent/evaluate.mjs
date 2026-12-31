// 可复跑本机意图评测。仅加载本地模型，输入和标注不发给业务接口或第三方。
import { createRequire } from "node:module";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { analyze, parsePrediction, planSearch, shouldInfer } from "../../src/views/search/intent/plan.mjs";
import { routes } from "../../src/views/search/intent/dictionary.mjs";
import { setGameNames } from "../../src/views/search/intent/lexicon.mjs";
import { intentMessages, intentLimit, stopAtObject } from "../../src/views/search/intent/prompt.mjs";
import { currentModel } from "../../src/views/search/localModelConfig.js";

const {
    values: { engine, split, limit, plain, url, builtin },
} = parseArgs({
    options: {
        engine: { type: "string", default: "node" },
        split: { type: "string", default: "cases" },
        limit: { type: "string" },
        plain: { type: "boolean" },
        builtin: { type: "boolean" },
        url: { type: "string", default: "http://127.0.0.1:12040" },
    },
});
if (!["cases", "names", "holdout", "acceptance"].includes(split) || !["node", "browser", "rules"].includes(engine))
    throw Error("请检查 split / engine");
if (limit && !/^[1-9]\d*$/.test(limit)) throw Error("limit 应为正整数");
const rows = readFileSync(new URL("./" + split + ".jsonl", import.meta.url), "utf8")
    .trim()
    .split("\n")
    .map(JSON.parse)
    .slice(0, Number(limit) || undefined);
if (rows.some((row) => !row.q || !row.keyword || !Object.hasOwn(routes, row.type))) throw Error("不完整的意图标注");
const local = createRequire(resolve("tmp/search/package.json"));
const catalog = !builtin && existsSync("public/search-game-names.json");
if (catalog) setGameNames(JSON.parse(readFileSync("public/search-game-names.json", "utf8")));
const output =
    "tmp/intent/" +
    [split, engine, plain ? "plain" : "dictionary", !catalog && "builtin", limit].filter(Boolean).join("-");
mkdirSync("tmp/intent", { recursive: true });

async function native() {
    const { env, pipeline } = local("@huggingface/transformers");
    env.allowRemoteModels = false;
    env.allowLocalModels = true;
    env.useFSCache = false;
    env.localModelPath = resolve("public") + "/";
    const generate = await pipeline("text-generation", "search-local/qwen", {
        dtype: currentModel.dtype,
        device: "cpu",
        session_options: { intraOpNumThreads: 5, interOpNumThreads: 1 },
    });
    return {
        device: "cpu",
        async infer(messages) {
            const result = await generate(messages, {
                max_new_tokens: intentLimit,
                stopping_criteria: stopAtObject(generate.tokenizer),
                do_sample: false,
                return_full_text: false,
            });
            return result[0].generated_text.at(-1).content.trim();
        },
        close: () => generate.dispose(),
    };
}

async function browser() {
    if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw Error("只允许本机开发服务");
    const { chromium } = local("playwright-core");
    const instance = await chromium.launch({ channel: "chrome" });
    try {
        const page = await instance.newPage();
        await page.route("**/intent-benchmark", (route) =>
            route.fulfill({ contentType: "text/html", body: "<title>意图评测</title>" })
        );
        await page.goto(new URL("/intent-benchmark", url).href);
        const device = await page.evaluate(async () => {
            const worker = new Worker("/js/src_views_search_local_worker_js.js", { type: "module" });
            window.infer = (data) =>
                new Promise((resolve, reject) => {
                    const timer = setTimeout(() => reject(Error("本地推理超时")), 180000);
                    worker.onmessage = (event) => {
                        clearTimeout(timer);
                        if (event.data.error) reject(Error(event.data.error));
                        else resolve(event.data.device || event.data.text?.trim());
                    };
                    worker.onerror = (event) => {
                        clearTimeout(timer);
                        reject(Error(event.message));
                    };
                    worker.postMessage(data);
                });
            return await window.infer({ preload: true });
        });
        return {
            device,
            infer: (messages) => page.evaluate((data) => window.infer(data), { prompt: messages, limit: intentLimit }),
            close: () => instance.close(),
        };
    } catch (error) {
        await instance.close();
        throw error;
    }
}

function score(input, expected) {
    const exact = (field) => !!input && (input[field] || "") === (expected[field] || "");
    const type = exact("type");
    const keyword = exact("keyword");
    const author = exact("author");
    const slots = type && keyword && author;
    const filters = exact("year") && exact("days") && input?.client === (expected.client || "std");
    return {
        type,
        keyword,
        author,
        slots,
        plan: slots && filters && (input?.intent === "question") === !!expected.question,
    };
}

const start = performance.now();
const runtime = engine === "node" ? await native() : engine === "browser" ? await browser() : null;
const setupMs = Math.round(performance.now() - start);
const results = [];
writeFileSync(output + ".jsonl", "");
try {
    for (const expected of rows) {
        const facts = analyze(expected.q);
        // 所有样本都送模型以单独评分。合并时仍按页面实际策略跳过无需推理的样本。
        const messages = intentMessages(facts.question, facts.lexicon, plain ? Object.keys(routes).join("、") : "");
        const t = performance.now();
        const raw = runtime ? await runtime.infer(messages) : "";
        const ms = Math.round(performance.now() - t);
        const decoded = parsePrediction(raw);
        const rule = planSearch(facts);
        const final = planSearch(facts, decoded);
        let json = false;
        try {
            JSON.parse(raw);
            json = true;
        } catch {
            /* 输出不合法也计入分母 */
        }
        const result = {
            expected,
            raw,
            ms,
            json,
            valid: !!decoded,
            eligible: shouldInfer(facts),
            changed: rule.keyword !== final.keyword || rule.type !== final.type || rule.author !== final.author,
            model: score(decoded, expected),
            rules: score(rule, expected),
            hybrid: score(final, expected),
            rule,
            final,
        };
        results.push(result);
        appendFileSync(output + ".jsonl", JSON.stringify(result) + "\n");
        if (results.length % 10 === 0) console.log(engine, split, results.length + "/" + rows.length);
    }
} finally {
    if (runtime) await runtime.close();
}

const count = (test) => results.filter(test).length;
const ms = results.map((x) => x.ms).sort((a, b) => a - b);
const report = {
    engine,
    device: runtime?.device,
    split,
    catalog,
    plain: !!plain,
    version: currentModel.version,
    total: results.length,
    setupMs,
    p50: ms[Math.ceil(ms.length * 0.5) - 1],
    p95: ms[Math.ceil(ms.length * 0.95) - 1],
    json: count((r) => r.json),
    valid: count((r) => r.valid),
    authors: count((r) => r.expected.author),
    eligible: count((r) => r.eligible),
    changed: count((r) => r.changed),
    helped: count((r) => !r.rules.plan && r.hybrid.plan),
    hurt: count((r) => r.rules.plan && !r.hybrid.plan),
};
for (const mode of ["model", "rules", "hybrid"]) {
    report[mode] = Object.fromEntries(
        ["type", "keyword", "author", "slots", "plan"].map((key) => [key, count((r) => r[mode][key])])
    );
    report[mode].explicitAuthor = count((r) => r.expected.author && r[mode].author);
    if (mode === "model") delete report[mode].plan;
}
if (!runtime) {
    for (const key of ["model", "json", "valid", "p50", "p95", "changed", "helped", "hurt", "hybrid"])
        delete report[key];
}
writeFileSync(output + ".json", JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report));
