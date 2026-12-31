import { createApp } from "vue";
import store from "@/store";
import App from "@/views/post/Index.vue";
const app = createApp(App);
app.use(store);
app.mount("#app");
