import CommonHeader from "@jx3box/jx3box-ui/src/CommonHeader.vue";

function client() {
    return this.$store.state.client;
}

function siteRoot() {
    return this.$store.getters.siteRoot;
}

// 当前 UI 包的搜索、导航和两种魔盒菜单会自行读取完整网址，甚至把关键词 origin 当成客户端。
// 仅覆盖当前项目中的同名字段，沿用公共组件的模板、菜单加载和交互。
function withSiteClient(component, extra = {}) {
    const fields = { client, ...extra };
    return {
        ...component,
        data() {
            const data = component.data.call(this);
            for (const key of Object.keys(fields)) delete data[key];
            return data;
        },
        computed: { ...component.computed, ...fields },
    };
}

const parts = CommonHeader.components;

export default {
    name: "IndexHeader",
    extends: CommonHeader,
    components: {
        "header-search": withSiteClient(parts["header-search"], {
            url() {
                // 同站点提交，保留开发服务地址。公共搜索表单会携带当前客户端。
                return "/search/";
            },
        }),
        "header-nav": withSiteClient(parts["header-nav"]),
        "header-box": withSiteClient(parts["header-box"]),
        "header-box2": withSiteClient(parts["header-box2"]),
    },
    computed: { client, siteRoot },
};
