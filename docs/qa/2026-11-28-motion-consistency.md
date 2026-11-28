# 共享动效偏好、生命周期与导航预取回归

日期：2026-11-28。验证对象为本机 Cloudflare Pages Worker，地址 `http://127.0.0.1:8794`。本轮没有向远端发布，也没有执行远端 D1 迁移。

## 实现范围

- `src/utils/motion.ts` 成为旧 Vue 组件与 Nuxt 共用的偏好读取/订阅实现；`nuxt/utils/motion.ts` 保留原导入入口。系统减少动效或站内“柔和”任一开启时均采用减少动效，有效值不变时不重复通知，卸载时可完整解除媒体监听与根 class 观察。服务端读取与订阅均不依赖浏览器全局变量。
- PointerGlow 实时跟随站内、系统与精细指针能力变化。触摸、失焦、离开窗口、页面隐藏时收起光标并取消待执行帧；恢复后由新指针事件显示。交互目标通过实际指针所在元素判断，悬停链接、输入框、按钮等时光圈由 34px 扩至 48px；位置使用 transform。
- 留言弹幕只在设置允许、完整动效、宽度大于 700px、页面可见且存在留言时播放。启用状态仅保留一个 1450ms 调度器；切换偏好、缩窄、隐藏及离开页面时，调度器、飞行条目、暂停轨道和恢复计时一并清理。恢复时重新从视口外出发，不补发隐藏期间的弹幕。彩色纸糖样式和单条悬停暂停保留。
- 归档年份、首页微光深链、文章章节、文章底部回顶、按章节/进度续读均复用同一偏好，减少动效时使用立即滚动。
- 文章摘抄回跳的 700ms 启动计时与 2600ms 高亮清理计时均在卸载时取消。CSS Highlight 只删除本页持有的实例，避免旧文章清理擦掉新页面替换的高亮；不支持 Highlight 的段落 class 回退也有清理函数。
- NuxtLink 默认从“进入视口即预取”改为“交互时预取”：`visibility: false, interaction: true`。链接保持原生 href、正常路由和服务端输出；鼠标悬停、聚焦及触屏点击仍可工作。没有禁用 payload extraction、SSR 或爬虫端内容。

## 预取调整的依据

此前 20 项完整回归的两次并发运行出现导航与水合等待超时，串行运行为 20/20 通过。对 15+ 个应用/Nuxt 运行时文件与 7 份失败 trace 的交叉检查发现：

- 两次离开文章/留言板前往归档时，`/archive/_payload.json` 在点击前已经发出，直到 URL 断言失败仍未记录到响应。
- 手机菜单前往搜索时，build manifest 仍在等待；另一份搜索页 trace 中，布局 CSS 到 ClientOnly 控件断言失败时仍未返回，而服务端搜索正文已经存在。
- 安装版 Nuxt 4.6.4 的 `payload.client.js` 在 `router.beforeResolve` 中等待 `loadPayload()`；payload 实现复用同 URL 的在途预取，部分非预渲染路径也会查询 manifest。这些请求处于导航或水合的关键路径。
- 菜单没有阻止默认导航的异步钩子；路由焦点和滚动插件不返回阻塞导航的 Promise；页面转场使用 CSS。未发现新动效代码造成路由死锁的证据。

这些证据能确定等待发生在所需资源返回之前，不能继续证明延迟究竟来自本地 Worker、资产服务、连接队列或机器负载。减少可见链接的推测请求是一项可验证的资源策略优化，不能将其描述为已经定位并修复底层网络故障。

新增的生产浏览器契约先在旧构建上运行：首页水合、跨过 readiness/observer idle 轮次并等待网络平静后，尚未与链接交互就已请求 **8 个其他页面的 payload**：explore、glints、archive、desk、tags、categories、message、about。该用例按预期失败，记录在 `tmp-browser-prefetch-before.local.log`，trace 位于 `test-results/browser-prefetch-before/`。

调整后同一契约在最终构建通过：未交互时其他页面 payload 请求为 **0**，悬停或聚焦归档链接后才收到归档 payload，随后正常进入归档；触屏抽屉也能正常跳转。这个 8 → 0 只计量该首页场景的其他页面 payload 请求，不代表所有请求归零，也不是线上延迟的对比实验。

配置使用 Nuxt 官方 NuxtLink 文档所述的 `experimental.defaults.nuxtLink.prefetchOn`，并对照当前安装版组件实现确认。未改变依赖版本。

