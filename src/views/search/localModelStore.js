import { legacyModel } from "./localModelConfig";

const legacyName = "jx3box-qwen-q4-22942cb7";
const prefix = "jx3box-search-model-";
const validVersion = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}$/;
const directoryName = (model) => (model.version === legacyModel.version ? legacyName : prefix + model.version);

async function readFile(directory, name) {
    try {
        return await (await directory.getFileHandle(name)).getFile();
    } catch (error) {
        if (error.name !== "NotFoundError") throw error;
    }
}

async function writeFile(directory, name, blob) {
    const handle = await directory.getFileHandle(name, { create: true });
    await blob.stream().pipeTo(await handle.createWritable());
}

async function verify(blob, size, checksum) {
    if (blob.size !== size) return false;
    const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
    return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, "0")).join("") === checksum;
}

async function prepare(root, model, cachedOnly, previous) {
    if (!validVersion.test(model.version)) throw new Error("模型版本无效");
    const dir = root && (await root.getDirectoryHandle(directoryName(model), { create: !cachedOnly }));
    const files = new Map();
    const oldDir =
        previous && previous.version !== model.version
            ? await root.getDirectoryHandle(directoryName(previous)).catch(() => null)
            : null;
    const timeout = AbortSignal.timeout(120000);
    for (const [path, size, checksum] of model.files) {
        const name = path.split("/").pop();
        if (files.has(name)) throw new Error("模型文件名重复");
        let blob = dir && (await readFile(dir, name));
        if (!blob || !(await verify(blob, size, checksum))) {
            if (cachedOnly) throw new Error("旧模型缓存不完整");
            // 若分词器或权重未变，直接复用已校验的本地内容。
            blob = oldDir && (await readFile(oldDir, name));
            if (!blob || !(await verify(blob, size, checksum))) {
                const packed = model.packed?.[path];
                const url = new URL(packed?.path || path, new URL(model.baseUrl, location.origin));
                const response = await fetch(url, { signal: timeout, cache: "no-cache" });
                if (!response.ok) throw new Error("模型下载失败");
                blob = await response.blob();
                if (packed) blob = await unpackWeights(blob, packed, size);
                if (!(await verify(blob, size, checksum))) throw new Error("模型文件校验失败");
            }
            if (dir) await writeFile(dir, name, blob);
        }
        files.set(name, blob);
    }
    return files;
}

async function cleanup(root, keep) {
    for await (const [name, handle] of root.entries()) {
        const owned = name === legacyName || (name.startsWith(prefix) && validVersion.test(name.slice(prefix.length)));
        if (owned && handle.kind === "directory" && name !== directoryName(keep)) {
            await root.removeEntry(name, { recursive: true });
        }
    }
}

const activeFile = "jx3box-search-active.json";

export async function activateModel(root, target, initialize) {
    if (!root) return initialize(target, await prepare(null, target, false));
    const record = await readFile(root, activeFile);
    let active;
    if (record?.size) {
        try {
            const data = JSON.parse(await record.text());
            if (validVersion.test(data.version) && Array.isArray(data.files)) active = data;
        } catch {
            console.warn("搜索模型版本记录损坏，将重新验证缓存");
        }
    }
    const previous = active || legacyModel;
    if (
        previous.version === target.version &&
        (previous.dtype !== target.dtype || JSON.stringify(previous.files) !== JSON.stringify(target.files))
    ) {
        throw new Error("更换模型文件时请更新版本号");
    }
    let instance;
    try {
        const files = await prepare(root, target, false, previous);
        instance = await initialize(target, files);
        if (!active || previous.version !== target.version) {
            await writeFile(root, activeFile, new Blob([JSON.stringify(target)]));
        }
    } catch (error) {
        if (!active && previous.version === target.version && error.name === "QuotaExceededError") {
            return instance || initialize(target, await prepare(null, target, false));
        }
        if (instance) await instance.dispose();
        if (previous.version === target.version) throw error;
        console.warn("搜索模型更新失败，回退上个版本", error);
        const fallback = await initialize(previous, await prepare(root, previous, true));
        await cleanup(root, previous).catch(console.warn);
        return fallback;
    }
    // 清理失败不影响已激活的版本，下一次进入页面时重试。
    await cleanup(root, target).catch(console.warn);
    return instance;
}

// 仅传输时省略 embedding 中恒为零的低两字节，高两字节分列存储。
// 还原后沿用原始 ONNX 的 SHA-256 和 OPFS 版本。
async function unpackWeights(blob, { bytes, offset, length }, size) {
    if (blob.size !== bytes) throw new Error("压缩模型大小异常");
    const stream = blob.stream().pipeThrough(new DecompressionStream("gzip"));
    const data = new Uint8Array(size - length / 2);
    const reader = stream.getReader();
    let position = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        data.set(value, position);
        position += value.length;
    }
    if (position !== data.length) throw new Error("模型解压长度异常");
    const raw = new Uint8Array(size);
    raw.set(data.subarray(0, offset));
    for (let j = 0; j < length / 4; j++) {
        raw[offset + 4 * j + 2] = data[offset + j];
        raw[offset + 4 * j + 3] = data[offset + length / 4 + j];
    }
    raw.set(data.subarray(offset + length / 2), offset + length);
    return new Blob([raw]);
}
