# BlackStar Blog · 生活倒影

一个温暖、有趣的个人博客。公开站点由 Nuxt 4 提供 SSR、SWR 和 Nitro Server Routes，
为读者、搜索引擎和生成式引擎交付同一份可抓取的 HTML。

## 常用命令

```bash
npm install

npm run dev        # Nuxt 开发服务器（公开站点）
npm run build      # Cloudflare Pages 自动分流构建，产物在 dist/
npm run build:cf   # 明确构建 Nuxt 主站
npm run build:vite # 明确构建旧版 Vite SPA
npm run preview    # 预览 Nuxt 产物
```

历史 Vite 单页应用仍保留在 `src/`，只用于兼容和对照：

```bash
npm run dev:vite
npm run build:vite
npm run preview:vite
```

### 两个 Pages 项目的构建分流

仓库同时连接两个 Cloudflare Pages 项目。主站使用明确的 Nuxt 构建命令；
`npm run build` 仍保留兼容分流，会根据 Pages 自动注入的 `CF_PAGES_URL`
选择 Nuxt 主站或历史 SPA，分别对应下列构建入口：

| Pages 项目 | 构建命令 | 产物 |
| --- | --- | --- |
| `vue-next-view` | `npm run build:cf` | Nuxt 4 + Nitro，输出到 `dist/` |
| `vue-next-view-spa` | `npm run build:vite` | 旧版 Vite SPA，输出到 `dist/` |

本地直接运行 `npm run build` 时默认构建 Nuxt。若要在控制台显式指定，可设置
`PAGES_TARGET=nuxt` 或 `PAGES_TARGET=spa`；它优先于自动判断。用
`node scripts/pages-build.mjs --dry-run` 可以只查看将执行的目标，不启动构建。

## 内容源

文章直接写在 `content/articles/*.md`，`nuxt.config.ts` 通过 Nitro serverAssets
把它们打包进构建，因此开发和生产读取的是同一份 Markdown，不再依赖 Mock 数据。
frontmatter 约定：

```yaml
---
title: 文章标题               # 必填
date: 2024-05-20             # 必填，YYYY-MM-DD
updatedAt: 2024-06-11        # 选填，不能早于 date
category: 前端架构
tags: [Nuxt, SEO]
slug: nuxt4-seo-checklist    # 选填；缺省用文件名
id: 1                        # 选填；保留旧数字链接时使用
draft: true                  # 选填；草稿不会进入列表、RSS、sitemap 或 llms.txt
summary: 一句话摘要
---
```

缺少标题或日期、日期格式错误、slug / id 重复都会让构建直接失败，而不是让一篇
坏文章悄悄以“今天”的日期上线。

没有公开文章时保持空集合；目录为空、全部是草稿或未来日期，都不会自动公开演示文章。
`draft` 只接受 `true` / `false`（不区分大小写），拼错或留空会阻止构建和 D1 SQL 导出。
默认 Markdown 模式的日期筛选发生在构建加载内容时，未来日期不会提前公开；到期后仍需
重新构建部署。完整的发布、撤回和永久链接约定见 [内容发布指南](docs/CONTENT-PUBLISHING.md)。

比文章更轻的日常记录写在 `content/glints/*.md`，同样由 Nitro serverAssets
打包，会出现在首页、`/glints`、RSS、sitemap 和 llms.txt 里：

```yaml
---
title: 傍晚沿着河边慢慢走       # 必填，可在发布后修改
slug: 傍晚沿着河边慢慢走        # 建议显式固定；发布后保持不变
summary: 一句话摘要             # 选填，列表和订阅源优先使用
date: 2026-11-18               # 必填，YYYY-MM-DD
emoji: 🌇                       # 选填，默认 ✦
---
```

正文必填；日期晚于今天的微光不会提前公开。每条微光都有独立永久链接
`/glints/<slug>`；旧的 `/glints#slug` 仍可直接定位并展开对应的一条。微光列表默认以「拾光年历」
按月浏览，也可切换回完整的纸带清单。

微光的 `slug` 支持规范的 Unicode 字母与数字（包括中文），有大小写的字母使用小写，词间使用单个连字符；空值、非规范值和重复值都会阻止构建。
未写 `slug` 的旧内容继续按标题生成地址；先固定原有 slug 再改标题，永久链接和 RSS GUID
就会保持一致。仓库现有微光均已固定原地址，数字 ID 和旧锚点也保持兼容。

