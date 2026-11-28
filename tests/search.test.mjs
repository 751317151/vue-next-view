import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeSearchQuery, searchTokens, splitSearchHighlights } from '../src/utils/search.ts';
import { searchDocuments, searchExcerpt } from '../server/utils/content-search.ts';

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
