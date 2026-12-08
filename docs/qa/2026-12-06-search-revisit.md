# 寻星回访小票 · 2026-12-06

## 本轮体验

寻星事务所新增「最近线索」：主动提交过的搜索词成为带编号、齿孔和小夹子的
回访小票。点击可重新寻找，默认回到全部内容、相关排序和第一页。印记播放一次
320ms 反馈，链接与清除按钮的点击区域保持稳定。桌面自适应排列，移动端两列。

输入框内 Esc 清空草稿并保留焦点；中文输入法组合、修饰键和已处理事件不受干扰。
原有 Ctrl/⌘K 与 / 继续打开全站星海罗盘。清空最近线索后焦点回到输入框，成功
回执与失败说明分别呈现。

## 数据与交互边界

- 只记录明确提交和普通激活的回访。草稿、直接打开 URL、刷新、筛选和分页不
  自动记录；修饰点击和已阻止的点击不调整顺序。回访链接关闭预取。
- 规范化空白，最多 120 个 Unicode 字符；大小写不敏感去重，保留最新拼写，
  新到旧最多 5 条。数组只接受字符串，损坏、对象或过大的存储返回空列表。
- 历史保存在单独的 localStorage key `blackstar-search-history`；页面局部 ref
  不进入 SSR payload。代码审查核实 API 和回访链接只带当前 q 及搜索选项，
  不发送整份历史。界面按文本插值显示，不插入 HTML。
- 每次写入前重新读取磁盘；跨标签页 storage 事件同步界面。写入配额失败时
  保存本页临时词及上次磁盘快照；仅磁盘未变化时合并本页状态，其他标签页的
  清空或改写优先。普通 localStorage 读写没有跨标签页事务保证。
- 读取受限时搜索仍可使用；清除失败不声称已删除磁盘记录，保留重试入口。
  卸载时移除监听并关闭写入，避免迟到导航在离开页面后记录。
- 系统减少动效、站内减少动效和环境暂停均取消印记和颜色过渡。未增加依赖、
  服务端接口或第三方请求。

## 开发验证

- 新 utility 先因缺失模块出现红灯，初版 6 项通过。追加连续配额失败用例后
  复现旧临时词丢失，再用磁盘基线修复。搜索与历史 utility 共 25 项通过；
  search-history 行/函数覆盖率 100%，分支 94.29%。另有 4 项真实路由搜索
  合约测试。最终日志为 `logs/2026-12-06-search-revisit-unit-final.log` 与
  `logs/2026-12-06-search-revisit-search-page-recheck.log`。构建并行期间 mixed
  路由探针曾超过自身 30 秒子进程上限；构建结束后原样重跑 4 项全部通过。
- 浏览器覆盖新增 12 项和原有卷宗 8 项。初轮发现 NuxtLink 内部先阻止默认事件，
  导致普通回访未调整顺序；改用捕获处理器后 18 项完整通过。追加配额与动效
  用例后 19 项通过，1 项因测试在手机视口寻找桌面环境按钮超时；该用例改用
  桌面视口后定向通过，未放宽行为断言。日志：
  `logs/2026-12-06-search-revisit-browser-dev-final.log`、
  `logs/2026-12-06-search-revisit-browser-dev-complete.log`、
  `logs/2026-12-06-search-revisit-motion-dev-final.log`。
- 覆盖提交、去重上限、刷新/分享不记、键盘回访及修饰点击、Esc/IME、罗盘、
  禁止存储、连续配额失败、清除失败、双标签同步、清除后不复活、长词、
  XSS 字面文本、320px 双主题与三种动效偏好。
- agent-browser 检查真实内容的桌面与 320px 双主题；局部 axe 4.12.1 两主题
  均为 0 violations、14 passes，1 项 color-contrast incomplete 涉及伪元素和
  渐变背景，另经视觉检查；该结果不代表整站无障碍认证。
- 编辑期间旧浏览器文档受到 HMR 影响出现 Vue transition 的空节点错误；重新
  打开文档后真实搜索正常。最终截图在重新打开和稳定显示后保存。
- 应用与服务端类型检查通过；字体重新生成：首页 126,080 字节/524 字符，
  站点 218,176 字节/796 个额外字符。

## 生产验证

- `build:cf` 成功，Nuxt 4.6.4 / Nitro 2.13.6 / Vue 3.5.45；耗时 10 分 59 秒，
  主要为本机准备与打包阶段。开发服务在构建前已停止。产物与本轮代码一致。
- 生产 Pages Worker 新增回访与原有卷宗 20 项一次通过；另有移动伴侣/抽屉/
  搜索/路由焦点 1 项、关闭 JavaScript 的首页/搜索/文章爬取 1 项通过，共 22 项。
  回访 suite 对每个场景同时断言无 pageerror，生产导航未复现编辑期的 HMR 错误。
- SEO 验证覆盖 30 个 sitemap URL，渲染验证覆盖 8 个静态页面及 runtime 集合。
  Worker smoke 通过 30 个页面、robots、私有页排除、文章与分类 JSON-LD、
  搜索首屏、文章集合/详情、OPML、5 种归档和 9 种探索地址。
- Nuxt scaffold、Pages 构建分流检查与 `git diff --check` 通过。verify-change
  已运行并人工核对本轮组件、composable、utility、测试和说明；工具的扩展名
  分类未覆盖 Vue，增删行数显示 0，文档状态标记不作为完整性证据。
- 本地 Wrangler 有 unenv sideEffects 和生成代码 duplicate payload key 警告，
  Worker 正常启动且以上浏览器、SSR 检查通过；本轮没有改写依赖或生成代码。

日志：`logs/2026-12-06-search-revisit-build.log`、
`logs/2026-12-06-search-revisit-production-browser.log`、
`logs/2026-12-06-search-revisit-mobile-production.log`、
`logs/2026-12-06-search-revisit-nojs-production.log`、
`logs/2026-12-06-search-revisit-worker-smoke.log`、
`logs/2026-12-06-search-revisit-seo.log`、
`logs/2026-12-06-search-revisit-rendered.log`。

## 视觉证据

- [桌面浅色](2026-12-06-search-revisit/desktop-light.png)
- [桌面暗色](2026-12-06-search-revisit/desktop-dark.png)
- [320px 浅色](2026-12-06-search-revisit/mobile-light.png)
- [320px 暗色](2026-12-06-search-revisit/mobile-dark.png)
- 局部 axe 原始报告：同目录 `axe-light.json`、`axe-dark.json`。
