# 星光投递所与 RSS 订阅

`/subscribe` 是面向读者的说明页；`/rss.xml` 继续是阅读器使用的公开全文源。订阅页提供地址复制、手动选择与三步添加指引，页脚、关于页、文章末尾均可进入。复制成功仅代表地址进入剪贴板，读者仍须在自己的阅读器中确认添加。

## 内容与更新

- 完整文章和微光共用一个源，按各自的原始发布日期统一倒序。
- 文章沿用 `createTime` 作为 `pubDate`；编辑文章不会伪装成一篇新文章。频道日期仍反映最新真实内容修改日期。
- 原始 `/article/…`、`/glints/…` 链接和永久 GUID 保持兼容；不因界面更新重置订阅记录。
- 发布节奏不固定，阅读器的刷新频率决定读者何时看到更新。本站此功能不发送订阅邮件，也不申请浏览器通知。

## 配置与发布

公开源地址来自现有 `NUXT_PUBLIC_SITE_URL`（与 canonical 一致），无需新增环境变量、数据库、账号或邮件服务。生产构建仍必须配置真实公开 HTTPS 域名。

默认文件内容模式下，RSS 由 Nuxt 构建预渲染，修改内容后走 GitHub 推送与 Cloudflare 自动部署；已有 D1 文章模式下，保持现有运行时读取、缓存与内容部署约定。不要为订阅页单独开启 D1，也不要重新建库。

`/subscribe` 预渲染为完整 HTML，进入 sitemap 和 llms.txt；站点原有 RSS alternate 自动发现链接继续指向 `/rss.xml`。无 JavaScript 时，地址、RSS 链接、指引和原生拆信/问答仍可使用，复制增强按钮禁用。

## 验证

发布前运行 `npm run release:check`。在最终 Pages Worker 或生产地址上运行 `tests/browser/subscription.spec.ts`，覆盖无脚本可读性、真实 XML/永久链接/全文/混合排序、剪贴板成功与拒绝、超时后的手动复制和迟到回调、键盘操作、320px 深色布局以及系统和站内减少动画设置。

测试地址由 `PLAYWRIGHT_BASE_URL` 设置，已有 Worker 时设置 `PLAYWRIGHT_SKIP_WEBSERVER=1`。`PAGES_URL=… npm run smoke:worker` 会通过 sitemap 验证新页面的初始 HTML、canonical 与结构化数据。
