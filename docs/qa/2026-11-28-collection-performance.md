# 文章集合与首页插画加载回归

日期：2026-11-28。对象为本机 Cloudflare Pages Worker，地址 `http://127.0.0.1:8794`。没有向远端发布，也没有执行远端 D1 迁移。

## 本轮实现

- `/api/articles` 使用 `PublicArticleListItem` 显式白名单，返回身份、日期、分类/标签、摘要、预览、字数及阅读分钟数。Markdown、HTML、推荐、相邻文章、修订和未来新增的详情字段均不随集合传输。
- 首页、归档、分类/标签书架、星图、关于页、成长年轮与罗盘随机入口均使用集合类型。正文、RSS、llms 与服务端搜索继续使用各自的内容边界。
- `summary` 保留仓库已经解析的文本，防止二次 Markdown 清洗改变代码字面量；`excerpt` 最多 180 字符加省略号。纯代码保留代码文本，图片保留 alt，无可读内容时使用标题。
- 文章变长只影响 `wordCount` / `readingMinutes`，不会让列表响应增长为整篇正文。计数延续去空白 Markdown UTF-16 长度，分钟数为 `Math.max(1, Math.round(wordCount / 400))`；首页和关于页的字数口径统一。
- Hero 中间插画照常预加载。侧图的 CSS URL 只在支持悬停与精细指针、系统未减少动效、站内未选择“柔和”时用作背景。JS 使用相同的指针能力条件，设备能力变化或减少动效时归中。桌面三图揭开、位移和主题洗色保留。
- 微光展开按钮使用其可见内容作为辅助名称；团子提示名称包含可见问候；修订链接名称包含可见 ISO 日期。Lighthouse 的 `label-content-name-mismatch` 项目现无问题节点。

## 确定性的体积变化

使用同一份本地示例内容，响应体按 UTF-8 未压缩字节计量：

| 对象 | 修改前 | 修改后 | 说明 |
| --- | ---: | ---: | --- |
| `/api/articles` | 4,627 B | 2,447 B | 减少约 47.1%，完整详情仍可获取 |
| 首页 `/_payload.json` | 10,835 B | 8,643 B | 减少约 20.2%；HTML 与提取 payload 分开计量 |
| 移动端 Hero 侧图 | 279,348 B | 0 B | `bg2.webp` 202,258 B + `bg3.webp` 77,090 B；不含 HTTP 头 |

侧图减量来自请求记录与浏览器断言；桌面完整动效仍会请求这两张图。集合没有做分页，本轮保证的是每篇文章预览有界，而不是文章数量无限增加时集合总量不变。

## Lighthouse 实验室基线

Node 24.15.0，Lighthouse 13.6.0，本机 Playwright Chromium 1208。两轮均采用 Lighthouse 默认模拟移动端、同一 URL、同一浏览器路径及相同的 performance/accessibility/best-practices/seo 类别。测试期间没有并行运行浏览器回归。

| 页面 / 指标 | 修改前 | 修改后 |
| --- | ---: | ---: |
| 首页 Performance | 73 | 100 |
| 首页 FCP / LCP | 1,208.839 / 1,208.839 ms | 1,114.952 / 1,114.952 ms |
| 首页 TBT | 1,315.5 ms | 83 ms |
| 首页 CLS | 0 | 0 |
| 文章页 Performance | 72 | 95 |
| 文章页 FCP / LCP | 1,233.91 / 1,233.91 ms | 1,100.41 / 1,100.41 ms |
| 文章页 TBT | 1,912.045 ms | 244.795 ms |
| 文章页 CLS | 0 | 0 |

两页的 Accessibility、Best Practices、SEO 前后均为 100。文章页为 `/article/nuxt4-seo-checklist`。

这些各是单轮本地报告，不能当作线上承诺、真实用户数据或单项改动的因果证明。修改前包含超过 1 秒的 unattributed 长任务；文章页也出现明显变化，尚未定位其来源，因此不能宣称 Hero 改动解决了全部主线程问题。可以确定的结论是集合正文不再传输，以及手机/减少动效模式不再请求侧图。部署后仍需复测与采集真实用户体验。

原始 JSON / HTML 报告保存在被忽略的 `test-results/lighthouse/`，名称为 `home-before`、`home-after`、`article-before`、`article-after`；首页修改后另存 trace 与 devtools log。不要在没有显式 `--output` 的情况下运行 Playwright 后再假定报告仍在，因为它会清理默认输出目录。

## 发布与交互验证

- `npm run release:check`：通过；包含静态校验、内容/评论/Markdown/搜索/文章测试、旧版与 Nuxt 类型检查、Cloudflare 构建、28 条 sitemap URL、10 个预渲染 HTML 页面。
- `npm run test:articles`：18/18，通过；其中新增集合契约 9 项，包含正文增长不扩大预览、代码/图片/空文回退及摘要字面量。
- `PAGES_URL=http://127.0.0.1:8794 npm run smoke:worker`：通过；28 条 sitemap 路由，并核对真实集合白名单、预览边界、指标与详情一致性。
- 正式 Playwright：12/12，通过，2 workers，40.4 秒，输出到 `test-results/browser-final` 以保留 Lighthouse 报告。
- 新增 4 项浏览器回归覆盖触屏不加载侧图、系统减少动效、持久化“柔和”设置在水合前生效，以及桌面左右揭图和实时动效设置切换。
- 既有菜单/搜索/焦点、滚动锁、320–1440px 溢出、修订永久链接、章节星图和禁用 JavaScript 的正文抓取均通过。
- 人工查看截图：390px 深色首页、1440px 浅色右侧揭图、390px 浅色文章卡片。确认插画没有露出空边，卡片摘要、日期、阅读时长与窄屏排版保持可读。

本轮没有改动依赖版本或添加 Lighthouse 项目依赖；审计使用本机 npx 缓存中的工具。生产 CDN/WAF、Cloudflare 远端绑定与实际设备表现仍待部署后的独立验证。
