# 评论纸笺分页与真实 Worker 撤回回归

日期：2026-11-28。生产产物在本机 Cloudflare Pages Worker 验证，视觉与浏览器回归地址为 `http://127.0.0.1:8795`。本轮没有发布远端服务，也没有操作远端 D1。

## 本轮实现

- 评论初次展开最新 20 条主记录，并补齐这些回复需要的可见原评论。继续翻页使用时间戳与 ID 的复合游标；主记录最多 50 条、补充上下文最多 50 条，历史评论不再被固定窗口截断。
- 游标绑定文章 slug，严格验证版本、结构、日期和编码。同时间戳以 ID 稳定排序；上下文不会推进游标，删除游标对应记录或插入新评论后，旧纸条仍可继续翻阅。
- 使用复合索引 `idx_article_comments_page` 和有界原评论主键查询。SQLite 查询计划测试检查游标索引与原评论主键查找，避免对同时间戳进行完整排序。
- 界面延续纸笺风格，以小纸叠和翻纸动作呈现“往前翻一叠”。分页失败单独提示并允许重试，保留原评论、回复目标、草稿和共享服务状态。读屏分页反馈与既有发布、撤回反馈分开。
- 分页可与发布、撤回并行；按 ID 合并并排序，迟到的分页响应不能复活本地已经成功撤回的纸条。原评论撤回后，随后到达的回复仍会提升并保留。每次展开数量按响应真正新增的纸条计数。
- 删除同时校验 URL 文章、评论 ID 与浏览器令牌。不存在的文章返回 404；拿着正确令牌也不能通过另一篇文章的地址撤回评论。
- Node 版本声明同步为锁定 Nuxt 4.6.4 的要求 `^22.22.3 || ^24.15.0 || >=26.0.0`，只修改清单、锁文件根条目及 README，没有刷新依赖。

## 在真实 Worker 中发现的兼容问题

最初的本地 Worker+D1 调用能读完 125 条评论，但携带 JSON 的 DELETE 请求挂起并返回 Worker 500。当前安装的 Nitro Pages 适配器只为 POST、PUT、PATCH 缓冲 Node 请求体，没有转发 DELETE 的流，直接使用 H3 `readBody` 会一直等不到请求结束。

`server/utils/request-body.ts` 对 Pages 提供的、尚未消费的原始 DELETE Request 使用 `request.json()`；普通 Node 请求和原始请求已经消费的情形仍走 H3。文章评论与留言墙共用此入口。畸形或空 JSON 继续由各自路由返回 400。修复后的真实评论、回复和留言发布、撤回都已验证。

## 验证结果

| 检查 | 结果 | 范围 |
| --- | --- | --- |
| `npm run release:check` | 通过 | 静态检查、现有各类单测、类型检查、Pages 生产构建、28 条 sitemap URL、10 个预渲染 HTML 页面 |
| `npm run test:comments`（release gate 内） | 33 项通过 | 29 项存储/游标/事务测试，加 4 项请求体兼容测试 |
| 正式 Playwright 浏览器套件 | 57/57 通过 | 原有 50 项，加 7 项分页回归；默认 2 workers，2.4 分钟 |
| `npm run smoke:comments` | 通过 | 独立本地 Worker+D1，125 条纸条、7 页、31 项 HTTP 契约，含真实写入与撤回 |
| `PAGES_URL=http://127.0.0.1:8795 npm run smoke:worker` | 通过 | 28 条 sitemap 路由、robots、私有页面排除、文章/分类结构化数据、SSR 搜索及集合/详情契约 |
| Node 范围及后续静态复核 | 通过 | `.node-version` 22.23.4、当前 Node 24.15.0 满足；22.12.0、24.0.0、25.0.0 被排除；环境、Nuxt 和 Pages 校验通过 |

Node 范围与 smoke 命令接线的最终变更发生于上述生产构建之后，只涉及元数据、测试脚本和文档，没有改动被验证的运行时代码或依赖版本。环境检查仍会提示仓库原有 `.env.development` 变量命名告警。

新增浏览器场景包括：原评论上下文、草稿与键盘焦点；失败和 `shared:false` 重试；迟到分页与撤回交错；删光当前展开页后仍可继续翻阅；分页和发布两种响应顺序下去重；320/390/768/1440px 深浅主题及系统/站内减少动效。既有禁用 JavaScript 的正文抓取、移动导航、陪伴组件和阅读交互回归仍通过。

## 实际画面检查

使用实际 D1 初始响应，仅把带 `before` 的后续请求暂留，用于观察等待与失败画面；重试成功时放行真实请求。没有用静态伪数据替换成功响应。

- 1440×1100 浅色：初始纸叠、翻找中、失败重试与原评论/回复上下文。
- 390×844 深色、系统减少动效：失败提示、静止的翻找纸叠、成功展开更早记录。
- 320×844 浅色：翻页按钮、两行状态文字和嵌套回复均保持在视口内。
- 失败到成功过程中，草稿保持原文，按钮保留焦点，展开计数从 21 增至 41；减少动效时纸叠的计算 `animation-name` 为 `none`。

已逐张打开查看的截图保存在被忽略的 `test-results/comment-pagination-visual/`：`desktop-light-initial.png`、`desktop-light-busy.png`、`desktop-light-retry.png`、`mobile-dark-retry.png`、`mobile-dark-busy-gentle.png`、`mobile-dark-older.png`、`mobile-320-light-older.png`。本轮只验收分页控件及其纸笺上下文，不据此声称所有悬浮入口与底部内容都已消除遮挡。

原始输出保存在被忽略的 `tmp-release-pagination-verified.local.log`、`tmp-browser-pagination-verified.local.log`、`tmp-smoke-comment-storage.local.log`、`tmp-smoke-pagination.local.log`。Playwright 使用明确的 `--output=test-results/browser-pagination-verified`，保留先前 Lighthouse 报告。

## 运营与部署边界

`scripts/validate-comment-worker.mjs` 不接受远端地址或数据库参数：每次创建自己的 OS 临时目录、随机 UUID 的本地 D1 和空闲回环端口，显式绑定 `MESSAGE_DB`。本轮最终运行已经关闭其 Worker 并清理其临时数据库，成功提示在清理之后输出。首次失败调试留下的一个旧空临时目录仍保留，未将其计作已清理。

现有共享留言数据库上线前需要重新执行幂等 `server/database/schema.sql`，以增加复合分页索引；这不会替换原有评论或留言。本轮只对隔离的本地数据库初始化了 schema。

线上 CDN、WAF、远端 D1 绑定与索引、真实设备性能、部署预览的 Lighthouse 和爬虫结果仍需独立验证。本轮没有重新测 Lighthouse，也没有把旧的本地分数当作这次分页改动的性能证明。后续产品工作继续包括其余悬浮入口的窄屏碰撞检查，以及最小化的评论审核与恢复工具。
