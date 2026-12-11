# 折纸写信台：把路过的心情折成小纸条

日期：2026-12-06。范围：`/message` 写信界面与投递生命周期。保留工作区先前改动。

## 设计与行为

- 沿用现有纸张、胶带、星光、文楷和双主题 tokens，加入带表情的手绘纸飞机、起笔签、横线信笺与成功邮戳，没有新增运行时依赖。桌面并排编辑与预览，680px 以下顺排，380px 以下收紧装饰。
- 三枚原生单选起笔签分别是「路过一下」「分享小事」「送句祝福」。切换只改变灵感提示；只有明确点击「用这句开头」才插入空白正文并聚焦编辑器，已有内容（包括空白字符）不会被覆盖，也不会触发发送。方向键沿用原生单选语义。
- 预览使用原生 `details/summary`，始终注明「未投递」。正文以纯文本插值显示，保留换行并断开长串；折叠、展开和切换灵感都不发布内容。标签使用「想留下的话」，按钮旁明确公开墙、本地墙或正在确认状态。
- 纸飞机切换与邮戳反馈均为有限 620ms 动画。系统／站内减少动效与环境暂停均即时关闭动画；正文、控件和点击区域保持稳定。
- 自己发出的留言用常显的 44×44px「收好」邮戳收回；卡片为右上角留出空间，键盘焦点轮廓清晰，触屏完成后显示收好回执。
- 状态逻辑抽入 `useMessageLetter`；原页面继续持有留言集合、举报、收回、焦点交接和新留言高亮。新组件只发出已确认成功的 `posted` 事件。

## 数据与生命周期

- 留言墙状态确认前禁用提交，同时拦住强制触发的 submit，避免原来 loading 阶段误入本地分支。提交使用当时 trim 后的称呼和正文；组件自己的同步 sending 状态拦截同一 tick 重复发送。
- 正文有同步递增的编辑版本，开始中文 composition 也推进版本。旧请求成功时，只清理从未继续编辑的原稿；继续输入、改后又改回原文、尚未提交的 IME 内容均保留。等待时可以继续写，响应不抢焦点，回执说明下一张仍在。
- 失败保留当前草稿并给出明确重试提示，不把共享发布失败转成本地成功。下一次发送取消旧回执计时器，旧到期点不会清掉新请求的提示。卸载后忽略晚响应的 UI 更新、正文清理、事件和计时器；底层原 POST 的删除 token 保存契约保留。
- 脚本延迟时仍可先在原生 input／textarea 写字。beforeMount 只捕获 DOM 值，不更改响应式首帧；mounted 后才恢复草稿，因此预览、计数与服务端首帧一致，早期输入也不丢失。
- 本轮不改 `useMessageBoard`、API 或 D1 schema。共享 POST 仍只有 `{name,text}`，装饰不作为服务端参数。本地回执为「已贴在本页的本地墙，未公开」，不新增持久保存承诺。未发送文字只在当前页面，不新增草稿存储或自动发送。

## 已验证的行为

