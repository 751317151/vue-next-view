# 内容发布与永久链接

文章与微光使用同一条 GitHub → Cloudflare 自动部署链路。默认 Markdown 内容随构建
打包；内容文件的提交与推送、Cloudflare 构建成功、正式域名验收，才组成一次完整发布。

## 文章：先决定是否公开

在 `content/articles/*.md` 中写正文与 frontmatter，例如：

```yaml
---
title: 留一盏小灯
slug: a-small-light
date: 2026-11-30
draft: true
summary: 先把想法放在纸上，准备好再与读者见面。
---
```

- `draft: true` 隐藏文章；准备发布时改为 `draft: false` 或移除该字段。
- `true` / `false` 不区分大小写；空值、`yes`、拼写错误等会使构建与 SQL 导出失败，
  并在错误中指出文件和字段。
- 日期使用有效的 `YYYY-MM-DD`，按 UTC 日期比较；未来日期不会提前进入公开集合。
- 没有文件、全部为草稿、全部尚未到日期时，文章列表、分类、标签和搜索都保持真实空态。
  文章详情返回 404，RSS、sitemap 与 llms 两个出口也不会填入演示文章。

默认文件模式的页面和 crawler 文件会预渲染，内容加载也有进程缓存。因此，提前提交一个
未来日期，并不会使站点到那一天自动发布；请在到期后重新构建部署。

## 微光：标题可以长大，地址留在原地

在 `content/glints/*.md` 为每条新微光显式写好 `slug`：

```yaml
---
title: 傍晚沿着河边慢慢走
slug: 傍晚沿着河边慢慢走
date: 2026-11-18
emoji: 🌇
summary: 风把水面吹成一页一页的银子。
---
```

发布后保持 `slug` 不变，可以继续润色标题、正文、摘要或调整文件名。详情地址
`/glints/<slug>`、旧列表锚点 `/glints#slug`、数字 ID、RSS GUID 与引用地址都以这个
固定身份为准。现有五条微光已写入原来的中文 slug，原链接全部保留。

显式 slug 必须已是规范形式：Unicode 字母与数字（包括中文），有大小写的字母使用小写，词间用单个连字符；不要放
空格、路径分隔符、百分号或问号。空值、非规范值和重复值会阻止构建。旧文件没有 slug
时仍沿用标题派生规则；编辑已发布标题前，请先把当前地址对应的 slug 写回文件。
直接更换 slug 会产生新身份，本功能不会自动生成旧地址重定向。

旧的 `/glints#slug` 分享链接会在页面挂载后切换到纸带清单、展开并定位对应微光；
正常动效和低动效模式均可使用，站内切换锚点和浏览器后退也会更新定位。空锚点、
未知或损坏的编码不会改变读者手动选择的视图。无需 JavaScript 的阅读与引用使用
`/glints/<slug>` 详情地址。

文章也应保持已发布的 slug 与数字 ID。文章标题默认不参与地址派生，但无显式 slug 时
文件名决定地址，重命名文章文件前也应先固定原 slug。

## 撤回与可选 D1 模式

默认 Markdown 模式下，把文章改成草稿并重新部署，即可从本次部署的页面、API 和 crawler
输出撤回。外部阅读器已经保存的副本、搜索引擎记录和缓存不会随之即时删除。

若已启用 `BLOG_CONTENT_DB`，线上文章以数据库为准，修改 Markdown 并推送不会自动修改
数据库。使用 README 中现有的 `content:export-sql` 流程，审阅并应用导出的 upsert 后，
数据库中的 draft 状态才会更新；导出与文件模式共用同一布尔校验。未来日期的记录可导入，
公开查询仍同时检查状态与日期。删除 Markdown 文件不会自动删除数据库已有记录。
不要为这次修复新建或切换内容数据库；微光继续使用文件内容源。

## 关于页的创作年轮

