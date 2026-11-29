# 书桌行李箱 · 2026-11-29 开发 / 11-30 验收

## 本批范围

在 `/desk` 增加默认合起的原生行李箱：暖纸笺、贴纸、自绘表情行李箱和短暂开箱动效沿用站点视觉；系统与站内减少动效偏好均适用。足迹、星愿瓶、摘抄以本地 JSON 带走和恢复，先显示开箱清单，再由读者确认合并。

文件限制 512 KiB，每个集合最多 500 条；白名单校验全部条目，拒绝损坏、未知版本和危险文章标识。导出排除评论、留言、删除凭证和其他浏览器设置。已有记录优先，足迹进度只提升，容量略过在确认前后明示。文件读取使用请求序号，取消、合箱、路由离开及较晚到达的旧文件均不能恢复旧预览。

## 数据保护修复

模型审查和真实 composable 状态测试重现了两条数据丢失路径：另一标签页更改收藏后，全量恢复可能覆盖新数据；首次读取被拒绝时，将未知原数据当作空集合可能覆盖旧书桌。

三个 store 现在共享最近成功读取/写入的原始存储基线，每次写入前比较同一 key；发生外部更改或无法确认原值时拒绝覆盖。UI 预检三个集合，只写有实际变化的集合。读取失败、无效 JSON、写入配额和权限问题会保留共享会话；合箱后仍显示救援下载/重试提示。足迹后续操作不再重读旧磁盘内容，避免复活会话里已删除的记录。

这不是跨标签页的原子锁、实时同步或跨三个 key 的事务；部分持久化仍可能发生。备份仅含当前会话可见的数据，首次读取失败时不能包含未知旧记录。完整操作说明见 `docs/READER-DATA.md`。

## 已执行验证

- `npm run release:check` 通过：静态/模型测试、两套应用类型、Nuxt app/server 类型、生产 Worker 构建、29 条 sitemap URL 和 11 个预渲染 HTML。日志 `.wrangler/luggage-release.log`。
- 四个相关 Node 测试文件合计 97 项通过（desk-backup、reading-storage、excerpts、excerpt-position）。容量、非破坏合并、输入隔离、危险路径、旧记录、配额、原始基线和 SSR 空操作均有覆盖。最后统一 KiB 文案后 `npm run test:desk` 的 73 项再次通过，日志 `.wrangler/luggage-final-model.log`。
- `npm run smoke:comments` 在隔离本地 D1 上通过：125 个样本、7 页、59 项真实 HTTP 契约。没有向生产创建测试留言、评论或举报。日志 `.wrangler/luggage-comment-http.log`。
- 本地生产 Worker 的 `npm run smoke:worker` 通过：29 条 sitemap 页面、robots、私有页排除、结构化数据、SSR 搜索和文章集合/详情契约。日志 `.wrangler/luggage-local-crawler.log`。
- 原有 12 个浏览器 spec 共 91 项：首轮 90 通过，1 项留言便签数量出现暂态失败；截图显示内容已在页面，未更改实现或放宽断言。单独重跑原失败用例通过，日志 `.wrangler/luggage-browser-regression.log`、`.wrangler/luggage-companion-recheck.log`。
- 新备份浏览器测试首轮发现统计单位预期写错及真实 320px 横向溢出。单位预期按真实 UI 修正。溢出在关闭、打开和移除行李箱时均可重现，定位到既有阅读星座的 aspect-ratio/min-height 反推宽度；仅为 `.constellation__sky` 加 `width:100%`，保持整页溢出断言。
- 最终源代码重新生成字体并构建 Worker，SEO 与渲染 HTML 检查再次通过；产物开箱动画已核对为仅 opacity 入场。日志 `.wrangler/luggage-final-fonts.log`、`.wrangler/luggage-final-build.log`。
- 最终生产 Worker 上新功能浏览器测试 10/10 通过：真实下载、敏感字段排除、预览零写入、确认/幂等、容量略过、坏文件、文件竞态、配额失败救援/重试、外部修改与初读失败保护、320px 深色减少动效与键盘操作。320px 显式采集的 pageerror、console.error、hydration 问题均为零。日志 `.wrangler/luggage-browser-feature.log`。
- 最终产物的 companion-docking、reading-pocket、no-javascript-crawl 共 14/14 通过，含原失败用例、菜单焦点和随身口袋断点、无 JavaScript 页面正文。日志 `.wrangler/luggage-final-regression.log`。
- 组件范围 axe 检查：0 violations、19 passes、1 incomplete。渐变/透明背景的 43 个节点无法自动判定对比度，需要人工检查，不能据此宣称完整 WCAG 认证。

## 视觉记录

- `2026-11-29-desk-luggage/light-desktop.png`：1440×1000 浅色桌面，展开开箱预览。
- `2026-11-29-desk-luggage/dark-mobile.png`：390×844 深色手机，系统减少动效，三个隔间纵向排列。
- `2026-11-29-desk-luggage/dark-320.png`：最终构建 320×568 深色减少动效，长文件名、开箱清单和阅读星座均保持在页面宽度内；人工已核看。

人工核看文字、隔间、原生文件入口、行动按钮及颜色；装饰晃动仅发生在图标，按钮本身不随开箱位移。`/desk` 保持 `noindex, follow`，SSR 不输出浏览器私人收藏。

## 发布方式

本批提交到 GitHub `master`，由主 Pages 项目 `vue-next-view` 的 Git 集成触发生产构建；随后核对提交 SHA、`github:push` 和部署成功状态，并在正式域名执行只读爬虫/公开社区拒绝检查及本地文件流程验收。部署回执与正式验收日志保存在忽略目录 `.wrangler/`，不把浏览器私人数据上传到服务器。

## 正式站点验收

功能提交 `b9fa3ad` 由 `github:push` 触发，Cloudflare 部署 `425e5184-c95e-40d4-b874-10b2c08e14e6` 于北京时间 2026-11-30 00:12:05 成功。正式域名爬虫检查通过 29 条 sitemap 页面及 robots、私有页排除、SSR 搜索、JSON-LD、集合/详情契约；公开社区检查确认共享 D1 可用，9 个拒绝请求保留 JSON/no-store/安全头，没有创建测试记录。

正式域名首轮备份与无 JavaScript 检查共 12 项：9 通过、3 在“所有带 body 请求必须为空”的测试断言失败。实际仅出现 Cloudflare 注入的同源 `/cdn-cgi/rum` 页面性能统计，未发现书桌数据；本地 Worker 不注入该统计，因此本地全绿未覆盖这个环境差异。

后续仅修正测试网络分类：只接受已观察的同源 POST 性能字段、嵌套字段及数值/枚举类型，拒绝额外目标、未知字段、URL 参数/userinfo 和任何书桌集合或私有哨兵；先解析再规范化检查，避免 JSON 转义隐藏哨兵。新增测试覆盖干净元数据、藏入嵌套对象的私有标题/token、转义、参数、异源和非统计路径。严格分类后的正式下载、幂等合并、配额救援/重试和分类守卫 4/4 通过，日志 `.wrangler/luggage-production-beacon-strict.log`；生产应用代码未因此改变。
