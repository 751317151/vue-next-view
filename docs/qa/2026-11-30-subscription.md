# 星光投递所发布验收 · 2026-11-30

## 本轮范围

- 新增 `/subscribe`：原生可拆信封、全文 RSS 地址、三步添加说明、原生问答。
- 接入页脚、关于页和文章末尾，保留 `/rss.xml` 与站点原有 RSS alternate 自动发现。
- 复制成功只显示“地址已复制”；权限拒绝/不可用/3.5 秒未响应时选择可手动复制的地址。迟到结果与卸载不更新当前界面。
- 文章和微光按原始发布日期混合倒序，同日以永久链接稳定排序；原 GUID、全文、发布日期保持兼容。
- 显式为预渲染 RSS 设置 Content-Type 与缓存响应头，让 Pages 静态文件和运行时输出一致。
- 订阅页加入预渲染、sitemap、llms.txt、WebPage/DataFeed 元数据，更新文楷字体切片。

没有新增账号、邮件服务、数据库、依赖，也没有修改 D1 生产数据。

## 自动检查

- `npm run release:check` 通过，包含新增 `npm run test:feed` 的真实 RSS handler 测试 **5/5**。
- 最后响应头/布局调整后再次构建，通过 `validate:seo`（30 条 sitemap URL）、`validate:rendered`（12 页）、`typecheck:nuxt`。
- 最终干净 Pages Worker：`tests/browser/subscription.spec.ts` 与 `no-javascript-crawl.spec.ts` 共 **12/12**。覆盖真实 RSS XML 解析、全部公开文章与微光、全文存在、GUID 与日期、混合排序、频道日期、RSS MIME/缓存头、无 JS 指引/拆信/问答、剪贴板成功/拒绝/缺失/超时/迟到回调/卸载、键盘、320px 深色、系统与站内减少动画。
- 最终干净 Worker 的关于页与文章末尾导航测试显式监听 hydration mismatch 和 pageerror，未发现异常。早期 dev 日志中的旧 SSR 页脚/文章热缓存不一致不作为发布验收结果。
- `npm run smoke:worker` 对 **30 条** sitemap 路由通过：初始 HTML、canonical、结构化数据、robots、私有页排除、无脚本搜索与文章集合边界。

## 视觉与可用性

手动浏览器实测复制确实写入剪贴板，显示地址回执后仍提醒读者到阅读器确认添加。拆信展开后无内容相互遮挡。320px 下页面 `clientWidth = scrollWidth = 320`，地址框可选中并手动复制；没有横向溢出。

新页面范围 axe 4.12.1 浅色/深色各 23 项通过、0 项确定违规、1 项对比度需人工判断（渐变背景使引擎不能自动确定底色）。本轮使用较深的玫瑰色文字并检查实际渲染；该抽查不代表全站 WCAG 认证。

- [桌面浅色拆信](./2026-11-30-subscription/desktop-light.png)
- [320px 深色、减少动画](./2026-11-30-subscription/mobile-dark-320.png)

详细命令输出保存在本地忽略目录 `.wrangler/subscription-*.log` 与 `.wrangler/subscription-a11y-final-*.json`。发布后按对应 Git SHA 确认 Cloudflare 的 `github:push` 生产部署，再执行生产只读浏览器与爬虫验收；回执保存在本地忽略目录。
