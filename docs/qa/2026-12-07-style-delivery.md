# 当前页面的样式发现：保留内联首屏，记录未证实的性能收益

日期：2026-12-07。承接[客户端启动调查](2026-12-07-client-startup.md)。本轮调整服务端输出的 CSS 资源提示，补充生产检查；保持现有纸张、星夜与阅读交互的视觉语言。没有提交、推送或部署。

## 改动与取舍

此前文章、默认布局和 StarToggle 的外部 CSS 要等客户端模块加载后才被发现。本轮保留 SSR 内联样式，为当前 HTML 已选择的模块补上缺失的 `preload as=style`，让浏览器能直接从文档发现这些文件。**这是资源发现时点的修正，尚未证明整体提速。**

- `modules/style-preloads.ts` 接收 `build:manifest`，通过 `addServerTemplate` 提供自有 `#page-style-map` 虚拟模块。模板回调在 Nitro 消费时再生成映射，避免在 manifest 钩子完成前固化数据。
- `server/utils/style-preloads.ts` 只遍历静态 `imports`；不沿 `dynamicImports` 预加载别的页面或首次打开的工具。共享 CSS、环与同一输出文件的多个 manifest 条目会合并去重。
- `server/plugins/style-preloads.ts` 在 `render:html` 里，以当前文档已有 module script / modulepreload 为种子补提示。忽略 HTML 注释、内联脚本和样式中的示例标签，区分真实属性与 `data-*` 属性。
- URL 从真实 JS 地址推导，保留部署子路径和 CDN；去重保留 query、忽略 fragment，并优先匹配更长的输出文件路径。已有 stylesheet / style preload 不重复添加。
- 没有增加客户端脚本或监听器。`npm run test:style-preloads` 已加入 `check:static`。`typecheck:nuxt` 补上 Node 配置项目的检查，覆盖本地模块和构建配置。

当前文章初始 HTML 新增三条提示：default、文章与 StarToggle CSS；entry、CommunityReport 已有 stylesheet。HTML 从 199,885 增至 200,121 decoded bytes（+236B）。本批记录仍为 9 个 JS / 372,394 decoded JS bytes，5 个 CSS / 183,673 decoded CSS bytes；不能将这项改动描述为减包。首页检查确认没有引入文章或搜索页 CSS。

曾尝试 `features.inlineStyles: false`。该产物虽通过当时的两项生产检查，但首绘更晚、就绪时间没有明确改善，因此已撤回该配置。当前产物继续保留内联 CSS。

## 测量结果：不利样本一起保留

使用本地生产 Pages Worker，移动触摸 Chromium，390×844；每轮新建 context，模拟空评论并隐藏陪伴角色。每组六轮，组间顺序执行，没有并行构建或浏览器套件。诊断允许最多约 20 秒以观察最终就绪，**没有放宽产品检查从真实 DCL 开始的共享五秒期限**。

| 方案 | 导航到就绪中位数 ms | DCL 中位数 ms | FCP 中位数 ms | HTML decoded bytes |
| --- | ---: | ---: | ---: | ---: |
| 内联基线 | 1059.90 | 544.50 | 496 | 199,885 |
| 外置 CSS 实验，已撤回 | 1219.60 | 877.30 | 642 | 42,816 |
| 内联 + 当前样式提示 | 15607.55 | 6217.15 | 3134 | 200,121 |

预加载组六轮就绪时间约为 20,052、15,246、15,969、18,582、9,907、3,941ms，明显差于该批基线。该组同时出现 HTML、既有 JS 和 CSS 的秒级等待与收体延迟，但这些现象没有隔离原因，也不能据此排除预加载竞争造成的影响。

另对**同一最终产物**做有界交错对照：两种条件都使用相同的 `route.fetch` → 缓冲 → `route.fulfill` 文档传输；关闭组仅移除三条新提示，资源仍来自真实 Worker。顺序为 off、on、on、off、off、on。

| 轮次 | 提示 | 就绪 ms | DCL ms | FCP ms |
| --- | --- | ---: | ---: | ---: |
| 1 | off | 11499 | 5258 | 3316 |
| 2 | on | 9941 | 6234 | 2392 |
| 3 | on | 5418 | 2899 | 2144 |
| 4 | off | 3078 | 1635 | 1284 |
| 5 | off | 3400 | 2398 | 1396 |
| 6 | on | 2017 | 975 | 576 |

关闭组就绪 / FCP 中位数为 3400.3 / 1396ms，开启组为 5417.7 / 2144ms，同样没有稳定收益。每个条件仅三个样本，耗时随轮次明显变化；这是缓冲文档的本地对照，**不是真实流式导航或线上基准**。不能用混合两组后的总中位数代替开启组成绩。

开启组的三份目标 CSS 在 HTML 收体后约 6.9–9.7ms 发起，关闭组约 1343.9–9658.4ms。可以证明这批样本中 CSS 更早被发现，且未增加已记录的资源请求数；不能声称无首屏代价、消除启动超时、LCP / INP 改善或线上更快。24 个记录样本均最终就绪、HTTP 200，未记录 pageerror 或 console 水合不匹配；这不代表所有路由和设备都经过相同检查。

