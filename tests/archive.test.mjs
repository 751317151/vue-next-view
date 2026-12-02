import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ARCHIVE_PAGE_SIZE, archiveLocation, normalizeArchiveOptions } from '../src/utils/archive.ts';
import { toArchivePage } from '../server/utils/public-archive.ts';

const article = Object.freeze({
  id: 7, slug: '一颗种子', articleTitle: '一颗种子', createTime: '2024-01-02',
  category: '创意', articleContent: '## 小树\n\n继续 生长 🌱', articleCover: '/cover.jpg',
  summary: '一颗种子的漫长旅程', contentHtml: '<p>private detail</p>',
  revisions: [{ summary: 'private revision' }], futureDetail: { secret: 'private future field' },
});
const glint = Object.freeze({
  id: 8, slug: '一束光', title: '一束光', date: '2023-12-31', emoji: '✨',
  body: 'private body', html: '<p>private html</p>', text: '纯文本里的小小微光', summary: '',
  futureDetail: { secret: 'private future field' },
});

test('normalization applies the same defaults to absent, malformed and repeated query parameters', () => {
  const defaults = { kind: 'all', year: '', page: 1 };
  for (const value of [undefined, null, false, 'article', [], {}]) {
    assert.deepEqual(normalizeArchiveOptions(value), defaults);
  }
  assert.deepEqual(normalizeArchiveOptions({ kind: ['glint', 'article'], year: ['2024', '2023'], page: ['2', '3'] }), {
    kind: 'glint', year: '2024', page: 2,
  });
  assert.deepEqual(normalizeArchiveOptions({ kind: ['invalid', 'article'], year: ['', '2024'], page: ['bad', '2'] }), defaults);
  assert.deepEqual(normalizeArchiveOptions({ kind: 'article', year: ' 1000 ', page: ' 002 ' }), { kind: 'article', year: '1000', page: 2 });
  assert.equal(normalizeArchiveOptions({ year: '9999' }).year, '9999');
  for (const year of ['0000', '0999', '10000', '24', '2024x', '+2024', '2024.0', 2024, true]) {
    assert.equal(normalizeArchiveOptions({ year }).year, '', String(year));
  }
  for (const page of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '0', '-1', '+2', '2.5', '1e2', '9007199254740992', true]) {
    assert.equal(normalizeArchiveOptions({ page }).page, 1, String(page));
  }
  assert.equal(normalizeArchiveOptions({ page: Number.MAX_SAFE_INTEGER }).page, Number.MAX_SAFE_INTEGER);
  assert.equal(normalizeArchiveOptions({ page: String(Number.MAX_SAFE_INTEGER) }).page, Number.MAX_SAFE_INTEGER);
});

test('archive locations omit defaults and keep a stable filter/year/page query order', () => {
  assert.deepEqual(archiveLocation({ kind: 'all', year: '', page: 1 }), { path: '/archive', query: {} });
  assert.deepEqual(archiveLocation({ kind: 'article', year: '', page: 1 }), { path: '/archive', query: { kind: 'article' } });
  const location = archiveLocation({ kind: 'glint', year: '2024', page: 3 });
  assert.deepEqual(location, { path: '/archive', query: { kind: 'glint', year: '2024', page: '3' } });
  assert.deepEqual(Object.keys(location.query), ['kind', 'year', 'page']);
  assert.deepEqual(archiveLocation({ kind: 'all', year: '2024', page: 2 }), { path: '/archive', query: { year: '2024', page: '2' } });
});

test('explicit projection exposes only public clues and leaves the original records and arrays intact', () => {
  const articles = Object.freeze([article]);
  const glints = Object.freeze([glint]);
  const before = JSON.stringify({ articles, glints });
  const result = toArchivePage(articles, glints);
  assert.deepEqual(result.items, [
    { key: `article:${article.slug}`, kind: 'article', id: 7, slug: article.slug, title: article.articleTitle,
      date: '2024-01-02', summary: article.summary, path: `/article/${encodeURIComponent(article.slug)}`,
      category: '创意', minutes: 1, emoji: '📖' },
    { key: `glint:${glint.slug}`, kind: 'glint', id: 8, slug: glint.slug, title: glint.title,
      date: '2023-12-31', summary: glint.text, path: `/glints/${encodeURIComponent(glint.slug)}`,
      category: '', minutes: 0, emoji: '✨' },
  ]);
  for (const item of result.items) {
    assert.deepEqual(Object.keys(item), ['key', 'kind', 'id', 'slug', 'title', 'date', 'summary', 'path', 'category', 'minutes', 'emoji']);
  }
  assert.ok(!JSON.stringify(result).includes('private'));
  assert.equal(JSON.stringify({ articles, glints }), before);
  assert.equal(toArchivePage([{ ...article, articleContent: 'a'.repeat(1_200) }], []).items[0].minutes, 3);
  assert.equal(toArchivePage([{ ...article, category: undefined }], []).items[0].category, '');
});

