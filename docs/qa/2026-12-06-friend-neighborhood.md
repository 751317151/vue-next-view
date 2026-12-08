# 常去的小街：把资源入口变成亮窗小屋

日期：2026-12-06。范围：`/friend` 的资源预览、地址簿与公开友链资料；保留工作区先前改动。

## 设计与行为

- 用手绘屋顶、微笑小门、亮窗、花朵印墨和纸质路牌，把四个常用官方资源组织成小街。沿用全站纸张、星光、文楷和双主题 tokens；没有新增运行时依赖。桌面并排小街与交换资料，820px 以下顺排，420px 以下收紧装饰。
- 四个入口分别是 Vue.js 官方、TypeScript、MDN Web Docs、Nuxt；数据集中在 `src/config/friends.ts`。页面、介绍和 SEO 明确这是官方工具／文档，不能把它们算作已经交换的个人友链，也没有虚构在线状态或互链关系。
- 同名原生 radio 负责选窗，CSS `:has(input:checked)` 只展示对应介绍；选择不会打开外站、改变 URL、写读者存储或请求资源网站。独立的「拜访」原生链接带新窗口提示、`target="_blank"` 和 `rel="noopener noreferrer"`，点击后才出发。
- 完整地址簿使用原生 `details/summary` 和真实链接；四条介绍与全部地址都在 SSR HTML 中。没有 JavaScript 时也能选窗、展开目录、查看／下载资料。脚本前的原生选择在 `onBeforeMount` 只被读回 radio 模型，静态介绍不重建，避免水合重置或 mismatch。
- 小花是唯一的切换动画，560ms、一次；输入命中区域和文字不随动画位移。系统减少动效、站内柔和模式与环境暂停都能即时关闭印墨与亮窗过渡。
- 本站名片的可见全文、复制内容与 JSON 下载共用 `createFriendCard`，包含 `name/link/avatar/descr/rss` 五个公开字段。生成器只接受 HTTP(S) 并取标准化 origin，去掉路径、查询、fragment 与凭据，保留合法开发端口。下载为原生 data URL，不引入接口、Blob 生命周期或额外请求。
- JSON 是常见字段的配置参考，不承诺通用自动导入或下载即交换；界面明确仍需自行加入对方网站。已有 `CopyTextAction` 保留拒绝、超时、手动复制和离页取消反馈的契约。
- 视觉／语义收尾：选中亮窗内的字母和笑脸在双主题均使用深墨色，全文名片使用可命名的 `group`。小街分类、介绍眉题、目录的新窗口提示、名片地址与下载文字改用正文墨色；粉色继续用于屋顶、印花和描边。

## 已验证的行为