精确样本和分组中位数保存在 [measurements.json](2026-12-07-style-delivery/measurements.json)。原始本地数据为 `logs/2026-12-07-css-delivery-{inline-baseline,external,preload,interleaved}.{json,log}`，采集与汇总脚本为同前缀的 `measure.mjs`、`summarize.mjs`。没有重复测量来筛选较好结果。

## 验证范围与失败记录

| 检查 | 结果与范围 |
| --- | --- |
| 样式映射与 HTML 提示单元检查 | 16 / 16；含动态边界、环、别名、属性、原始文本、URL 和去重 |
| 生产构建 | 完成，1m59s；正式 origin 为 `https://blog.blackstar.cc.cd` |
| 最终 Nuxt 类型检查 | 退出码 0；准备类型后依次检查 Node 配置、app 与 server 项目 |
| 服务就绪后的启动与文章初始样式 | 2 / 2，6.6s；启动仍遵守真实 DCL 后共享五秒期限 |
| 补齐首页范围检查后的样式套件 | 2 / 2，3.4s；关闭 JS 检查初始文档提示与内容 |
| 精选生产浏览器回归 | 21 / 21，1.3m；单 worker，零自动重试 |
| scaffold / Pages 分流 / SEO / rendered 校验 | 全部通过；36 文件、4 分流案例、30 sitemap URL、8 静态页及运行时集合边界 |

21 项精选覆盖阅读排版的真实正文、持久化、早期原生展开、320px 明暗布局；章节键盘、历史与遮挡几何；移动抽屉、搜索和设置交接；键盘摘抄、口袋到罗盘、环境动效暂停；冷恢复页的三种尺寸、减弱动效，以及文章客户端导航的 API 503 状态。它们不是全量浏览器回归。关闭 JS 的提示存在检查也不能单独证明所有 CSS 规则完整。

初次两项生产检查在 Worker 尚未监听时发生 `ERR_CONNECTION_REFUSED`，该轮 **2 项失败**保留在 `logs/2026-12-07-css-delivery-preload-startup.log`，不改写为通过，也不当作样式断言失败。改用直接 Node 启动后，Worker 约 68 秒就绪，先确认 HTTP 200，再另跑就绪后的两项检查。两个时点分别记录。

Node 配置类型检查初轮有两个 TS2322：爬虫路由分支的 `cache: false` 被推断成 `boolean`。现已用 `false as const` 保留字面量类型；修复后 Node 检查退出码为 0，日志为 `logs/2026-12-07-css-delivery-node-types-fixed.log`。旧失败日志 `logs/2026-12-07-css-delivery-node-types.log` 继续保留。此断言没有运行时效果；构建及浏览器检查对应相同运行行为的产物，未为类型约束和文档重建。

将 Node 项目加入常规命令后，完整执行一次 `npm run typecheck:nuxt`，退出码为 0；日志为 `logs/2026-12-07-css-delivery-types-final.log`。这是修复并扩展检查后的验证，不能据此把初轮错误日志改写为通过。

构建仍有 `cache-driver.mjs` 无法解析而按 external 处理的警告；浏览器运行有 NO_COLOR / FORCE_COLOR 警告。不声称无警告。本轮没有完整运行 `check:static`、全量浏览器套件或线上 Lighthouse，也没有改写[上一轮](2026-12-07-client-startup.md)的 95 / 6、未完成的 34 / 2 和严格启动失败记录。

主要日志为 `logs/2026-12-07-css-delivery-{unit,preload-build,preload-types,preload-ready-startup,scope,regressions,validations}.log`。只读交叉审计同时复算了性能中位数，没有额外运行服务或测试。

`verify-change` 分析器退出码为 0，检查对象是整个既有脏工作区。其工作区模式未统计实际增删行数，未跟踪目录也只按目录列出，因此不能将报告里的零行变更或 passed 当作本轮完整性证明。本轮新增文件另行逐项核对，设计取舍记录于本文与实现计划；没有新增 DESIGN.md。`git diff --check` 退出码为 0，仍有仓库的 LF / CRLF 提示。

## 视觉复核

已查看以下截图：

- [文章桌面浅色，1440×1000](2026-12-07-style-delivery/article-desktop-light.png)。
- [文章移动深色，320×844，展开调音台](2026-12-07-style-delivery/article-mobile-dark.png)。
- [移动抽屉](2026-12-07-style-delivery/drawer-mobile-dark.png)、[设置面板](2026-12-07-style-delivery/settings-mobile-dark.png)。
- [冷 404 恢复页](2026-12-07-style-delivery/recovery-mobile-dark.png)、[移动首页浅色](2026-12-07-style-delivery/home-mobile-light.png)。

目视未发现新的纸张样式、面板遮罩或窄屏控件异常。还手动检查首页进入文章、另一篇文章再返回，抽屉到设置、冷 404 回首页。截图反映检查时的视觉状态，不能替代首帧性能数据，也不代表所有设备已经验证。

## 后续边界

当前方案保留为局部资源发现修正，性能收益待验证。后续优先在部署预览中用同一产物做可控对照，检查提示竞争、HTML 内联体积与实际资源传输，再决定是否调整或撤回提示策略；不能在这份小样本基础上继续扩大预加载范围或宣称启动已稳定。
