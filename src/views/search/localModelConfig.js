// 首版 OPFS 没有版本记录，保留此清单用于识别已有缓存。
export const legacyModel = {
    version: "22942cb7",
    baseUrl: "/search-local/qwen/",
    dtype: "q4",
    // 相对路径、字节数、SHA-256
    files: [
        ["config.json", 678, "777e01f0fbb3346eb229cb6fb278ed6533c1e4dcb9ebf4bed0f6e94ef17fa1b5"],
        ["generation_config.json", 242, "f7e7ce458658b2d40d9eb213b91b77a8bf698845ab89360976722d7ac46928a3"],
        ["tokenizer.json", 7031673, "a8506e7111b80c6d8635951a02eab0f4e1a8e4e5772da83846579e97b16f61bf"],
        ["tokenizer_config.json", 7849, "6a14243f0ae04884e597b3f032c05e15de9f417318fdcac24ab4e2680e691430"],
        ["onnx/model_q4.onnx", 786156820, "09235a3b1c135cd04ef570e5053b5c079e028078a2cc5f76ba6a251e91bf3296"],
    ],
};

// 发布新模型时替换此配置，版本号不可复用。
export const currentModel = {
    ...legacyModel,
    baseUrl: "https://cdn.jx3box.com/ai/llm/qwen2.5-0.5b-instruct-q4-22942cb7/",
    packed: {
        "onnx/model_q4.onnx": { path: "model_q4.packed.bin", bytes: 379988027, offset: 540090, length: 544538624 },
    },
};
