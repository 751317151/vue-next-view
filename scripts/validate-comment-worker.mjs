/**
 * Opt-in integration check for the built Pages Worker and an isolated local D1.
 * Run after build:cf; this script never accepts a remote URL or database.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));
const dist = path.join(project, 'dist');
const wrangler = path.join(project, 'node_modules/wrangler/bin/wrangler.js');
assert.ok(existsSync(path.join(dist, '_worker.js/index.js')), 'Build the Pages Worker with npm run build:cf first.');
assert.ok(existsSync(wrangler), 'Install the locked project dependencies first.');
assert.equal(process.argv.length, 2, 'This local-only check accepts no URL, database, or command arguments.');

const temporaryBase = realpathSync(tmpdir());
const qa = mkdtempSync(path.join(temporaryBase, 'blackstar-comment-worker-'));
const state = path.join(qa, 'state');
const databaseId = randomUUID();
const slug = 'nuxt4-seo-checklist';
const otherSlug = 'css-art';
const rootId = 'qa-paper-0000';
const rootToken = randomBytes(24).toString('hex');
const reportSecret = randomBytes(32).toString('hex');
const tokens = new Set([rootToken, reportSecret]);
const children = new Set();
const closedChildren = new WeakSet();
const interrupted = new AbortController();
let passed = false;
let worker;
let origin;
let assertions = 0;
let summary = '';

const stopSignal = () => interrupted.abort(new Error('Local Worker check interrupted.'));
process.once('SIGINT', stopSignal);
process.once('SIGTERM', stopSignal);
const redact = (value) => {
  let text = String(value);
  for (const token of tokens) text = text.replaceAll(token, '[redacted]');
  return text;
};
const start = (args, logName) => {
  const log = path.join(qa, logName);
  const child = spawn(process.execPath, [wrangler, ...args], {
    cwd: qa, windowsHide: true, detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', NO_COLOR: '1', BROWSER: 'none' },
  });
  children.add(child);
  child.once('close', () => closedChildren.add(child));
  child.stdout.on('data', (chunk) => appendFileSync(log, redact(chunk)));
  child.stderr.on('data', (chunk) => appendFileSync(log, redact(chunk)));
  child.on('error', () => {});
  return child;
};
const waitForExit = (child, milliseconds, label) => new Promise((resolve, reject) => {
  const timeout = setTimeout(() => finish(new Error(label + ' timed out.')), milliseconds);
  const abort = () => finish(interrupted.signal.reason);
  const onError = () => finish(new Error(label + ' could not start.'));
  const onExit = (code, signal) => finish(code === 0 ? null : new Error(label + ' exited with ' + (signal || code) + '.'));
  const finish = (error) => {
    clearTimeout(timeout);
    interrupted.signal.removeEventListener('abort', abort);
    child.removeListener('error', onError);
    child.removeListener('exit', onExit);
    if (error) reject(error); else resolve();
  };
  interrupted.signal.addEventListener('abort', abort, { once: true });
  child.once('error', onError);
  child.once('exit', onExit);
  if (interrupted.signal.aborted) abort();
  else if (child.exitCode !== null) onExit(child.exitCode, child.signalCode);
});
const stopChild = async (child) => {
  if (!child.pid) return;
  const running = child.exitCode === null && child.signalCode === null;
  if (running && process.platform === 'win32') {
    // The captured live child owns Wrangler's workerd descendants. Never look
    // up or terminate unrelated listeners, process names, or fixed old PIDs.
    await new Promise((resolve) => {
      const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
      killer.once('error', resolve);
      killer.once('exit', resolve);
    });
  } else if (running) {
    try { process.kill(-child.pid, 'SIGTERM'); } catch { /* already stopped */ }
    await Promise.race([new Promise((resolve) => child.once('exit', resolve)), delay(1500)]);
    if (child.exitCode === null && child.signalCode === null) {
      try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already stopped */ }
    }
  }
  if (child.exitCode === null && child.signalCode === null) await Promise.race([new Promise((resolve) => child.once('exit', resolve)), delay(5000)]);
  assert.ok(child.exitCode !== null || child.signalCode !== null, 'Owned Wrangler process did not exit; retained its diagnostics.');
  // On Windows exit can precede pipe/file handle release. Wait for close before
  // deleting this run's directory; deleting immediately can produce EPERM.
  if (!closedChildren.has(child)) await Promise.race([new Promise((resolve) => child.once('close', resolve)), delay(5000)]);
  assert.ok(closedChildren.has(child), 'Owned Wrangler process handles did not close.');
};
const unusedPort = () => new Promise((resolve, reject) => {
  const socket = createServer();
  socket.once('error', reject);
  socket.listen(0, '127.0.0.1', () => {
    const address = socket.address();
    socket.close((error) => error ? reject(error) : resolve(address.port));
  });
});
const endpoint = (article = slug) => '/api/articles/' + encodeURIComponent(article) + '/comments';
const request = async (pathname, { method = 'GET', body, headers = {}, streamBody = false } = {}, timeout = 15_000) => {
  const url = new URL(pathname, origin);
  assert.equal(url.origin, origin, 'Requests must remain on this check’s own local Worker.');
  assert.equal(url.hostname, '127.0.0.1');
  const encodedBody = body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body);
  const payload = streamBody && encodedBody !== undefined ? new ReadableStream({
    start(controller) {
      const bytes = new TextEncoder().encode(encodedBody);
      for (let offset = 0; offset < bytes.length; offset += 1024) controller.enqueue(bytes.subarray(offset, offset + 1024));
      controller.close();
    },
  }) : encodedBody;
  const response = await fetch(url, {
    method, redirect: 'error',
    headers: { 'content-type': 'application/json', 'user-agent': 'BlackStar-Local-Comment-Smoke/1.0', ...headers },
    ...(payload === undefined ? {} : { body: payload }),
    ...(streamBody ? { duplex: 'half' } : {}),
    signal: AbortSignal.any([interrupted.signal, AbortSignal.timeout(timeout)]),
  });
  const text = await response.text();
  let json;
  try { json = JSON.parse(text); } catch { throw new Error(method + ' ' + url.pathname + ' returned non-JSON (HTTP ' + response.status + ').'); }
  return { status: response.status, headers: response.headers, body: json };
};
const expectStatus = (result, status, label) => { assertions++; assert.equal(result.status, status, label); return result.body; };
const get = (before, article = slug) => request(endpoint(article) + (before ? '?before=' + encodeURIComponent(before) : ''));
const retract = (article, id, token) => request(endpoint(article), { method: 'DELETE', body: { id, token } });
const publicCommentFields = ['id', 'articleSlug', 'parentId', 'canReply', 'name', 'text', 'createdAt', 'likeCount'].sort();
const checkPage = (result) => {
  const page = expectStatus(result, 200, 'Comment page');
  assert.equal(result.headers.get('cache-control'), 'no-store');
  assert.equal(page.shared, true, 'The isolated MESSAGE_DB binding must be available.');
  assert.ok(Array.isArray(page.comments) && page.comments.length <= 40, 'Default page plus context must stay bounded.');
  assert.ok(page.nextCursor === null || typeof page.nextCursor === 'string');
  for (const comment of page.comments) {
    assert.deepEqual(Object.keys(comment).sort(), publicCommentFields, 'Public comments expose no ownership hashes or internal context markers.');
    assert.equal(typeof comment.canReply, 'boolean');
    if (comment.parentId) assert.ok(page.comments.some((root) => root.id === comment.parentId && !root.parentId), 'Every reply retains visible root context.');
  }
  return page;
};

