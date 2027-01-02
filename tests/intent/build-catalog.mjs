// 只读取本机的游戏数据副本，生成可选的开发环境词表。没有这些仓库也能使用内置词典。
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const { parse } = createRequire(resolve("tmp/search/package.json"))("papaparse");
const root = resolve(process.argv[2] || "../..");
const result = {};

function collect(file, field, keep = () => true, encoding = "utf-8") {
    const raw = new TextDecoder(encoding).decode(readFileSync(resolve(root, file)));
    const { data, errors } = parse(raw, {
        header: true,
        skipEmptyLines: true,
        // 宠物表有两列 Type，均不参与名称提取。
        transformHeader: (key, index) => (key === "Type" ? "Type_" + index : key),
    });
    if (errors.length) throw Error(file + " " + errors[0].message);
    const words = data
        .filter(keep)
        .map((row) => row[field]?.trim())
        .filter(
            (word) =>
                word && word.length >= 3 && word.length <= 24 && !/测试|废弃|弃用|未使用|内部|[<>_{}\r\n]/.test(word)
        );
    if (!words.length) throw Error(file + " 未找到字段 " + field);
    return [...new Set(words)].sort();
}

for (const client of ["std", "origin"]) {
    const index = (name) => "data/jx3-pvx/" + name + "/output/" + name + "_" + client + "_index.csv";
    const names = {
        成就: collect(index("achievement"), "Name", (row) => row.Visible === "1"),
        书籍: collect(index("book"), "BookName"),
        坐骑: collect(index("horse"), "Name"),
        宠物: collect(index("pet"), "Name", (row) => row.Level || row.NameFrame),
        地图: collect("data/jx3-map/output/common_" + client + "_map.csv", "Name"),
    };
    if (client === "std") {
        names.技能 = collect("backend/service-build/custom/std/skill_voice.csv", "name");
        names.声望 = collect(index("reputation"), "szName", (row) => row.bHide !== "1");
        names.家具 = collect("data/jx3-pvx/homeland/output/furniture_std_index.csv", "szName");
        names.侠客 = collect("data/jx3-pvx/partner/raw/std/partnernpcinfo.txt", "szName", undefined, "gbk");
    }
    result[client] = names;
    console.log(client, Object.fromEntries(Object.entries(names).map(([key, words]) => [key, words.length])));
}
mkdirSync("public/search-local", { recursive: true });
writeFileSync("public/search-game-names.json", JSON.stringify(result));
