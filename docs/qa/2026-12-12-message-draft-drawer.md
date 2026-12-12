# 留言板本机草稿匣 · 2026-12-12

留言编辑器会在停止输入后把未投递的称呼和正文写进当前浏览器的本地存储，
离开留言页或刷新后可继续编辑。界面明确说明内容不会上传，并提供“清空草稿”
操作。成功投递或清空正文后会移除本机副本；存储不可用时保留编辑器内容，
并提示读者先复制文字。水合前已输入的原生表单内容优先恢复，不被更早的草稿覆盖。

实现限制草稿称呼为 20 字、正文为 500 字；解析时拒绝损坏或超限内容。
草稿只由客户端代码读写，不进入 API 请求或服务端渲染数据。

## 验证

- `npm run test:message-letter`：19/19 通过，包含草稿边界、损坏数据和存储失败场景。
- `npx playwright test tests/browser/message-letter.spec.ts`：16/16 通过，验证水合前输入、刷新恢复、手动清空、成功投递后清除，以及既有留言体验。
- `npm run typecheck:nuxt`：通过。
- `NUXT_PUBLIC_SITE_URL=https://blog.blackstar.cc.cd npm run build:cf`：Cloudflare Pages 构建通过。
- 本地构建产物 `npm run smoke:worker`：通过，30 个 sitemap 路由及路由、SEO、文章、归档与探索检查通过。
- 本地 Pages Worker 浏览器回归：草稿刷新恢复与清空 1/1 通过。

记录为本地测试证据；不表示已经部署到生产环境。