- TDD：先写资料生成器测试，缺少实现时失败，再实现后 **5 项通过**；仅 `src/utils/friend-card.ts` 的行／分支／函数覆盖率均为 **100%**，不代表组件或全项目覆盖率。
- 浏览器先在旧页面确认缺少小街 region 时失败。实现后首轮 7 通过／2 失败；两项手机几何检查混用了不同滚动位置的 viewport 坐标。改为每次选中后同时采集四个目标的同一布局快照，保留尺寸、不重叠和无横向溢出的业务断言。
- 开发环境 **19 项通过（38.7s，0 retries）**：新增小街 10 项与既有复制回执 9 项；覆盖原生方向键及四个选项的 Tab／Shift+Tab、选窗不出站／不写存储、目录、真实 JSON 下载、320px 浅深色、早期选择水合、无脚本真实下载及三种动态动效偏好。外链新窗口使用本地响应 fixture，检查实际弹窗、目标 URL 和无 opener，不访问真实外站。
- 开发 app 类型检查通过。中文字体子集已重新生成：home 126080 bytes／524 字符，site 219896 bytes／803 补充字符。
- 首轮生产组合 **34 项通过（2.8m）**，包含小街 10、复制 9、全站动效 13、无脚本抓取 2；最后的语义与字色修正早于后续构建，因此首轮日志只记录当时的回归范围。
- 名片语义和亮窗字色修正后，第二轮生产构建成功（6m 10s），app／server 类型检查 exit 0；相关浏览器 **19 项通过（55.9s）**，SEO 30 URL、rendered 8 静态 HTML＋运行时集合、Worker smoke 30 路由＋archive/explore 变体通过。
- 辅助检查识别出 `pre` 的可命名角色问题，已补 `group` 并在下载测试中断言；渐变纸面下的自动对比度判断仍需人工补查。色板参考计算发现旧粉墨 `#b1768c` 对 `#fffaf5` 约 3.47:1，正文墨 `#4b3d60` 对同纸面约 9.48:1、对参考浅粉 `#ffe5ed` 约 8.28:1，因此六处语义小字改用正文墨。此处是色板参考计算，不是复杂渐变背景的全页对比度保证。
- 最后可读性修正后，**最终生产构建成功（1m 01s）**；app／server 类型检查均 exit 0。最终相关浏览器 **19 项全部通过（1.3m，0 retries）**，仍是小街 10＋复制 9，没有降低业务断言或增加全局超时。SEO **30 URL**、rendered **8 静态 HTML＋运行时集合**、Worker smoke **30 sitemap 路由**（另含 5 archive、9 explore 变体与完整池抽签）均在这次产物上重新通过。
- 最终桌面 1280px 与手机 320px 浅深色四张截图已实际打开检查；包含默认窗、Nuxt 亮窗、MDN 长域名、地址簿和名片展开状态。截图前等待字体 loaded，手机回到页面顶部，避免把固定导航留在全页截图的中间。两种手机页面的 body／html scrollWidth 均为 320px，没有横向溢出。
- 最终 `.friends` 局部 axe 扫描：浅／深主题均 **0 violations、27 passes、1 类 incomplete**；剩余为 `color-contrast` 共 **63 节点**，渐变、覆盖层与短 SVG 字符使自动判断不完整。原 ARIA incomplete 已消失。人工检查和色板计算支持本次加深小字与窗内墨色的改进，但不宣称全站无障碍或所有复杂背景对比度全部通过。浏览器过程未记录 pageerror，水合用例也无 mismatch。
- `git diff --check` 与变更分析脚本通过；分析器面对整个已有脏工作区，只作文件／文档同步辅助，不代替本切片的类型、浏览器和人工视觉验证。

## 文件与证据

- 实现：`nuxt/components/FriendNeighborhood.vue`、`nuxt/pages/friend.vue`、`src/config/friends.ts`、`src/utils/friend-card.ts`。
- 测试：`tests/friend-card.test.mjs`、`tests/browser/friend-neighborhood.spec.ts`；既有 `tests/browser/copy-text-actions.spec.ts` 不改业务断言。`test:friend` 已纳入 `check:static`。
- 单元：`logs/2026-12-06-friend-neighborhood-unit.log`。开发浏览器：`logs/2026-12-06-friend-neighborhood-browser-dev-final.log`。开发类型：`logs/2026-12-06-friend-neighborhood-types-app-dev.log`。字体：`logs/2026-12-06-friend-neighborhood-fonts.log`。
- 最终产物：`logs/2026-12-06-friend-neighborhood-build-readable.log`；类型：`logs/2026-12-06-friend-neighborhood-types-app-readable.log`、`logs/2026-12-06-friend-neighborhood-types-server-readable.log`；浏览器：`logs/2026-12-06-friend-neighborhood-browser-readable.log`。
- 最终抓取：`logs/2026-12-06-friend-neighborhood-seo-readable.log`、`logs/2026-12-06-friend-neighborhood-rendered-readable.log`、`logs/2026-12-06-friend-neighborhood-worker-smoke-readable.log`。变更分析：`logs/2026-12-06-friend-neighborhood-change-analysis.log`。先前的 `build-final`／`production-final` 日志是第二轮收尾证据，以 `readable` 这组为最终产物证据。
- 视觉：[桌面浅色](2026-12-06-friend-neighborhood/desktop-light.png)、[桌面深色](2026-12-06-friend-neighborhood/desktop-dark.png)、[320px 浅色](2026-12-06-friend-neighborhood/mobile-light.png)、[320px 深色](2026-12-06-friend-neighborhood/mobile-dark.png)。局部扫描：`2026-12-06-friend-neighborhood/axe-light.json`、`2026-12-06-friend-neighborhood/axe-dark.json`。

## 边界

- 无脚本自动复制仍禁用；完整资料与原生下载可用。选中的资源不持久化，刷新回到默认窗户。
- 下载只含本站公开资料；不读取浏览记录、书桌备份或留言令牌，也不会替读者联系站主或添加友链。没有引入申请接口、账户或审核后台。
- 自动化使用 Chromium 模拟移动视口，不能代替所有浏览器、实体设备或正式域名验证。
