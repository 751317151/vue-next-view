# 社区小约定与私有举报 · 2026-11-29

## 范围与契约

新增 `/community-guidelines`，以纸笺、温柔配色、轨道和团子呼吸动效说明交流规则、隐私与举报处理方式。页脚可进入，页面有 SSR 正文、可无 JavaScript 展开的原生 FAQ、canonical、WebPage/FAQPage JSON-LD，并接入 sitemap、llms.txt 与预渲染发布检查。站内和系统减少动效偏好均适用。

共享留言、文章评论及回信提供“报告这条”。本地留言不会展示无法处理的举报入口。面板只发送目标类型、ID、评论所属文章、原因与可选说明；请求期间锁定提交，失败保留草稿，取消和 Escape 恢复来源焦点，只有服务器确认 `{ok:true}` 后才显示成功。原生 manual popover 顶层避开旋转卡片与页脚遮挡，位置随滚动、视口和面板实际尺寸变化更新；短屏内允许滚动说明，导航离开和成功/取消时清理顶层。

`POST /api/community/reports` 只接受 JSON，拒绝显式跨站来源和伪造 forwarded host。按实际 UTF-8 字节限制8 KiB请求，错误与成功均 no-store。私有 D1 表只保存举报引用、原因、说明、状态、时间和来源 HMAC；不保存原始 IP，不复制目标正文，公开响应不暴露去重结果。

数据库写入原子检查目标仍可见与每小时5条限制；pending 唯一索引合并同源同目标重复举报。评论必须匹配所属文章。缺少保护密钥或来源地址时拒绝写入。站主通过 Wrangler 认证的 `reports list/inspect/resolve` 审核；列表不显示说明，任何审核输出都不显示来源哈希。解决/忽略仅从 pending 转终态，采用并发状态匹配，不自动隐藏目标。

## 验证与发现

- `npm run release:check` 首轮通过，包含静态/单元检查、Nuxt与旧版类型检查、生产 Worker 构建、29条 sitemap 地址、11个预渲染 HTML 页面。日志 `.wrangler/community-release-check.log`。
- `npm run test:community`：11项通过。`npm run smoke:community`：隔离本地 D1 中完成预览、实际审核、分页、隐私、私有备份和空库恢复。
- `npm run smoke:comments`：最终后端构建上55项真实 HTTP 契约通过，125个评论样本/7页；覆盖实际评论/回信/留言写入与撤回、举报跨文章/隐藏校验、HMAC、限流/重复、无密钥503、表单415、跨站403、有长度及中文 chunked 超限413、拒绝后零写入。日志 `.wrangler/community-http-smoke.log`。
- `npm run smoke:worker`：29条 sitemap 页面以及 robots、私有页排除、结构化数据、SSR搜索与文章集合契约通过。日志 `.wrangler/community-crawler-smoke.log`。
- 首轮完整90项浏览器回归：87通过，3失败，均为新举报面板。实际浏览器证实旋转纸条导致定位偏差，页脚堆叠上下文遮挡取消/发送。通过浏览器原生 popover 顶层及固定坐标夹紧修复；不放宽超时或移除断言。首轮日志 `.wrangler/community-browser-regression.log`，截图与trace在 `test-results/community-regression/`。
- 修复后再次构建并通过 SEO/HTML 检查，Nuxt app/server 类型检查通过。最终Worker完整91项：90通过，1项仅因全局减少动效规则为0.01ms（序列化1e-05s），而新测试期待字面0s失败。核对共享CSS后，将测试改为检查全部时长不超过0.01ms，保留动画none断言；同一最终构建上举报6项定向复验全部通过，未修改实现或增加超时。日志 `.wrangler/community-browser-final.log`、`.wrangler/community-browser-verified.log`。91项用例均有最终构建通过记录，未再无故重跑全套。
- 新增关闭JavaScript的规范页爬取测试通过：页脚原生导航、SSR规则正文、canonical、无noindex、完整FAQ JSON-LD与details展开/收起。最终Worker独立检查规范页/文章/留言页未发现console、JS或hydration错误。人工检查390深色、1280浅色规范页及390深色举报面板，版面无横向裁切，原因/说明/操作可读；截图在 `test-results/community-manual/` 和 `test-results/community-report-mobile-dark.png`。
- 字体子集同步生成：首页105804字节/442字符，站点增量224340字节/837字符，配套 unicode-range 已更新。

## 生产准备

核对 Pages 项目 `vue-next-view`：生产分支 master，GitHub push 自动部署已启用，构建 `npm run build:cf`，输出 dist；生产 MESSAGE_DB 绑定 `blackstar-messages`，ID `53de3e63-3090-461c-bfaf-be5e5d139c0b`。

已通过 Wrangler 将两个独立随机 REPORT_HASH_SECRET 分别写入 production、preview，API回读确认类型均为 secret_text，原有生产环境变量与数据库绑定保留。密钥仅经进程标准输入传递，未输出、落盘或提交。Cloudflare MCP连接仅有读取权限，远端写操作使用用户已经授权且具备 D1/Pages 写权限的本地 Wrangler 登录。

已对生产 D1 应用 `0002-community-reports.sql`，回读确认新表及三个索引存在。迁移前后原有留言1条、评论0条；举报表0条。生产只做加法迁移与只读检查，没有创建测试留言或举报。

## 验证边界

8 KiB限制约束接口内的读取、解码和 JSON 解析；当前 Nitro Pages 适配器可在 handler 前缓冲请求，因此不声称这是边缘流量限制。举报没有自动删除策略或主动通知；站主需通过私有CLI处理，数据保留期需要根据运营反馈明确。匿名用户持有的删除令牌及已有评论行为不变。

发布通过 GitHub master push 自动构建，随后核对提交SHA、Cloudflare部署状态与正式域名。持续产品目标仍进行中。