test('summaries are bounded by Unicode code points without splitting emoji or double-parsing article code', () => {
  const long = '🌸'.repeat(161);
  const result = toArchivePage([
    { ...article, slug: 'long', summary: long },
    { ...article, slug: 'literal', summary: '**literal code** and NUXT_PUBLIC_SITE_URL' },
    { ...article, slug: 'fallback', summary: '', articleContent: `# 标题\n\n${long}` },
  ], [
    { ...glint, slug: 'explicit', summary: `<b>${long}</b>`, text: 'fallback should not win' },
    { ...glint, slug: 'fallback', summary: '   ', text: long },
    { ...glint, slug: 'exact', summary: '', text: '🌸'.repeat(160) },
  ]);
  for (const item of result.items) {
    assert.ok(Array.from(item.summary).length <= 160);
    assert.doesNotMatch(item.summary, /\p{Surrogate}/u);
  }
  const summaries = new Map(result.items.map((item) => [item.key, item.summary]));
  assert.equal(summaries.get('article:literal'), '**literal code** and NUXT_PUBLIC_SITE_URL');
  for (const key of ['article:long', 'article:fallback', 'glint:explicit', 'glint:fallback']) {
    assert.equal(summaries.get(key), '🌸'.repeat(159) + '…');
  }
  assert.equal(summaries.get('glint:exact'), '🌸'.repeat(160));
  const escaped = toArchivePage([{ ...article, slug: '空 格?#/百分%' }], [{ ...glint, slug: '空 格?#/百分%' }]);
  assert.equal(escaped.items[0].path, '/article/' + encodeURIComponent('空 格?#/百分%'));
  assert.equal(escaped.items[1].path, '/glints/' + encodeURIComponent('空 格?#/百分%'));
});

test('empty, glint-only and mixed publications retain useful totals and true empty filters', () => {
  assert.deepEqual(toArchivePage([], [], { page: 3 }), {
    items: [], counts: { all: 0, article: 0, glint: 0 }, years: [],
    total: 0, page: 1, pageSize: 18, totalPages: 0, options: { kind: 'all', year: '', page: 1 },
  });
  const only = toArchivePage([], [glint]);
  assert.deepEqual(only.counts, { all: 1, article: 0, glint: 1 });
  assert.deepEqual(only.years, [{ year: '2023', count: 1 }]);
  const mixed = toArchivePage([article], [glint]);
  assert.equal(mixed.total, 2);
  assert.equal(mixed.totalPages, 1);
  const unknown = toArchivePage([article], [glint], { year: '1999', page: 7 });
  assert.deepEqual(unknown.items, []);
  assert.deepEqual(unknown.counts, { all: 0, article: 0, glint: 0 });
  assert.equal(unknown.totalPages, 0);
  assert.deepEqual(unknown.options, { kind: 'all', year: '1999', page: 1 });
  assert.deepEqual(unknown.years, [{ year: '2024', count: 1 }, { year: '2023', count: 1 }]);
});

test('kind counts depend only on the selected year and year counts only on the selected kind', () => {
  const articles = [article, { ...article, id: 9, slug: 'older', createTime: '2023-01-01' }];
  const glints = [glint, { ...glint, id: 10, slug: 'newer', date: '2024-01-04' }, { ...glint, id: 11, slug: 'oldest', date: '2022-01-01' }];
  const result = toArchivePage(articles, glints, { kind: 'article', year: '2024' });
  assert.deepEqual(result.counts, { all: 2, article: 1, glint: 1 });
  assert.deepEqual(result.years, [{ year: '2024', count: 1 }, { year: '2023', count: 1 }]);
  assert.deepEqual(result.items.map((entry) => entry.key), [`article:${article.slug}`]);
  const glintResult = toArchivePage(articles, glints, { kind: 'glint', year: '2024' });
  assert.deepEqual(glintResult.counts, result.counts);
  assert.deepEqual(glintResult.years, [{ year: '2024', count: 1 }, { year: '2023', count: 1 }, { year: '2022', count: 1 }]);
});

test('same-date ordering uses fixed kind and slug tie breakers independently of titles and input order', () => {
  const articles = [
    { ...article, id: 10, slug: 'z', articleTitle: 'A' },
    { ...article, id: 11, slug: 'a', articleTitle: 'Z' },
  ];
  const glints = [
    { ...glint, id: 12, slug: 'z', title: 'A', date: article.createTime },
    { ...glint, id: 13, slug: 'a', title: 'Z', date: article.createTime },
  ];
  const expected = ['article:a', 'article:z', 'glint:a', 'glint:z'];
  assert.deepEqual(toArchivePage(articles, glints).items.map((item) => item.key), expected);
  assert.deepEqual(toArchivePage([...articles].reverse(), [...glints].reverse()).items.map((item) => item.key), expected);
  assert.deepEqual(articles.map((item) => item.slug), ['z', 'a']);
  assert.deepEqual(glints.map((item) => item.slug), ['z', 'a']);
});

