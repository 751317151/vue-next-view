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
cover: /covers/nuxt-seo.svg  # 选填，首页文章配图，文件放在 public/covers 下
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
video: river-evening           # 选填，不含扩展名
videoDescription: 夕阳下，列车驶过河桥，芦苇随风摇动。
---
```

短记可选配插画或一段无声短片，也可以只写文字。使用插画时，在文件头加入
`illustration: window`，移除 `video` 和 `videoDescription`。可选值为 `window`（窗台）、
`fridge`（冰箱便签）、`library`（雨天书桌）与 `cat`（晒太阳的猫）。首页和胶片缩略图使用
同名 WebP。微光页的大图和详情使用内联 SVG，只有当前可见的插画会动。

以 `river-evening` 为例，将同名的 `.mp4` 短片和 `.webp`
封面放在 `public/glints-media/`，填写 `video` 与描述画面的 `videoDescription`。
文件名用小写英文、数字和单个连字符。播放器默认静音，按下播放键后才请求视频。换一格会暂停当前短片并保留进度，收起清单里的短记会卸载播放器。
播放器通过 `/clips/river-evening.mp4` 读取视频。静态文件服务支持分段传输时，应用直接转发分段响应。
如果它只返回完整文件，应用会从中截取播放所需的字节，因此这里适合体积小的短片。

正文必填；日期晚于今天的微光不会提前公开。每条微光都有独立永久链接
`/glints/<slug>`；旧的 `/glints#slug` 仍可直接定位并展开对应的一条。微光列表默认以「拾光年历」
按月浏览，也可切换回完整的纸带清单。
微光页的胶片展示最近五则记录。触屏点选缩略图，键盘用方向键换格，关闭 JavaScript 后仍能用原生单选切换。
下方保留年历与纸带清单两种浏览方式。早期设计与测试见
[拾光显影台记录](docs/qa/2026-12-05-glint-projector.md)。

微光的 `slug` 支持规范的 Unicode 字母与数字（包括中文），有大小写的字母使用小写，词间使用单个连字符；空值、非规范值和重复值都会阻止构建。
未写 `slug` 的旧内容继续按标题生成地址；先固定原有 slug 再改标题，永久链接和 RSS GUID
就会保持一致。仓库现有微光均已固定原地址，数字 ID 和旧锚点也保持兼容。

`/about` 的「创作年轮」同样不是手工维护的统计图：它直接从文章与微光的真实
日期计算每月更新量、分类数和字数，`ProfilePage` 结构化数据也带同一组数字。
新增内容、改日期或补一则微光后，年轮会跟着一起生长。
「生长刻度盘」可切换年份与十二个月份，混排最近三则真实文章／微光，并直达
完整月份记录。空月份保留留白，切换只使用已加载的公开快照；无 JavaScript
仍可阅读默认预览与完整年轮。有限的印墨反馈响应系统、站内减少动效与环境
暂停。设计与验证见 [生长刻度盘记录](docs/qa/2026-12-05-growth-season-dial.md)。

文章正文前的「随读书签」把章节目录、当前位置和前后章节收进同一张刻度纸签。
阅读时停靠在导航下方，离开正文就随书页退场；目录根据屏幕余量展开，短横屏
恢复为普通折叠目录。章节使用真实锚点，跳转后收起纸签并聚焦标题，返回键可
回到上一处章节。无 JavaScript 仍能展开完整目录，滚动定位不会改写地址或
打断评论草稿。印墨反馈支持系统／站内减少动效与环境暂停。设计与验证见
[随读书签记录](docs/qa/2026-12-05-reading-waypoint.md)。

正文前可展开「阅读调音台」：团子抱着小书，旁边的阅读纸样与真实正文共用三档
字号、三档行距。原生单选项支持方向键，调整不重建正文，也不打断评论草稿；
可以一键回到初始排版。仅复用本机两个旧偏好键，保存失败仍可在本次阅读使用，
一项写入成功不会掩盖另一项失败。工具初始化前禁用排版输入，原生折叠仍可
提前打开；无 JavaScript 明确说明限制并保留完整正文。有限翻书与印墨响应三种
动效偏好。设计与验证见 [阅读调音台记录](docs/qa/2026-12-06-reading-studio.md)。

文章末尾的「续页书摊」把推荐做成可以翻看简介的小纸书：标题始终可以直接访问，
简介用原生折叠单独展开，无 JavaScript 也能挑书。共同标签或分类说明推荐缘由，
无交集时只邀请换个话题；理由与服务端排序共用同一套匹配规则，空白标签不计分。
每次最多四本，不补虚构内容；书脊、抱书团子和有限翻页响应浅深主题与三类动效
偏好。设计与验证见 [续页书摊记录](docs/qa/2026-12-07-next-books.md)。

