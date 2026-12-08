# 随读书签 · 2026-12-05

## 本轮体验

将文章页分散的桌面固定目录与手机页首目录，统一为正文前的一张纸签。
纸签有撕边、虚线装订线、章节编号、纸层阴影与分段刻度；展开后可以直接
挑选正文中的真实小节，左右箭头可前往相邻章节。刻度表示章节位置，
不作为阅读完成率或阅读时长。

纸签只在正文区域内停靠，正文结束后自然离开视口。它根据导航的固有高度
留位，中等宽度导航换行也不会与纸签重叠；收起导航时不改变书签的位置。
目录按当前上下方的实际空间选择展开方向和可滚动高度。小于 480px 高度的
横屏恢复文档流内的折叠目录。手机、桌面共用同一份目录和交互状态。

## 设计与状态约定

- 沿用现有 Markdown 提供的 h2/h3 ID，不重算章节身份，不增加 API 请求。
- 原生 details 和章节链接包含在 SSR HTML 内。无 JavaScript 时纸签留在文档流，
  可以展开、阅读并跳转全部章节；实时编号和相邻章节更新属于客户端增强。
- 普通章节激活收起目录，并将焦点交给对应标题。临时 tabindex 在标题失焦或
  组件卸载时恢复；组合键点击保留浏览器行为。Escape 关闭目录并返回 summary。
- 原生锚点负责滚动与历史，不再由目录的 replaceState 覆盖历史；文章实例仍
  按 route.path 保持，章节切换保留评论草稿。
- scrollspy 通过 requestAnimationFrame 合并；窗口 resize 和正文 ResizeObserver
  更新布局后的当前位置。自动跟踪只更新编号与 aria-current，不改 hash、不聚焦
  控件，也不新增阅读足迹写盘。阅读足迹继续使用原有记录规则。
- 正文标题的 scroll-margin-top 与书签判定线共用落位；恢复阅读和标题永久
  链接同样避让书签。摘抄工具只在纸签实际停靠时增加顶部避让。
- 印墨与展开反馈仅持续 200–280ms。系统、站内减少动效和环境暂停均取消动画；
  站内减少动效同时覆盖 html 的原生平滑滚动。
- 不改变文章 canonical、正文、Article JSON-LD、公开路由或本地读者数据格式。

## 验证

- 最终浏览器回归 38 / 38 通过：新纸签 13 项、摘抄 18 项、文章代码操作
  7 项。涵盖 SSR、无 JavaScript、键盘与 Escape、原生历史、临时标题焦点、
  评论草稿、正文停靠边界、目录展开空间、900px 换行导航、320px 窄屏、
  短横屏、系统／站内减少动效与环境暂停。日志：
  `logs/2026-12-05-reading-waypoint-final-gate.log`。
- 另两项既有场景回归通过：手机与桌面书签布局、章节／结尾与两条阅读恢复
  路径的动效设置。日志：
  `logs/2026-12-05-reading-waypoint-mobile-motion-final.log`。
- Nuxt 应用和服务端 TypeScript 检查均成功退出；应用检查在最终动态锚点
  偏移与静态边界说明修改后重新执行。
- 浅／暗主题的展开目录局部 axe 4.12.1 检查均为 0 violations、14 passes，
  保留 1 项 color-contrast incomplete（伪元素背景与纯符号无法自动判定）。
  已人工目视检查；该局部结果不代表完整 WCAG 认证。前后章节到达边界时
  使用静态文字说明，装饰箭头从辅助技术中隐藏。原始 JSON 随截图保存。
- 字体已重新生成：首页切片 126,080 字节／524 字符，站点切片 218,012
  字节／795 个额外字符，与上一轮大小相同。
- `git diff --check` 通过。变更分析与人工交叉复核完成；分析脚本未完整
  统计 Vue 与未跟踪文件，也未实际证明 DESIGN.md 存在。此轮设计决策记录
  在本文件，并已同步 README 与 Nuxt 实现计划。
