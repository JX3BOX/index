import { installIndexObserver } from "@/utils/observability";
import { createApp } from "vue";
import App from "@/views/search/Index.vue";
const app = createApp(App);
const observer = installIndexObserver(app, null);

import ElementPlus from "element-plus";
import zhCn from "element-plus/es/locale/lang/zh-cn";
import { ArrowLeft, ArrowRight, Upload } from "@element-plus/icons-vue";

import { createJx3boxUiI18n, getJx3boxUiAvailableLocales, install as JX3BOX_UI } from "@jx3box/jx3box-ui";
import "@jx3box/jx3box-common/css/normalize.css";
import "@jx3box/jx3box-common/css/preset.css";
import "@jx3box/jx3box-common/css/element-plus-theme.scss";
import "@jx3box/jx3box-common/css/element-fonticon.css";
import "@jx3box/jx3box-common/css/font.css";
import "@/assets/css/tailwind.css";

import store from "@/store";

app.use(store);
const lang = (localStorage.getItem("lang") || "zh-cn").toLowerCase();
const locale = getJx3boxUiAvailableLocales().find((key) => key.toLowerCase() === lang) || "zh-CN";
app.use(createJx3boxUiI18n({ locale, missingWarn: false, fallbackWarn: false }));
app.component("Upload", Upload);
app.component("ArrowLeft", ArrowLeft);
app.component("ArrowRight", ArrowRight);
app.use(JX3BOX_UI);
app.use(ElementPlus, { locale: zhCn });

app.mount("#app");
observer?.mounted();
