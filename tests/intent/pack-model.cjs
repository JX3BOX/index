// 在项目根目录运行 node tests/intent/pack-model.cjs，仅适用于 22942cb7。
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const { gzipSync } = require("node:zlib");

const dir = "public/search-local/qwen";
const file = fs.readFileSync(dir + "/onnx/model_q4.onnx");
const hash = createHash("sha256").update(file).digest("hex");
if (hash !== "09235a3b1c135cd04ef570e5053b5c079e028078a2cc5f76ba6a251e91bf3296") {
    throw new Error("权重版本不匹配，请重新定位 embedding");
}
const offset = 540090;
const length = 544538624;
const columns = Buffer.alloc(length / 2);
for (let j = 0; j < length / 4; j++) {
    const i = offset + 4 * j;
    if (file[i] || file[i + 1]) throw new Error("低位非零，无法无损压缩");
    columns[j] = file[i + 2];
    columns[length / 4 + j] = file[i + 3];
}
const packed = gzipSync(Buffer.concat([file.subarray(0, offset), columns, file.subarray(offset + length)]));
fs.writeFileSync(dir + "/model_q4.packed.bin", packed);
console.log({ bytes: packed.length, offset, length });
