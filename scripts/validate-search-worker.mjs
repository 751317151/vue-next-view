/**
 * Opt-in integration check for built Pages search, an isolated local D1 and SSR.
 * Run after build:cf; never accepts a remote URL, database or CLI arguments.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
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
const qa = mkdtempSync(path.join(temporaryBase, 'blackstar-search-worker-'));
const state = path.join(qa, 'state');
const databaseId = randomUUID();
const token = 'qasearch' + randomBytes(12).toString('hex');
const publicOrigin = 'https://blog.blackstar.cc.cd';
const children = new Set();
const closedChildren = new WeakSet();
const interrupted = new AbortController();
let passed = false;
let origin;
let assertions = 0;
let summary = '';

const stopSignal = () => interrupted.abort(new Error('Local search Worker check interrupted.'));
process.once('SIGINT', stopSignal);
process.once('SIGTERM', stopSignal);
const start = (args, logName) => {
  const log = path.join(qa, logName);
  const child = spawn(process.execPath, [wrangler, ...args], {
    cwd: qa, windowsHide: true, detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', NO_COLOR: '1', BROWSER: 'none' },
  });
  children.add(child);
  child.once('close', () => closedChildren.add(child));
  child.stdout.on('data', (chunk) => appendFileSync(log, chunk));
  child.stderr.on('data', (chunk) => appendFileSync(log, chunk));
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
    // Only this captured live Wrangler child owns the workerd process tree.
    // Never look up or terminate an existing listener, process name or old PID.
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
  // Windows exit can precede pipe/file handle release; close before cleanup.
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
const request = async (pathname, timeout = 15_000) => {
  const url = new URL(pathname, origin);
  assert.equal(url.origin, origin, 'Requests must remain on this check’s own local Worker.');
  assert.equal(url.hostname, '127.0.0.1');
  const response = await fetch(url, {
    redirect: 'error', headers: { 'user-agent': 'BlackStar-Local-Search-Smoke/1.0' },
    signal: AbortSignal.any([interrupted.signal, AbortSignal.timeout(timeout)]),
  });
  const body = await response.text();
  return { status: response.status, headers: response.headers, body };
};
const json = async (pathname) => {
  const result = await request(pathname);
  assertions++;
  assert.equal(result.status, 200, pathname + ' returns HTTP 200.');
  assert.match(result.headers.get('content-type') || '', /application\/json/);
  try { return JSON.parse(result.body); } catch { throw new Error(pathname + ' returned invalid JSON.'); }
};
const searchPath = (parameters = {}, route = '/api/search/page') => route + '?' + new URLSearchParams({ q: token, ...parameters });
const decode = (value) => value.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
  .map((match) => [match[1].toLowerCase(), decode(match[2] ?? match[3] ?? '')]));
const tags = (html, name) => [...html.matchAll(new RegExp('<' + name + '\\b[^>]*>', 'gi'))].map((match) => attributes(match[0]));
const hasClass = (attributes, name) => (attributes.class || '').split(/\s+/).includes(name);
const stripHtml = (html) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const withoutScripts = (html) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
const ssrPage = async (pathname, expectedItems, page, total = 47) => {
  const result = await request(pathname);
  assertions++;
  assert.equal(result.status, 200, 'Actual search SSR returns HTTP 200.');
  assert.match(result.headers.get('content-type') || '', /text\/html/);
  writeFileSync(path.join(qa, 'search-page-' + page + (pathname.includes('sort=recent') ? '-recent' : '') + '.html'), result.body);
  // Remove hydration payloads first: every result must exist in rendered HTML.
  const html = withoutScripts(result.body);
  const links = tags(html, 'a');
  const resultLinks = links.filter((tag) => hasClass(tag, 'search-slip__link'));
  assert.equal(tags(html, 'article').filter((tag) => hasClass(tag, 'search-slip')).length, expectedItems.length);
  assert.deepEqual(resultLinks.map((link) => link.href), expectedItems.map((item) => item.url), 'SSR renders this page’s actual API results in order.');
  const numbers = [...html.matchAll(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi)]
    .filter((match) => hasClass(attributes(match[1]), 'search-slip__number')).map((match) => Number(stripHtml(match[2])));
  const first = (page - 1) * 12 + 1;
  assert.deepEqual(numbers, Array.from({ length: expectedItems.length }, (_, index) => first + index), 'SSR result numbers continue across pages.');
  assert.match(stripHtml(html), new RegExp('第\\s*' + first + '—' + (first + expectedItems.length - 1) + '\\s*条\\s*·\\s*共\\s*' + total + '\\s*条'), 'SSR receipt retains the full matching total.');
  assert.equal(tags(html, 'link').find((tag) => tag.rel === 'canonical')?.href, publicOrigin + '/search');
  const robots = tags(html, 'meta').find((tag) => tag.name?.toLowerCase() === 'robots')?.content || '';
  assert.match(robots, /\bnoindex\b/i);
  assert.match(robots, /\bfollow\b/i);
  const form = tags(html, 'form').find((tag) => hasClass(tag, 'search-form'));
  assert.equal(form?.method.toLowerCase(), 'get');
  assert.equal(form?.action, '/search');
  assert.ok(tags(html, 'input').some((tag) => tag.name === 'q' && tag.value === token), 'Search remains a native populated GET form.');
  const current = new URL(pathname, origin);
  const turns = {};
  for (const [rel, nextPage] of [['prev', page - 1], ['next', page + 1]]) {
    const link = links.find((tag) => (tag.rel || '').split(/\s+/).includes(rel));
    if (nextPage < 1 || nextPage > Math.ceil(total / 12)) {
      assert.equal(link, undefined, 'No ' + rel + ' link outside the result set.');
      continue;
    }
    assert.ok(link?.href, 'The ' + rel + ' control has a native anchor href.');
    const target = new URL(link.href, origin);
    assert.equal(target.origin, origin);
    assert.equal(target.pathname, '/search');
    const expected = new URL(current);
    if (nextPage === 1) expected.searchParams.delete('page'); else expected.searchParams.set('page', String(nextPage));
    assert.deepEqual([...target.searchParams].sort(), [...expected.searchParams].sort(), 'Native ' + rel + ' href preserves query, kind and sort.');
    turns[rel] = target.pathname + target.search;
  }
  assert.doesNotMatch(html, /QA_HIDDEN_DRAFT|QA_HIDDEN_FUTURE/);
  return turns;
};

try {
  const high = Array.from({ length: 45 }, (_, index) => ({
    id: 1000 + index, slug: 'qa-search-high-' + String(index + 1).padStart(2, '0'),
    title: token + ' · old clue ' + String(index + 1).padStart(2, '0'),
    markdown: 'An older story, with a title that holds the search clue.', date: '2020-01-01', tags: [],
  }));
  const lower = { id: 2000, slug: 'qa-search-lower', title: 'A quiet tagged story', markdown: 'A lower relevance matching article.', date: '2021-01-01', tags: [token] };
  const newest = { id: 2001, slug: 'qa-search-newest', title: 'The newest body-only story', markdown: 'Before the clue. '.repeat(60) + token + ' After the clue. '.repeat(60), date: '2025-03-01', tags: [] };
  const rows = [...high, lower, newest,
    { id: 2002, slug: 'qa-search-draft', title: token + ' QA_HIDDEN_DRAFT', markdown: 'Withheld draft.', date: '2025-04-01', tags: [], status: 'draft' },
    { id: 2003, slug: 'qa-search-future', title: token + ' QA_HIDDEN_FUTURE', markdown: 'Not published yet.', date: '2999-01-01', tags: [] },
  ];
  const quoted = (value) => value == null ? 'NULL' : "'" + String(value).replaceAll("'", "''") + "'";
  const inserts = rows.map((row) => 'INSERT INTO content_articles (id, slug, title, markdown, created_at, category, tags_json, summary, status) VALUES ('
    + [row.id, row.slug, row.title, row.markdown, row.date, 'Local QA', JSON.stringify(row.tags), 'A neutral editorial summary without the query.', row.status || 'published'].map(quoted).join(',') + ');');
  writeFileSync(path.join(qa, 'fixtures.sql'), readFileSync(path.join(project, 'server/database/content-schema.sql'), 'utf8') + '\n' + inserts.join('\n'));
  writeFileSync(path.join(qa, 'wrangler.toml'), [
    'name = "blackstar-search-worker-qa"',
    'pages_build_output_dir = ' + JSON.stringify(dist.replaceAll('\\', '/')),
    'compatibility_date = "2025-07-15"', 'compatibility_flags = ["nodejs_compat"]',
    '[vars]', 'NUXT_PUBLIC_SITE_URL = ' + JSON.stringify(publicOrigin),
    '[[d1_databases]]', 'binding = "BLOG_CONTENT_DB"', 'database_name = "blackstar-search-worker-qa"',
    'database_id = ' + JSON.stringify(databaseId), '',
  ].join('\n'));
  console.log('Seeding an isolated local D1 (47 search matches plus excluded draft/future rows).');
  await waitForExit(start(['d1', 'execute', 'BLOG_CONTENT_DB', '--local', '--config', path.join(qa, 'wrangler.toml'), '--persist-to', state, '--file', path.join(qa, 'fixtures.sql')], 'seed.log'), 120_000, 'Local D1 search fixture seed');
  const port = await unusedPort();
  origin = 'http://127.0.0.1:' + port;
  const worker = start(['pages', 'dev', dist, '--ip', '127.0.0.1', '--port', String(port), '--inspector-port', '0',
    '--persist-to', state, '--d1', 'BLOG_CONTENT_DB=' + databaseId, '--compatibility-date', '2025-07-15', '--compatibility-flags', 'nodejs_compat',
    '--binding', 'NUXT_PUBLIC_SITE_URL=' + publicOrigin, '--show-interactive-dev-session=false'], 'worker.log');
  const deadline = Date.now() + 120_000;
  let ready = false;
  while (!ready && Date.now() < deadline) {
    interrupted.signal.throwIfAborted();
    assert.ok(worker.exitCode === null && worker.signalCode === null, 'Local Pages Worker exited during startup.');
    try { ready = (await request('/api/search/page', 1500)).status === 200; } catch { /* startup is not ready yet */ }
    if (!ready) await delay(300, undefined, { signal: interrupted.signal });
  }
  assert.ok(ready, 'Local Pages Worker did not become ready within 120 seconds.');

  const pages = [];
  for (const page of [1, 2, 3, 4]) {
    const result = await json(searchPath({ page: String(page) }));
    assert.deepEqual(result.counts, { all: 47, article: 47, glint: 0 }, 'Complete counts exclude drafts, future content and unrelated built-in glints.');
    assert.deepEqual([result.total, result.page, result.pageSize, result.totalPages, result.items.length], [47, page, 12, 4, page === 4 ? 11 : 12]);
    pages.push(result);
  }
  const all = pages.flatMap((page) => page.items);
  assert.deepEqual(all.map((item) => item.slug), [...high, lower, newest].map((row) => row.slug), 'All 47 matches remain ordered and reachable beyond the legacy cutoff.');
  assert.equal(new Set(all.map((item) => item.url)).size, 47);
  assert.deepEqual(pages[1].items.map((item) => item.slug), high.slice(12, 24).map((row) => row.slug), 'Page two contains results 13–24.');
  assert.equal(pages[3].items.at(-1).slug, newest.slug, 'Page four reaches result 47.');
  assert.equal(all.find((item) => item.slug === newest.slug)?.matchField, 'content', 'The newest match exists only in the body.');
  for (const item of all) {
    assert.ok(Array.from(item.articleContent).length <= 150);
    assert.ok(Array.from(item.summary).length <= 150);
    assert.ok(!('contentHtml' in item) && !('content' in item) && !('body' in item) && !('text' in item));
  }
  const recent = await json(searchPath({ sort: 'recent' }));
  assert.equal(recent.total, 47);
  assert.equal(recent.items[0].slug, newest.slug, 'Recent order searches all matches before paging, including the true newest body match.');
  const glints = await json(searchPath({ kind: 'glint' }));
  assert.deepEqual(glints, { items: [], counts: { all: 47, article: 47, glint: 0 }, total: 0, page: 1, pageSize: 12, totalPages: 0 });
  const clamped = await json(searchPath({ page: '99999' }));
  assert.equal(clamped.page, 4);
  assert.deepEqual(clamped.items, pages[3].items);
  const legacy = await json(searchPath({}, '/api/search'));
  assert.ok(Array.isArray(legacy), 'The compass endpoint retains its array contract.');
  assert.equal(legacy.length, 40);
  assert.deepEqual(legacy.map((item) => item.slug), high.slice(0, 40).map((row) => row.slug));
  assert.doesNotMatch(JSON.stringify([pages, recent, glints, legacy]), /QA_HIDDEN_DRAFT|QA_HIDDEN_FUTURE|qa-search-draft|qa-search-future/);

  const turns = await ssrPage(searchPath({ page: '2' }, '/search'), pages[1].items, 2);
  await ssrPage(turns.prev, pages[0].items, 1);
  await ssrPage(turns.next, pages[2].items, 3);
  await ssrPage(searchPath({ page: '4' }, '/search'), pages[3].items, 4);
  const filteredRecent = await json(searchPath({ kind: 'article', sort: 'recent', page: '2' }));
  await ssrPage(searchPath({ kind: 'article', sort: 'recent', page: '2' }, '/search'), filteredRecent.items, 2);
  summary = 'Local search Worker+D1 checks passed: 47 unique matches across 4 pages, legacy array 40, true recent order, excluded draft/future content, 5 raw SSR pages with native GET/previous/next navigation, bounded snippets, canonical/noindex; ' + assertions + ' HTTP contracts.';
  passed = true;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  try { for (const child of [...children].reverse()) await stopChild(child); }
  catch (error) { passed = false; process.exitCode = 1; console.error(error.message); }
  process.removeListener('SIGINT', stopSignal);
  process.removeListener('SIGTERM', stopSignal);
  if (passed) {
    try {
      // Remove only the exact OS temporary directory created by this run.
      const resolved = realpathSync(qa);
      assert.equal(path.dirname(resolved), temporaryBase);
      assert.ok(path.basename(resolved).startsWith('blackstar-search-worker-'));
      rmSync(qa, { recursive: true, force: false, maxRetries: 6, retryDelay: 200 });
      console.log(summary);
    } catch (error) { passed = false; process.exitCode = 1; console.error('Local checks passed, but temporary-directory cleanup failed: ' + error.message); }
  }
  if (!passed) console.error('Retained this run’s QA directory for diagnosis: ' + qa);
}
