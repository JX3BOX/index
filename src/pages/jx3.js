import { createApp } from "vue";
import store from "@/store";
import App from "@/views/jx3/Index.vue";
const app = createApp(App);
app.use(store);
app.mount("#app");
