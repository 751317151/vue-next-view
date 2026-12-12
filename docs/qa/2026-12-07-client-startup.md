# 文章客户端启动：减少碎片请求，保留未通过的稳定性证据

日期：2026-12-07。承接[续页书摊](2026-12-07-next-books.md)暴露的整页启动超时。本轮只调整客户端分包、增加独立生产启动检查并记录诊断；不改阅读组件、动效、存储或公开 API，不提交、推送或部署。

## 实际改动

- 在 Nuxt 客户端的 Rolldown 配置中，将五份不在导入时产生副作用、独立于框架的工具合为 reader-primitives；再收拢共享 Vue／Nuxt runtime，减少文章初始依赖图中的碎片请求。clipboard 与 motion 在调用时仍有预期的浏览器操作，不把它们描述为全部纯函数。
- 最终文章静态闭包为 **9 个 JS、372,394 decoded bytes**；起点为 19 个、374,740 bytes。总量仅减少 2,346 bytes，主要变化是减少 10 次脚本请求，不能据此宣称大幅减小下载体积。
- 最终入口 DxbTEDle.js 为 236,433 bytes，无静态 imports；runtime 被折入 entry，没有独立命名的 nuxt-runtime 文件。reader-primitives 为 D3AJz-qM.js，3,288 bytes，无 imports。
- 独立只读复核覆盖 34 个 JS manifest 节点，静态依赖无环；实际入口代码保留 17 个页面和 default 布局的 18 处动态 import，未把无关页面吞入首屏。不能只靠 manifest 的 entry.dynamicImports 判断页面边界，它仅列出布局。
- 布局和文章 CSS 哈希仍为 default.Cw4ZwjdC.css、_slug_.Cz3dCZly.css。此轮没有修改界面文案、字体或组件样式；先前的视觉检查不能替代将来修改样式交付方式后的复核。

## 可重复的生产守门

新增 playwright.startup.config.ts、tests/production/client-startup.spec.ts 和 npm run test:startup。先构建，再手动启动已有生产产物：

~~~bash
npm run build:cf
npx wrangler pages dev dist --ip 127.0.0.1 --port 8890 --inspector-port 0
# 等 Worker 就绪，在另一终端执行：
npm run test:startup
~~~

配置只复制既有 base.use，不合并 base 的 webServer，避免检查时意外启动开发服务器。单 worker、零自动重试；PLAYWRIGHT_BASE_URL 可切换预览地址。构建与开发服务不同时运行，性能测量与其他浏览器套件分开执行。

检查 HTTP 200、生产 module entry 和 modulepreload，要求 ReadingStudio、ReadingWaypoint 与全局工具同时就绪。**五秒期限从真实 PerformanceNavigationTiming.domContentLoadedEventEnd 开始**，先前入口检查消耗的时间会被扣除，成功采样也必须落在原期限内，不逐个重置控件计时。该期限不含导航到 DCL 的时间，因此不等于五秒总导航预算。

就绪时已经观察到的初始 Nuxt 脚本不得超过 10 个、380,000 decoded bytes。测试逐个等待 response.finished() 并读取完整 body，要求状态 200，避免 ResourceTiming 尚无收体记录时漏算大文件；同时拒绝开发入口、pageerror 与水合不匹配。这是单篇文章的初始 JS 守门，不是全站大小、CSS、INP 或真实用户 Core Web Vitals 结论。

## 三组冷上下文观察

本地生产 Pages Worker，Chromium、390×844 移动／触摸上下文，每轮新建 context；同样隐藏团子、模拟空评论。每组六轮，依次测量而非随机交错。观察脚本允许最多 20 秒以判断最终是否就绪；这个诊断上限没有用于放宽产品测试的五秒断言。

| 产物 | JS 请求 | decoded bytes | 就绪观测值，毫秒 | 样本中位数，毫秒 | 最大值，毫秒 |
| --- | ---: | ---: | --- | ---: | ---: |
| baseline | 19 | 374,740 | 2580、1672、3024、3062、4702、1958 | 2802 | 4702 |
| reader-primitives | 15 | 374,418 | 1484、1316、1175、1105、2671、1091 | 1245.5 | 2671 |
| 当前 runtime 分组 | 9 | 372,394 | 1897、2035、3012、2691、2321、2755 | 2506 | 3012 |

表内中位数按保留的整数毫秒样本计算。18 轮均最终就绪、HTTP 200，pageerror 记录为空；这批诊断没有采集 console 水合告警，不能据此判断无水合警告。**当前最终样本中位数约 2.51 秒，不是中间产物的约 1.25 秒**。请求与字节变化可复核，但小样本和分时测量不足以证明稳定提速，耗时也没有随分组次数逐步下降。

