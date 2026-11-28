import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rankRelatedArticles } from '../server/utils/related-articles.ts';

const article = (overrides = {}) => ({
  id: 1,
  slug: 'current',
  articleTitle: 'Current',
  articleCover: '',
  createTime: '2026-01-01',
  category: '前端',
  tags: ['Nuxt', 'SEO'],
  ...overrides,
});

test('ranks tag overlap ahead of category and recency', () => {
  const current = article();
  const ranked = rankRelatedArticles(current, [
    article({ id: 2, slug: 'same-category-new', category: '前端', tags: [], createTime: '2026-10-01' }),
    article({ id: 3, slug: 'one-tag', category: '生活', tags: ['Nuxt'], createTime: '2025-01-01' }),
    article({ id: 4, slug: 'two-tags', category: '生活', tags: ['Nuxt', 'SEO'], createTime: '2024-01-01' }),
  ], 2);
  assert.deepEqual(ranked.map((entry) => entry.slug), ['two-tags', 'one-tag']);
});

test('is deterministic for ties and never recommends the current article', () => {
  const current = article();
  const ranked = rankRelatedArticles(current, [
    current,
    article({ id: 2, slug: 'b', tags: [] }),
    article({ id: 3, slug: 'a', tags: [] }),
  ], 4);
  assert.deepEqual(ranked.map((entry) => entry.slug), ['a', 'b']);
});

test('supports an empty tag list without collapsing the recommendations', () => {
  const current = article({ tags: [] });
  const ranked = rankRelatedArticles(current, [
    article({ id: 2, slug: 'same-category', category: '前端' }),
    article({ id: 3, slug: 'other-category', category: '生活' }),
  ], 4);
  assert.equal(ranked[0].slug, 'same-category');
  assert.equal(ranked.length, 2);
});