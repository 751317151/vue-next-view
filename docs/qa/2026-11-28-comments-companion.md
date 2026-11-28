# 评论回信与手机陪伴交互回归

日期：2026-11-28。环境：Windows、本机 Chromium、Cloudflare Pages Worker。浏览器的评论和留言写请求均由本机夹具拦截；数据库并发用真实内存 SQLite 执行生产 SQL，没有写入远程 D1 或执行迁移。

## 实现范围

- 评论表单展示可取消的“回信给 @…”纸笺，引用原评论并将真正的 root ID 传给 POST。选择或取消回复会把焦点送回输入框。
- 初次 GET 完成前禁止发布；失败后可重新接通。发布入口同步拒绝重复请求，成功只清除未被继续编辑的草稿与回复目标。
- 按评论 ID 维护收回状态，等待期间纸条和回复保持可读，图钉轻轻晃动；确认成功后再执行纸条离场。失败保留内容与删除令牌，不再显示成功提示。
- 不让上一条成功提示遮住新的错误。离开文章后，已开始的请求仍保存或清理本篇文章的令牌，但不会启动旧组件的视觉计时器。
- 后端在 INSERT 同一条 SQL 内复查父评论的文章、可见状态和 root 身份；删除事务始终提升直属回复，避免使用过期的 parent_id 快照。
- 延迟回复响应与原评论收回交错时，客户端把已失去本地 root 的回复提升显示，与服务端收回语义一致。
- 768px 及以下将同一个陪伴角色 Teleport 到预留的导航栏位置，保留心情、台词和键盘焦点；展开时保持导航栏可见，打开菜单、设置或罗盘时收起陪伴卡片。桌面沿用原停靠位置。
- 默认桌面槽位使用 display:contents，避免媒体查询先 display:none 导致焦点在移动节点前已经丢失。手机槽位在水合前就预留 44px。
- 人工看图发现评论输入框的 100% 内容宽度会再加 padding，已在该表单局部修正为 border-box。
- 保持评论为 ClientOnly 交互岛；正文、canonical、文章结构化数据和抓取入口继续由 SSR 提供。字体切片补齐新增文案的“凭”字，首页切片仍为 100780 bytes，站点切片为 227396 bytes。

## 修复前的证据

在上一轮通过门禁的旧 dist 上运行两项针对性回归，均按预期失败：

1. 删除本机 token 后点击仍显示的收回按钮，没有 DELETE 请求，却提示“原评论已收回，大家的回复留在评论角落。”
2. POST 等待期间经客户端路由离开文章，再释放响应：同一 document 中留下了 1 个 2600ms 视觉提示计时器。

日志：`tmp-browser-comments-before.local.log`；证据保存在 `test-results/browser-comments-before/`。

首次新测试与抓取冒烟同时运行时，4 项测试停在 ClientOnly 水合前，尚未进入事务断言。准备阶段改为在原有 test 总时限内等待水合里程碑，功能断言仍用原来的默认时限；浏览器与抓取冒烟随后串行运行。独立复验的原 10 项评论测试全部通过。

一次全量测试又捕获手机转桌面时的偶发焦点丢失（49/50）；修复槽位隐藏时序后，窗口缩放专项连续 5 次通过。没有提高测试超时或减少默认的两个 worker 来隐藏问题。

## 自动化覆盖

`tests/browser/article-comments.spec.ts` 新增 12 项：

- 回复携带原评论 ID、嵌套显示；取消目标保留草稿和输入焦点。
- GET 延迟、自动重试、失败后手动重连，以及初始加载期间拒绝发布。
- 重复 submit 只产生一个 POST；等待期间切换目标、继续写下一封信不会被清空。
- 先成功再失败时错误可见，回复目标与草稿可恢复。
- 收回立即请求、逐条禁用和 busy 状态；原评论消失后所有回复继续可读。
- 多条并发收回独立恢复，保留失败项的令牌与文本，也不抢走新草稿的焦点。
- 本机凭证丢失时不提示成功、不发出 DELETE。
- 非首条 root 与有缩进的回复离场前后，位置、宽度和列表文档坐标误差不超过 1px。
- 浅色、深色下 320、390、1440px 的输入框都在纸面内边距内。
- 延迟回复与 root 收回交错后，回复仍可见。
- 离页后的 POST、DELETE 各自完成本篇令牌事务，旧页面视觉计时器为零。