- `npm run build:cf` 成功，Nuxt 报告耗时 3 分 49 秒；日志：
  `logs/2026-12-05-reading-waypoint-build.log`。构建保留既有插件计时与
  Windows Nitro `cache-driver.mjs` file URL 解析警告；最终 Worker JavaScript
  中没有 `file:///F:` 或 `cache-driver.mjs` 引用。
- 公共 SEO 检查通过：30 条 sitemap URL。渲染检查通过：8 个静态 HTML
  与运行时集合，归档和星图保持请求时渲染。
- 对最终 `dist` 启动本地 Pages Worker 后，文章返回 HTTP 200。原始 HTML
  含 4 个真实章节锚点、对应正文标题、静态边界说明、规范 canonical 与
  BlogPosting JSON-LD；没有客户端 `is-ready` 状态或旧版目录。证据：
  `logs/2026-12-05-reading-waypoint-production-html.log`。
- 在生产 Worker 上再跑纸签全套：13 / 13 通过，52.1 秒；包括无 JavaScript
  与水合错误检查。日志：
  `logs/2026-12-05-reading-waypoint-production-browser.log`。
- 额外全站爬虫检查发现并修正一处既有校验误报：正文行内代码的 `<h1>`
  字面量会被验证脚本当成 HTML。现在保留类型、长度与字段白名单限制，并
  将星图摘要与公开文章列表投影核对；同样应用孤立代理字符清理，避免 emoji
  截断误报。内容、摘要生成与 Vue 文本插值不变，并补充代码字面量回归案例。
- 修正后 `npm run test:explore` 的 14 项公开数据与 3 项星图几何检查均通过。
  最终 `npm run smoke:worker` 全部通过：30 条 sitemap 路由、robots、私有页
  排除、文章／分类结构化数据、服务端搜索、文章集合／详情契约、5 组归档与
  9 组星图查询及完整候选池抽签。日志：
  `logs/2026-12-05-reading-waypoint-worker-smoke-final.log`。

## 视觉证据

| 场景 | 浅色 | 暗色 |
| --- | --- | --- |
| 桌面阅读 | [查看](2026-12-05-reading-waypoint/desktop-light-reading.png) | [查看](2026-12-05-reading-waypoint/desktop-dark-reading.png) |
| 手机阅读 | [查看](2026-12-05-reading-waypoint/mobile-light-reading.png) | [查看](2026-12-05-reading-waypoint/mobile-dark-reading.png) |

[手机浅色目录](2026-12-05-reading-waypoint/mobile-light-chapters.png) ·
[900px 换行导航](2026-12-05-reading-waypoint/tablet-wrapped-header.png) ·
[320px 阅读](2026-12-05-reading-waypoint/narrow-dark-reading.png) ·
[320px 展开目录](2026-12-05-reading-waypoint/narrow-dark-chapters.png)

[浅色 axe 原始结果](2026-12-05-reading-waypoint/a11y-light-open.json) ·
[暗色 axe 原始结果](2026-12-05-reading-waypoint/a11y-dark-open.json)

## 本地验证说明

开发服务曾保留修改前的文章 SWR HTML，导致旧 SSR 与新客户端代码水合不匹配。
核对原始响应后，仅清理 `.nuxt/cache/nitro/routes/_/article*.json` 生成缓存，
确认响应包含新纸签、不再包含旧目录，再执行正式回归。生产路由缓存策略未修改。

最终 4173 预览使用本地 Pages Worker，直接读取生产 `dist`，无热更新。首次
启动的检查端口冲突以自动端口解决；无打包启动不支持当前产物所需的 unenv
别名，因此使用项目默认打包流程。启动日志：
`logs/2026-12-05-reading-waypoint-production-preview-final.log`。

## 范围

仅修改本地工作区，保留此前未提交成果，未提交、推送或部署。
