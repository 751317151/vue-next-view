# 书桌传信：让几扇窗口接上同一页

日期：2026-12-06。范围：私人书桌、星愿瓶、摘抄本、文章足迹与本地备份。保留工作区先前改动。

## 设计与行为

- 书桌加入猫耳信封、小星邮票、纸胶带信笺，三个小隔间分别给出保存回执。状态覆盖整理中、已收好、已接新页、留在本页、两边保留和待确认。收信仅做一次 700ms 邮票落位；系统／站内减少动效和环境暂停均关闭动画。
- 星愿瓶与摘抄本保存待确认时，入口出现黄色感叹号，并在可访问名称中说明状态；展开后提供原生书桌行李箱链接。书桌信笺也可直接跳到备份区域。
- 三个集合抽出共同存储核心，保留已有 key、容量、读写前基线检查、失败会话和备份格式。只有原值已读且没有待保存改动的集合，才采用其他窗口的完整当前快照。
- 应用只注册一套 storage／focus／pageshow／visibilitychange 监听。接收时重读磁盘，忽略迟到事件中的旧快照；接收不写回、不自动合并。删除 key 与 clear 同步为空，非法外部数据保留最后可读内容。
- 写入失败后的新增、删除、清空仍留在会话中。未知基线不因权限恢复而取得覆盖许可；冲突引导下载本页备份、刷新、再合并。文件预览随干净同步更新，确认仍重新计算合并。
- 被动更新保留仍存在的焦点与页面位置。仅当焦点节点实际移除且没有新的显式焦点时，恢复到当前抽屉标签或面板关闭按钮；摘抄被移除后，旧复制请求不会报告过期成功。
- 其他窗口删除当前文章的足迹，也撤销该页旧计时器、结尾观察和程序滚动的自动记录。新的真实阅读滚轮、阅读按键或章节选择可重新记下足迹；评论编辑、修饰键、IME 与合成事件不能悄悄建档。文章实例、章节焦点和评论草稿保留。删除时若键盘正在续读卡上，焦点交给文章标题，使用 preventScroll；其他焦点保持。

## 验证记录

- 完整相关单元测试：`test:desk` 134 项、`test:excerpts` 34 项通过，共 168 项。
- 新存储核心与事件接收器的范围覆盖：128 项测试通过，行／函数 100%，分支 98.51%。这是 `useReaderCollection.ts` 与 `reader-sync.ts` 两个文件范围，不是全项目覆盖率。
- 最终 Cloudflare Pages 生产构建成功（49.0s）；app／server 类型检查通过。最终产物 SEO 检查覆盖 30 条 sitemap URL，rendered 检查覆盖 8 份静态 HTML 与运行时集合。
- 最新生产 Worker 上新增浏览器流程 **18 项全部通过（51.4s）**：书桌传信 13 项、文章删除保护 5 项。覆盖双窗口真实操作、删除／clear、迟到事件、失败会话、未知原值、预览更新、焦点、异步复制、320px 明暗主题、保存异常入口，以及系统／站内／环境动效偏好的实时切换。逐页断言无 pageerror／水合错误。
- 原有相关浏览器回归 **54 项全部通过（2.1m）**：摘抄翻页 18 项、行李箱 12 项、阅读口袋 8 项、续读与摘抄返回 16 项；本轮合计 72 项浏览器流程通过。行李箱同时覆盖干净集合接收快照后刷新预览，以及失败会话拒绝外部覆盖；此前阅读口袋两处初始化超时在最终生产复测中通过，未放宽断言。
- 最终 Worker smoke 通过：30 条 sitemap 路由返回可爬取的 SSR HTML；robots、私人页排除、文章与分类结构化数据、服务端搜索、文章集合／详情、OPML 身份与附件、5 种归档和 9 种查询式探索变体均通过。
- 文章回归先红后绿：初始测试证明旧 4 秒计时和结尾观察会重建已删足迹；取消旧记录任务并检查真实阅读意图后，最新生产产物的相关流程全部通过。开发期 SSR／客户端模板不同步也已由干净生产构建复测排除。交叉复核另补出续读卡被动移除时的焦点落点回归；修复后焦点交给标题、不滚动、不重建足迹。
- 实时动效测试先发现站内柔和／环境暂停选择器未能关闭邮票动画。修复 Vue scoped/global 选择器与优先级，并用实际 SFC 编译器检查产物；最终浏览器测试确认 700ms 动画只播放一次，三种偏好都能即时停止动画。历史失败日志保留为回归证据。
- 视觉检查覆盖桌面／320px 与明／暗主题，无横向溢出。局部 `.desk-signal` axe 检查两主题各 0 violations、15 passes；各有 1 类 color-contrast incomplete，自动工具无法确定部分伪元素／渐变背景，已人工查看，未宣称全站无障碍认证或自动对比度检查全部通过。
- 15 余个实现／测试文件跨模块人工复核，未发现其他存储丢失、同步竞态或焦点恢复缺陷。自动 diff 检查通过；变更分析工具不完整识别 Vue SFC，行为以人工和浏览器验证为准。

## 证据

- 新实现：`nuxt/composables/useReaderCollection.ts`、`nuxt/utils/reader-sync.ts`、`nuxt/plugins/reader-sync.client.ts`、`nuxt/components/DeskSignal.vue`、`nuxt/composables/useRemovedFocusRecovery.ts`。
- 测试：`tests/reader-sync.test.mjs`、`tests/reading-storage.test.mjs`、`tests/browser/desk-signal.spec.ts`、`tests/browser/desk-signal-article.spec.ts`。
- 日志：`logs/2026-12-06-desk-signal-*`。
- 最终新增浏览器流程：`logs/2026-12-06-desk-signal-browser-release.log`。最终构建与 SEO：`logs/2026-12-06-desk-signal-build-release.log`、`logs/2026-12-06-desk-signal-seo-release.log`、`logs/2026-12-06-desk-signal-rendered-release.log`。
- 原有浏览器回归：`logs/2026-12-06-desk-signal-regression-release.log`。最终 Worker smoke：`logs/2026-12-06-desk-signal-worker-smoke-release.log`。
- 视觉截图：[桌面浅色](2026-12-06-desk-signal/desktop-light.png)、[桌面深色](2026-12-06-desk-signal/desktop-dark.png)、[320px 浅色](2026-12-06-desk-signal/mobile-light.png)、[320px 深色](2026-12-06-desk-signal/mobile-dark.png)。局部无障碍结果：`2026-12-06-desk-signal/axe-light.json`、`2026-12-06-desk-signal/axe-dark.json`。

## 边界

- 同一浏览器、同一站点与存储区域内传信，不提供云端或跨设备同步。跨设备继续使用明文 JSON 备份。
- 写前比较不是跨标签页原子锁；三个集合独立写入，不能承诺跨 key 原子事务。
- 首次原值不可读时，备份仅能包含当前会话可见内容。损坏数据及失败会话不自动替换或合并。
- 被动接收不自动滚动、打开续读卡或重放收藏动画。私人记录只在客户端读取，书桌仍为 noindex, follow。
