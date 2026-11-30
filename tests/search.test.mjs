import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeSearchOptions, normalizeSearchQuery, searchTokens, splitSearchHighlights } from '../src/utils/search.ts';
import { searchDocumentPage, searchDocuments, searchExcerpt } from '../server/utils/content-search.ts';

const document = (overrides = {}) => ({
  id: 1, slug: 'story', title: '一则故事', summary: '一段日常', text: '记录生活',
  kind: 'article', date: '2026-11-20', url: '/article/story', ...overrides,
});

test('normalizes repeated parameters, whitespace and long Unicode queries consistently', () => {
  assert.equal(normalizeSearchQuery(['  Vue\n 动画  ', 'ignored']), 'Vue 动画');
  assert.equal(normalizeSearchQuery({ q: 'Vue' }), '');
  assert.deepEqual(searchTokens('Vue vue  CSS'), ['vue', 'css']);
  assert.equal(Array.from(normalizeSearchQuery('🌟'.repeat(130))).length, 120);
});

test('requires every token, including tokens found across different fields', () => {
  const documents = [
    document({ title: 'Vue 组合式实践', tags: ['架构'] }),
    document({ id: 2, title: 'Vue 入门', url: '/article/intro' }),
  ];
  assert.deepEqual(searchDocuments(documents, 'vue 架构').map((item) => item.id), [1]);
  assert.deepEqual(searchDocuments(documents, '  '), []);
});

test('ranks a title match ahead of a newer body match and reports the field', () => {
  const documents = [
    document({ id: 2, text: 'Nuxt 的故事', date: '2026-11-25', url: '/article/new' }),
    document({ title: 'Nuxt 迁移清单', date: '2024-01-01' }),
  ];
  const results = searchDocuments(documents, 'Nuxt');
  assert.deepEqual(results.map((item) => item.id), [1, 2]);
  assert.equal(results[0].matchField, 'title');
  assert.equal(results[1].matchField, 'content');
});

test('keeps a late body match visible without returning the full post', () => {
  const body = `${'平常的日子。'.repeat(150)}窗边的猫把星光藏起来了。${'晚安。'.repeat(80)}`;
  const [result] = searchDocuments([document({ text: body })], '星光');
  assert.ok(result.articleContent.includes('星光'));
  assert.ok(result.articleContent.startsWith('…'));
  assert.ok(Array.from(result.articleContent).length <= 150);
  assert.notEqual(result.articleContent, body);
});

test('preserves the editorial summary and Unicode characters in context windows', () => {
  const [result] = searchDocuments([document({ summary: '这里有一束星光', text: '正文很长'.repeat(300) })], '星光');
  assert.equal(result.summary, '这里有一束星光');
  assert.equal(result.articleContent, result.summary);
  const excerpt = searchExcerpt(`${'🌙'.repeat(90)}星光${'🌟'.repeat(90)}`, ['星光']);
  assert.ok(excerpt.includes('星光'));
  assert.ok(excerpt.isWellFormed());
  assert.ok(Array.from(excerpt).length <= 150);
});

test('shows the complete set of AND-matched tags when no paragraph contains every term', () => {
  const [result] = searchDocuments([document({
    title: '一只猫咪的午后',
    summary: '窗外的风很轻。',
    text: '我坐下来写一篇文章。',
    tags: ['CSS', '动画'],
  })], 'CSS 动画');
  assert.equal(result.matchField, 'tags');
  assert.equal(result.articleContent, 'CSS · 动画');
});

test('keeps articles and glints with colliding numeric IDs on their own permanent URLs', () => {
  const results = searchDocuments([
    document({ title: '猫的故事' }),
    document({ title: '猫的午后', kind: 'glint', url: '/glints/cat', emoji: '🐱' }),
  ], '猫');
  assert.deepEqual(new Set(results.map((item) => item.url)), new Set(['/article/story', '/glints/cat']));
  assert.equal(results.find((item) => item.kind === 'glint').emoji, '🐱');
});

