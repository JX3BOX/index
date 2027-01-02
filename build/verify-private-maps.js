"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const assert = require("node:assert/strict");

// 同时覆盖开启和紧急关闭采集器的构建。两种情况下都禁止公开发布源映射。
const dist = path.resolve(process.argv[2] || "dist");
const files = fs.readdirSync(dist, { recursive: true });
assert.ok(!files.some((file) => /\.map(?:\.gz)?$/i.test(file)), "公开目录中包含源映射文件");
const pages = [
    "index.html",
    "notice/index.html",
    "about/index.html",
    "search/index.html",
    "post/index.html",
    "jx3/index.html",
];
const builds = pages.map((page) => {
    const html = fs.readFileSync(path.join(dist, page), "utf8");
    if (!html.includes("__JX_ERROR_BOOT__")) return null;
    const release = html.match(/"release":"(index\.\d{13}\.[a-f0-9]{12})"/)?.[1];
    assert.ok(release, page + " 缺少异常采集构建标识");
    return release;
});
assert.equal(new Set(builds).size, 1, "各入口发布标识不一致");
const release = builds[0];
if (release) {
    const directory = path.resolve(__dirname, "../tmp/private-maps", release);
    const manifest = JSON.parse(fs.readFileSync(path.join(directory, "manifest.json"), "utf8"));
    assert.equal(manifest.release, release);
    assert.ok(/^[a-f0-9]{40}$/.test(manifest.commit) && release.endsWith("." + manifest.commit.slice(0, 12)));
    if (process.env.GITHUB_SHA) assert.equal(manifest.commit, process.env.GITHUB_SHA);
    const scripts = fs.readdirSync(path.join(dist, "js")).filter((file) => file.endsWith(".js"));
    assert.ok(scripts.length > 0);
    for (const file of scripts) {
        const bytes = fs.readFileSync(path.join(directory, file + ".map.gz"));
        assert.equal(
            crypto.createHash("sha256").update(bytes).digest("hex"),
            manifest.assets[file],
            file + " 映射校验失败"
        );
    }
    console.log("已核对", pages.length, "个 HTML 入口、", scripts.length, "个私有脚本映射和发布标识", release);
}
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, "release=" + (release || "") + "\n");