- 单元测试 16 项全部通过；`useMessageLetter.ts` 单文件范围行／分支／函数覆盖率均为 100%，不是全项目覆盖率。包含重复提交、loading／pending、草稿快照、编辑版本、IME、失败与异常、卸载、共享范围、起笔签、回执过期和旧计时器取消。
- 开发环境新增浏览器流程 13 项全部通过（18.8s），逐页断言无 pageerror 或水合 mismatch。覆盖脚本延迟前输入、loading 提交、等待期间新稿与焦点、改回原文、IME 最终值与下一次 POST、起笔签显式插入／原生方向键、纯文本与换行、原生预览、失败重试、本地回执、320px 双主题 500 字长文及实时动效偏好。
- 先在旧产物上复现 loading 误提交和新稿被清空，再验证新实现。开发期的水合首帧不一致也由脚本拦截测试先复现，再将响应式恢复移至 mounted 修复；历史红灯日志保留为回归证据。
- 开发服务器真实 `/api/messages` GET 返回 200、`{messages:[],shared:false}`。写入流程仅使用本机本地墙或浏览器 route fulfill，没有向远程公开墙投递测试内容。
- 最终 Cloudflare Pages 生产构建成功（3m 27s）；产物生成后的 app／server 类型检查均通过。生产 Worker 的真实 GET 为共享模式，视觉检查只填写未投递内容，未点击发送。
- 在上述最终产物上，SEO 检查通过 30 条 sitemap URLs；rendered 检查通过 8 份静态 HTML 与运行时集合；Worker smoke 通过 30 条 sitemap 路由，并验证 robots、私有页面排除、结构化数据、搜索、文章集合／详情契约、OPML、5 组归档及 9 组探索筛选与全池抽签。
- 桌面 1280px 和 320px 双主题实图已检查，表单与信笺没有横向溢出；320px DOM 实测根节点与正文宽度均为 320px。局部 `.letter-desk` axe 两主题均 0 violations、24 passes，各有 1 类 color-contrast incomplete，涉及不能自动确认的背景，已人工看图，不宣称全站无障碍认证或自动对比度全部通过。
- 原有交互回归发现星图旧类名与空态文案过时，已改用当前可访问控件；浮动导航须先真实上滑露出。另明确等待旧留言组件移除，再释放晚响应，区分 URL 已提交与组件真正卸载。晚响应的两项原断言独立复测通过（8.4s）。
- 生产组合回归还暴露了测试准备阶段的竞态：HTML `load` 不代表动态布局与页面已经 mounted。失败 trace 中，留言 GET 在原 5 秒数量断言失败后约 75ms 才进入 fixture，随后约 53ms 即成功返回，尚未执行收回业务。因此导航后先等待写信台真实 mounted 的 `data-ready`；文章高亮测试先等 mounted 创建的首个 heading permalink attached。等待仍受有限测试预算约束，保留原业务断言、默认断言预算与计时器检查，不加任意 sleep、全局超时或生产专用测试钩子。修正后定向 6 项通过（35.5s）。
- 最终生产 Worker 串行组合回归 **43 项全部通过（5.7m，0 retries）**：新增写信台 13 项、留言／探索交互 11 项、举报 6 项、动效偏好 13 项。沿用真实浏览器点击、输入、方向键、路由切换和计时器／存储断言。只使用一个测试 worker，未与截图、dev、build 或其他浏览器检查并行；结果不是对历史失败项的自动重试汇总。
- 2026-12-11 补充的留言页浏览器回归 **14 项通过**；新用例在 320px 视口验证「收好」按钮可见、至少 44×44px、处于留言卡片范围内，点按后卡片移除并显示回执。原有信笺逻辑单元测试 16 项与 Nuxt 类型检查通过。

## 证据

- 实现：`nuxt/components/MessageLetterDesk.vue`、`nuxt/composables/useMessageLetter.ts`、`nuxt/pages/message.vue`。
- 测试：`tests/message-letter.test.mjs`、`tests/browser/message-letter.spec.ts`；`tests/browser/reader-interactions.spec.ts` 同步输入标签与现有星图控件的定位、当前空态文案，并在打开浮动导航前真实上滑使其重新出现，保留筛选、投递、收回和计时器清理断言。
- 日志：`logs/2026-12-06-message-letter-*`。单元覆盖记录：`logs/2026-12-06-message-letter-coverage-final.log`；开发浏览器记录：`logs/2026-12-06-message-letter-browser-dev-final.log`。
- 构建：`logs/2026-12-06-message-letter-build.log`；类型：`logs/2026-12-06-message-letter-types-app-final.log`、`logs/2026-12-06-message-letter-types-server-final.log`；晚响应：`logs/2026-12-06-message-letter-route-lifecycle.log`。
- 最终产物检查：`logs/2026-12-06-message-letter-seo.log`、`logs/2026-12-06-message-letter-rendered.log`、`logs/2026-12-06-message-letter-worker-smoke.log`；初始化等待定向回归：`logs/2026-12-06-message-letter-hydration-ready.log`。
- 最终生产浏览器组合回归：`logs/2026-12-06-message-letter-browser-ready-final.log`。历史 `browser-serial.log` 的 39 通过／4 失败保留供排查，不能作为全绿证据。
- 视觉截图：[桌面浅色](2026-12-06-message-letter/desktop-light.png)、[桌面深色](2026-12-06-message-letter/desktop-dark.png)、[320px 浅色](2026-12-06-message-letter/mobile-light.png)、[320px 深色](2026-12-06-message-letter/mobile-dark.png)。局部无障碍结果：`2026-12-06-message-letter/axe-light.json`、`2026-12-06-message-letter/axe-dark.json`。

## 边界

- 原生输入和预览折叠可在脚本前操作；投递与起笔签须等待水合。没有宣称无 JavaScript 发布能力。
- 本地存储仍沿用原有 helper；存储拒绝不等于持久保存成功，不承诺刷新后一定保留或永远可收回。未发送内容离开页面会丢失，界面有明确提示。
- 测试的 IME composition 验证事件和 Vue 数据链路，不能代替所有系统输入法、实体触屏设备或正式域名上的人工测试。
- 该切片不引入账户、上传、邮件、跨设备同步或新的公开数据接口。
