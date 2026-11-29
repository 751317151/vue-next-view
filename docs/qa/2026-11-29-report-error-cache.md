# 私有举报错误响应缓存修复 · 2026-11-29

## 线上现象与原因

已发布的 `77d820a` 在正式域名与部署专用地址均返回业务 JSON 404，正文为
“找不到这条内容，或它已不再显示”，但 Cache-Control 为 no-cache；同端点的
415 和403均为 no-store。这不是静态404页面，也不是仅正式域名上的规则差异。

当前 Nitro 2.13.6 的生产默认错误处理器会无条件把404改为 no-cache，覆盖
接口预先写入的 no-store。该错误分支直接发送并结束响应，H3 随即退出，
不会执行 beforeResponse；因此不能依赖常规响应hook修复它。

原本的55项 HTTP检查覆盖了缺失目标及跨文章404的状态码，但仅边界拒绝
检查了缓存头。补充断言后，旧构建在 Missing report target 的 no-store
检查中稳定失败；正式域名运行新增的公开验收脚本也在同处失败。

## 修复范围

新增局部 Nitro 错误处理器，仅匹配 `/api/community/reports`，兼容query与
末尾斜杠。复用框架提供的 defaultHandler，保留错误状态、JSON正文、生产
错误脱敏和安全头，只把最终发送的缓存头恢复为 no-store。

在 nitro:config 阶段前插处理器，保留 Nuxt 已注册的默认 HTML/JSON错误链。
处理器绝对路径规范为正斜杠，避免 Windows反斜杠在 Nitro生成的模块导入中
变成转义字符；原始路径方案已被本地构建明确拒绝，规范化后构建通过。

新增 `npm run smoke:community:public`，可针对部署专用地址或正式域名运行。
它要求共享 D1 与来源保护已启用，使用不存在的随机前缀留言ID探测404，
另检验HTML Accept、query、尾斜杠、422、400、415、403及413。所有请求
都应被拒绝，不举报读者内容、不创建测试记录。该命令写入运营手册供重复验收。

## 发布前验证

- 旧构建红测试：隔离 Worker检查及正式域名公开检查均检出404缓存头错误。
- 修复后 `npm run smoke:comments` 通过59项 HTTP契约，仍使用隔离本地
  D1的125个评论样本/7页，保留真实留言、评论、回信、举报写入与清理检查。
- 404、422、429和503现在与400、403、413和415一并检查 no-store、
  JSON状态、安全头及无生产stack泄漏；query、尾斜杠和HTML Accept均覆盖。
- 无关API仍走默认 JSON 404/no-cache，无关网页仍返回 Nuxt HTML404。
- 最终 `npm run release:check` 通过，包含单元/静态检查、旧版Vue和Nuxt
  app/server类型检查、生产构建、29条sitemap地址和11个预渲染HTML检查。

## 发布验收

沿用 GitHub master push 触发 Cloudflare Pages自动部署，核对提交SHA与
部署状态，再对正式域名运行 smoke:community:public、smoke:worker以及
关闭JavaScript的爬取用例。正式域名HTTP请求不创建生产测试留言或举报；
实际举报写入、去重、限流与密钥缺失503仍在隔离本地 D1中验证。

本次不改变密钥、D1绑定或数据库结构。长期产品目标仍进行中。