## 自动化覆盖

`tests/motion.test.mjs` 共 4 项，纳入 `check:static`：

1. 无浏览器全局变量时的 SSR 读取/订阅。
2. 系统与站内偏好的四种组合。
3. 实时 class/media 变动只通知有效值变化。
4. dispose 可重复执行，完整解除两类原生监听。

`tests/browser/motion-preferences.spec.ts` 新增 8 项：

1. 手机留言可读，装饰调度器与光标不启动。
2. 桌面真实交互目标光圈、站内/系统实时设置、触摸与失焦。
3. 弹幕单调度器、暂停轨道重置、站内开关、系统偏好、可见性、700px 边界、同文档路由离开/重入。
4. 持久化柔和设置、系统/站内 OR 关系、空留言墙。
5. 归档与微光滚动偏好。
6. 章节、底部回顶与两种续读路径。
7. 路由离开清除自己的摘抄高亮和计时器。
8. 路由离开清除计时器但保留其他页面替换的高亮。

`tests/browser/navigation-prefetch.spec.ts` 新增 3 项生产网络契约：悬停预取、键盘聚焦预取、触屏抽屉跳转。先确认未交互时没有其他页面 payload 请求，再检查目标预取或正常触屏导航、正文焦点与同文档路由切换。开发服务器不提供相同的生产预取机制，因此该文件在检测到 Vite 开发客户端时明确跳过。

测试只拦截留言 GET 并提供三条夹具，未写入留言 API。页面可见性通过替换 `document.hidden` getter 并触发 `visibilitychange` 模拟，不等同于真实操作系统后台行为。高亮生命周期测试将 2600ms 自然过期延长为 60 秒，以免自然消失掩盖卸载清理缺失；另用文档标记排除整页刷新造成的假通过。

测试实现曾有两处与产品缺陷不同的问题，均已修正：隐藏的弹幕 checkbox 改为点击可见文字标签并断言勾选状态；媒体偏好恢复后的光标验证改为持续发出真实鼠标移动，直到异步媒体事件重绑监听，而不是只发送一个可能早于监听的移动事件。没有为这些问题提高全局断言超时。

## 发布门禁

- `npm run test:motion`：4/4 通过。
- `npm run release:check`：通过，包含内容/评论/Markdown/搜索/文章/动效测试、旧版与 Nuxt 类型检查、Cloudflare 构建、28 条 sitemap URL 与 10 个预渲染 HTML 页面。最终配置构建日志为 `tmp-release-motion-prefetch.local.log`。
- `PAGES_URL=http://127.0.0.1:8794 npm run smoke:worker`：通过，28 条 sitemap 路由，并核对 robots、私有页排除、文章/分类结构化数据、SSR 搜索与集合/详情契约。日志为 `tmp-smoke-motion-prefetch.local.log`。
- 预取调整前的完整串行浏览器回归为 20/20，日志为 `tmp-browser-motion-serial.local.log`。
- 最终构建完整 Playwright：**23/23 通过，默认 2 workers，2.1 分钟**；包括 8 项新动效用例、3 项新预取用例和原有 12 项交互/爬虫回归。日志为 `tmp-browser-motion-prefetch.local.log`，输出目录为 `test-results/browser-motion-prefetch/`，未覆盖前轮的 Lighthouse 报告。没有降低默认并发或放宽全局超时来取得该结果。
- 上述为本地单轮完整通过。它证明本次运行的契约成立，不能证明所有网络条件下均没有导航等待，或将之前全部并发等待的消失归因于单一配置。

## 人工视觉检查

已打开并检查以下截图：

- `test-results/motion-desktop-light.png`：1440px 浅色，彩色弹幕与输入框悬停光圈。
- `test-results/motion-desktop-dark-gentle.png`：1440px 深色柔和，无飞行弹幕与光标残留。
- `test-results/motion-mobile-dark-gentle.png`：390px 深色柔和，留言卡片、表单和导航保持可读。

这些截图来自动效修改后的构建；后续预取配置只影响请求触发时机。没有将本地结果当作线上性能或真实设备保证。

CSS Highlight 不可用时的段落 class 回退，以及 700ms 摘抄启动前即离开的路径，本轮已补清理实现但尚无各自的专项浏览器用例。部署后的 CDN/WAF、远端绑定与真实设备仍需独立验证。