test('sorts ties by date then URL and bounds the response to forty matches', () => {
  const documents = Array.from({ length: 45 }, (_, index) => document({ id: index, title: '星光', url: `/article/${String(index).padStart(2, '0')}` }));
  const results = searchDocuments(documents.reverse(), '星光');
  assert.equal(results.length, 40);
  assert.equal(results[0].url, '/article/00');
  assert.deepEqual(searchDocuments([document({ title: '星光' }), document({ id: 2, title: '星光', date: '2026-11-25' })], '星光').map((item) => item.id), [2, 1]);
});

test('treats regex punctuation and HTML as literal text during highlighting', () => {
  const text = 'C++、[猫]、a.b 和 <img src=x onerror=alert(1)> 都是文本';
  const parts = splitSearchHighlights(text, 'C++ [猫] a.b <img');
  assert.equal(parts.map((part) => part.text).join(''), text);
  assert.deepEqual(parts.filter((part) => part.matched).map((part) => part.text), ['C++', '[猫]', 'a.b', '<img']);
  assert.equal(splitSearchHighlights('NUXT 和 Nuxt', 'nuxt').filter((part) => part.matched).length, 2);
  assert.deepEqual(splitSearchHighlights('无结果', '.*'), [{ text: '无结果', matched: false }]);
});

test('prefers the longest overlapping keyword without duplicating text', () => {
  const parts = splitSearchHighlights('Nuxt4、Nuxt 和 Vue', 'Nuxt Nuxt4 Vue');
  assert.equal(parts.map((part) => part.text).join(''), 'Nuxt4、Nuxt 和 Vue');
  assert.deepEqual(parts.filter((part) => part.matched).map((part) => part.text), ['Nuxt4', 'Nuxt', 'Vue']);
  assert.deepEqual(splitSearchHighlights('', 'Vue'), [{ text: '', matched: false }]);
});

const crowdedPublication = () => [
  ...Array.from({ length: 45 }, (_, index) => document({
    id: index, slug: 'old-' + index, title: '星光', date: '2024-01-01',
    url: '/article/' + String(index).padStart(2, '0'),
  })),
  document({ id: 100, slug: 'window', title: '窗边', text: '星光', date: '2025-02-01', kind: 'glint', url: '/glints/window', emoji: '🌟' }),
  document({ id: 101, slug: 'new', title: '最近写下', text: '星光', date: '2025-03-01', url: '/article/new' }),
];

test('normalizes repeated kind, sort and page parameters and rejects invalid page numbers', () => {
  assert.deepEqual(normalizeSearchOptions(), { kind: 'all', sort: 'relevance', page: 1 });
  assert.deepEqual(normalizeSearchOptions({ kind: ['glint', 'article'], sort: ['recent', 'bad'], page: [' 02 ', '5'] }), { kind: 'glint', sort: 'recent', page: 2 });
  assert.deepEqual(normalizeSearchOptions({ kind: 'bad', sort: 'bad', page: 3 }), { kind: 'all', sort: 'relevance', page: 3 });
  for (const page of ['', null, undefined, {}, [], '0', '-1', '1.5', '1e2', 'Infinity', '9007199254740992', 1.5, NaN]) {
    assert.equal(normalizeSearchOptions({ page }).page, 1, String(page));
  }
  assert.equal(normalizeSearchOptions({ page: String(Number.MAX_SAFE_INTEGER) }).page, Number.MAX_SAFE_INTEGER);
});

test('counts all matches before the former forty-result cutoff while keeping the compass contract', () => {
  const documents = crowdedPublication();
  const legacy = searchDocuments(documents, '星光');
  assert.equal(legacy.length, 40);
  assert.equal(legacy.some((item) => item.kind === 'glint'), false);
  const page = searchDocumentPage(documents, '星光');
  assert.deepEqual(page.counts, { all: 47, article: 46, glint: 1 });
  assert.equal(page.items.length, 12);
  assert.deepEqual([page.total, page.page, page.pageSize, page.totalPages], [47, 1, 12, 4]);
});

