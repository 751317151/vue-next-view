# 社区小管家：留言与评论运营

站主在项目终端运行，沿用 Wrangler 的 Cloudflare 账号授权。它不创建公开管理 API，
不把账号凭证或管理员令牌放进前端，也不改变读者的匿名发布方式。
新克隆先运行锁定依赖安装，再按需要运行已有的 Wrangler 登录流程。

## 举报表首次启用

旧 D1 数据库需要先应用一次加法迁移；新数据库按 server/database/schema.sql 初始化时已包含举报表。
迁移不复制现有留言或评论：

~~~powershell
npx wrangler d1 execute blackstar-messages --remote --file server/database/migrations/0002-community-reports.sql
~~~

举报只接受仍可见的留言或评论，待处理期间同一来源对同一目标重复提交会合并为幂等成功，
每个来源每小时最多新建5条举报。部署前必须为 Cloudflare Pages 项目配置至少32字符的
REPORT_HASH_SECRET；生产与 Preview 环境分别配置。下面在进程内生成随机值，并通过标准输入
交给 Wrangler，不会打印密钥或把它写进仓库、命令行参数、聊天：

~~~powershell
foreach ($reportEnvironment in @('production', 'preview')) {
  $reportSecret = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
  $reportSecret | npx wrangler pages secret put REPORT_HASH_SECRET --project-name <pages-project-name> --env $reportEnvironment
  Remove-Variable reportSecret
  if ($LASTEXITCODE -ne 0) { throw '举报密钥配置失败，请先核对环境' }
}
~~~

来源标识使用该密钥进行 HMAC-SHA-256，不保存原始 IP；轮换密钥会重置举报限流和待处理重复合并窗口。
系统只信任 Cloudflare 的 cf-connecting-ip 或直接连接地址，不读取访客可伪造的
x-forwarded-for。目标正文不会复制到举报记录，补充说明最多500字符，并仅在站主私有
inspect 命令里显示。请提醒访客不要在说明中填写个人敏感信息。没有可用来源地址或密钥时，
举报接口会返回服务暂不可用，不会降级为无保护写入。

接口只接收 application/json，拒绝显式跨站来源，解析前检查实际请求字节数，上限8 KiB。
当前 Nitro Pages 适配器可能在调用接口前已缓冲请求，因此这个限制约束接口内解码和 JSON
解析，不等同于边缘层的请求流量限制。成功和重复举报均只返回 {ok:true}，不公开去重状态。

## 私有举报审核

~~~powershell
# 只列出待处理举报；结果不含补充说明或来源哈希。
npm run community -- reports list --remote

# 查看单条举报的私有补充说明。
npm run community -- reports inspect --id <report-id> --remote

# 默认只预览。确认处理后，显式添加 --apply。
npm run community -- reports resolve --id <report-id> --outcome resolved --remote
npm run community -- reports resolve --id <report-id> --outcome resolved --remote --apply
~~~

--outcome resolved 表示已处理，dismissed 表示不成立或无需处理。处理只允许从
pending 转入终态，并使用 compare-and-set 防止并发覆盖。举报审核本身不会自动隐藏
目标内容；如需隐藏，继续使用下方留言/评论审核命令。所有操作默认本地 D1，线上需显式
带 --remote。

## 先查看，再处理

所有命令默认只访问本地 D1。下面的线上示例明确带有 --remote；操作的是
当前 wrangler.toml 中 MESSAGE_DB 绑定的 blackstar-messages。
每次结果都会输出 mode、binding 和配置文件绝对路径，请核对目标。

~~~powershell
# 查看所有文章的最近20条评论（包含已隐藏的记录）。
npm run community -- list --kind comment --remote

# 按文章、可见状态查看；留言墙使用 --kind message，不接受 --article。
npm run community -- list --kind comment --article nuxt4-seo-checklist --status hidden --remote
npm run community -- list --kind message --status visible --remote

# 精确检查一条评论。将 <record-id> 换成上一步返回的 id。
npm run community -- inspect --kind comment --article nuxt4-seo-checklist --id <record-id> --remote
~~~

列表只返回内容、日期、状态和线程关系，不返回 delete_hash 或 ip_hash。
limit 为1–100，默认20。结果中 nextCursor 非空时，将它原样传入
--before <nextCursor> 继续翻页；改变 kind、status 或 article 后从第一页开始。
同一时间戳按 id 排序，隐藏边界记录也不影响游标继续前进。

## 可逆的隐藏与恢复

~~~powershell
# 不加 --apply 只预览，不更新任何记录。
npm run community -- hide --kind comment --article nuxt4-seo-checklist --id <record-id> --remote

# 核对目标与原文后，执行隐藏。留言墙对应 --kind message，无需 --article。
npm run community -- hide --kind comment --article nuxt4-seo-checklist --id <record-id> --remote --apply

# 恢复同一条记录。
npm run community -- restore --kind comment --article nuxt4-seo-checklist --id <record-id> --remote --apply
~~~