点文章旁的四角星，星星会沿弧线飞到桌面的玻璃瓶或手机页头的随身口袋。
用键盘收藏同样从按钮中心起飞。开启减少动效时直接更新收藏，列表保留文章自己的图案。

回访文章时，「停泊书签」用缎带小星、章节编号与进度墨线留住上次的位置。首页、
书桌、罗盘和文章共用 `3% ≤ 进度 < 99.5%` 的续读边界，未读完不会提前显示
100%；续读优先回到真实章节，旧章节失效则按进度恢复，显式操作会交接键盘焦点。
摘抄回原文也支持本篇重复定位，保留评论草稿；原句优先在保存的小节中完整查找，
一次性请求校验文章身份，不把旧提示带到下一篇。设计与验证见
[阅读回访记录](docs/qa/2026-12-06-reading-return.md)。

书桌新增「书桌传信」：猫耳信封、小星邮票和一次收信动画，让三个抽屉的保存状态
有了清楚的回信。同一浏览器的窗口会安全接收最新足迹、收藏和摘抄；本页有未保存
改动时保留两边，提供备份入口。接收完整快照而不自动合并，删除不会因迟到的事件
回来；同步只在当前焦点节点实际消失时交还稳定控件。设计与验证见
[书桌传信记录](docs/qa/2026-12-06-desk-signal.md)，数据边界见 [读者数据说明](docs/READER-DATA.md)。

`/message` 的「折纸写信台」把一句留言做成带纸飞机、胶带和邮戳的小信笺：三枚起笔签
只提供灵感，点击后才把开头写入空纸条；旁边可原生展开／收起实时预览。投递前明确
区分公开墙和本地墙，慢网响应保留继续写下的新稿与中文输入，失败可显式重试。
脚本到达前的原生输入也会接回信笺；有限动效跟随全站偏好。设计与验证见
[折纸写信台记录](docs/qa/2026-12-06-message-letter.md)。自己的留言提供 44×44px 的
「收好」邮戳，窄屏始终可见；收回后信笺收起并显示确认回执。

`/desk` 的空书桌不是一句占位提示，而是三步可操作的新手引导：翻开一篇、
收进一颗星、夹下一句话。三步与三个抽屉一一对应，有任一真实记录后自动隐藏。
摘抄抽屉里的「摘抄翻页台」把本地句子放进层叠横线纸卡，可循环翻页、原生跳页、
切换清单，并搜索句子／标题／小节或按出处筛选。翻页控件留在纸卡上方，长短句
切换时位置稳定；只给装饰纸层有限动效，遵循系统／站内减少动效与环境暂停。
筛选不改写存储，导出仍包含全部摘抄；复制在换页后取消旧回执，删除／清空有
明确焦点落点。设计和验证见 [摘抄翻页台记录](docs/qa/2026-12-05-excerpt-folio.md)。

`/friend` 的「常去的小街」把常用官方资源画成四间亮窗小屋：原生单选窗户只预览，
点击独立的「拜访」链接才打开新窗口。完整地址簿和选窗在无 JavaScript 时也能使用，
脚本加载前的选择会保留下来；页面明确区分官方资源与已交换的个人友链。
本站名片可展开查看、复制或原生下载 JSON，三种资料共用同一公开身份；下载后仍需
自行加入对方网站。有限的小花印墨响应系统／站内减少动效与环境暂停。设计与验证见
[常去的小街记录](docs/qa/2026-12-06-friend-neighborhood.md)，纯资料测试使用 `npm run test:friend`。
全站页脚的「散步车站」用团子小列车和三条纸质路线连接站内 13 个目的地；手机菜单、星海罗盘和页脚共用 [导航目录](src/config/navigation.ts)。原生路线图默认展开，可用键盘收合，无 JavaScript 时仍可访问；脚本加载前的折叠与站内跳转会保留开合状态。停靠标记区分当前页与所属栏目，路线标题同步显示展开或收好。有限的招手与展图动画遵循系统减少动效、站内减少动效和环境暂停。运行 `npm run test:navigation` 验证目录与位置规则，设计和浏览器用例见 [散步车站记录](docs/qa/2026-12-06-walking-station.md)。

顶栏在不超过 1024px 的视口切换为紧凑菜单，缩放时键盘焦点跟随可见入口；已打开的菜单与罗盘关闭后也会回到可用位置，详见 [响应式导航记录](docs/qa/2026-12-10-responsive-navigation.md)。

