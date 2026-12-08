# 阅读调音台：让故事有自己的呼吸

日期：实施于 2026-12-06，生产复核延续至 2026-12-07。范围：Nuxt 文章的字号与行距设置、共享偏好逻辑、相关回归；保留工作区所有先前改动。

## 设计与行为

- 原来位于读完区域之后的排版按钮，改为正文前默认收起的「阅读调音台」。抱书团子、纸样、薄荷胶带与印墨沿用本站纸张、星星和浅深主题变量。
- 原生 details 可用 Enter／Space 展开；脚本前的开合在水合前接管。字号与行距使用 fieldset／legend、原生 radio 和 label，方向键选项保留焦点。
- 两组控件和重置按钮在设备偏好初始化前禁用，避免 SSR 默认值覆盖已有设置。无 JavaScript 时可开合、读纸样与正文，明确提示排版调整需要 JavaScript，不伪造已保存状态。
- 纸样与正文共用 reading-typography 目录：字号 .94／1／1.12rem，行距 1.7／1.9／2.15。设置即刻生效，动画只作用于小书、展开装饰和印墨，不对正文大小做连续补间，也不替换正文节点。
- 仅复用 blackstar-read-size 和 blackstar-read-leading。存储拒绝时保留会话偏好；共享的只读 persistence 比较两项当前值与各自确认的快照，防止字号写入失败后仅行距写入成功就声称整套已保存。无效／无法读取的磁盘值按未确认处理；正常缺失值使用默认排版。
- 一键恢复中字号／适中行距，不移动焦点。偏好不纳入书桌三集合同步或备份，不增加跨设备同步、请求、账户、分析事件或依赖。
- 默认收起避免拉长正文入口；窄屏展开为上下布局，桌面控制区与纸样并排。有限动效服从系统减少动态效果、站内柔和与环境暂停。

## 验证过程

- 新浏览器用例先在上一轮生产产物上确认缺少调音台的 ready／原生结构时失败；最初 load 等待外部资源超时不作为实现红灯证据，改用 DOMContentLoaded 后明确命中旧 reading__comfort。
- 开发首组出现节点水合差异，定位到 .nuxt/cache/nitro/routes 下缓存了旧版 reading__comfort 的文章 HTML；HTTP 原文也证明旧结构。停止服务、清理仅生成的 Nitro cache 后重新提供当前源码，未过滤水合警告。
- 随后的开发检查 12 项通过，一项无脚本提示未被 Playwright 文本选择器找到。最终将该限制放在正常 SSR help 段落，初始化后再切换为操作提示，无需 noscript 子树。
- 47 项排版映射／偏好单元测试通过，包括非法值、SSR、读取／写入拒绝、两项混合失败和 SPA 共享会话。另以 27 项完整单实例生命周期用例执行范围覆盖统计，避免 Node 缓存隔离的多实例重复计数：行 100%、分支 87.50%、函数 100%；仅限 reading-typography 与 useReadingPrefs，不代表全项目覆盖率。
- 构建清理原先仅包含 node_modules 下的 Nitro cache，遗漏了此次实际命中的项目根 .nuxt/cache/nitro。现补齐两处生成缓存并去重，保留项目根／项目外路径拒绝逻辑。9 项临时目录隔离测试通过，涵盖默认、显式与自定义输出、重复调用、去重及源文件保留；测试不清理真实项目产物。test:build-output 已加入 check:static。

## 交付复核