test('pagination is bounded, complete, deterministic and clamps even the largest safe requested page', () => {
  assert.equal(ARCHIVE_PAGE_SIZE, 18);
  const articles = Array.from({ length: 39 }, (_, index) => ({
    ...article, id: index + 1, slug: `entry-${String(38 - index).padStart(2, '0')}`,
  }));
  const pages = [1, 2, 3].map((page) => toArchivePage(articles, [], { page }));
  assert.deepEqual(pages.map((page) => page.items.length), [18, 18, 3]);
  for (const result of pages) {
    assert.equal(result.total, 39);
    assert.equal(result.totalPages, 3);
    assert.equal(result.pageSize, 18);
    assert.equal(result.options.page, result.page);
  }
  const keys = pages.flatMap((page) => page.items.map((item) => item.key));
  assert.equal(new Set(keys).size, 39);
  assert.deepEqual(keys, Array.from({ length: 39 }, (_, index) => `article:entry-${String(index).padStart(2, '0')}`));
  const last = toArchivePage(articles, [], { page: Number.MAX_SAFE_INTEGER });
  assert.deepEqual(last, pages[2]);
});

const names = ['defineEventHandler', 'setResponseHeader', 'getQuery', 'useStorage'];
const saved = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
globalThis.defineEventHandler = (handler) => handler;
globalThis.setResponseHeader = (event, name, value) => event.headers.set(name, value);
globalThis.getQuery = (event) => event.query || {};
let glintReads = 0;
globalThis.useStorage = (name) => {
  assert.equal(name, 'assets:glints');
  const sources = {
    'light.md': '---\ntitle: 一束光\nslug: 一束光\ndate: 2024-01-03\nemoji: ✨\n---\n这束光一直都在。',
    'old.md': '---\ntitle: 从前\nslug: 从前\ndate: 2023-01-03\n---\n从前的小小记录。',
    'future.md': '---\ntitle: 未来\nslug: 未来\ndate: 2999-01-01\n---\n未来不应提前出现。',
  };
  return { getKeys: async () => { glintReads += 1; return Object.keys(sources); }, getItem: async (key) => sources[key] };
};
const { default: route } = await import('../server/api/archive.get.ts');

after(() => {
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
});

const row = {
  id: 7, slug: 'a-seed', title: '一颗种子', markdown: '## 小树\n\n继续 生长 🌱',
  cover_url: '', created_at: '2024-01-02', updated_at: '2024-01-02',
  category: '创意', tags_json: '[]', summary: '', revisions_json: '[]',
};
const event = (rows, queries = [], { query = {}, failure, wait } = {}) => {
  const request = {
    headers: new Headers(), query, context: { cloudflare: { env: { BLOG_CONTENT_DB: {
      prepare(sql) {
        queries.push(sql);
        assert.equal(request.headers.get('cache-control'), 'no-store');
        assert.match(sql, /FROM content_articles/);
        assert.match(sql, /status = 'published'/);
        assert.match(sql, /created_at <= date\('now'\)/);
        return { all: async () => {
          if (wait) await wait;
          if (failure) throw failure;
          return { success: true, results: rows };
        } };
      },
    } } } },
  };
  return request;
};

test('the real API starts both repositories together, sets no-store before reads and applies normalized options', async () => {
  let release;
  const wait = new Promise((resolve) => { release = resolve; });
  const queries = [];
  const request = event([row], queries, { wait, query: { kind: ['article', 'glint'], year: ['2024', '2023'], page: '99' } });
  const pending = route(request);
  assert.equal(request.headers.get('cache-control'), 'no-store');
  assert.equal(queries.length, 1);
  assert.equal(glintReads, 1);
  release();
  const result = await pending;
  assert.deepEqual(result.options, { kind: 'article', year: '2024', page: 1 });
  assert.deepEqual(result.counts, { all: 2, article: 1, glint: 1 });
  assert.deepEqual(result.years, [{ year: '2024', count: 1 }]);
  assert.equal(result.items[0].summary, '继续 生长 🌱');
  assert.equal(result.items[0].minutes, 1);
  assert.ok(!JSON.stringify(result).includes('markdown'));
  assert.ok(!JSON.stringify(result).includes('未来'));
});

test('consecutive API request events see fresh repository values, including an empty D1 publication', async () => {
  const queries = [];
  const first = await route(event([row], queries));
  assert.equal(first.total, 3);
  assert.equal(first.counts.article, 1);
  const next = await route(event([{ ...row, title: '已更新的标题' }], queries));
  assert.equal(next.items.find((item) => item.kind === 'article').title, '已更新的标题');
  const withdrawn = await route(event([], queries));
  assert.equal(withdrawn.total, 2);
  assert.deepEqual(withdrawn.counts, { all: 2, article: 0, glint: 2 });
  assert.equal(queries.length, 3);
});

test('API failures propagate with no-store instead of becoming successful empty archive pages', async () => {
  const request = event([], [], { failure: new Error('D1 is unavailable') });
  await assert.rejects(route(request), /D1 is unavailable/);
  assert.equal(request.headers.get('cache-control'), 'no-store');
  const malformed = event([{ ...row, tags_json: '{oops' }]);
  await assert.rejects(route(malformed), /tags/);
  assert.equal(malformed.headers.get('cache-control'), 'no-store');
});