友链名片与书桌摘抄共用复制回执：确认写入后才显示成功，拒绝、不可用或超时会展开并选中可手动复制的内容，离开页面后忽略尚未完成的结果。

`/archive` 把文章和微光按年排在一起，灯塔邮票旁可以切换年份和类型。筛选条件写入 URL，
刷新、分享和前进后退都能保留选择，每页最多 18 则。无 JavaScript 也能用原生链接翻页。
`ItemList` 只描述当前页，序号和永久链接对应完整列表。筛选页使用 `noindex, follow`。

首页首屏沿用原来的三张插画，按左、中、右依次是 `/bg2.webp`、`/bg1.webp`、`/bg3.webp`。明暗主题共用同一组图。
鼠标从进入位置向左右移动时，插画跟随位移交叠，移出后回到中图。手机左右滑动换图，轻点和上下滚动不换图。
触屏优先加载中图，滑动时再加载对应的侧图。网络恢复后自动重试加载失败的插画。
中图点按会画出纸飞机星座，两侧对应落叶和雪花。深色主题下偶尔有流星划过。
纸飞机支持点按和键盘放飞。画布与页尾列车仅在可见时运行，遵循暂停与减少动效设置。
首屏一言和出处随页面直接显示。点击「换一句一言」才向 `v1.hitokoto.cn` 请求新句，超时或断网时换用本地句子。
往下滚动，纸飞机会飞过最新文章，抵达「黄昏邮局」。点「收一封信」，排队的猫咪会从窗口
取来最近三篇短记中的一篇。点信纸可打开原文，返回时会保留这封信和文章筛选。
也可以直接点「看短记」跳到列表。点标题可展开，点日期或插图可进入详情。
没有短记时邮局会自动隐藏。关闭 JavaScript 后仍可通过列表阅读。
文章列表最多展示六篇，按这六篇里的分类筛选。Markdown 的可选 `cover` 字段会写入
D1 的 `cover_url`。首页和文章详情共用同一张封面，图片加载失败时仍可阅读文字。
开发模式下文章详情、微光详情、分类、标签和文章接口跳过路由缓存，避免修改内容后出现旧 HTML 与新数据不一致。

下方的「海风电台」支持四个阅读方向。可以拖动或轻点旋钮调频，滑杆、波形和单选项保持同步。禁用 JavaScript
时仍可通过原生 GET 表单进入相应目录。切换动效会响应减少动效、环境暂停和页面可见性。
进入星图后，观测镜会跟随悬停或键盘焦点移动准星、点亮相邻星线，点选才锁定
明信片和分享坐标。逐颗浏览保留原生链接，支持无 JavaScript、修饰键新标签和
端点焦点交接；桌面星图拓宽至 1080px，手机改为上下排列。验证与截图见
[故事观测镜记录](docs/qa/2026-12-05-atlas-observation.md)。
首图里的便笺直接连接最新公开文章，显示标题和预计阅读时间。无 JavaScript 也能打开文章。
参考来源、取舍与验证见 [个人站点借鉴记录](docs/qa/2026-12-04-personal-site-inspiration.md)。

桌面导航和手机菜单顶部都可直接暂停环境动效，与「主题与设置」共享偏好并记住选择。
暂停会让星尘、阅读装饰、团子待机与错误页小星星停下来，收藏和鼓励仍保留一次操作反馈；
系统或站内的减少动效设置继续生效。键盘、状态同步与回归范围见
[环境动效验证记录](docs/qa/2026-12-04-ambient-controls.md)。

文章结尾的「这张小笺」支持系统分享、复制永久链接，以及先预览、再下载 1200×630 的
手账风 PNG 分享卡（标题、摘要、分类、日期和署名都在客户端生成，不上传图片）。
取消系统分享会保留小笺；复制被拒绝、不可用或等待超时，会选中可手动带走的内容。
纸卡使用本站文楷字体，连续中文、长英文和 emoji 按实际宽度排版，高像素比设备也输出
同样的图片尺寸。无 JavaScript 时仍可读到完整正文与永久链接。
文章代码块的复制按钮同样只在确认成功后给出回执，失败会选中代码供手动复制。

分类与标签入口现在是「灵感索引馆」：文件夹与纸标签按真实内容生成，提供名称／简介
查找、数量／名称排序、结果计数和清空焦点恢复。纸层轻抬、章印转动与箭头反馈
响应鼠标、键盘和动效偏好，卡片的点击区域保持稳定。查找是页内增强，完整清单
仍由服务端输出；无 JavaScript 可直接打开主题。截图与验证见
[灵感索引馆记录](docs/qa/2026-12-05-topic-index.md)。

