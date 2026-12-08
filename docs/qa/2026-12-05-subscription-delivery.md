# 星光领取台 · 2026-12-05

## 本轮体验

星光投递所把 RSS 地址与 OPML 导入文件做成两张可选择的纸笺。地址页保留完整
复制回执与手动选择；文件页用纸信、蜡封和 .opml 小签说明用途，并可展开查看
实际文件内容、复制 XML 或下载。两种方式通向同一条完整 RSS，不虚构分频道。

## 设计与安全边界

- 原生 radio 与 CSS 控制两张纸的显示；无 JavaScript 时仍能选择、展开和下载。
  水合前读取实际原生选择，再由 v-model 管理表单属性，保留早选且避免属性不一致。
- 切换时只有装饰叶片播放一次 440ms 动画，控制区域保持稳定。系统减少动效、
  站内减少动效与环境暂停均取消纸页和章印动画；原有拆信也支持环境暂停。
- 地址复制沿用 3500ms 等待边界、失败手动选择与真实成功回执。切换方式取消
  旧任务；文件预览收起时重建复制组件，取消待完成任务和过期回执，保持焦点。
- 下载文件只包含公开站名、RSS URL 与主页 URL；不读 localStorage、阅读记录、
  收藏、摘抄或用户上下文，不接受外部地址参数，不请求第三方服务。下载与复制
  都明确还需在阅读器中导入或确认，不宣称已经订阅。
- 标题和属性做 XML 转义，剔除非法 XML 控制字符；界面按文本插值显示，不使用
  HTML 注入。文件不含时间戳，重复下载稳定，预览与下载共用同一生成函数。
- 公开 identity 从既有配置拆出无浏览器全局的模块，旧配置保持同名导出；服务端
  下载无需引入旧 Vite 环境和 window 类型。
- 运行时与静态 routeRules 共用响应头：OPML UTF-8、含 UTF-8 中文文件名的附件、
  nosniff、noindex 和 300 秒公共缓存。文件模式预渲染，D1 模式按现有策略运行。
  不加入 sitemap 页面清单，不新增依赖。
- 格式依据 OPML 2.0 官方规范 https://opml.org/spec2.opml：rss outline 使用
  text、type、xmlUrl 与可选 htmlUrl；仅一条公开 feed。

## 验证

- 开发浏览器新增 13 项、原有订阅回归 10 项全部通过，共 23 项。覆盖真实下载
  与预览一致、五类响应头、公开 feed、无 JavaScript、原生键盘与早选水合、
  地址／XML 复制取消、收起预览、手动复制、320px 双主题、有限动画和三种
  动效偏好。日志：`logs/2026-12-05-subscription-delivery-new-browser-rerun.log`、
  `logs/2026-12-05-subscription-delivery-existing-browser.log`。
- 第一轮测试发现：早选后直接绑定 checked 会有 Vue 水合属性警告；改为
  v-model 后完整复测 13 项通过且无警告。代码复核发现预览收起的任务取消与
  静态附件响应头需补齐，均已修复并加入浏览器验证。
- RSS 5 项、微光身份 5 项与新增 OPML 6 项检查通过，共 16 项；既有分享／
  剪贴板检查 14 项通过。最终 feed 日志：
  `logs/2026-12-05-subscription-delivery-feed-unit-final.log`。
- Nuxt 应用与服务端类型检查均成功。新增下载引入旧 site 配置时最初暴露了
  window／Vite 类型越界；提取纯 identity 模块后服务端检查通过，旧导出保持
  兼容。日志：`logs/2026-12-05-subscription-delivery-types-app-final.log`、
  `logs/2026-12-05-subscription-delivery-types-server-final.log`。
- agent-browser 人工检查桌面及 320px 双主题。领取台局部 axe 4.12.1 两主题
  均为 0 violations、20 passes；1 项 color-contrast incomplete 涉及渐变与
  伪元素，已人工查看截图，不代表整站 WCAG 认证。原始 JSON 见下面目录。
- 字体重新生成：首页 126,080 字节／524 字符，站点 218,012 字节／795 个额外
  字符，与前一轮一致。Nuxt scaffold 与 Pages 构建分流检查通过。
- 旧 Vite 类型检查通过。verify-change 已运行并人工核对关联文件和文档；该
  工具未完整分类 Vue／新增测试，行数显示为 0，不把报告的文档标记视为证据。
- verify-security 目录扫描覆盖 server/routes 6 个文件、src/utils 25 个文件；
  新 route／XML utility 无命中。工具不识别 Vue（components 扫描数为 0），
  新组件由人工核对文本插值、剪贴板、焦点与异步生命周期。单文件输入也得到
  0 扫描数，已保留原始日志并改用目录核实，未据此声称完整安全认证。
- utils 扫描的四个 high 均在未被本轮和当前 Nuxt 引用的旧模块：codeHighlight
  三处为静态模板或受语言名 \w+ 限制的变量；live2d 的旧 showMessage 确有
  未净化外部 HTML 的潜在风险，当前入口没有加载它。本轮未扩大修改这些旧文件。
  扫描及人工追踪结果仅说明本轮订阅执行链的边界，不代表这些旧模块已修复。


生产 Pages Worker 构建通过（Nuxt 4.6.4，3 分 54 秒），SEO 检查覆盖 30 个 URL，
渲染检查覆盖 8 个静态页面与 runtime 集合；Worker smoke 还核验了 sitemap、
robots、私有页、JSON-LD、搜索、文章集合与详情、OPML 附件、5 种归档和 9 种
探索页。日志：`logs/2026-12-05-subscription-delivery-build.log`、
`logs/2026-12-05-subscription-delivery-seo.log`、
`logs/2026-12-05-subscription-delivery-rendered.log`、
`logs/2026-12-05-subscription-delivery-worker-smoke.log`。
- 生产 Worker 浏览器回归共 23 项。首轮通过 21 项；余下两项在生产资源冷加载时
  超过测试等待预算：一项等待懒加载页面更新 URL，另一项等待组件水合。提高这
  两处等待上限后定向复测，导航用例 14.8 秒、
  站内减少动效用例 9.4 秒通过；行为断言没有放宽。日志：
  `logs/2026-12-05-subscription-delivery-production-browser-final.log`、
  `logs/2026-12-06-subscription-delivery-production-targeted-recheck.log`。

## 视觉证据

- [桌面浅色](2026-12-05-subscription-delivery/desktop-light.png)
- [桌面暗色](2026-12-05-subscription-delivery/desktop-dark.png)
- [订阅地址模式](2026-12-05-subscription-delivery/address-light.png)
- [320px 浅色](2026-12-05-subscription-delivery/mobile-light.png)
- [320px 暗色](2026-12-05-subscription-delivery/mobile-dark.png)
