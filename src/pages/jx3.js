import { installIndexObserver } from "@/utils/observability";
import { createApp } from "vue";
import store from "@/store";
import App from "@/views/jx3/Index.vue";
const app = createApp(App);
const observer = installIndexObserver(app, null);
app.use(store);
app.mount("#app");
observer?.mounted();