分类与标签详情页共用同一个「主题书架」：文章以带封面和编号的书签排列，
右侧提供该主题真实出现的标签、相邻分类/标签与时光档案入口；两页数据仍由
各自的 canonical API 与 301 路由提供。

`/search` 是「寻星事务所」：长文与微光以邮票纸笺呈现，支持按内容类型筛选、
按相关度或日期排序，标题和命中摘要里的关键词会用荧光笔标出来。筛选与排序
保存在 URL 中，刷新、分享、浏览器前进后退以及关闭 JavaScript 后都能使用。
多个关键词采用 AND 匹配，可以分别命中标题、标签、分类、摘要与正文；搜索
接口只返回至多 150 字的命中上下文，不把完整长文传给搜索页或星海罗盘。
多词没有结果时，会把关键词折成「拆开找」小签，让读者直接单搜其中一词；
类型筛选为空时仍优先提供查看全部线索的入口。体验与回归见
[拆开找线索记录](docs/qa/2026-12-11-search-clue-unfolding.md)。
搜索页保持 `noindex, follow` 与 `/search` canonical，内容链接指向各自的永久地址。
运行 `npm run test:search` 可验证排序、跨字段匹配、Unicode 摘要和安全高亮。
搜索框下方的「最近线索」把主动提交过的词做成回访小票，只在当前浏览器保留最近 5 条，
支持去重、重搜与清空；输入草稿、分享链接和刷新不会新增记录。存储受限时保留本页
临时线索并显示说明。输入框内 Esc 清空草稿，全站 Ctrl/⌘K 与 / 继续打开星海罗盘。
印记反馈遵循减少动效与环境暂停，设计与验证见
[寻星回访记录](docs/qa/2026-12-06-search-revisit.md)。

订阅页的「星光投递所」增加了便笺／信封领取台：复制 RSS 地址，或下载可导入阅读器的
OPML 文件。两种方式共用一条完整订阅源；文件预览、原生选项与下载在关闭 JavaScript
时仍可用，切换方式或收起预览会取消旧复制任务。纸页反馈遵循减少动效与环境暂停。
领取台下方的「邮袋预览」只投影最新文章和微光的标题、摘要与永久链接，使用窄白名单
接口，不把正文或 HTML 送到预览；内容源构建保持静态，D1 模式让 /subscribe 按请求
渲染，避免最新来信冻结在部署时。设计与验证见
[星光领取台记录](docs/qa/2026-12-05-subscription-delivery.md) 与
[邮袋预览记录](docs/qa/2026-12-11-subscription-preview.md)。

## Nuxt public content boundary

- `content/articles/`：真实的 Markdown 内容源。
- `content/glints/`：微光短记录，和文章共用内容校验与构建失败策略。
- `server/repositories/`：生产数据访问边界，读取 content layer，仅在内容目录为空时回退到种子数据。
- `server/api/`：文章、微光、分类、标签、搜索和健康检查接口。
- `server/routes/`：robots、Sitemap、RSS、OPML 订阅文件、llms.txt。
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
`Math.max(1, Math.round(wordCount / 400))`。关于页使用同一套字数统计口径。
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

The client startup check runs against an already built Pages Worker, separately
from the development server. After building, start the Worker and wait for it
to be ready; run the check in a second terminal:

~~~bash
npx wrangler pages dev dist --ip 127.0.0.1 --port 8890 --inspector-port 0
# In a second terminal:
npm run test:startup
~~~

Set PLAYWRIGHT_BASE_URL to use another preview origin. This check requires a
production entry, one shared five-second reader-readiness window after DCL,
at most 10 initial Nuxt scripts and 380,000 decoded script bytes. It waits for
every observed script body, performs no automatic retries and starts no dev
server. The measured scope, trade-offs and remaining local Worker failures are
recorded in [the startup evidence log](docs/qa/2026-12-07-client-startup.md).
Run it separately from other browser checks.

SSR keeps its inline CSS and supplements missing style preloads only for the
module scripts already selected for the current document. The style map follows
static imports; unrelated routes and first-open tools remain outside it.
`npm run test:style-preloads` checks mapping, URL handling and deduplication,
and is included in `check:static`. `typecheck:nuxt` also checks the Node
configuration project alongside app and server types. Production style checks
live in `tests/production/style-delivery.spec.ts` and share the startup config.
Local timing samples did not demonstrate an overall speed improvement; the
adverse results, selected regression scope and screenshots are preserved in
[the style delivery evidence log](docs/qa/2026-12-07-style-delivery.md).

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