`/about` 的数量小票、年轮和 ProfilePage 中的 Dataset 共用 `/api/growth` 返回的
同一份轻量快照，包含明确的 UTC 记录时间。正文字数沿用站内阅读估算口径：文章
Markdown 正文去掉空白后的 UTF-16 字符数，含标点和 Markdown 标记，不计微光正文。
快照只发送时间线所需元数据，不发送文章或微光正文、HTML、摘要。

默认 Markdown 模式仍预渲染关于页，记录时间是构建时读取快照的时间；页面上的
“重新看看”会请求当前 Worker 的快照，不会读取本地尚未部署的 Markdown 文件。
文件和微光的发布、撤回及定时日期生效仍需重新构建部署。

可选 D1 模式（构建时 `NUXT_CONTENT_SOURCE=d1` 且运行时已绑定 `BLOG_CONTENT_DB`）
明确禁止 `/about` 预渲染和缓存；`/api/growth` 直接读取仓库，返回 `no-store`，不经过
文章列表 API 的 300 秒缓存。数据库文章发布、撤回后，下次请求关于页即可更新统计
与 Dataset，不需要重建。只有微光时年轮也会保留；没有任何公开内容时显示真实空态；
读取失败时保留作者介绍，隐藏统计和 Dataset，提供重试，不会把失败当作零条内容。

本地回归可先设 `NUXT_CONTENT_SOURCE=d1` 构建，运行 `npm run validate:rendered` 和
`npm run smoke:growth`。后者自动创建临时本地 D1，在同一个 Worker 中验证发布、
撤回、仅微光、读取失败及修复，并以 HTTP 检查 SEO 输出；所有 SQL 固定使用 `--local`。
默认 `npm run validate:seo` 检查构建文件；`SEO_BASE_URL=http://127.0.0.1:<port>`
可显式检查运行中的 Worker，避免用不存在的静态 crawler 文件验证 D1 构建。

## 时光档案的时间胶囊册

`/archive` 与 `/api/archive` 在 Markdown 和可选 D1 模式都返回 `no-store`。年份、
类型和页码都在 URL 中；类型数量以当前年份为准，年份数量以当前类型为准，切换任一
筛选会回到第一页并保留另一项选择。每页最多 18 则，日期相同按长文、微光、slug
稳定排序。页码越界时显示最后一页，并用有效页码生成 canonical；未知年份为真实空态。

归档直接读取内容仓库，不经过 `/api/articles` 的缓存。可选 D1 模式下，文章发布、
撤回后的下一次归档请求即可看到变化；默认文件模式仍需重新部署修改，运行时 SSR
不会读取尚未部署的本地文件。摘要只发送有界纯文本，不发送完整 Markdown 或 HTML。
读取失败时页面返回 503、显示保留筛选项的原生 GET 重试，不输出归档 CollectionPage
或虚构零条统计。年份/类型筛选页为 `noindex, follow`，未筛选分页保留自身 canonical。

运行 `npm run test:archive` 验证公共投影与真实 API；D1 模式构建后运行
`npm run smoke:archive`，可在一个临时本地 Worker+D1 上验证多页、不重复不漏项、
发布/撤回、失败和修复。该脚本只执行 `--local` SQL，不修改生产数据。

## 发布前后检查

1. 运行 `npm run test:content` 和 `npm run test:feed`，检查发布边界、D1 导出和永久身份。
2. 运行 `npm run release:check`，验证实际内容、类型、构建产物、SEO 与首屏 HTML。
3. 新正文或界面引入大量新汉字时，按 README 的字体流程重新生成字体子集。
4. 提交并推送，通过 Cloudflare 的 GitHub 集成构建；确认部署对应的提交与目标分支。
5. 在正式域名检查文章/微光原地址、RSS、sitemap 与 llms 输出。改标题后，原链接应继续
   返回完整正文，订阅 GUID 应保持不变。可使用现有 `PAGES_URL=… npm run smoke:worker`
   crawler 验收脚本，以及对应的浏览器测试。

发布规则的回归使用隔离的 Markdown 夹具进程、真实内容仓库和真实路由；SQL 导出回归只
在临时目录和内存 SQLite 中执行，不会写入线上 D1。
