# 续页书摊：下一篇，也值得慢慢挑

日期：2026-12-07。范围：文章末尾已有推荐区域、共用推荐缘由与排序规则、相关测试。保留工作区先前改动；本轮不提交、推送或部署。

## 设计与行为

- 用「续页书摊」替换普通推荐卡，保留 recommendations-title 与原区域位置。纸书、小书脊、抱书团子沿用站内纸张和浅深主题变量，桌面两列、窄屏单列。
- 标题始终是真实 NuxtLink，原生 details／summary 仅展开简介，两者不嵌套。开合不绑定 Vue 状态，不写入本机存储，不新增请求。摘要仅使用文本插值，缺失时明确说明，不虚构简介。
- 第一眼展示真实共同标签、同分类或中性邀请。标签 trim 后以 zh-CN 小写比较、去重、忽略空白，展示保留当前文章首个可读拼写和顺序。分类保留既有 truthy 精确相等语义；服务与前端复用 relatedReadingAffinity。
- 服务评分仍为共同标签数乘四、同分类加二，发布时间和 slug 处理同分；修复空标签错误计分，不改变候选筛选、API 结构或前后文章导航。最多展示四本真实推荐，空数组不显示摊位，不填占位书。
- 简介展开时只有有限翻页与淡入，标题链接的封面微倾斜仅作局部反馈。系统减少动态效果、站内柔和与环境暂停都禁用本组件动画和过渡。
- 文章原有标签补充 flex 子项宽度边界和任意位置换行，避免连续英文标签撑宽整页；不裁掉标签、不隐藏溢出内容，也不改变标签链接。

## 测试与交付复核

- 红绿记录：旧生产产物没有「续页书摊」，新增浏览器测试先按预期失败；共享匹配／排序测试也先失败再通过。日志分别为 logs/2026-12-07-next-books-browser-red.log、logs/2026-12-07-related-reading-red.log 与 logs/2026-12-07-related-reading-green.log。
- 长内容红绿记录：有效生产复现中，两种主题的 320px 视口都被连续英文标签撑到 1006px，新增整页宽度断言先失败。独立几何检查定位到旧 .reading__tags li，注入同一组宽度／换行样式后整页回到 320px，再将修复写回源码。最终两种主题均通过，不使用强制点击或增加超时掩盖问题。见 logs/2026-12-07-next-books-longtext-production-red.log、logs/2026-12-07-next-books-geometry.json 与最终浏览器日志。
- 新功能生产浏览器：13/13 通过，单 worker、无重试，耗时 1.1 分钟。覆盖真实链接／简介、中性推荐缘由、标签及分类缘由、缺失摘要、文本注入边界、空推荐、最多四本且保留顺序、键盘开合及独立导航、修饰键新页、正文节点／评论草稿保持、320px 长内容、三种动效偏好、脚本加载前展开与禁用 JavaScript 导航。见 logs/2026-12-07-next-books-browser-final.log。
- 既有阅读回归首轮：88 项中 85 项通过，3 项在整页客户端启动的 5 秒就绪等待中超时，未进入实际交互断言；不是首轮全通过。范围涵盖阅读调音台、随读书签、阅读回访、代码操作、分享、动效设置与无 JavaScript 抓取。见 logs/2026-12-07-next-books-regressions-final.log。
- 超时诊断：保存首轮失败 trace 于 logs/2026-12-07-next-books-regression-initial-results。三个快照中全局工具、排版和书签同时未挂载就绪；前两项的布局 CSS 直到断言到期附近才请求，第三项客户端依赖仍在加载。没有相关 HTTP 错误、页面异常或水合不匹配。同步 readiness 逻辑未发现缺陷，但仅凭失败 trace 不能证明其最终一定就绪。原代码、原超时、无自动重试定向复验相关 6 项全部通过（15.8 秒），见 logs/2026-12-07-next-books-regression-diagnostic.log。
- 两组受影响功能的完整复验：27 项中 18 项通过、9 项失败，耗时 3.6 分钟；9 项仍均在 data-ready／is-ready 的 5 秒就绪断言处超时，尚未进入目标交互断言。见 logs/2026-12-07-next-books-regression-affected-final.log 与 logs/2026-12-07-next-books-regression-affected-results。至此不能宣称阅读回归全绿，也不能用一次定向通过证明启动稳定。保留原超时与测试断言，未为追求绿灯改动既有组件或测试；客户端启动资源链与水合时序作为下一轮优先调查项，不能在没有进一步剖析时归因于本机负载或某个新组件。
- npm run test:articles：51 个 Node 测试与 5 个文章 SEO 测试通过。共享匹配与排序的 36 个定向测试通过，两份实现文件的行、分支、函数覆盖率均为 100%；该数字仅限 related-reading.ts 与 related-articles.ts，不代表全项目覆盖率。见 logs/2026-12-07-next-books-articles-final.log、logs/2026-12-07-related-reading-coverage.log。
- npm run check:static：完整脚本退出 0，包含脚手架／Pages 产物／环境验证、现有静态测试，以及旧版 Vue、Nuxt app 和 server 类型检查。见 logs/2026-12-07-next-books-static-final.log。
- npm run build:cf：最终构建退出 0，耗时 1 分 40 秒，产出 Cloudflare Pages Worker。开发服务与构建未同时运行。见 logs/2026-12-07-next-books-build-final.log。
- npm run validate:seo、npm run validate:rendered 通过：30 个 sitemap URL，8 个静态 HTML 页面与运行时集合边界。npm run smoke:worker 在本地生产 Worker 通过：30 条 sitemap 路由、robots／私有页排除、JSON-LD、服务端搜索、文章数据合约、OPML，以及 5 个归档／9 个探索变体。见 logs/2026-12-07-next-books-{seo,rendered,worker-smoke}-final.log。
- 字体子集重新生成后未增加体积：home 133284 字节，site 213164 字节。见 logs/2026-12-07-next-books-fonts.log。
- 独立只读代码审查未发现本轮新组件及匹配规则的明确 P1/P2 问题。git diff --check 通过；verify-change 分析器退出 0，但它包含工作区历史改动并错误报告增删行为零，仅作辅助，不能作为本轮精确变更量或完整质量结论。