try {
  const rows = Array.from({ length: 125 }, (_, index) => ({
    id: 'qa-paper-' + String(index).padStart(4, '0'),
    parentId: index === 124 ? rootId : null,
    // Past dates and groups of equal timestamps cover the id tie breaker.
    createdAt: new Date(Date.UTC(2020, 0, 1, 0, Math.floor(index / 3))).toISOString(),
  }));
  const quoted = (value) => value == null ? 'NULL' : "'" + String(value).replaceAll("'", "''") + "'";
  const setFixtureStatus = async (id, status) => {
    assert.ok(rows.some((row) => row.id === id), 'Visibility changes are restricted to this check’s fixtures.');
    assert.ok(status === 'visible' || status === 'hidden');
    const file = path.join(qa, 'visibility.sql');
    writeFileSync(file, 'UPDATE article_comments SET status = ' + quoted(status) + ' WHERE id = ' + quoted(id) + ' AND article_slug = ' + quoted(slug) + ';');
    await waitForExit(start(['d1', 'execute', 'MESSAGE_DB', '--local', '--config', path.join(qa, 'wrangler.toml'), '--persist-to', state, '--file', file], 'visibility.log'), 120_000, 'Isolated local D1 visibility update');
  };
  const hash = createHash('sha256').update(rootToken).digest('hex');
  const sqlRows = async (sql, logName) => {
    const command = start(['d1', 'execute', 'MESSAGE_DB', '--local', '--config', path.join(qa, 'wrangler.toml'), '--persist-to', state, '--json', '--command', sql], logName);
    let stdout = '';
    command.stdout.on('data', (chunk) => { stdout += chunk; });
    await waitForExit(command, 120_000, 'Isolated local D1 readback');
    const results = JSON.parse(stdout);
    assert.ok(Array.isArray(results) && results.every((block) => block.success === true && Array.isArray(block.results)));
    return results.flatMap((block) => block.results);
  };
  const inserts = rows.map((row, index) => 'INSERT INTO article_comments (id, article_slug, parent_id, name, text, created_at, delete_hash, status) VALUES ('
    + [row.id, slug, row.parentId, '本地测试旅人', '独立 QA 纸条 ' + index, row.createdAt, index === 0 ? hash : 'unowned-fixture', 'visible'].map(quoted).join(',') + ');');
  writeFileSync(path.join(qa, 'fixtures.sql'), readFileSync(path.join(project, 'server/database/schema.sql'), 'utf8') + '\n' + inserts.join('\n'));
  writeFileSync(path.join(qa, 'wrangler.toml'), [
    'name = "blackstar-comment-worker-qa"',
    'pages_build_output_dir = ' + JSON.stringify(dist.replaceAll('\\', '/')),
    'compatibility_date = "2025-07-15"', 'compatibility_flags = ["nodejs_compat"]',
    '[vars]', 'NUXT_PUBLIC_SITE_URL = "https://blog.blackstar.cc.cd"',
    '[[d1_databases]]', 'binding = "MESSAGE_DB"', 'database_name = "blackstar-comment-worker-qa"',
    'database_id = ' + JSON.stringify(databaseId), '',
  ].join('\n'));
  writeFileSync(path.join(qa, '.dev.vars'), 'REPORT_HASH_SECRET=' + reportSecret + '\n', { mode: 0o600 });
  console.log('Seeding an isolated local D1 database (125 comments).');
  await waitForExit(start(['d1', 'execute', 'MESSAGE_DB', '--local', '--config', path.join(qa, 'wrangler.toml'), '--persist-to', state, '--file', path.join(qa, 'fixtures.sql')], 'seed.log'), 120_000, 'Local D1 fixture seed');
  const port = await unusedPort();
  origin = 'http://127.0.0.1:' + port;
  const workerArgs = ['pages', 'dev', dist, '--ip', '127.0.0.1', '--port', String(port), '--inspector-port', '0',
    '--persist-to', state, '--d1', 'MESSAGE_DB=' + databaseId, '--compatibility-date', '2025-07-15', '--compatibility-flags', 'nodejs_compat',
    '--binding', 'NUXT_PUBLIC_SITE_URL=https://blog.blackstar.cc.cd', '--show-interactive-dev-session=false'];
  worker = start(workerArgs, 'worker.log');
  const deadline = Date.now() + 120_000;
  let ready = false;
  while (!ready && Date.now() < deadline) {
    interrupted.signal.throwIfAborted();
    assert.ok(worker.exitCode === null && worker.signalCode === null, 'Local Pages Worker exited during startup.');
    try { ready = (await request(endpoint() + '?limit=1', {}, 1500)).status === 200; } catch { /* startup is not ready yet */ }
    if (!ready) await delay(300, undefined, { signal: interrupted.signal });
  }
  assert.ok(ready, 'Local Pages Worker did not become ready within 120 seconds.');

  const first = checkPage(await get());
  assert.deepEqual(first.comments.map(({ id }) => id), [rootId, ...rows.slice(-20).map(({ id }) => id)], 'Initial page contains the newest twenty and the old reply root.');
  const seen = new Set(first.comments.map(({ id }) => id));
  const cursors = new Set();
  let cursor = first.nextCursor;
  let pages = 1;
  while (cursor) {
    assert.equal(cursors.has(cursor), false, 'Pagination cursor must advance.');
    cursors.add(cursor);
    const page = checkPage(await get(cursor));
    page.comments.forEach((comment) => seen.add(comment.id));
    cursor = page.nextCursor;
    assert.ok(++pages <= 7, '125 fixtures must finish in seven pages.');
  }
  assert.equal(pages, 7);
  assert.deepEqual([...seen].sort(), rows.map(({ id }) => id).sort(), 'All 125 comments remain reachable across equal timestamps.');
  assert.deepEqual(checkPage(await get()).comments.map(({ id }) => id), first.comments.map(({ id }) => id), 'Reload still opens the latest comments.');
  expectStatus(await get('bad-cursor'), 422, 'Malformed cursor');
  expectStatus(await get(first.nextCursor, otherSlug), 422, 'Cross-article cursor');
  expectStatus(await request(endpoint() + '?before=a&before=b'), 422, 'Repeated cursor query');
  expectStatus(await retract('missing-article-for-local-qa', rootId, rootToken), 404, 'Missing article');
  expectStatus(await retract(otherSlug, rootId, rootToken), 403, 'Correct token through wrong article');
  assert.ok(checkPage(await get()).comments.some(({ id }) => id === rootId), 'Wrong-article request cannot remove the root.');
  expectStatus(await request(endpoint(), { method: 'DELETE', body: '{' }), 400, 'Malformed comment DELETE JSON');
  expectStatus(await request('/api/messages', { method: 'DELETE', body: '{' }), 400, 'Malformed message DELETE JSON');
  const fixtureReplyId = rows.at(-1).id;
  await setFixtureStatus(rootId, 'hidden');
  const hiddenRoot = checkPage(await get());
  assert.ok(!hiddenRoot.comments.some(({ id }) => id === rootId));
  assert.ok(hiddenRoot.comments.some(({ id, parentId, canReply }) => id === fixtureReplyId && parentId === null && canReply === false), 'A display-promoted reply cannot receive another level.');
  await setFixtureStatus(fixtureReplyId, 'hidden');
  await setFixtureStatus(rootId, 'visible');
  assert.ok(!checkPage(await get()).comments.some(({ id }) => id === fixtureReplyId), 'Restoring the root does not restore independently hidden replies.');
  await setFixtureStatus(fixtureReplyId, 'visible');
  const restoredRoot = checkPage(await get());
  assert.ok(restoredRoot.comments.some(({ id, canReply }) => id === rootId && canReply === true));
  assert.ok(restoredRoot.comments.some(({ id, parentId, canReply }) => id === fixtureReplyId && parentId === rootId && canReply === false), 'A fresh GET reconnects the preserved reply link.');
  assert.equal(restoredRoot.nextCursor, first.nextCursor, 'Restoring visibility preserves timestamp/ID pagination.');
  await setFixtureStatus(rootId, 'hidden');
  expectStatus(await retract(slug, rootId, rootToken), 200, 'Hidden fixture root author retraction');
  const promoted = checkPage(await get());
  assert.ok(!promoted.comments.some(({ id }) => id === rootId));
  assert.ok(promoted.comments.some(({ id, parentId, canReply }) => id === fixtureReplyId && parentId === null && canReply === true), 'Retraction permanently promotes the reply and enables replies.');
  expectStatus(await retract(slug, rootId, rootToken), 403, 'Repeated retraction');

  const created = expectStatus(await request(endpoint(), { method: 'POST', body: { name: '本地 QA', text: '真实 Worker 新评论' } }), 200, 'Comment POST');
  assert.ok(created.comment?.id && created.comment.canReply === true && typeof created.deleteToken === 'string' && created.deleteToken.length >= 16, 'POST supplies comment ownership once.');
  tokens.add(created.deleteToken);
  const reply = expectStatus(await request(endpoint(), { method: 'POST', body: { name: '本地 QA', text: '真实 Worker 新回复', parentId: created.comment.id } }), 200, 'Reply POST');
  assert.ok(reply.comment?.id && typeof reply.deleteToken === 'string' && reply.deleteToken.length >= 16);
  tokens.add(reply.deleteToken);
  assert.equal(reply.comment.parentId, created.comment.id);
  assert.equal(reply.comment.canReply, false);
  assert.ok(checkPage(await get()).comments.some(({ id }) => id === created.comment.id));
  expectStatus(await retract(slug, created.comment.id, created.deleteToken), 200, 'New root cleanup');
  const afterNewRoot = checkPage(await get());
  assert.ok(!afterNewRoot.comments.some(({ id }) => id === created.comment.id));
  assert.ok(afterNewRoot.comments.some(({ id, parentId }) => id === reply.comment.id && parentId === null));
  expectStatus(await retract(slug, reply.comment.id, reply.deleteToken), 200, 'New reply cleanup');
  assert.ok(!checkPage(await get()).comments.some(({ id }) => id === created.comment.id || id === reply.comment.id));

  const message = expectStatus(await request('/api/messages', { method: 'POST', body: { name: '本地 QA', text: '真实 Worker 留言收回检查' } }), 200, 'Message POST');
  assert.ok(message.message?.id && typeof message.deleteToken === 'string' && message.deleteToken.length >= 16);
  tokens.add(message.deleteToken);
  const messages = expectStatus(await request('/api/messages'), 200, 'Message GET');
  assert.equal(messages.shared, true);
  assert.ok(messages.messages.some(({ id }) => id === message.message.id));
  expectStatus(await request('/api/messages', { method: 'DELETE', body: { id: message.message.id, token: message.deleteToken } }), 200, 'Message DELETE');
  const afterMessage = expectStatus(await request('/api/messages'), 200, 'Message cleanup GET');
  assert.ok(!afterMessage.messages.some(({ id }) => id === message.message.id));
  expectStatus(await request('/api/messages', { method: 'DELETE', body: { id: message.message.id, token: message.deleteToken } }), 403, 'Repeated message retraction');

  const reportEndpoint = '/api/community/reports';
  const reportTarget = { targetKind: 'comment', targetId: rows[1].id, articleSlug: slug, reason: 'spam', details: 'Private local QA detail' };
  const rejectedReport = async (options, status, label, route = reportEndpoint) => {
    const result = await request(route, { method: 'POST', ...options });
    expectStatus(result, status, label);
    assert.equal(result.headers.get('cache-control'), 'no-store', label + ' is never cached.');
    assert.match(result.headers.get('content-type') || '', /application\/json/);
    assert.equal(result.body.statusCode, status, label + ' retains the framework JSON error.');
    assert.equal(result.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(result.headers.get('x-frame-options'), 'DENY');
    assert.equal(result.headers.get('referrer-policy'), 'no-referrer');
    assert.match(result.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
    assert.equal('stack' in result.body, false, label + ' never exposes a production stack.');
  };
  await rejectedReport({ body: new URLSearchParams(reportTarget).toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' } }, 415, 'HTML form report rejected');
  await rejectedReport({ body: reportTarget, headers: { origin: 'https://unrelated.invalid' } }, 403, 'Cross-origin report rejected');
  await rejectedReport({ body: reportTarget, headers: { origin, 'sec-fetch-site': 'cross-site' } }, 403, 'Explicit cross-site report rejected');
  await rejectedReport({ body: reportTarget, headers: { origin: 'null' } }, 403, 'Opaque-origin report rejected');
  await rejectedReport({ body: reportTarget, headers: { origin: 'https://unrelated.invalid', 'x-forwarded-host': 'unrelated.invalid', 'x-forwarded-proto': 'https' } }, 403, 'Forwarded headers cannot disguise report origin');
  await rejectedReport({ body: { ...reportTarget, details: 'x'.repeat(8192) } }, 413, 'Oversized report rejected before JSON decoding');
  await rejectedReport({ body: { ...reportTarget, details: '纸'.repeat(3000) }, streamBody: true }, 413, 'Oversized UTF-8 chunked report rejected without Content-Length');
  await rejectedReport({ body: '[]' }, 400, 'Report must be a JSON object');
  await rejectedReport({ body: '{"' }, 400, 'Malformed report JSON rejected');
  assert.equal((await sqlRows('SELECT COUNT(*) AS count FROM community_reports;', 'report-count-after-boundary-rejections.log'))[0].count, 0, 'Rejected report requests never write to D1.');
  await rejectedReport({ body: { ...reportTarget, reason: 'unknown' } }, 422, 'Invalid report reason');
  await rejectedReport({ body: { ...reportTarget, targetId: 'qa-missing-target' } }, 404, 'Missing report target');
  await rejectedReport({ body: { ...reportTarget, targetId: 'qa-missing-target' }, headers: { accept: 'text/html' } }, 404, 'Report errors remain JSON for HTML clients');
  await rejectedReport({ body: { ...reportTarget, targetId: 'qa-missing-target' } }, 404, 'Missing report target with query', reportEndpoint + '?source=cache-regression');
  await rejectedReport({ body: { ...reportTarget, targetId: 'qa-missing-target' } }, 404, 'Missing report target with trailing slash', reportEndpoint + '/');
  await rejectedReport({ body: { ...reportTarget, articleSlug: otherSlug } }, 404, 'Cross-article report target');
  const unrelatedApi = await request('/api/community/reports-not-a-route');
  expectStatus(unrelatedApi, 404, 'Unrelated API keeps default error handling');
  assert.equal(unrelatedApi.headers.get('cache-control'), 'no-cache');
  const unrelatedPage = await fetch(new URL('/qa-report-cache-missing', origin), {
    headers: { accept: 'text/html' }, signal: AbortSignal.timeout(30_000),
  });
  assert.equal(unrelatedPage.status, 404, 'Unrelated page keeps the Nuxt error page.');
  assert.match(unrelatedPage.headers.get('content-type') || '', /text\/html/);
  assert.match(await unrelatedPage.text(), /<html[\s>]/i);
  const submittedReport = await request(reportEndpoint, { method: 'POST', body: reportTarget, headers: { 'content-type': 'application/json; charset=utf-8', origin, 'sec-fetch-site': 'same-origin' } });
  assert.deepEqual(expectStatus(submittedReport, 200, 'Same-origin report JSON with charset POST'), { ok: true });
  assert.equal(submittedReport.headers.get('cache-control'), 'no-store');
  assert.deepEqual(expectStatus(await request(reportEndpoint, { method: 'POST', body: { ...reportTarget, reason: 'abuse' } }), 200, 'Duplicate report POST'), { ok: true });
  for (let i = 2; i <= 5; i++) {
    assert.deepEqual(expectStatus(await request(reportEndpoint, { method: 'POST', body: { ...reportTarget, targetId: rows[i].id } }), 200, 'Bounded report submission ' + i), { ok: true });
  }
  await rejectedReport({ body: { ...reportTarget, targetId: rows[6].id } }, 429, 'Report source rate limit');
  assert.deepEqual(expectStatus(await request(reportEndpoint, { method: 'POST', body: reportTarget }), 200, 'Duplicate remains accepted after rate limit'), { ok: true });
  const storedReports = await sqlRows('SELECT * FROM community_reports ORDER BY id;', 'report-readback.log');
  assert.equal(storedReports.length, 5, 'Duplicate and rejected submissions never add rows.');
  for (const report of storedReports) {
    assert.equal(report.status, 'pending'); assert.equal(report.resolved_at, null);
    assert.ok(['127.0.0.1', '::1', '::ffff:127.0.0.1'].some((address) => report.reporter_hash === createHmac('sha256', reportSecret).update(address).digest('hex')), 'D1 source fingerprint is HMAC with this isolated runtime secret.');
    assert.equal('text' in report || 'name' in report || 'delete_hash' in report || 'ip_hash' in report, false, 'Report does not copy target content or ownership.');
  }
  const publicAfterReports = await get();
  assert.doesNotMatch(JSON.stringify(publicAfterReports.body), /reporter_hash|Private local QA detail|target_kind/);

  // The same built Worker must fail closed when its secret is absent.
  await stopChild(worker);
  writeFileSync(path.join(qa, '.dev.vars'), '# Intentionally no report secret for fail-closed QA.\n', { mode: 0o600 });
  worker = start(workerArgs, 'worker-without-report-secret.log');
  const restartDeadline = Date.now() + 120_000;
  let restarted = false;
  while (!restarted && Date.now() < restartDeadline) {
    interrupted.signal.throwIfAborted();
    assert.ok(worker.exitCode === null && worker.signalCode === null);
    try { restarted = (await request(endpoint() + '?limit=1', {}, 1500)).status === 200; } catch { /* wait for restart */ }
    if (!restarted) await delay(300, undefined, { signal: interrupted.signal });
  }
  assert.ok(restarted, 'Local Worker without report secret restarted.');
  await rejectedReport({ body: { ...reportTarget, targetId: rows[7].id } }, 503, 'Missing report secret fails closed');
  assert.equal((await sqlRows('SELECT COUNT(*) AS count FROM community_reports;', 'report-count-without-secret.log'))[0].count, 5);
  summary = 'Local Worker+D1 checks passed: ' + pages + ' pages, ' + seen.size + ' unique fixtures, ' + assertions + ' HTTP contracts; comment/reply/message writes, report privacy, HMAC, rate limit/idempotency and secret fail-closed behavior verified.';
  passed = true;
} catch (error) {
  console.error(redact(error instanceof Error ? error.message : error));
  process.exitCode = 1;
} finally {
  try { for (const child of [...children].reverse()) await stopChild(child); }
  catch (error) { passed = false; process.exitCode = 1; console.error(redact(error.message)); }
  process.removeListener('SIGINT', stopSignal);
  process.removeListener('SIGTERM', stopSignal);
  if (passed) {
    try {
      // Only remove the exact OS temporary directory created by this invocation.
      const resolved = realpathSync(qa);
      assert.equal(path.dirname(resolved), temporaryBase);
      assert.ok(path.basename(resolved).startsWith('blackstar-comment-worker-'));
      rmSync(qa, { recursive: true, force: false, maxRetries: 6, retryDelay: 200 });
      console.log(summary);
    } catch (error) { passed = false; process.exitCode = 1; console.error('Local checks passed, but temporary-directory cleanup failed: ' + redact(error.message)); }
  }
  if (!passed) console.error('Retained this run’s QA directory for diagnosis: ' + qa);
}
