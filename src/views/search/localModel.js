import { createSearchWorker } from "./searchWorker";
import { preloadGameNames } from "./intent/lexicon.mjs";

const workerFactory = { create: createSearchWorker };

// 各次搜索共享权重，串行推理，跳过已经离开的页面。
let worker;
let queue = Promise.resolve();
let sequence = 0;

export function preload() {
    preloadGameNames();
    return enqueue({ preload: true });
}

export function infer(prompt, limit, signal) {
    return enqueue({ prompt, limit }, signal);
}

function enqueue(message, signal) {
    const run = queue.then(
        () =>
            new Promise((resolve, reject) => {
                signal?.throwIfAborted();
                worker ||= workerFactory.create(new URL("./local.worker.js", import.meta.url));
                const id = ++sequence;
                const fail = (error) => {
                    clearTimeout(timer);
                    worker.terminate();
                    worker = null;
                    reject(error);
                };
                const timer = setTimeout(() => fail(new Error("本地推理超时")), 180000);
                worker.onerror = fail;
                worker.onmessage = ({ data }) => {
                    if (data.id !== id) return;
                    if (data.error) return fail(new Error(data.error));
                    clearTimeout(timer);
                    resolve(data.text?.trim());
                };
                worker.postMessage({ id, ...message });
            })
    );
    queue = run.catch(() => {});
    return run;
}