`/about` 的「创作年轮」同样不是手工维护的统计图：它直接从文章与微光的真实
日期计算每月更新量、分类数和字数，`ProfilePage` 结构化数据也带同一组数字。
新增内容、改日期或补一则微光后，年轮会跟着一起生长。

`/desk` 的空书桌不是一句占位提示，而是三步可操作的新手引导：翻开一篇、
收进一颗星、夹下一句话。三步与三个抽屉一一对应，有任一真实记录后自动隐藏。

`/friend` 是一本带书脊和姓名封印的「友人帐」：每条友链占一页，悬停时页码会
翻到那一页；右侧的友链名片可一键复制，方便对方直接把本站加进自己的友人帐。

页脚的「散步车站」用团子小列车和三条纸上路线连接站内 13 个目的地，与手机
菜单、星海罗盘共用 `src/config/navigation.ts`。地图用原生 `details` 折叠，关闭
JavaScript 后仍可展开、访问链接；水合前的折叠与站内跳转都会保留当前开合。
当前位置区分页面和所属栏目，路线图标题会同步显示已展开或已收好；有限的招手、
展图动画遵循三种动效偏好。运行
`npm run test:navigation` 验证目录与位置规则，浏览器用例见
`tests/browser/walking-station.spec.ts`。

`/archive` 是一本长文与微光交错的「时间胶囊册」：年份邮戳与类型筛选写入 URL，
刷新、分享和前进后退都能保留选择，每页最多 18 则。原生链接支持无 JavaScript
翻阅；展开纸页、盖邮戳动效遵循系统与站内偏好。`ItemList` 只描述当前页，以全局
序号指向永久链接；筛选页 `noindex, follow`，读取失败与真实空态分别处理。

首页三图手势从指针“进入点”起算：从屏幕外直接落在左侧或右侧时先保持中间图，
只有进入后真实横向移动才逐步揭开侧图；中间图同步轻移，移出后回到中景。

文章结尾的「这张小笺」支持系统分享、复制永久链接，以及先预览、再下载 1200×630 的
手账风 PNG 分享卡（标题、摘要、分类、日期和署名都在客户端生成，不上传图片）。
取消系统分享会保留小笺；复制被拒绝、不可用或等待超时，会选中可手动带走的内容。
纸卡使用本站文楷字体，连续中文、长英文和 emoji 按实际宽度排版，高像素比设备也输出
同样的图片尺寸。无 JavaScript 时仍可读到完整正文与永久链接。
文章代码块的复制按钮同样只在确认成功后给出回执，失败会选中代码供手动复制。

分类与标签详情页共用同一个「主题书架」：文章以带封面和编号的书签排列，
右侧提供该主题真实出现的标签、相邻分类/标签与时光档案入口；两页数据仍由
各自的 canonical API 与 301 路由提供。

`/search` 是「寻星事务所」：长文与微光以邮票纸笺呈现，支持按内容类型筛选、
按相关度或日期排序，标题和命中摘要里的关键词会用荧光笔标出来。筛选与排序
保存在 URL 中，刷新、分享、浏览器前进后退以及关闭 JavaScript 后都能使用。
多个关键词采用 AND 匹配，可以分别命中标题、标签、分类、摘要与正文；搜索
接口只返回至多 150 字的命中上下文，不把完整长文传给搜索页或星海罗盘。
搜索页保持 `noindex, follow` 与 `/search` canonical，内容链接指向各自的永久地址。
运行 `npm run test:search` 可验证排序、跨字段匹配、Unicode 摘要和安全高亮。

## Nuxt public content boundary

- `content/articles/`：真实的 Markdown 内容源。
- `content/glints/`：微光短记录，和文章共用内容校验与构建失败策略。
- `server/repositories/`：生产数据访问边界，读取 content layer，仅在内容目录为空时回退到种子数据。
- `server/api/`：文章、微光、分类、标签、搜索和健康检查接口。
- `server/routes/`：robots、Sitemap、RSS、llms.txt。
- `src/seo/metadata.ts`：框架无关的文章 SEO 和 JSON-LD 契约。
- `nuxt/pages/`：SSR 页面和内部链接结构。
- `src/types/search.ts`、`src/utils/search.ts`：服务端与界面共用的搜索契约和关键词处理。