精简原始样本、最终 manifest 静态闭包与传输对照摘要见 [measurements.json](2026-12-07-client-startup/measurements.json)。本地原始日志为 logs/2026-12-07-startup-{baseline,grouped,runtime}.{json,log}；产物交叉检查为 logs/2026-12-07-startup-runtime-artifact.json。

## 测试结果与时点

- 守门红绿：原产物 19 个请求先触发 16 个上限；工具合并后的 15 个请求又触发收紧后的 10 个上限；最终 9 个请求通过当时的启动检查，1/1，耗时 7 秒。见本地 startup-budget-red、startup-runtime-red、startup-runtime-green 日志。
- 复核随后发现，旧版新守门在检查入口后才开始五秒轮询，与“DCL 后五秒”的精确表述不符。本轮已补真实 DCL 剩余预算及最终采样时间断言。**修正后的最新一次运行为 1 项失败，退出 1**，剩余轮询预算约 4843ms；不重试刷绿，也不沿用旧版通过结果声称严格守门已过。日志为 logs/2026-12-07-startup-runtime-strict.log，完整失败附件保存在 logs/2026-12-07-startup-runtime-strict-results。
- 工具合并阶段的完整阅读回归：101 项中 **95 通过、6 失败**，9.1 分钟，单 worker、零重试。四项为首次挂载的资源加载／就绪超时；另有排版控制在成功操作后的 reload 第二次挂载超时，以及代码复制后导航至订阅页时目标资源和 payload 尚未加载完。不能把六项统称首次挂载或剪贴板逻辑失败。见 logs/2026-12-07-startup-reading.log 及其 results。
- 同一工具合并产物的复制反馈／错误恢复回归为 **30/30 通过**，1.2 分钟。见 logs/2026-12-07-startup-shared.log；不能将其记作最终 runtime 产物的完整回归。
- 最终 runtime 产物计划运行 138 项，发现重复就绪超时后主动停止：实际完成 **36 项，34 通过、2 失败**，没有完整 138 项的最终汇总。两项为站内柔和动效和脚本加载前展开用例的整页就绪等待。见 logs/2026-12-07-startup-runtime-regressions.log 及 runtime-results；不把未执行部分算作通过。
- motion 4、sharing 14、recovery 16、desk 134，共 **168 个 Node 测试通过**。这些共享工具源码检查早于最终 runtime 分组，见 logs/2026-12-07-startup-tools.log。
- 最终 runtime 分组后的 typecheck:nuxt 与 build:cf 均退出 0，构建耗时 36.3 秒。见 logs/2026-12-07-startup-runtime-{types,build}.log。
- 最终产物再次执行 validate:nuxt、validate:pages、validate:seo、validate:rendered，全部退出 0；覆盖 36 个脚手架文件、4 个构建路由案例、30 个 sitemap URL、8 个静态 HTML 与运行时集合边界。更早的 startup-validation.log 对应工具合并阶段，需区分时点。
- 本轮没有重跑完整 check:static；上一轮书摊的完整通过结果留在原记录中。构建与本地 Worker 的既有告警仍在，不宣称零告警。git diff --check 已退出 0；Windows 换行提示不等于空白错误。

## 失败 trace 的边界

最终 runtime 长回归的两份失败 trace 由另一代理独立只读分析：

- 柔和动效用例：default.css 收到 HTTP 200 响应头后，直到约 3.23 秒后的断言失败仍未收完响应体。gzip + chunked；HAR 的 receive、bodySize、transfer 均为 -1。其 time=7.018ms 仅累计已知阶段，**不代表 CSS 已在 7ms 内下载完毕**。
- 脚本加载前展开用例：测试主动拦截脚本约 879ms 后已放行，主脚本仍下载较久；文章 CSS 被发现时距断言到期仅约 198ms。主动拦截时间不能当作服务端 TTFB。
- 已完成的大脚本和不足 1KB 的资源都出现过较长首字节等待或收体，连接／DNS 只有毫秒级。HAR 没有完整 blocked 阶段；这些记录不能把等待精确归到浏览器排队、Worker CPU、动画执行或某个组件。

## 不依赖浏览器的资产传输对照

先对同一批 9 个 JS 做六轮、每轮六个并发消费者的完整收体对照：本地 Worker 全批完成 783／549／2646／702／632／557ms，原生 Node 内存服务为 21／16／9／8／8／9ms。Worker 单请求最大“收头后到收完体”为 2336ms，说明不运行 Vue 或动画也可以观察到延迟。