- 隐藏只把 status 从 visible 改成 hidden；恢复反向操作。它们不删除记录，
  不改时间、正文、删除令牌哈希或来源哈希；重复执行相同状态是 unchanged。
- 评论必须同时匹配文章 slug 和记录 id，留言与文章评论分别操作自己的表。
- 更新时再次匹配读取到的状态、内容和线程关系。如果其间发生撤回、改动或提升，
  工具不会覆盖这些变化，也不会重新创建已经删除的记录。
- 根评论隐藏后，可见回信仍可阅读，但不会显示必定失败的回复按钮。
  数据库保留原 parent_id；根恢复后，新请求会自动把回信重新连接到它。
  独立隐藏的回信不会随根恢复而公开。
- 隐藏记录仍计入发布频率限制。作者仍可凭自己的令牌真正撤回它；
  这种物理撤回不可通过 restore 复活，读者的其他回信则永久提升为顶层。
- 已打开的评论区没有轮询，分页采用追加合并。审核后须刷新页面查看完整新状态；
  恢复到已翻过游标区间的旧纸条，也需要刷新才能补见。审核不等于实时推送或清除
  读者已经看到、复制或缓存在其设备上的内容。

结果只有 outcome: applied 才确认这次写入成功。若命令超时、网络中断或返回
不确定错误，先用 inspect 检查当前状态，避免盲目重试。

## 私有 SQL 备份

~~~powershell
# 默认本地备份；需要线上备份时显式添加 --remote。
npm run community -- backup
npm run community -- backup --remote
~~~

工具调用项目安装的 wrangler d1 export，备份该绑定数据库的全部表结构和数据，
保存到配置目录的 .backups/community/。文件名包含 local/remote、时间与随机后缀，
不会覆盖已有备份；输出文件绝对路径、字节数及 SHA-256，不向终端打印 SQL 正文。
计算摘要时流式读取文件，不把整库一次读入内存。

备份保留恢复所有权所需的删除令牌哈希和来源哈希，应作为私有数据妥善保管，
不要发到 issue、聊天或公开存储。默认目录已被 Git 忽略；若用 --config 指向其他
项目，须为那个项目自己的 .backups/ 配置忽略规则。它不是加密备份，也不会上传到
站点 public/。需要异地副本时，使用自己的受控加密存储。

Cloudflare 官方说明：导出运行期间会阻塞其他数据库请求。因此线上备份应在
低流量时间主动执行；本工具没有自动定时备份，也不会在每次审核时阻塞数据库。

## 恢复演练与真实事故

先在空的、隔离的本地 D1 配置中演练，切勿直接把完整 SQL 导入仍在使用的生产库。
将以下路径替换成自己的隔离配置及备份文件：

~~~powershell
npx wrangler d1 execute MESSAGE_DB --local --config <isolated-wrangler.toml> --file <private-backup.sql>
npm run community -- list --kind comment --local --config <isolated-wrangler.toml>
npm run community -- list --kind message --local --config <isolated-wrangler.toml>
~~~

核对文章 slug、数量、可见状态、根/回信关系，并用隔离环境验证原作者令牌的撤回。
完整 SQL 导出文件用于空库恢复，不是会合并任意现有数据的迁移脚本。
真实生产事故应先停止写入、保留当前副本，并核实 D1 Time Travel 可用时间点；
恢复数据库会影响备份之后的留言，代码回滚也不会回滚数据库。
本工具提供可验证备份和可逆审核，不提供一键覆盖生产库的入口。

## 回归验证

~~~powershell
npm run test:community
npm run smoke:community
npm run smoke:comments
~~~

test:community 对真实 SQLite 执行生产查询，覆盖参数、游标、私有字段、
SQL 引号、精确作用域与并发保护。smoke:community 创建两套一次性本地 D1，
通过真正的 Wrangler 和本工具执行预览、隐藏、恢复、分页、导出及空库导入，
逐行比较包括哈希在内的完整记录；成功后清理自有临时目录，失败时保留本地诊断。
它不接受目标参数，也不访问远端 D1。smoke:comments 则在独立本地 Worker 中
检查读者实际得到的 API，包括隐藏/恢复后的评论线程和可回复能力。

GitHub push 触发 Pages 自动部署成功后，核对部署提交 SHA，再对正式域名执行：

~~~powershell
$env:PAGES_URL='https://blog.blackstar.cc.cd'
npm run smoke:community:public
npm run smoke:worker
~~~

smoke:community:public 检查共享 D1 是否启用，并使用带随机前缀的不存在留言 ID，
验证举报接口的业务404、query/尾斜杠、HTML请求、表单、跨站、JSON格式和体积
限制。所有探测都应被拒绝，且保留JSON错误、安全头及 no-store；它不会举报真实
留言，也不会创建测试记录。此项同时要求 REPORT_HASH_SECRET 和举报表已配置。
真实写入、去重、限流及503关闭行为仍由隔离本地 smoke:comments 验证。

参考：Cloudflare D1 的 Import and export data、Wrangler D1 commands 与
Time Travel 官方文档。命令参数以本项目安装版本的 help 为准。
