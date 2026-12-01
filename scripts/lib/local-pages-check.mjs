/** Isolated local Pages+D1 lifecycle for integration checks; never deploys. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

export const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
export const pagesDist = path.join(projectRoot, 'dist');
export const publicOrigin = 'https://blog.blackstar.cc.cd';

export async function withLocalPagesCheck({ name, seed, healthPath }, check) {
  assert.match(name, /^[a-z][a-z0-9-]{0,30}$/);
  assert.equal(typeof seed, 'string');
  assert.ok(healthPath.startsWith('/') && !healthPath.startsWith('//'));
  assert.equal(process.argv.length, 2, 'Local Worker checks accept no URL, database, or command arguments.');
  const wrangler = path.join(projectRoot, 'node_modules/wrangler/bin/wrangler.js');
  assert.ok(existsSync(path.join(pagesDist, '_worker.js/index.js')), 'Build the D1 Pages Worker first: NUXT_CONTENT_SOURCE=d1 npm run build:cf.');
  assert.ok(existsSync(wrangler), 'Install the locked project dependencies first.');
  const temporaryBase = realpathSync(tmpdir());
  const prefix = 'blackstar-' + name + '-worker-';
  const qa = mkdtempSync(path.join(temporaryBase, prefix));
  const state = path.join(qa, 'state');
  const config = path.join(qa, 'wrangler.toml');
  const databaseId = randomUUID();
  const children = new Set();
  const closedChildren = new WeakSet();
  const interrupted = new AbortController();
  const environment = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', NO_COLOR: '1', BROWSER: 'none' };
  let origin;
  let sequence = 0;
  let passed = false;
  let failure;
  let result;
  const stopSignal = () => interrupted.abort(new Error('Local ' + name + ' Worker check interrupted.'));
  process.once('SIGINT', stopSignal);
  process.once('SIGTERM', stopSignal);

  const start = (executable, args, logName, env = environment) => {
    const child = spawn(executable, args, {
      cwd: qa, windowsHide: true, detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'], env,
    });
    children.add(child);
    child.once('close', () => closedChildren.add(child));
    child.stdout.on('data', (chunk) => appendFileSync(path.join(qa, logName), chunk));
    child.stderr.on('data', (chunk) => appendFileSync(path.join(qa, logName), chunk));
    child.on('error', () => {});
    return child;
  };
  const waitForFinish = (child, milliseconds, label) => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => finish(new Error(label + ' timed out.')), milliseconds);
    const abort = () => finish(interrupted.signal.reason);
    const onError = () => finish(new Error(label + ' could not start.'));
    const onClose = (code, signal) => finish(code === 0 ? null : new Error(label + ' exited with ' + (signal || code) + '.'));
    const finish = (error) => {
      clearTimeout(timeout);
      interrupted.signal.removeEventListener('abort', abort);
      child.removeListener('error', onError);
      child.removeListener('close', onClose);
      if (error) reject(error); else resolve();
    };
    interrupted.signal.addEventListener('abort', abort, { once: true });
    child.once('error', onError);
    child.once('close', onClose);
    if (interrupted.signal.aborted) abort();
    else if (closedChildren.has(child)) onClose(child.exitCode, child.signalCode);
  });
  const stopChild = async (child) => {
    if (!child.pid) return;
    const running = child.exitCode === null && child.signalCode === null;
    if (running && process.platform === 'win32') {
      // Only terminate this captured live child and its own process tree.
      // Never find a listener by port, process name, or a remembered PID.
      await new Promise((resolve) => {
        const timeout = setTimeout(resolve, 10_000);
        const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
        const done = () => { clearTimeout(timeout); resolve(); };
        killer.once('error', done);
        killer.once('close', done);
      });
    } else if (running) {
      try { process.kill(-child.pid, 'SIGTERM'); } catch { /* already stopped */ }
      await Promise.race([new Promise((resolve) => child.once('exit', resolve)), delay(1500)]);
      if (child.exitCode === null && child.signalCode === null) {
        try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already stopped */ }
      }
    }
    if (child.exitCode === null && child.signalCode === null) {
      await Promise.race([new Promise((resolve) => child.once('exit', resolve)), delay(5000)]);
    }
    assert.ok(child.exitCode !== null || child.signalCode !== null, 'An owned process did not exit; retained diagnostics.');
    // On Windows, exit can precede pipe and SQLite handle release.
    if (!closedChildren.has(child)) await Promise.race([new Promise((resolve) => child.once('close', resolve)), delay(5000)]);
    assert.ok(closedChildren.has(child), 'An owned process did not close its handles.');
  };
  const sql = async (statement) => {
    interrupted.signal.throwIfAborted();
    const stem = 'sql-' + String(++sequence).padStart(2, '0');
    const file = path.join(qa, stem + '.sql');
    writeFileSync(file, statement);
    // This fixed command cannot select a remote resource or production binding.
    const child = start(process.execPath, [wrangler, 'd1', 'execute', 'BLOG_CONTENT_DB', '--local', '--config', config, '--persist-to', state, '--file', file], stem + '.log');
    await waitForFinish(child, 120_000, 'Isolated local D1 operation');
  };
  const request = async (pathname, timeout = 20_000) => {
    interrupted.signal.throwIfAborted();
    const target = new URL(pathname, origin);
    assert.equal(target.origin, origin, 'Requests must remain on this check’s own local Worker.');
    assert.equal(target.hostname, '127.0.0.1');
    const response = await fetch(target, {
      redirect: 'error', headers: { 'user-agent': 'BlackStar-Local-' + name + '-Smoke/1.0' },
      signal: AbortSignal.any([interrupted.signal, AbortSignal.timeout(timeout)]),
    });
    return { status: response.status, headers: response.headers, body: await response.text() };
  };
  const runNode = async (script) => {
    assert.match(script, /^validate-[a-z-]+\.mjs$/);
    const logName = script.replace(/\.mjs$/, '.log');
    const child = start(process.execPath, [path.join(projectRoot, 'scripts', script)], logName, { ...environment, SEO_BASE_URL: origin });
    await waitForFinish(child, 120_000, script);
    return readFileSync(path.join(qa, logName), 'utf8').trim();
  };

  try {
    writeFileSync(config, [
      'name = ' + JSON.stringify('blackstar-' + name + '-worker-qa'),
      'pages_build_output_dir = ' + JSON.stringify(pagesDist.replaceAll('\\', '/')),
      'compatibility_date = "2025-07-15"', 'compatibility_flags = ["nodejs_compat"]',
      '[vars]', 'NUXT_PUBLIC_SITE_URL = ' + JSON.stringify(publicOrigin),
      '[[d1_databases]]', 'binding = "BLOG_CONTENT_DB"',
      'database_name = ' + JSON.stringify('blackstar-' + name + '-worker-qa'),
      'database_id = ' + JSON.stringify(databaseId), '',
    ].join('\n'));
    console.log('Seeding a temporary local D1 for the ' + name + ' Worker check.');
    await sql(seed);
    const port = await new Promise((resolve, reject) => {
      const socket = createServer();
      socket.once('error', reject);
      socket.listen(0, '127.0.0.1', () => {
        const address = socket.address();
        socket.close((error) => error ? reject(error) : resolve(address.port));
      });
    });
    origin = 'http://127.0.0.1:' + port;
    const worker = start(process.execPath, [wrangler, 'pages', 'dev', pagesDist, '--ip', '127.0.0.1', '--port', String(port),
      '--inspector-port', '0', '--persist-to', state, '--d1', 'BLOG_CONTENT_DB=' + databaseId,
      '--compatibility-date', '2025-07-15', '--compatibility-flags', 'nodejs_compat',
      '--binding', 'NUXT_PUBLIC_SITE_URL=' + publicOrigin, '--show-interactive-dev-session=false'], 'worker.log');
    let ready = false;
    const deadline = Date.now() + 120_000;
    while (!ready && Date.now() < deadline) {
      interrupted.signal.throwIfAborted();
      assert.ok(worker.exitCode === null && worker.signalCode === null, 'Local Pages Worker exited during startup.');
      try { ready = (await request(healthPath, 1500)).status === 200; } catch { /* still starting */ }
      if (!ready) await delay(300, undefined, { signal: interrupted.signal });
    }
    assert.ok(ready, 'Local Pages Worker did not become ready within 120 seconds.');
    result = await check({ origin, sql, request, runNode, save: (file, body) => {
      assert.match(file, /^[a-z0-9-]+\.(?:html|json)$/);
      writeFileSync(path.join(qa, file), body);
    } });
    passed = true;
  } catch (error) {
    failure = error;
  } finally {
    try { for (const child of [...children].reverse()) await stopChild(child); }
    catch (error) { passed = false; failure ||= error; }
    process.removeListener('SIGINT', stopSignal);
    process.removeListener('SIGTERM', stopSignal);
    if (passed) {
      try {
        const resolved = realpathSync(qa);
        assert.equal(path.dirname(resolved), temporaryBase);
        assert.ok(path.basename(resolved).startsWith(prefix));
        rmSync(qa, { recursive: true, force: false, maxRetries: 6, retryDelay: 200 });
      } catch (error) { passed = false; failure = error; }
    }
    if (!passed) console.error('Retained this run’s QA directory for diagnosis: ' + qa);
  }
  if (failure) throw failure;
  return result;
}
