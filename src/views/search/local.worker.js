import { currentModel } from "./localModelConfig";
import { activateModel } from "./localModelStore";
import { stopAtObject } from "./intent/prompt.mjs";

let generator;
let device;

async function selectDevice() {
    // Chrome 禁用硬件加速时仍可能暴露 navigator.gpu。失败的后端初始化会被 ORT 缓存。
    try {
        const adapter = await navigator.gpu?.requestAdapter();
        if (adapter && !adapter.info?.isFallbackAdapter) return "webgpu";
    } catch {
        // 浏览器或站点策略可能禁止使用显卡。
    }
    return "wasm";
}

async function initialize(model, files) {
    const runtime = process.env.NODE_ENV === "production"
        ? process.env.BASE_URL + "search-local/3.8.1/"
        : location.origin + "/search-local/";
    const { env, pipeline } = await import(/* webpackIgnore: true */ runtime + "transformers.min.js");
    env.allowLocalModels = true;
    env.useBrowserCache = false;
    env.allowRemoteModels = false;
    env.localModelPath = "/search-local/verified/";
    env.useCustomCache = true;
    env.customCache = {
        async match(key) {
            const file = files.get(key.split("/").pop());
            if (file) return new Response(file, { headers: { "Content-Length": String(file.size) } });
        },
        async put() {},
    };
    const wasm = env.backends.onnx.wasm;
    wasm.wasmPaths = runtime;
    wasm.numThreads = 1;
    try {
        if (device === "webgpu") {
            try {
                return await createGenerator(pipeline, model);
            } catch {
                // 设备限制或当前模型不兼容时，复用已经校验的文件在 CPU 上启动。
                device = "wasm";
            }
        }
        return await createGenerator(pipeline, model);
    } finally {
        files.clear();
    }
}

async function createGenerator(pipeline, model) {
    let generate;
    try {
        generate = await pipeline("text-generation", "search-model", { dtype: model.dtype, device });
        const result = await generate([{ role: "user", content: "你好" }], {
            max_new_tokens: 2,
            do_sample: false,
            return_full_text: false,
        });
        if (!outputText(result)?.trim()) throw new Error("模型试运行未返回文本");
        return generate;
    } catch (error) {
        await generate?.dispose();
        throw error;
    }
}

function outputText(result) {
    const output = result[0].generated_text;
    return typeof output === "string" ? output : output.at(-1).content;
}

async function load() {
    device ||= await selectDevice();
    const root = await navigator.storage?.getDirectory?.().catch(() => null);
    if (!root || !navigator.locks) return activateModel(null, currentModel, initialize);
    return navigator.locks.request("jx3box-search-model", () => activateModel(root, currentModel, initialize));
}

self.onmessage = async ({ data: { id, prompt, limit, preload } }) => {
    try {
        generator ||= load();
        const generate = await generator;
        if (preload) return self.postMessage({ id, device });
        const messages = Array.isArray(prompt) ? prompt : [{ role: "user", content: prompt }];
        const result = await generate(messages, {
            max_new_tokens: limit,
            stopping_criteria: Array.isArray(prompt) ? stopAtObject(generate.tokenizer) : undefined,
            do_sample: false,
            return_full_text: false,
        });
        self.postMessage({ id, text: outputText(result) });
    } catch (error) {
        generator = null;
        self.postMessage({ id, error: error.message });
    }
};
