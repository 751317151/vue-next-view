# 归档：一份故事，两种原生纸页布局

日期：2026-12-08。基于 `303baae`，本轮单独完善 `/archive`；其余未提交功能不进入本批提交。

## 阅读与视觉

时间线和纸页索引共用同一份 SSR 年份、列表和文章链接。去掉切换时销毁并重建列表的 `out-in` 过渡，改用原生单选与 CSS `:has(:checked)` 排版；方向键可以切换，关闭 JavaScript 时也能使用。切换不修改 URL、筛选、分页或 ItemList，也不重新请求内容。

纸页索引延续站点的手账纸张、邮戳与淡彩语汇：胶带、轻微错落的边角、内容原有表情、全局序号和年份分组。桌面三列，640px 以下两列，360px 以下一列；沿用主题色与字体，不引入图片、动效库或逐帧脚本。卡片入场为 380ms 的有限位移动画，延迟最多 200ms，响应系统减弱动画、站内减弱动画和环境暂停。

仍使用 `blackstar-archive-view` 保存本机偏好。SSR 的小型 change 监听只记录水合前是否操作过原生单选，水合前读取实际 checked 状态；即使读者先选索引再回时间线，也不会被旧偏好覆盖。挂载前释放监听和临时标记，卸载时再兜底清理。存储被禁用时仍能切换。

## 验证

验证使用独立 worktree，只有本轮页面与测试改动，以及本文和 README 说明。依赖通过 C 盘 worktree 到 F 盘原仓库的 node_modules junction 复用；生产构建使用现有 Cloudflare Pages 预设和正式 origin。运行时使用本地 Worker、仓库 Markdown 内容；浏览器的分页、竞态与故障分支在真实 SSR 水合之后拦截 API。没有向远端数据库写入。

| 检查 | 结果与范围 |
| --- | --- |
| 领域/API 检查 | 11 / 11；规范化、排序、投影、分页、no-store 和异常传播 |
| 初次独立生产构建 | 通过，1m34s |
| 初次生产浏览器回归 | 17 通过、1 失败；保留原记录 |
| 动效修复后生产构建 | 清理生成缓存后通过，2m09s |
| 卡片尺寸修复后生产构建 | 通过，1m57s |
| 卡片尺寸修复后生产浏览器回归 | 18 / 18，46.1s；单 worker、零自动重试 |
| 手机提示排版修复后验证 | 按用户要求先推送，推送后再执行最终构建、浏览器检查和截图复核 |
| 类型检查 | 原工作区完整类型检查通过；独立目录需修正生成路径后 app/server 检查通过，详见下文 |
| SEO 与 rendered | 最终产物通过：30 个 sitemap URL、8 个静态 HTML 页及运行时集合边界 |

18 项浏览器检查覆盖 SSR/ItemList、原生方向键、同一链接节点、无多余内容请求、URL 与历史、存储异常、两种提前交互冲突与清理、失败重试、旧请求竞态、焦点归属、空集合、320/390/1280px 长标题及触摸目标、三种动效偏好、关闭 JavaScript 后的布局与原生筛选。单 worker，零自动重试。不代表全站浏览器回归、线上性能测量或 D1 发布回归。

## 失败与环境限制

首轮动效断言发现真实 CSS 问题：`:global(html.bs-reduced-motion) .timeline__chapter` 被当前 Vue SFC 编译器转成只有 `html.bs-reduced-motion` 的规则。修复为普通祖先选择器，编译后保留 html 祖先和带作用域的后代；同样修复卡片的环境暂停。保留第一次 17 / 1 的日志与 trace，修复后另行构建验证。

独立目录首次 `npm run typecheck:nuxt` 报路由插件 `$router` unknown 及三个参数隐式 any。原因是跨盘 junction 下生成的 `.nuxt/tsconfig*.json` 将依赖绝对路径变为 `./F:/…`。两边路由插件和 router alias 相同；只将临时生成配置中的该前缀修正为绝对 `F:/…`，再直接执行 app/server vue-tsc，均退出 0。没有修改或提交路由插件、依赖、构建配置和生成类型；不将原命令的失败改写为通过。原工作区本轮完整类型检查包含 Node、app 和 server。

第一次 Worker 启动发生 address already in use；更换本地端口并关闭 inspector 后，先确认 `/archive` HTTP 200 才运行浏览器检查。

修复动效后的第二次构建在 HTML 预渲染阶段失败：生成 renderer/styles 含裸 `C:/…` 的外部 import，触发 Windows ESM 的 `protocol c:` 错误。静态追踪发现，先执行 prepare 留下本地 `.nuxt` 后，Nuxt 在生产构建时自动将 buildDir 改为 `node_modules/.cache/nuxt/.nuxt`，跨盘 junction 又使其落在 F 盘；第一轮直接构建使用本地 `.nuxt/dist`，未触发该路径。保留日志与生成目录，移走本地及共享生成目录后直接构建，最终通过。必要的是移走本地 `.nuxt`；本轮也保留并移走了共享缓存。没有修改生成 bundle 或增加源码配置来掩盖环境问题；不将第二次失败构建描述为成功。

构建存在 cache-driver 无法解析而按 external 处理的警告，Worker 存在生成对象重复 `payload` 键警告。没有声称零警告或已改善启动速度。

主要本地日志前缀为 `logs/2026-12-08-archive-native-`：`domain`、`build`、`types`、`types-normalized`、`worker`、`worker-ready`、`browser`、`build-fixed`、`build-clean`、`worker-final`、`browser-final`、`validations`。首轮失败附件保存在同前缀 `first-failure/`。

## 视觉复核

桌面视觉复核发现卡片因 content-box 的 height:100% 叠加内边距与边框而遮挡下一行，已用 border-box 修复；随后补充的三尺寸卡片两两几何检查通过。

手机复核又在 agent-browser Chrome 158 从桌面缩到窄屏时发现提示文字被排到右侧；直接手机加载正常，Playwright 的提示边界与真实 SSR 缩放检查均未复现，保留这一差异。移动端将提示的 flex-basis 改为 auto 并拉伸到可用宽度；新增字体就绪、提示边界和保存索引后缩放的检查。按照用户最新要求，先提交推送这一修复，后续再构建最终产物、运行全部 19 项归档浏览器检查并补充四张截图。当前没有将旧截图或未完成的检查列为最终通过。