`/api/articles` 返回 `PublicArticleListItem[]`：文章身份、日期、分类与标签，
以及有界 `summary` / `excerpt`、`wordCount`、`readingMinutes`。它使用显式字段
白名单，不返回 Markdown 正文、HTML、推荐、相邻文章或修订历史；完整内容由
`/api/articles/:slug` 获取。首页、分类/标签书架和星图使用这个集合契约；关于页
使用 `/api/growth` 元数据快照，归档使用 `/api/archive` 的有界分页投影，均不发送
完整正文。归档回归运行 `npm run test:archive`；D1 模式构建后可运行
`npm run smoke:archive` 验证隔离本地数据库上的 API、SSR 和即时发布/撤回。

归档的时间线与纸页索引共用同一组 SSR 链接，通过原生单选切换布局，关闭
JavaScript 后仍可使用。布局偏好只保存在本机，提前选择优先于旧偏好；
纸页入场支持减弱动画与环境暂停。设计和验证见
[归档原生纸页布局记录](docs/qa/2026-12-08-archive-native-layout.md)。

字数延续原有阅读估算：去掉空白后的 Markdown UTF-16 长度，阅读分钟数为
`Math.max(1, Math.round(wordCount / 400))`。首页与关于页使用相同口径。
运行 `npm run test:articles` 验证投影、预览边界、指标与修订/推荐契约；
`npm run smoke:worker` 会用真实 Worker 对照集合与详情。

Nuxt 运行时和类型生成会从 Nuxt 自己的依赖目录解析 `vue-router`，避免
历史 Vite 应用的 Vue Router 4 被用于 Nuxt 服务端。项目不使用 `<route>` 单文件
路由块，因此不需要对应的 Volar 路由块插件。两个构建入口各自使用对应版本。

## Before switching production to Nuxt

```bash
npm run release:check
```

The public origin comes from the committed `.env`, so no shell variable is
needed. `release:check` validates the scaffold, the environment files and the
types, builds with the Cloudflare preset, then checks the crawler files that
build produced. A Nuxt production build refuses to run without a public origin,
so canonical URLs and `og:url` can never quietly point at `localhost`.

Then inspect the public pages by hand: initial HTML, canonical, JSON-LD,
sitemap, RSS, robots, a JavaScript-disabled visit, and Lighthouse scores.
Local Worker performance and responsive-interaction results are recorded in
`docs/qa/2026-11-28-collection-performance.md`. Repeat the measurements against
the actual deployment before treating them as production performance.

After the build, run the isolated comment storage check too:

~~~bash
npm run smoke:comments
~~~

This starts its own loopback Pages Worker and temporary local D1 database,
checks 125 comment fixtures across cursor pages, and exercises real comment,
reply and message publishing/retraction. It also checks article-scoped deletion
and malformed JSON. It stops its own Worker and removes its temporary database
after success; failed runs keep diagnostics. It never connects to a remote D1
database. Run browser tests and crawler smoke checks separately to avoid
competing for local Worker resources.

## Cloudflare Pages deployment

### 日常发布：GitHub → Cloudflare Pages

主站 `vue-next-view` 已连接 GitHub 仓库 `751317151/vue-next-view`，
生产分支为 `master`，推送后由 Pages 自动构建和部署。常规发布顺序：

1. 运行 `npm run release:check`；涉及交互或存储时，另外运行对应浏览器测试及
   `npm run smoke:comments`，它们使用本地隔离数据库。
2. 检查并提交完整源码、锁文件和必要资产，推送到 `origin/master`。
3. 等待该提交 SHA 对应的 `Cloudflare Pages: vue-next-view` 检查成功，
   并确认 Pages 的新部署来自 Git 推送。
4. 对正式域名执行 `PAGES_URL=https://blog.blackstar.cc.cd npm run smoke:worker`
   （PowerShell 使用 `$env:PAGES_URL='https://blog.blackstar.cc.cd'` 后再运行命令），
   并检查留言及文章评论 API 返回 `shared: true`。线上验收仅查询，不发送测试留言。

