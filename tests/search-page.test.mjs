import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argument = '--search-page-probe=';
const scenario = process.argv.find((value) => value.startsWith(argument))?.slice(argument.length);
const prefix = 'SEARCH_PAGE_RESULT=';

const article = (slug, { title = '星光 ' + slug, id = 1000, date = '2024-01-01', draft } = {}) => [
  '---', 'title: ' + title, 'slug: ' + slug, 'id: ' + id, 'date: ' + date,
  ...(draft === undefined ? [] : ['draft: ' + draft]),
  '---',
  '平常的日子。'.repeat(100) + '星光始终在这里。' + '晚安。'.repeat(100),
  '', '```ts', 'const NUXT_PUBLIC_SITE_URL = true;', '```',
].join('\n');
const glint = (slug, date = '2025-02-01') => [
  '---', 'title: 窗边', 'slug: ' + slug, 'date: ' + date, 'emoji: 🌟', '---', '窗边有一束星光。',
].join('\n');

const probe = async (name) => {
  const articles = new Map();
  const glints = new Map();
  if (name === 'mixed') {
    for (let index = 0; index < 45; index += 1) {
      const slug = 'old-' + String(index).padStart(2, '0');
      articles.set(slug + '.md', article(slug, { id: 1000 + index }));
    }
    articles.set('new.md', article('new', { title: '最近写下', id: 2001, date: '2025-03-01' }));
    articles.set('draft.md', article('withheld-draft', { title: '星光 HIDDEN_DRAFT_NEEDLE', id: 2002, draft: 'TRUE' }));
    articles.set('future.md', article('withheld-future', { title: '星光 HIDDEN_FUTURE_NEEDLE', id: 2003, date: '2999-01-01' }));
    glints.set('window.md', glint('窗边'));
    glints.set('future.md', glint('未来的窗边', '2999-01-01'));
  }
  if (name === 'invalid-draft') articles.set('invalid.md', article('invalid', { draft: 'tru' }));

  // Fresh child processes retain real module caches. Only Nitro's host globals
  // and bundled Markdown asset storage are supplied; no repository is replaced.
  globalThis.defineEventHandler = (handler) => handler;
  globalThis.getQuery = (event) => event.query;
  globalThis.createError = (options) => Object.assign(new Error(options.statusMessage), options);
  globalThis.useStorage = (key) => {
    assert.notEqual(name, 'blank-query', 'a blank query must not open content storage');
    assert.ok(key === 'assets:articles' || key === 'assets:glints');
    const files = key === 'assets:articles' ? articles : glints;
    return { getKeys: async () => [...files.keys()], getItem: async (file) => files.get(file) };
  };
  const [{ default: legacy }, { default: paged }] = await Promise.all([
    import('../server/api/search.get.ts'),
    import('../server/api/search/page.get.ts'),
  ]);
  const event = (query) => ({ context: {}, query });

  if (name === 'invalid-draft') {
    await assert.rejects(paged(event({ q: '星光' })), /draft .*必须是 true 或 false/);
    await assert.rejects(legacy(event({ q: '星光' })), /draft .*必须是 true 或 false/);
    return { scenario: name, rejected: true };
  }
  if (name === 'empty' || name === 'blank-query') {
    const query = { q: name === 'empty' ? '星光' : ['   ', '星光'], page: '99' };
    assert.deepEqual(await legacy(event(query)), []);
    assert.deepEqual(await paged(event(query)), { items: [], counts: { all: 0, article: 0, glint: 0 }, total: 0, page: 1, pageSize: 12, totalPages: 0 });
    return { scenario: name, empty: true };
  }

  const original = await legacy(event({ q: '星光' }));
  assert.ok(Array.isArray(original));
  assert.equal(original.length, 40);
  assert.equal(original.some((item) => item.kind === 'glint'), false);
  const first = await paged(event({ q: '星光' }));
  assert.deepEqual(first.counts, { all: 47, article: 46, glint: 1 });
  assert.deepEqual([first.total, first.page, first.pageSize, first.totalPages, first.items.length], [47, 1, 12, 4, 12]);
  const light = await paged(event({ q: ['星光', 'ignored'], kind: ['glint', 'article'], sort: ['recent', 'ignored'], page: ['99', '1'] }));
  assert.equal(light.total, 1);
  assert.equal(light.page, 1);
  assert.equal(light.items[0].url, '/glints/' + encodeURIComponent('窗边'));
  assert.equal(light.items[0].emoji, '🌟');
  assert.deepEqual(light.counts, first.counts);
  const recent = await paged(event({ q: '星光', sort: 'recent' }));
  assert.equal(recent.items[0].slug, 'new');
  assert.equal(recent.items[1].kind, 'glint');
  const pages = await Promise.all([1, 2, 3, 4].map((page) => paged(event({ q: '星光', page: String(page) }))));
  const items = pages.flatMap((page) => page.items);
  assert.equal(items.length, 47);
  assert.equal(new Set(items.map((item) => item.url)).size, 47);
  assert.deepEqual((await paged(event({ q: '星光', page: String(Number.MAX_SAFE_INTEGER) }))).items, pages[3].items);
  assert.deepEqual((await paged(event({ q: '星光', page: '-1' }))).items, first.items);
  assert.equal((await paged(event({ q: 'NUXT_PUBLIC_SITE_URL' }))).total, 46, 'Markdown code identifiers remain searchable');
  for (const item of items) {
    assert.ok(Array.from(item.articleContent).length <= 150);
    assert.ok(Array.from(item.summary).length <= 150);
    assert.ok(!('contentHtml' in item));
    assert.ok(!('text' in item));
    assert.ok(!('body' in item));
  }
  const serialized = JSON.stringify([first, light, recent, pages]);
  assert.ok(!serialized.includes('withheld'));
  assert.ok(!serialized.includes('HIDDEN_'));
  assert.ok(!serialized.includes('未来的窗边'));
  assert.ok(!serialized.includes('平常的日子。'.repeat(100)));
  return { scenario: name, total: first.total, pages: first.totalPages, compatibleLegacySize: original.length };
};

if (scenario) {
  const result = await probe(scenario);
  process.stdout.write(prefix + JSON.stringify(result) + '\n');
} else {
  for (const name of ['mixed', 'empty', 'blank-query', 'invalid-draft']) {
    test('real search routes preserve public-content and page contracts: ' + name, () => {
      const output = execFileSync(process.execPath, [path.join(root, 'node_modules/vite-node/dist/cli.mjs'), fileURLToPath(import.meta.url), argument + name], {
        cwd: root, encoding: 'utf8', timeout: 30_000,
      });
      const line = output.split(/\r?\n/).find((value) => value.startsWith(prefix));
      assert.ok(line, 'the real route probe returned verification evidence');
      assert.equal(JSON.parse(line.slice(prefix.length)).scenario, name);
    });
  }
}
