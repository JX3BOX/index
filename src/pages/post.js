import { installIndexObserver } from "@/utils/observability";
import { createApp } from "vue";
import store from "@/store";
import App from "@/views/post/Index.vue";
const app = createApp(App);
const observer = installIndexObserver(app, null);
app.use(store);
app.mount("#app");
observer?.mounted();