随后扩展到相同 9 个 JS 和 5 个 CSS，每阶段六轮，轮换阶段顺序；每个响应都要求 200 并与 dist 中原文件逐字节一致。内存服务预先准备相同原文及独立压缩的 gzip 内容，不要求与 Worker 的编码后字节一致，只是传输对照，不模拟 Worker 行为：

| 本地路径 | 六轮全批收体时间，毫秒 | 单请求最大收头后耗时，毫秒 |
| --- | --- | ---: |
| Worker，identity | 730、639、572、705、2177、400 | 1665 |
| Worker，gzip | 902、854、688、735、639、507 | 462 |
| 内存服务，identity + length | 28、14、11、11、11、12 | 15 |
| 内存服务，gzip + length | 11、12、13、16、11、9 | 14 |
| 内存服务，gzip + chunked | 12、10、14、11、12、10 | 10 |

Worker 按请求正确返回 identity 或 gzip，两者均为 chunked。关闭压缩仍出现尾延迟；内存服务的 gzip + chunked 对照很快，**不能将根因直接定为 gzip 或 chunked**。本地日志和完整响应头分别在 logs/2026-12-07-startup-{asset,style}-probe.{json,log}，本地诊断脚本为同名前缀的 .mjs。

这支持“本地 Pages Worker 资产交付路径相对原生内存 HTTP 对照存在延迟”。对照同时绕过了文件访问、Worker 模拟器与其压缩／代理路径，尚不能区分具体层，更不能据此推断生产 CDN 表现。未拿对照服务替换 Worker 回归来报通过。

## 保留的后续工作

当前 HTML 将布局／文章样式以内联 CSS 交付，没有链接相应外部 CSS；客户端动态导入又会等待对应外部 CSS，存在晚发现路径。尚未比较改变 inlineStyles 对首屏样式、缓存和视觉的整体影响，因此本轮没有顺手关闭该功能或手写构建哈希 preload。

下一步应围绕资源交付与 CSS 发现链做独立对照，并在可用的部署预览测真实设备和缓存表现。保持现有失败 trace、实际五秒期限和冷启动证据；在定位前不继续叠加阅读控件，也不通过延长超时宣称修复。全站产品目标仍在推进，**本轮不认定启动稳定性已解决**。

## 2026-12-12 生产复核

在本地 Pages Worker 和正式站 `https://blog.blackstar.cc.cd` 上分别以单 worker、零重试运行 `npm run test:startup`，两处都是 **3 / 3 通过**。复核覆盖文章客户端启动的 DCL 后共享五秒就绪期限、初始脚本数量与 decoded byte 上限，以及文章和首页的首屏样式提示范围。正式站此次为只读浏览器检查，没有部署或更改远端数据。

这说明本次生产部署满足现有启动门禁，不证明跨设备或不同网络下的稳定性，也不是资源交付 A/B 对照。此前的严格启动失败和冷上下文波动仍是有效证据；完整后续仍是比较 CSS 发现、内联样式体积与资源交付，并在部署预览验证真实设备和缓存表现。没有据此次通过收紧或扩大门禁，也没有宣称启动延迟已解决。

## 2026-12-13 首屏模块统计修正与复测

启动门禁现在读取 `page.goto()` 返回的 SSR HTML，并以该 HTML 显式声明的 module entry 与 `modulepreload` URL 作为初始模块集合；观察和读取这些 `.js` 响应时按 URL 后缀识别，不依赖浏览器把它们归为 `script`、`link` 或 `other`。这样不会把客户端后来预热的面板模块混进初始集合，也不会遗漏浏览器采用不同资源类型标记的模块。现有 10 个初始模块、380,000 decoded bytes 和 DCL 后 5 秒期限均未放宽。

更新后的生产门禁在本地 Pages Worker 通过 **3 / 3**；该样本的 SSR 首屏声明了 8 个 JS 资源，共 **342,319 decoded bytes**。正式站较早的一次相同套件也通过 3 / 3，但 12 月 13 日的后续运行结果不稳定：浏览器有一次文章导航 20 秒未达到 DOMContentLoaded，另一次超时前只记录到文章 HTML 请求仍在等待，没有收到响应或失败事件；同日 PowerShell HTTP 请求最终取得 HTTP 200，整个工具调用约 22 秒。这个 HTTP 耗时不是独立的 TTFB 测量，不能精确定位等待发生在哪一层。正式站本轮不记为通过，既有 20 秒导航超时和 5 秒就绪期限均保留，没有向线上部署或写入数据。

因此当前结论仍是：本地生产门禁通过，正式站文章 HTML 的交付/浏览器导航仍有明显波动，需要在稳定网络环境中继续取样，并与同一部署的响应头、正文收取时间和关键脚本响应对照；一次成功样本不能代表稳定性已恢复。
