import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { toGrowthSnapshot } from '../server/utils/public-growth.ts';
import { growthTotals } from '../src/utils/growth.ts';

const article = {
  id: 7, slug: '一颗种子', articleTitle: '一颗种子', createTime: '2024-01-02',
  category: '创意', articleContent: '## 小树\n\n继续 生长 🌱', articleCover: '/cover.jpg',
  summary: '不应输出的摘要', contentHtml: '<p>不应输出</p>', revisions: [],
};
const glint = {
  id: 8, slug: '一束光', title: '一束光', date: '2024-01-03', emoji: '✨',
  body: '不应输出的正文', html: '<p>不应输出</p>', text: '不应输出', summary: '不应输出',
};
const capturedAt = '2026-12-01T10:11:12.000Z';

test('the snapshot allowlist carries only timeline metadata, independently of body length', () => {
  const snapshot = toGrowthSnapshot([article], [glint], capturedAt);
  assert.deepEqual(snapshot, {
    capturedAt,
    articles: [{ id: 7, slug: article.slug, articleTitle: article.articleTitle, createTime: '2024-01-02', category: '创意', wordCount: 10 }],
    glints: [{ id: 8, slug: glint.slug, title: glint.title, date: '2024-01-03', emoji: '✨', path: '/glints/' + encodeURIComponent(glint.slug) }],
  });
  const large = toGrowthSnapshot([{ ...article, articleContent: 'x'.repeat(500_000) }], [{ ...glint, body: 'y'.repeat(500_000) }], capturedAt);
  assert.equal(large.articles[0].wordCount, 500_000);
  assert.ok(JSON.stringify(large).length < 500);
  assert.equal(article.articleContent, '## 小树\n\n继续 生长 🌱');
});

test('empty, glint-only and mixed snapshots keep the same totals and character metric', () => {
  assert.deepEqual(growthTotals([], []), { articles: 0, glints: 0, total: 0, words: 0, categories: 0 });
  const snapshot = toGrowthSnapshot([article, { ...article, id: 9, category: undefined }, { ...article, id: 10 }], [glint]);
  assert.deepEqual(growthTotals([], snapshot.glints), { articles: 0, glints: 1, total: 1, words: 0, categories: 0 });
  assert.deepEqual(growthTotals(snapshot.articles, snapshot.glints), { articles: 3, glints: 1, total: 4, words: 30, categories: 1 });
  assert.ok(Number.isFinite(Date.parse(snapshot.capturedAt)));
});

const names = ['defineEventHandler', 'setResponseHeader', 'useStorage'];
const saved = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
globalThis.defineEventHandler = (handler) => handler;
globalThis.setResponseHeader = (event, name, value) => event.headers.set(name, value);
globalThis.useStorage = (name) => {
  assert.equal(name, 'assets:glints');
  return { getKeys: async () => ['light.md'], getItem: async () => '---\ntitle: 一束光\nslug: 一束光\ndate: 2024-01-03\nemoji: ✨\n---\n这束光一直都在。' };
};
const { default: route } = await import('../server/api/growth.get.ts');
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
const event = (rows, queries, failure) => ({
  headers: new Headers(), context: { cloudflare: { env: { BLOG_CONTENT_DB: {
    prepare(sql) {
      queries.push(sql);
      assert.match(sql, /FROM content_articles/);
      assert.match(sql, /status = 'published'/);
      assert.match(sql, /created_at <= date\('now'\)/);
      return { all: async () => { if (failure) throw failure; return { success: true, results: rows }; } };
    },
  } } } },
});

test('the real API reads the real repository anew per request, bypassing the article API cache', async () => {
  const queries = [];
  const first = event([row], queries);
  const result = await route(first);
  assert.equal(first.headers.get('cache-control'), 'no-store');
  assert.equal(result.articles.length, 1);
  assert.equal(result.glints.length, 1);
  assert.equal(result.articles[0].wordCount, 10);
  const second = event([], queries);
  const withdrawn = await route(second);
  assert.deepEqual(withdrawn.articles, []);
  assert.equal(withdrawn.glints.length, 1);
  assert.equal(queries.length, 2);
  assert.ok(!JSON.stringify(result).includes('markdown'));
});

test('database errors propagate with no-store instead of becoming successful empty statistics', async () => {
  const request = event([], [], new Error('D1 is unavailable'));
  await assert.rejects(route(request), /D1 is unavailable/);
  assert.equal(request.headers.get('cache-control'), 'no-store');
});

test('malformed published records fail rather than outputting a partial timeline', async () => {
  await assert.rejects(route(event([{ ...row, tags_json: '{oops' }], [])), /tags/);
});