- Cloudflare Pages 目标生产构建 exit 0，耗时 1m 22s；清理日志确认根目录与旧嵌套 Nitro cache 均已处理。本地 Worker 的文章原始 HTML 返回 200，包含新 reading-studio，不含旧 reading__comfort。构建仍有 PLUGIN_TIMINGS 与 cache-driver.mjs unresolved 转 external 的非失败警告；192 个 Worker JavaScript 产物中未检出该路径或本机 file:///F:/ 引用。Wrangler 本地启动另有 unenv 无副作用导入与生成 payload 重复键警告，未将本次构建描述为零警告。
- 第一组生产浏览器为 64 通过／1 失败（3.8m），其中 51 项既有关联回归全部通过：代码按钮 7 项、动效 13 项、无脚本抓取 2 项、阅读回访 16 项、随读书签 13 项。失败发生在新增混合写入／SPA 用例：只等 URL 更新和旧控件 ready 就点击展开，页面快照最终停在新文章已收起的调音台，摘要仍是正确的“大字号 · 松行距”。保留失败 trace 与 error context，补上真实目标 URL、新文章标题与初始折叠状态检查，没有放宽保存失败断言，也没有修改应用源码。
- 修正等待后，新增生产浏览器整组 **14 项全部通过（45.5s、0 retries）**。覆盖默认折叠、Enter／Tab／方向键、真实正文与纸样同步、刷新与 SPA、读写拒绝及重置时部分保存失败、正文节点／代码按钮／评论草稿保留、章节焦点、320px 浅深主题、三种动效偏好、脚本前展开与无脚本提示。与前一组 51 项既有回归合计覆盖 **65 个不同生产场景**，不把两次执行或开发结果重复相加，不声称最后一次整组执行了 65 项。
- Nuxt app／server 生产类型检查与 legacy 类型检查均已收集工具回执 exit 0；app／server 命令零输出，Tee 未创建对应日志文件，结果以本轮工具回执为据，legacy 有日志。Nuxt scaffold 36 个必需文件检查通过。SEO 为 30 个 sitemap URL，rendered 为 8 个静态页加运行时集合。Worker 路由 smoke 为 30 条 sitemap 路由，另覆盖 robots、私人页排除、文章／分类结构化数据、服务端搜索、集合／详情、OPML、5 组归档和 9 组星图查询及完整池抽签。
- 字体子集重新生成并纳入本次构建：home 133284 bytes／554 字符，site 213164 bytes／777 补充字符；home 归类读取上一轮已含散步车站的生产首页，本轮没有重设计首页。
- 桌面 1280px 和手机 320px 的浅深主题四张展开图均已实际打开检查；默认收起与桌面上下文也保留截图。字体 loaded 后捕获，纸样、控件与保存回执完整，无横向溢出。手机截图使用 320 × 1100 的触控视口裁切完整组件，避免长纸样超出截图视口；320 × 740 下的几何与控件操作由浏览器测试另行验证。四种捕获页面的 scrollWidth 均等于视口宽度，未记录 pageerror 或 hydration mismatch；这些是本组件检查，不等于整站无障碍审计。
- git diff --check exit 0；变更分析器 exit 0，并提示工作区既有多模块的文档核对。分析范围包含此前所有未提交改动，分析器对部分文件类型的行数统计不完整，仅作为辅助清单，不作为精确变更规模或全站质量门禁。未提交、推送或部署。

最终日志沿用本切片开始日的 logs/2026-12-06-reading-studio- 前缀：build.log、browser-production.log、browser-production-final.log、types-legacy.log、seo.log、rendered.log、scaffold.log、worker-imports.log、worker-smoke.log、fonts.log、visual.log、diff-check.log、change-analysis.log。app／server 类型检查仅有上述工具回执，不列作日志文件。失败证据为 navigation-failure-trace.zip 与 navigation-failure.md；开发稳定 13 项日志为 browser-dev-stable.log。

视觉证据：[桌面浅色](2026-12-06-reading-studio/desktop-light.png)、[桌面深色](2026-12-06-reading-studio/desktop-dark.png)、[320px 浅色](2026-12-06-reading-studio/mobile-light.png)、[320px 深色](2026-12-06-reading-studio/mobile-dark.png)、[默认收起](2026-12-06-reading-studio/desktop-light-folded.png)、[文章上下文](2026-12-06-reading-studio/desktop-context-light.png)。捕获校验见同目录 capture-checks.json。

## 文件与边界

- 实现：nuxt/components/ReadingStudio.vue、nuxt/composables/useReadingPrefs.ts、src/utils/reading-typography.ts，以及 article/[slug].vue 的局部接入。
- 新单元：tests/reading-typography.test.mjs，入口 npm run test:reading-typography，纳入 check:static。
- 新浏览器：tests/browser/reading-studio.spec.ts；已有 reading-waypoint 的正文后退场目标改为 reading__finale，保留原业务断言。
- 构建清理：scripts/clean-build-output.mjs；隔离回归 tests/build-output.test.mjs。临时目录测试的 red／green／coverage 日志后缀分别为 build-clean-red／build-clean-green／build-clean-coverage。清理脚本的行／函数覆盖率为 100%、分支 66.67%，与上面的排版偏好覆盖率属于不同统计范围。
- 日志以 logs/2026-12-06-reading-studio- 为前缀。
- 浏览器自动化采用 Chromium 模拟视口，不代表所有浏览器或实体设备；本地 Worker 不代表正式域名性能。不宣称整站无障碍、跨窗口偏好同步或全站发布门禁已通过。
