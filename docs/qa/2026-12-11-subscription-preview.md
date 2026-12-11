# 邮袋预览 · 2026-12-11

## 体验与边界

订阅页在领取台下方展示最近一篇文章和最近一束微光。卡片保留站内的纸页、邮戳和
星光语言，直接链接到真实详情页；摘要限制长度，卡片只消费订阅预览契约，不读取完整
文章正文或微光 HTML。无 JavaScript 时，SSR 产出的链接仍可阅读。

订阅预览接口使用字段白名单并独立处理文章、微光来源失败：空集合表示当前没有内容，
unavailable 表示对应来源不可用。响应设置 cache-control: no-store。静态内容模式继续
预渲染订阅页；D1 内容模式关闭 /subscribe 预渲染并按请求 SSR，确保最新发布内容不会
停留在构建时快照。

## 验证范围

- tests/subscription-preview.test.mjs 覆盖最新排序、并列日期、Unicode 摘要边界、字段
  白名单、正文不外泄、空内容和单来源失败。
- tests/browser/subscription-delivery.spec.ts 覆盖真实内容链接、浏览器不请求完整列表、
  320px 卡片边界和关闭 JavaScript 后的链接可用性。
- npm run test:feed、npm run typecheck:nuxt、git diff --check 通过后再进行完整浏览器
  回归；生产构建仍需在目标 Pages 环境复核。

