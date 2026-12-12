# 微光同日纸夹 · 2026-12-12

同一天发布的微光现在会在年历的日期格叠成一枚带数量的手账贴纸；
进入后以日期标题和多条独立永久链接呈现为同日纸夹。单条日期保留
原先的直达微光入口。真实摘要、emoji、发布时间与 API canonical path 均来自原记录。

点击多条日期沿用原生 `#glint-day:YYYY-MM-DD` 链接并进入纸夹；键盘在日期
贴纸上 Enter 后可继续 Tab 到记录链接，修饰键点击遵循浏览器默认行为。直接
打开分享链接时由 Nuxt 默认路由定位日期；旧微光 slug 仍由纸带在展开完成
后定位。纸条通过一次有限的交错描线显影，系统减少动效和站内减少动效、
环境暂停都会关闭动画。全部记录仍在 SSR HTML 中，320px 两种主题可读。

实现提交并已推送至 `master`：`9c9e9ce`、`9d55cd8`。

## 本机验证

- `npm run test:feed`：RSS 5、日历日期分组 4、永久链接身份 4、OPML 6、订阅预览 3，全部通过。
- `npm run test:browser -- tests/browser/glint-calendar.spec.ts tests/browser/glint-scroll.spec.ts tests/browser/glint-projector.spec.ts tests/browser/content-identity.spec.ts`：27/27 通过（53.2 秒）。
- 浏览器验证同日三条、真实 canonical destinations、摘要缺省回退、独立日期、
  多日期组合日历计数、键盘与修饰键、脚本停用后的原生 hash、直接日期分享、
  系统/站内减少动效、320px 双主题无溢出与触控尺寸、全部生产记录的 SSR 日期和链接。
- 前一次测试启动后，Nitro 内存缓存仍返回旧 HTML，产生大量水合差异。清理仓库声明的生成缓存并重新启动后，27 项完整回归通过且新的日历浏览器测试的水合/脚本错误收集均为空。
- `npm run typecheck:nuxt`：通过。`git diff --check`：通过。
- `NUXT_PUBLIC_SITE_URL=https://blog.blackstar.cc.cd npm run build:cf`：Cloudflare Pages 生产构建通过。
- 本地 Pages Worker `npm run smoke:worker`：通过，检查 30 个 sitemap 路由，以及 robots、JSON-LD、文章集合、OPML、5 组归档和 9 组探索查询。
- 本地 Pages Worker `npx playwright test tests/browser/glint-calendar.spec.ts`：7/7 通过，包含生产 SSR 的无 JavaScript 日期链接和直接分享定位。

记录为 2026-12-12 的本机浏览器、Cloudflare Pages 构建和本地 Worker 验证。正式部署与远端 D1 环境未由本地证据覆盖。

