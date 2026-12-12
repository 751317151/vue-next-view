# 留言墙动效偏好一致性 · 2026-12-12

留言墙的便利贴反馈响应系统“减少动效”和站内“柔和动效”：新留言弹入、
收回时图钉摆动、悬停变形，以及列表进入/离开/重排过渡都会停止；偏好变化
在页面打开时即时生效。

“暂停环境动效”遵循设置面板中“暂停星尘、轨道与光晕，保留按钮反馈和阅读
功能”的约定。便利贴的投递、收回与列表过渡继续反馈实际操作。关于页刷新
创作年轮时，等待中的种子摇摆则属于装饰循环，现在会暂停并可恢复；暂停
不取消刷新、不重复发请求，返回的数据仍正常替换完整快照。

## 验证

- 针对留言到达、收回和种子暂停的浏览器用例：3/3 通过。种子用例操作真实移动菜单，验证暂停、恢复、唯一待处理请求和最终快照。
- 已就绪的本地开发服务上运行 `npx playwright test tests/browser/message-letter.spec.ts tests/browser/growth.spec.ts tests/browser/growth-season-dial.spec.ts tests/browser/motion-preferences.spec.ts`：53/53 通过（1.6 分钟），覆盖留言草稿、投递、中文输入、年轮快照、键盘焦点、窄屏、无 JavaScript 和动效偏好。
- `npm run test:message-letter`：19/19 通过。
- `npm run test:motion`：4/4 通过。
- `npm run typecheck:nuxt`：通过。
- `NUXT_PUBLIC_SITE_URL=https://blog.blackstar.cc.cd npm run build:cf`：Cloudflare Pages 生产构建通过。
- `git diff --check`：通过。

首次自动启动开发服务超过 Playwright 的 120 秒启动上限，未进入用例；随后
单独启动并确认就绪，再完成上述针对性与完整回归。这不代表冷启动性能已
解决，也未修改启动超时配置。

记录为本地浏览器与构建验证；不表示已部署至生产环境。