`tests/browser/companion-docking.spec.ts` 新增 4 项：

- 浅色完整动效、深色减少动效两种模式，分别遍历 320、390、768px。
- 收回按钮中心精确放在视口底部上方 92px，用 elementFromPoint 检查真实命中目标，再执行普通点击；没有 force 点击或额外滚动绕开遮挡。
- 检查导航按钮不重叠、卡片不越界、页面无水平溢出；Escape 收起卡片后回到原入口。
- 手机与桌面之间移动同一个角色，保持键盘焦点；展开卡片后滚动仍能访问，并为其它面板让位。

`tests/comments.test.mjs` 共 11 项：保留原有无 DB、输入、单层回复、删除令牌和回复提升检查，新增六项真实 SQL 并发场景。通过执行钩子暂停写入，覆盖父评论被收回、隐藏、移往别篇或变为回复，以及先提交回复后收回 root、旧删除快照之后出现新子回复的顺序。测试命令显式启用 Node SQLite，以兼容项目声明的 Node 22.12 起点。

## 最终门禁

| 检查 | 结果 |
| --- | --- |
| npm run release:check | 通过；静态检查、类型检查、单元测试、Pages 构建、28 条 sitemap 地址和 10 份预渲染 HTML 校验均通过 |
| npm run test:comments | 11/11，通过真实 SQLite 的生产 SQL 检查 |
| 全量 Playwright | 50/50，默认 2 workers，3.2 分钟；包含原有 34 项和新增 16 项 |
| 缩放焦点专项 repeat-each=5 | 5/5，22.7 秒 |
| npm run smoke:worker | 28 条 sitemap 路由、robots、私有页面排除、文章及分类 JSON-LD、SSR 搜索、文章集合/详情契约全部通过 |

最终日志：

- `tmp-release-comments-verified.local.log`
- `tmp-browser-comments-verified.local.log`
- `tmp-browser-companion-focus.local.log`
- `tmp-smoke-comments-verified.local.log`
- `tmp-fonts-comments.local.log`

## 人工视觉检查

使用 agent-browser 在最终构建中操作本机夹具，并逐张打开截图检查：

- `test-results/comments-desktop-light-reply.png`：1440×1100，浅色回信卡、原文引用和表单边距。
- `test-results/comments-desktop-light-pending.png`：等待时正文与全部回复仍清晰可读。
- `test-results/comments-desktop-light-failed.png`：失败提示可见，纸条、回复目标与草稿仍在。
- `test-results/comments-desktop-light-promoted.png`：确认过渡结束、离场节点为零后捕获；原评论消失，另两封回信成为可阅读的顶层纸条。
- `test-results/comments-mobile-dark-gentle-reply.png`、`test-results/comments-mobile-dark-gentle-pending.png`、`test-results/comments-mobile-dark-gentle-failed.png`：390×844，深色减少动效，回信引用可截断，输入框在纸面内，按钮和失败反馈不越界。
- `test-results/comments-mobile-dark-companion.png`：320×844，导航栏保留一只角色，卡片可见且页面无水平溢出。

人工检查没有把截图瞬间的过渡重影当作最终状态；回复提升图在过渡结束后重拍。其它固定控件的后续边界见下节。

## 后续边界

- 当前列表仍固定取最早 80 条，需要在下一切片补齐保留线程语境的分页，避免刷新后看不到新评论。
- 删除授权已有 ID + token 校验，但 DELETE 还未约束 URL 的文章 slug，应统一这一接口契约。
- 本轮保护的是陪伴角色原先占用的底边命中区；其它星愿瓶、摘抄等固定控件仍需要自己的窄屏碰撞检查。
- 本地门禁不替代部署预览的 CDN、WAF、D1 绑定和真实设备验证；生产切换前仍须按迁移计划执行。
