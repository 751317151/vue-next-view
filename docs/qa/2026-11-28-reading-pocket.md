# 2026-11-28：随身口袋与共享留言数据库接入

## 范围

移动端和矮屏将星愿瓶、摘抄本、方向跳转集中到页头的「随身口袋」，
避免固定挂件遮挡评论、留言的底角操作。宽屏保留原停靠方式。

- 紧凑条件：`(max-width: 1180px), (max-height: 600px)`。
- 收藏与摘抄各保持一个组件实例，使用 Teleport 移入始终挂载的口袋插槽。
- 瓶子、小册子、缝线口袋与原站纸张/星光视觉、动效偏好保持一致。
- 模态打开时锁定背景滚动、约束 Tab；Escape、关闭、路由和断点切换处理焦点归还。
- 满收藏/摘抄在内部滚动，短屏展开面板时只揭示内部焦点，不滚动背后的正文。
- Ctrl/Meta 等修饰点击保留原口袋；普通跳转由目标页面接管焦点。

## Cloudflare D1

用户已创建 `blackstar-messages` 并成功执行远程 schema。
`wrangler.toml` 的 `MESSAGE_DB` 已绑定用户提供的真实 UUID，
留言墙与文章评论共用它。代码读取的名称是 `MESSAGE_DB`，
不使用创建数据库时 Wrangler 示例给出的 `blackstar_messages` 名称。

- 远程只读查询已确认 `messages`、`article_comments` 表及 `idx_article_comments_page` 索引存在。
- 默认本地开发状态已执行相同 schema；浏览器测试另用 `.wrangler/pocket-qa` 隔离状态。
- 未启用 `BLOG_CONTENT_DB`，文章继续从随构建发布的 Markdown 读取。
- 发布前基线：主域名 `/api/messages` HTTP 200 且 `shared:false`；文章评论 API HTTP 404。
- 验收线上绑定以留言和评论 API 的 `shared:true` 为准。

## 测试边界

浏览器新增测试覆盖底角实际评论提交、60颗星/80句摘抄的窄屏与矮屏、
清空/删除后的键盘操作、收藏跳转、Ctrl K 弹层交接、宽高断点及返回顶部。
留言/评论写入和删除的 Worker 合同测试只使用隔离本地数据库，
线上验收仅查询 API，不发布测试留言。

## 验证记录

- `npm run fonts:build`：通过，站点子集纳入口袋新文案。
- `npm run release:check`：通过，包含静态校验、单元测试、两套类型检查、
  Cloudflare Pages 生产构建、28条 sitemap URL 和10个预渲染 HTML 的 SEO 校验。
- 当前构建在隔离本地 Worker 的留言/评论 GET API 均返回 `shared:true`。
- 定向复测：8项口袋交互及1项归档/微光动效测试，9/9通过。

实跑中修复了长摘抄面板的中心缩放导致关闭按钮错位的问题：口袋内的
面板改为从顶部弹入，动画结束仅揭示仍留在该面板内的焦点。首次初始化前
入口保持禁用，避免水合过程中的首次操作丢失。测试同时等待真实工具挂载、
按当前评论按钮几何校正滚动，并用真实键盘焦点揭示收起的页头，
未延长超时或放宽可见性、尺寸断言。

修订锚点回归还发现文章页面以 `route.fullPath` 作为实例标识，
仅切换 hash 也会重建页面，清掉评论草稿并替换原生 `:target` 节点。
现改为按 `route.path` 标识文章；测试在浅/深色和320/390px下
检查修订定位、焦点轮廓与未提交草稿同时保留。

### 最终生产包

- 修订锚点修复后重新运行 `typecheck:nuxt` 与 `build:cf`，均通过。
- `validate:seo`：28条 sitemap URL 通过；`validate:rendered`：10个 HTML 通过。
- `smoke:comments`：隔离本地 D1 的125条独立测试数据、7页分页和31项 HTTP 合同通过，
  覆盖评论、回复、留言的写入与撤回。
- `smoke:worker`：28条 sitemap 路由的无 JavaScript 首屏、robots、私有页排除、
  文章/分类 JSON-LD、服务端搜索与文章集合/详情合同通过。
- 人工复核320px浅色的口袋与80句长摘抄；既有320px深色与844px矮屏截图也已复核。
  截图位于 `test-results/reading-pocket-visual/`，关闭入口、内部滚动和底部书桌入口可见。

一次完整65项回归为62通过、3失败。trace确认两个失败时页面尚未完成动态资源加载，
另一个失败时归档的4个 JS 与2个 CSS 请求均未响应，尚未进入导航完成后的清理断言。
未修改功能代码、超时或断言；关闭独立视觉检查浏览器后，以相同2 workers单独复跑，
最终65/65通过（5.1分钟），包括上述3项动效场景、8项口袋测试和草稿保留检查。
最终报告与产物分别位于 `.wrangler/pocket-browser-isolated.log` 和
`test-results/reading-pocket-isolated/`。

## 生产部署与验收

- 已发布到 Cloudflare Pages 项目 `vue-next-view` 的生产分支 `master`。
- 本次部署地址：`https://ebf75ed3.vue-next-view.pages.dev`。
- 正式域名 `https://blog.blackstar.cc.cd` 与本次部署地址均确认：
  `/api/messages`、`/api/articles/nuxt4-seo-checklist/comments` 返回 HTTP 200、`shared:true`；
  首页返回 HTTP 200，包含新版「随身口袋」入口。
- 对正式域名执行爬虫 smoke：28条 sitemap 路由与 robots、私有页排除、
  JSON-LD、服务端搜索和文章集合/详情合同全部通过。
- 线上仅执行 GET 验收，没有发布测试留言。默认本地 D1 和隔离 QA 数据库独立保留。
- 首次发布在 OAuth 刷新时因直连超时中止；确认本机系统代理可访问 Cloudflare 后，
  仅为发布进程提供代理环境变量，凭证正常刷新并成功部署，未改写系统代理设置。
- 自有 QA 浏览器与8796端口的临时 Worker 已关闭；未自动 Git 提交或推送。