test('filters a lower-scored glint from the complete publication, not a clipped result array', () => {
  const page = searchDocumentPage(crowdedPublication(), '星光', { kind: 'glint' });
  assert.deepEqual(page.items.map((item) => item.url), ['/glints/window']);
  assert.deepEqual(page.counts, { all: 47, article: 46, glint: 1 });
  assert.deepEqual([page.total, page.page, page.totalPages], [1, 1, 1]);
});

test('recent sorting finds the newest body match even when relevance would exclude it', () => {
  const documents = crowdedPublication();
  const page = searchDocumentPage(documents, '星光', { sort: 'recent' });
  assert.deepEqual(page.items.slice(0, 2).map((item) => item.id), [101, 100]);
  assert.equal(searchDocumentPage(documents, '星光', { kind: 'article', sort: 'recent' }).items[0].id, 101);
});

test('stable date and URL ties let every match be reached once across all pages', () => {
  const documents = crowdedPublication().reverse();
  const originalOrder = documents.map((item) => item.url);
  const pages = Array.from({ length: 4 }, (_, index) => searchDocumentPage(documents, '星光', { page: index + 1 }));
  const urls = pages.flatMap((page) => page.items.map((item) => item.url));
  assert.equal(urls.length, 47);
  assert.equal(new Set(urls).size, 47);
  assert.deepEqual(new Set(urls), new Set(documents.map((item) => item.url)));
  assert.equal(urls[0], '/article/00');
  assert.equal(urls[44], '/article/44');
  assert.deepEqual(documents.map((item) => item.url), originalOrder);
  assert.deepEqual(searchDocumentPage(documents.slice().reverse(), '星光', { page: 2 }).items, pages[1].items);
});

test('clamps valid oversized pages after filtering and handles invalid pages and empty sets honestly', () => {
  const documents = crowdedPublication();
  const last = searchDocumentPage(documents, '星光', { page: Number.MAX_SAFE_INTEGER });
  assert.deepEqual([last.page, last.items.length], [4, 11]);
  assert.deepEqual(searchDocumentPage(documents, '星光', { page: 'bad' }).items, searchDocumentPage(documents, '星光').items);
  assert.equal(searchDocumentPage(documents, '星光', { kind: 'glint', page: 99 }).page, 1);
  const onlyArticles = documents.filter((item) => item.kind === 'article');
  const filteredEmpty = searchDocumentPage(onlyArticles, '星光', { kind: 'glint', page: 99 });
  assert.deepEqual(filteredEmpty, { items: [], counts: { all: 46, article: 46, glint: 0 }, total: 0, page: 1, pageSize: 12, totalPages: 0 });
  for (const query of ['', '   ', 'nothing-matches']) {
    assert.deepEqual(searchDocumentPage(documents, query, { page: 99 }), { items: [], counts: { all: 0, article: 0, glint: 0 }, total: 0, page: 1, pageSize: 12, totalPages: 0 });
  }
});

test('pages preserve Unicode, literal AND matching and the public bounded snippet whitelist', () => {
  const longBody = '🌙'.repeat(200) + '星光 C++' + '晚安'.repeat(300);
  const documents = crowdedPublication().map((item) => ({ ...item, text: longBody, summary: '🌟'.repeat(200) }));
  documents.push(document({ id: 999, title: 'a different story', text: 'C++', url: '/article/unmatched' }));
  const page = searchDocumentPage(documents, '星光 C++', { page: 2 });
  assert.equal(page.counts.all, 47);
  assert.equal(page.items.length, 12);
  const allowed = ['id', 'slug', 'articleTitle', 'articleContent', 'summary', 'category', 'createTime', 'kind', 'url', 'emoji', 'matchField'].sort();
  for (const item of page.items) {
    assert.deepEqual(Object.keys(item).sort(), allowed);
    assert.ok(item.articleContent.includes('星光 C++'));
    assert.ok(Array.from(item.articleContent).length <= 150);
    assert.ok(Array.from(item.summary).length <= 150);
    assert.ok(item.articleContent.isWellFormed());
    assert.ok(item.summary.isWellFormed());
  }
  assert.ok(!JSON.stringify(page).includes(longBody));
});
