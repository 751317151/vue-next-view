# 留言墙动效偏好一致性 · 2026-12-12

留言墙的便利贴动画现在会响应系统“减少动效”、站内“柔和动效”和“暂停环境
动效”设置。三种偏好都会停止新留言弹入、收回时图钉摆动、悬停变形，以及
列表进入/离开/重排过渡；偏好变化在页面打开时即时生效。

## 验证

- `npx playwright test tests/browser/message-letter.spec.ts`：18/18 通过，含到达动画与收回动画对站内动效类的即时响应。
- `npm run test:message-letter`：19/19 通过。
- `npm run typecheck:nuxt`：通过。
- `NUXT_PUBLIC_SITE_URL=https://blog.blackstar.cc.cd npm run build:cf`：Cloudflare Pages 生产构建通过。
- `git diff --check`：通过。

记录为本地浏览器与构建验证；不表示已部署至生产环境。
