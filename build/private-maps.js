const path = require("node:path");
const fs = require("node:fs");
const crypto = require("node:crypto");
const zlib = require("node:zlib");
const { execFileSync } = require("node:child_process");
const boot = require("./error-bootstrap");

function configure(pages, base) {
    const enabled =
        process.env.NODE_ENV === "production" &&
        !process.env.BUILD_PREVIEW &&
        /^(1|true|on|yes)$/i.test(process.env.VUE_APP_OBSERVABILITY_ENABLED || "");
    if (!enabled) return null;
    const commit = process.env.GITHUB_SHA || execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    if (!/^[a-f0-9]{40}$/.test(commit)) throw Error("Invalid release commit");
    const release = "index." + Date.now() + "." + commit.slice(0, 12);
    const directory = path.resolve(__dirname, "../tmp/private-maps", release);
    Object.entries(pages).forEach(([entry, page]) => {
        const opts = {
            entry,
            release,
            base: base.replace(/\/$/, "").replace(/\/api\/cms$/, "") + "/api/cms/system/stat",
        };
        page.errorBootstrap =
            "(" + boot.toString() + ")(window,document," + JSON.stringify(opts).replace(/</g, "\\u003c") + ");";
    });
    return {
        apply(compiler) {
            compiler.hooks.thisCompilation.tap("PrivateErrorMaps", (compilation) => {
                compilation.hooks.processAssets.tap(
                    {
                        name: "PrivateErrorMaps",
                        stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_REPORT,
                    },
                    () => {
                        const assets = {};
                        fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
                        for (const asset of compilation.getAssets()) {
                            if (!asset.name.endsWith(".map")) continue;
                            if (asset.name.endsWith(".js.map")) {
                                const file = path.basename(asset.name, ".map");
                                const content = zlib.gzipSync(asset.source.source());
                                fs.writeFileSync(path.join(directory, file + ".map.gz"), content, { mode: 0o600 });
                                assets[file] = crypto.createHash("sha256").update(content).digest("hex");
                            }
                            compilation.deleteAsset(asset.name);
                        }
                        if (!Object.keys(assets).length) throw Error("Missing private source maps");
                        fs.writeFileSync(
                            path.join(directory, "manifest.json"),
                            JSON.stringify({ release, commit, assets }),
                            { mode: 0o600 }
                        );
                    }
                );
            });
        },
    };
}
module.exports = { configure };