`wrangler pages deploy` 只用于临时排障或紧急恢复；它不会替代 Git 提交与推送。
发布结果以新提交的自动构建、部署状态和正式域名验收共同确认。

The repository pins the runtime with `.node-version` (22.23.4), `engines.node`
(`^22.22.3 || ^24.15.0 || >=26.0.0`, matching the locked Nuxt requirement) and
`wrangler.toml` (`NODE_VERSION = "24.15.0"`). Set
`NODE_VERSION` in the Pages project environment variables to match
`wrangler.toml` so the build image cannot fall back to an unsupported Node.

### Option A: SSR pages (recommended)

Runs the Nuxt server on Cloudflare's edge runtime, so `?q=` search, SWR article pages and the API routes work for real:

- Build command: `npm run build:cf`
- Output directory: `dist`
- Required variable: `NUXT_PUBLIC_SITE_URL=https://your-domain.example`

The Nitro `cloudflare_pages` preset emits `dist/_worker.js` plus `dist/_routes.json`; prerendered pages (home and crawler files in default Markdown mode) are served statically and everything else is handled by the worker. Archive filters and pagination always use runtime SSR with `no-store`, in both Markdown and D1 modes. `wrangler.toml` at the repo root pins `nodejs_compat`.

The origin is read from the committed `.env`. Nuxt loads that file while
building — on your machine and on Pages alike — so no dashboard variable is
needed, and anything set in the Cloudflare dashboard or the shell still wins.

`wrangler.toml [vars]` is kept in sync, but note it is a **runtime** binding for
Functions and does not satisfy the build-time check on its own.

### Production article content (optional D1 database)

The default source is `content/articles/*.md`, bundled with the Worker. To serve
articles from D1, create a separate `blackstar-content` database and enable the
`BLOG_CONTENT_DB` binding shown in `wrangler.toml`. Set
`NUXT_CONTENT_SOURCE=d1` in the Cloudflare Pages **build environment** as well;
that keeps the homepage, article collections and crawler feeds on request-time
rendering so their content does not get frozen into a build artifact.

Initialize the database and import the repository's current Markdown records:

```bash
npx wrangler d1 create blackstar-content
npx wrangler d1 execute blackstar-content --remote --file server/database/content-schema.sql
npm run content:export-sql -- content-export.sql
npx wrangler d1 execute blackstar-content --remote --file content-export.sql
```

Use `--local` instead of `--remote` while developing. The exporter validates
frontmatter and creates repeatable upserts; it leaves unrelated database rows
alone. Keep a published article's numeric ID and slug stable after import so old
links continue to resolve. When the binding is absent, the application reads its
bundled Markdown; when the binding exists but its query fails, the request reports
the data error instead of silently showing stale seed content. Glints remain
Markdown-backed in this migration slice.

### Shared message board (optional D1 database)

This checkout binds `MESSAGE_DB` to the initialized `blackstar-messages` database
in `wrangler.toml`. Both the message board and article comments use this binding.
Redeploy after changing it, then verify the APIs return `shared: true`. If deploying
under another Cloudflare account, configure a database owned by that account:

1. Log in to Cloudflare and create the database:

   ```bash
   npx wrangler login
   npx wrangler d1 create blackstar-messages
   ```

   If the database already exists, run `npx wrangler d1 list` to find its UUID
   instead of creating another one.

2. Update the active `[[d1_databases]]` block in `wrangler.toml`. Keep
   `binding = "MESSAGE_DB"`, set `database_name` to the database's actual name,
   and replace `<D1_DATABASE_UUID>` with the real database UUID. An active binding
   with an empty or placeholder `database_id` causes Function publishing to fail
   with `Invalid database UUID`, even if the build and asset upload succeed.
   The Wrangler file is the source of truth for Pages bindings; configure the
   database there when deploying this repository.

3. Initialize the remote database tables (use the actual name if it differs):

   ```bash
   npx wrangler d1 execute blackstar-messages --remote --file server/database/schema.sql
   ```

   For local development, use `--local` instead of `--remote`.

4. Redeploy the Pages project, then request `/api/messages`. A working database
   returns `shared: true`; `shared: false` means the message board is using its
   local fallback because the binding is missing or the database query failed.

