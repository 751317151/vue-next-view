# 微光分享链接的滚动归属 · 2026-12-12

有效的旧分享链接 `/glints#微光名称` 会在年历切成清单后展开纸带。
修复前，浏览器记录到同一次导航先由路由调用 `window.scrollTo`，
约 368ms 后再由折页调用 `scrollIntoView({ block: 'center' })`，形成重复定位。

现在这些片段由 `GlintStrip` 在折页完成后统一定位。
其他路由仍调用当前安装的 Nuxt 默认滚动实现，保留文章章节、普通换页、
清除片段和历史位置恢复。项目模块通过 `pages:routerOptions` 注册选项，
并将框架已经解析的默认选项提供为别名，避免复制框架代码或在插件初始化时被覆盖。

实现已推送至 `master`：`8810dcb`、`e234293`。
首次提交后的验证发现选项未被当前显式 `srcDir` 配置自动载入，并发现语法错误；
第二个提交修正注册和语法后，实际记录只剩展开后一次居中定位。

## 开发环境

- `npm run typecheck:nuxt`：通过。
- `npm run test:browser -- tests/browser/glint-scroll.spec.ts tests/browser/content-identity.spec.ts tests/browser/glint-strip.spec.ts tests/browser/reading-waypoint.spec.ts tests/browser/reading-return.spec.ts`：43/43，通过（1.3 分钟）。
- 补充站内减少动效后，定向运行 `glint-scroll.spec.ts` 与 `glint-projector.spec.ts`：5/5，通过（13.2 秒）。
- 检查覆盖：分享直达、同文档切换、历史后退、跨页分享、展开完成时机、普通页面顶部复位、
  历史滚动恢复、系统及站内减少动效、原始五条微光身份、无 JavaScript 正文、
  键盘操作、连续开合、窄屏双主题、停泊书签、摘抄返回、原生章节与焦点。

## 生产构建与本地 Pages Worker

- `NUXT_PUBLIC_SITE_URL=https://blog.blackstar.cc.cd npm run build:cf`：通过（1 分 27 秒）。
- `npm run validate:pages`：4 个构建入口场景通过。
- `npm run validate:rendered`：8 个静态页面及运行时集合检查通过。
- `npm run smoke:worker`：本地 Worker 的 30 条 sitemap 路由、爬虫文件、搜索、
  集合与详情契约、OPML、5 种归档和 9 种探索变体检查通过。
- `PLAYWRIGHT_BASE_URL=http://127.0.0.1:8789 PLAYWRIGHT_SKIP_WEBSERVER=1` 下，
  定向运行微光定位、分享文章章节、章节历史导航：6/6，通过（14.4 秒）。
- 最后调整测试探针的重载类型后，微光定位 4 项再次全部通过（9.1 秒）。

预渲染页面恢复带片段的真实 URL 前会临时恢复无片段路径，框架会调用一次 `top: 0`。
生产测试单独要求该调用的起始位置等于目标位置（没有实际位移），随后只允许一次纸带定位；
同文档和跨页分享仍严格检查没有额外的路由滚动。Pages 还会补上目录尾斜杠，
测试接受 `/glints` 和 `/glints/`。

构建保留 Nitro cache-driver 外置提示、构建回调耗时提示；本地 Wrangler 保留
`node:process` 无副作用导入和生成代码重复 `payload` 属性提示。测试中刻意输入的畸形片段
仍有路由解码警告。这些均未导致上述检查失败。

本轮证据来自本机开发服务和生产产物的本地 Worker，不代表正式 Pages 部署或正式 D1 binding 验证。

