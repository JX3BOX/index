# 首页异常中心

## 范围

首页、关于、公告、搜索、作品跳转和铭牌跳转都在 Vue 挂载前调用 `installIndexObserver(app, router)`，挂载后调用 `observer?.mounted()`。不使用路由的入口传 null。它和原有页面追踪并行，采集器不改变路由、请求结果和错误传播。只在开启 `VUE_APP_OBSERVABILITY_ENABLED` 的生产构建注入内联引导。构建预览和带 `jx3box_analytics_preview=1` 的热力图预览保持静默。

- `build/error-bootstrap.js` 在依赖脚本前执行。window 捕获资源和运行错误，document 捕获资源加载成功。15 秒仍不可用的前台页面记录启动阶段。页面在后台或已离线时延后判定。
- `src/utils/observability.js` 注册 Vue、Router、公共 Axios 和独立 Spider 观察器。未处理的异常自动进入错误列表。预期取消和常见鉴权错误不作为运行问题。
- `src/utils/exception/` 处理静态资源、受信堆栈、有限上下文、请求队列和回执。资源按域名与类型累计实际观察到的加载结果，图片等警告详情另行限额。
- `GET /api/cms/system/stat/errors/config?project_key=index` 返回启用状态、比例和接口开关。配置请求失败时不发送数据。OS 的「研发部 → 异常中心 → 采集与告警」控制新页面的行为。

## 业务接入

通常不需要在组件里添加 try/catch。处理掉了异常但仍需要跟踪时，可以从 `@/utils/observability` 调用 `captureException(error, { action: "load_list" })`。不要重复包装同一异常，不要拼接用户输入。行为标记使用 `data-observe-action`，只允许 search、open_post、change_tab、load_list、navigate 和 submit。公告正文容器通过 `data-observe-post` 暴露公开文章编号，帮助定位失效图片。

公共请求器在观察器注册后按需创建，新建独立 Axios 实例需显式接入。手写 GET 请求可以使用 `observeFetch(url, "cms", "/api/cms/namespace/key")`，第三个参数必须使用固定模板。不要记录 query、搜索词、请求正文、响应正文或 headers。静态 CDN 数据请求排除接口健康统计。不要覆盖全局 fetch 或 console.error。

## 构建与验收

`npm test` 检查启停、采样、捕获、对象去重和并发请求。`npm run build` 后执行 `node build/verify-private-maps.js`，校验六个入口发布标识一致、所有 JS 产物与私有映射摘要相符且公开目录不含 map。映射目录在 `tmp/private-maps/<release>/`，不进入 Git 和 OSS。CI 仅上传本次构建至 NJ2 私有目录，关闭采集器时跳过上传。CDN 需要支持匿名跨域脚本加载。

配套说明在 service-cms 的 `docs/agents/client-error-center.md`。构建 index 与 OS 后，从 service-cms 执行 `node tool/scripts/verify-client-error-center.js --browser` 可进行隔离联调。