The same optional `MESSAGE_DB` binding also powers article comments. The schema
command above creates both `messages` and `article_comments`; no second
database is needed. Comments are anonymous by default, support one level of
replies, and return a one-time delete token to the browser. Only a SHA-256 hash
of that token is stored in D1, so losing the browser's local storage also means
losing the ability to retract that comment. The article comment API returns
`shared: false` when the binding is absent and keeps the article page readable
while the shared service is being prepared. If a root comment is retracted, its
replies remain visible and are promoted into the article's top-level comment list.

Comment reads open the newest 20 records and include any required visible root
comments. The response contains a nullable `nextCursor`; send it as the `before`
query parameter to fetch older records. `limit` is capped at 50, with at most 50
extra root records for context. Context records can repeat across pages and
must be merged by ID; they do not advance the cursor. The UI preserves drafts
and existing papers when a page fails. Deletion requires the article slug,
comment ID and browser-held token to agree.

Existing shared-message databases should reapply the idempotent
`server/database/schema.sql` before rollout: it now includes the compound
`idx_article_comments_page` index for timestamp/ID cursor reads. Reapplying the
schema creates the missing index without replacing existing messages or
comments. The local smoke command above initializes only its own temporary DB.

### 社区小管家：审核与恢复

站主可用 npm run community -- --help 查看运营命令：默认本地、按记录精确隐藏与恢复，
支持有界分页和完整私有 SQL 备份。它沿用 Wrangler 授权，不增加公开管理接口。
完整流程、回复恢复语义和空库恢复演练见 docs/COMMUNITY-OPERATIONS.md。
运行 npm run test:community 和 npm run smoke:community 可验证 SQL 与真实本地 D1 流程。

### Environment file convention

`.env`, `.env.development` and `.env.production` are committed, so treat their
contents as public. Only `.env` is loaded by `nuxt build`; `.env.production` is
read by Vite, not Nuxt, so a value placed there alone will fail on CI while
looking correct in the repository.

Put real credentials in a `*.local` file (gitignored) or in the Cloudflare
dashboard. `npm run validate:env` runs inside the release gate and fails if a
credential-shaped value appears in a committed file.

### Option B: static pages

Legacy Vite app without SSR:

- Build command: `npm run build:with-seo`
- Output directory: `dist`

This generates the crawler files from `SITE_URL`, copies them into `dist`, and
validates the copy.

### Article revision notes

Articles may publish a short, author-approved history in frontmatter:

```yaml
updatedAt: 2026-11-27
revisions: '[{"date":"2026-11-27","note":"补充 D1 迁移说明"},{"date":"2026-10-02","note":"更新截图"}]'
```

The newest revision becomes `dateModified` in JSON-LD and the sitemap `lastmod`;
the article page renders the same date and notes, with a stable
`#revision-YYYY-MM-DD` anchor on each note. Each date links to its own note;
older permalinks stay valid when new revisions are added. JSON-LD uses the
same URL and identity for each revision. Run `npm run fonts:build` after adding substantial
UI copy. Existing D1 databases stay readable while the additive
`revisions_json` migration in `server/database/content-schema.sql` is applied.
The SQL exporter writes the same field, so a fresh import and an existing
database converge on one content contract.

### Error recovery

Nuxt's error document is a standalone “迷路星星收容所”. Native home, archive,
glint links and a labelled GET search form remain usable without JavaScript.
Status-specific titles and fixed copy distinguish missing/retired content,
access restrictions, rate limiting and upstream failures; error documents use
noindex. A retry explicitly reloads the original URL, and only a validated
same-origin router back path becomes a previous-page link.

Article, glint and taxonomy details preserve API HTTP errors instead of
turning outages into 404s. Missing required taxonomy article lists fail visibly.
Run npm run test:recovery for the pure status/path contracts and the
tests/browser/error-recovery.spec.ts suite against the built Pages Worker for
SSR, JavaScript-disabled exits, client recovery, keyboard and motion coverage.
Verification scope is recorded in docs/qa/2026-11-30-error-recovery.md.

### One build owns dist

Both paths publish to `dist/`, and each clears the other's output. Never deploy
a directory left behind by two consecutive builds of different targets.

