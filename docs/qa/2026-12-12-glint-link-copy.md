# 微光链接复制 · 2026-12-12

微光详情页改用站内 `CopyTextAction`。复制成功后显示「链接收好啦 ✦」；
剪贴板不可用、拒绝权限或等待超时会提供已选中的手动复制框，保留当前页面。
原实现失败时跳转到永久链接，没有提供复制结果或手动出口。
返回微光列表的入口同时调整为至少 44px 高。实现提交为 `fb5fee8`。

## 本机验证

- `npm run typecheck:nuxt` 退出 0。
- `node --experimental-strip-types --test tests/clipboard.test.mjs`：4 / 4 通过，
  覆盖成功、API 缺失／拒绝、超时与取消信号。
- `npm run test:browser -- tests/browser/glint-detail-sharing.spec.ts`：2 / 2 通过。
  使用真实 `/api/glints` 内容检查复制的地址等于页面 canonical；拒绝权限时检查
  手动内容、焦点、全文选中与同一份浏览器文档保留，避免仅比较路径漏掉刷新。
- 首轮浏览器执行等待 Nuxt 启动超时；手动启动服务后，冷启动模块加载又超过
  默认断言期限。测试改为最多等待 30 秒供复制按钮完成水合，并使用组件实际的
  成功提示文案；最终重跑通过。未将首轮失败视为通过。

## 正式域名复核范围

`https://blog.blackstar.cc.cd` 的 `smoke:worker` 直连出现 `fetch failed`，
Node 报告 `UND_ERR_CONNECT_TIMEOUT`；启用 `NODE_USE_ENV_PROXY=1` 后仍有
请求达到脚本的超时限制，完整巡检未通过。

PowerShell 对 `/robots.txt` 的单点请求返回 HTTP 200、2917 字节；启用环境代理
后的 Node 单点请求也返回 200。这些只证明该文件可访问，不证明 30 条路由、
正式 D1 binding 或这次改动已经部署并验证。