## 视觉复核

已实际打开检查最终生产截图：桌面 1280px、手机 320px，各有浅色和深色。纸书标题、摘要、日期、展开控件与团子均清晰，无文字裁切、遮挡或横向滚动。手机保留单列；展开仅改变当前书本高度，标题与简介控件独立。

- [桌面浅色](2026-12-07-next-books/desktop-light.png)、[桌面深色](2026-12-07-next-books/desktop-dark.png)。
- [手机浅色](2026-12-07-next-books/mobile-light.png)、[手机深色](2026-12-07-next-books/mobile-dark.png)。
- [默认收起状态](2026-12-07-next-books/desktop-light-folded.png)。
- [截图几何检查](2026-12-07-next-books/capture-checks.json)：四组整页宽度均等于对应视口，两本真实推荐实际展开，字体 loaded，pageerror 与水合不匹配记录为空。截图时快进有限动画并移开指针，避免捕获过渡中的淡字和光圈。

## 环境与已知限制

- Windows 保留端口范围 8746–8845 包含原本的 8789，默认调试端口 9229 也在另一段保留范围。因此本轮生产验证使用 127.0.0.1:8890 并关闭 inspector 端口；不改产品配置，不终止其他程序。先确认 HTTP 200，再运行最终浏览器测试。早期 8789 的连接失败不算产品红灯证据。
- 构建仍有既有 PLUGIN_TIMINGS 与 Nitro cache-driver 外部依赖告警；本地 Wrangler 仍提示 unenv sideEffects 和生成代码 payload 重复键。最终构建与 Worker 校验成功，不宣称零告警。
- 首轮回归出现客户端资源启动时序波动，保留失败与复验证据，不将复验当作首次全绿，也不据此宣称所有设备的启动性能正常。
- 截图与测试使用本地 Chromium 模拟视口，不等于实体设备或全部浏览器。未验证正式域名性能，也未部署。

## 文件与边界

- 界面：nuxt/components/ArticleNextBooks.vue、nuxt/pages/article/[slug].vue。
- 匹配与排序：src/utils/related-reading.ts、server/utils/related-articles.ts。
- 单元：tests/related-reading.test.mjs、tests/related-articles.test.mjs，纳入 npm run test:articles 与 check:static。
- 浏览器：tests/browser/article-next-books.spec.ts。
- 本地日志前缀：logs/2026-12-07-next-books- 和 logs/2026-12-07-related-reading-。
- 本地 Chromium 模拟视口不等于实体设备或全部浏览器；本地 Worker 验证不代表正式域名性能或已部署。
