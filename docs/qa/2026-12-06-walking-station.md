# 散步车站：给每个去处留一条温暖的小路

日期：2026-12-06。范围：Nuxt 全站页脚、手机菜单与星海罗盘的目的地目录；保留工作区先前成果。

## 设计与行为

- 原页脚长链接串改成「散步车站」：随心翻一翻、坐下来做个客、留一条回来的路，组织 13 个现有站内目的地。使用纸面、粉／薄荷／淡紫色小站牌、虚线路径和团子小列车，沿用现有视觉变量，没有增加图像或运行时依赖。
- 路线图以原生 details 默认展开，原有社区约定、归档和订阅入口保持可见；无 JavaScript 也能收合并进入真实页面。beforeMount 读取原生 open 属性，接管脚本加载前的折叠，toggle 同步内存状态。SPA 离页保留折叠，整页刷新回到默认展开，不新增偏好存储。
- 「此刻停靠」使用当前路由计算；当前页面的链接标为 aria-current=page，标签／分类／微光详情的所属栏目标为 location。文章详情仅显示「故事书页」，不误把归档标成当前页；未知路径不回显未经处理的地址。
- 链接保持 NuxtLink 和原生修饰键行为；精确可访问名称与说明通过 aria-label／aria-describedby 分离，保持既有「归档」「订阅 · 星光投递所」「社区小约定」契约。沿用现有意图预取配置，目录不要求批量预热。
- 目的地集中在 src/config/navigation.ts；抽屉保留「灵感漫游」、罗盘保留「搜索页」表面名称。订阅现可由抽屉／罗盘找到，页脚补齐友人帐和搜索；友人帐介绍统一为官方工具与文档，不声称互换个人友链。
- 目录仅负责读者发现路径，不参与 sitemap、robots 或 canonical 决策；书桌和搜索的 noindex 边界不变。原始 sitemap.xml 链接位于版权旁，明确区别于 13 个读者目的地。
- 纸图展开 320ms、团子招手 680ms，都是有限 CSS 动画；系统减少动态效果、站内减少动效、环境暂停即时关闭动画和过渡。320px 使用单列站点，较宽手机／平板两列，桌面三条路线并排。

## 已验证

- 新目录与定位单元测试 4 项通过；仅 src/utils/navigation-location.ts 的行、分支、函数覆盖率均为 100%，不代表组件或全项目覆盖率。test:navigation 已加入 check:static。
- 新浏览器测试先在旧页脚确认缺少「散步车站」时失败。实现后的检查发现并修复了两项真实问题：原生提前折叠的水合属性警告，以及 scoped CSS 中不生效的站内动效禁用选择器。
- 测试本身修正了深色主题存储键、手机隐藏罗盘按钮的入口和不存在的标签地址；保持原有业务断言。开发热更新期间曾出现组件节点不匹配，隔离复跑没有复现；等待代码稳定后整组 11 项通过（24.8s、0 retries），没有过滤 mismatch 警告。
- 开发浏览器覆盖：13 个唯一目的地、原生 Enter／Space／Tab 与焦点、折叠不写存储、SPA 导航和正文焦点、页／栏目区别、折叠跨导航保留、抽屉与罗盘新增入口、320px 真实浅深主题、三种动效偏好、脚本前折叠保留与无脚本实际跳转。app 类型检查 exit 0。
- 中文字体子集重新生成：home 126080 bytes／524 字符，site 220472 bytes／806 补充字符。home 仍以既有生产首页快照归类；新增字符已纳入 site 切片，后续可按新的生产首页重新优化归类。

## 生产产物复核

- 停止开发服务后完成 Cloudflare Pages 目标构建，exit 0、耗时 46.3s。构建仍有 PLUGIN_TIMINGS 与 cache-driver.mjs unresolved 转 external 的非失败警告；生成 Worker 中未检出该路径或本机 file:///F:/ 引用。随后用本地 Wrangler Pages Worker 提供 dist；没有提交、推送或部署。
- 生产浏览器主体 **36 项全部通过（1.9m、0 retries）**：本切片 11 项、既有手机导航 7 项、全站动效 13 项、意图预取 3 项、无脚本抓取 2 项。原先可见链接不会预取其它页面，hover／focus 只预热选中页面的检查仍通过。
- 另 **3 项原有契约全部通过（9.5s、0 retries）**：待完成的评论 POST／DELETE 经页脚「归档」离页后，保留令牌所有权且不启动旧页装饰计时器；无脚本从页脚精确名称「订阅 · 星光投递所」进入完整订阅指南。生产相关浏览器合计 **39 项**，未把开发结果重复相加。
- Nuxt app／server 生产类型检查均 exit 0，legacy 的 npm run typecheck 也已收集到 exit 0；Nuxt scaffold 36 个必需文件检查通过。SEO 检查为 30 个 sitemap URL；rendered 检查为 8 个静态 HTML 加运行时集合；Worker smoke 为 30 条 sitemap 路由，另覆盖私有页排除、结构化数据、搜索、OPML、5 组归档和 9 组星图查询及完整池抽签。
- 桌面 1280px 与手机 320px 浅深主题四张图均已实际打开检查。字体 loaded 后截图；手机图片是 .station 组件裁切，响应式几何断言仍在完整 320px 视口运行，浅深色页面 scrollWidth 都为 320px。当前停靠、单列小站、长订阅名称没有裁切或横向溢出；桌面三路线与页脚链接均可见。
- git diff --check exit 0（有工作区既有 LF／CRLF 提示）；变更分析脚本 exit 0，并提示既有多模块变更的文档核对。分析对象包含整个脏工作区，只是辅助检查，不代表本轮修改覆盖了所有先前改动。

最终日志均以 logs/2026-12-06-walking-station- 为前缀：build.log、browser-production.log、contracts-production.log、types-app-production.log、types-server-production.log、types-legacy.log、scaffold.log、seo.log、rendered.log、worker-smoke.log、diff-check.log、change-analysis.log。

视觉证据：[桌面浅色](2026-12-06-walking-station/desktop-light.png)、[桌面深色](2026-12-06-walking-station/desktop-dark.png)、[320px 浅色](2026-12-06-walking-station/mobile-light.png)、[320px 深色](2026-12-06-walking-station/mobile-dark.png)。本轮没有运行整站无障碍审计或整套 release:check，不将相关回归描述为全项目或所有设备验证。

## 文件与边界

- 实现：src/config/navigation.ts、src/utils/navigation-location.ts、nuxt/components/FooterWayfinder.vue，以及 default.vue／MobileDrawer.vue／StarCompass.vue 的局部接入。
- 单元：tests/site-navigation.test.mjs；浏览器：tests/browser/walking-station.spec.ts。开发日志：logs/2026-12-06-walking-station-browser-dev-stable.log；覆盖率：logs/2026-12-06-walking-station-coverage.log；字体：logs/2026-12-06-walking-station-fonts.log。
- 没有新增接口、账户、持久化、分析事件或第三方网络资源。浏览器自动化使用 Chromium 模拟视口，不等于所有浏览器或实体手机验证；本地 Worker 不代表正式域名性能。
