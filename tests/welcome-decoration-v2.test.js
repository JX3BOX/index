const fs = require("fs");
const path = require("path");
const assert = require("assert");

const root = path.resolve(__dirname, "..");
const welcomePath = path.join(root, "src/views/index/components/welcome.vue");
const cmsServicePath = path.join(root, "src/service/cms.js");

const welcome = fs.readFileSync(welcomePath, "utf8");
const cmsService = fs.readFileSync(cmsServicePath, "utf8");

assert(
    cmsService.includes("/api/cms/user/decoration/v2"),
    "CMS user decoration service should use the v2 decoration endpoint"
);
// 欢迎位优先展示日历横幅，缺少有效横幅时回退到皮肤。皮肤选择规则见 index-welcome-skin.test.js。
assert(welcome.includes('subtype: "calendar"'), "Welcome should request calendar banners");
assert(welcome.includes("list.filter((item) => item?.img)"), "Ignore banners without images");
assert.match(welcome, /if \(!this\.banners\.length\)\s*{\s*this\.loadCalendarSkin\(\)/);
assert.match(welcome, /\.catch\(\(error\) => {\s*captureException\(error, [^;]+;\s*this\.banners = \[\];\s*this\.loadCalendarSkin\(\)/);
assert(welcome.includes("Array.isArray(row?.skins)"), "Support nested skin arrays");
assert(welcome.includes("this.selectSkinPart(skins, PC_CALENDAR_SUBTYPE)"), "Select the calendar skin");
assert.match(welcome, /\.catch\(\(error\) => {\s*captureException\(error, [^;]+;\s*this\.bg = DEFAULT_CALENDAR_SKIN/);
