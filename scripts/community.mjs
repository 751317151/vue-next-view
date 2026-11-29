/** Owner-only tooling. Uses existing Wrangler authentication; creates no public admin route. */
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, mkdir, open, realpath, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { communityMutation, communityPage, communityQueryResults, communitySelect, parseCommunityArgs, reportPage, reportResolution, reportSelect } from './lib/community-operations.mjs';

const project = fileURLToPath(new URL('../', import.meta.url));
const wrangler = path.join(project, 'node_modules/wrangler/bin/wrangler.js');
const help = `BlackStar 社区小管家

  npm run community -- list --kind comment [--article slug] [--status hidden]
  npm run community -- inspect --kind comment --article slug --id record-id
  npm run community -- hide --kind comment --article slug --id record-id [--apply]
  npm run community -- restore --kind comment --article slug --id record-id [--apply]
  npm run community -- list --kind message [--limit 20] [--before cursor]
  npm run community -- reports list [--status pending] [--limit 20]
  npm run community -- reports inspect --id report-id
  npm run community -- reports resolve --id report-id --outcome resolved|dismissed [--apply]
  npm run community -- backup

默认仅访问本地 D1；添加 --remote 才访问线上。可用 --config 指定隔离配置。
隐藏/恢复默认只预览，--apply 才修改所选记录；没有物理删除操作。
列表最多100条，nextCursor 用于 --before，切换筛选后请从第一页开始。
举报列表默认仅显示待处理项，不含补充说明；inspect 才会显示举报者填写的私有说明。
处理举报默认只预览，--apply 才将 pending 改为 resolved 或 dismissed。
完整 SQL 备份写入配置目录的 .backups/community/，含私有哈希，请妥善保管。
线上导出期间会阻塞数据库请求，请在低流量时主动执行。
`;

const run = (args, cwd) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [wrangler, ...args], {
    cwd, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', NO_COLOR: '1' },
  });
  let stdout = ''; let stderr = ''; let stopped = false;
  const timeout = setTimeout(() => { stopped = true; child.kill(); }, 300_000);
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  child.once('error', (error) => { clearTimeout(timeout); reject(error); });
  child.once('close', (code) => {
    clearTimeout(timeout);
    if (code !== 0 || stopped) {
      // SQL and row content are not echoed on failures. A lost response may
      // follow a committed write; callers must inspect, never blindly retry.
      reject(new Error(stopped ? 'Wrangler timed out; the outcome is uncertain. Inspect before retrying.'
        : 'Wrangler failed (exit ' + code + '). Check authentication/configuration, then inspect before retrying.'));
    } else resolve({ stdout, stderr });
  });
});

try {
  const options = parseCommunityArgs(process.argv.slice(2));
  if (options.help) console.log(help);
  else {
    const config = await realpath(path.resolve(options.config ?? path.join(project, 'wrangler.toml')));
    const cwd = path.dirname(config);
    await access(wrangler);
    const target = { mode: options.mode, binding: 'MESSAGE_DB', config };
    const common = ['MESSAGE_DB', '--' + options.mode, '--config', config];
    const execute = async (sql) => communityQueryResults((await run(['d1', 'execute', ...common, '--json', '--command', sql], cwd)).stdout);
    if (options.action === 'backup') {
      const directory = path.join(cwd, '.backups', 'community');
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const file = path.join(directory, options.mode + '-' + new Date().toISOString().replaceAll(':', '-') + '-' + randomUUID().slice(0, 8) + '.sql');
      const handle = await open(file, 'wx', 0o600);
      await handle.close();
      let complete = false;
      try {
        if (options.mode === 'remote') process.stderr.write('[community] Export blocks database requests while running. Starting the explicitly requested remote backup.\n');
        await run(['d1', 'export', ...common, '--skip-confirmation', '--compatibility', 'd1', '--output', file], cwd);
        const digest = createHash('sha256');
        let bytes = 0; let hasSchema = false; let tail = '';
        for await (const chunk of createReadStream(file)) {
          digest.update(chunk); bytes += chunk.length;
          const text = tail + chunk.toString('utf8');
          hasSchema ||= text.includes('CREATE TABLE');
          tail = text.slice(-20);
        }
        if (!bytes || !hasSchema) throw new Error('Export did not produce a complete SQL schema.');
        complete = true;
        console.log(JSON.stringify({ target, action: 'backup', file, bytes, sha256: digest.digest('hex'), private: true }, null, 2));
      } finally {
        // Only this invocation's newly created incomplete file is removed.
        if (!complete) await unlink(file).catch(() => {});
      }
    } else if (options.action.startsWith('reports-')) {
      const rows = await execute(reportSelect(options));
      if (options.action === 'reports-list') console.log(JSON.stringify({ target, action: 'reports-list', status: options.status, ...reportPage(options, rows) }, null, 2));
      else {
        const record = rows[0];
        if (!record) throw new Error('Report was not found.');
        if (options.action === 'reports-inspect') console.log(JSON.stringify({ target, action: 'reports-inspect', record }, null, 2));
        else {
          const resolution = reportResolution(options, record);
          let outcome = !resolution.changed ? 'unchanged' : 'preview';
          let current = record;
          if (options.apply && resolution.changed) {
            const updated = await execute(resolution.sql);
            if (updated.length !== 1 || updated[0].id !== record.id || updated[0].status !== resolution.nextStatus) {
              throw new Error('The report changed concurrently. Reinspect it; no success is claimed.');
            }
            current = updated[0];
            outcome = 'applied';
          }
          console.log(JSON.stringify({ target, action: 'reports-resolve', outcome, from: record.status, to: resolution.nextStatus, record: current }, null, 2));
        }
      }
    } else {
      const rows = await execute(communitySelect(options));
      if (options.action === 'list') console.log(JSON.stringify({ target, kind: options.kind, status: options.status, article: options.article ?? null, ...communityPage(options, rows) }, null, 2));
      else {
        const record = rows[0];
        if (!record) throw new Error('Record was not found in the selected scope.');
        if (options.action === 'inspect') console.log(JSON.stringify({ target, kind: options.kind, record }, null, 2));
        else {
          const mutation = communityMutation(options, record);
          let outcome = !mutation.changed ? 'unchanged' : 'preview';
          let current = record;
          if (options.apply && mutation.changed) {
            const updated = await execute(mutation.sql);
            if (updated.length !== 1 || updated[0].id !== record.id || updated[0].status !== mutation.nextStatus) {
              throw new Error('The record changed or was retracted concurrently. Reinspect it; no success is claimed.');
            }
            current = updated[0];
            outcome = 'applied';
          }
          console.log(JSON.stringify({ target, kind: options.kind, action: options.action, outcome, from: record.status, to: mutation.nextStatus, record: current }, null, 2));
        }
      }
    }
  }
} catch (error) {
  process.stderr.write('[community] ' + (error instanceof Error ? error.message : 'Operation failed.') + '\n');
  process.exitCode = 1;
}
