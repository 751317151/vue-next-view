import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rankRelatedArticles, relatedArticleSummary } from '../server/utils/related-articles.ts';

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

test('blank tags never outrank a real category match', () => {
  const current = article({ tags: ['', ' ', '\t\n', '\u3000'] });
  const ranked = rankRelatedArticles(current, [
    article({ id: 2, slug: 'blank-only', category: '生活', tags: [' ', '', '\t\n'], createTime: '2026-10-01' }),
    article({ id: 3, slug: 'same-category', tags: [], createTime: '2025-01-01' }),
  ]);
  assert.deepEqual(ranked.map((entry) => entry.slug), ['same-category', 'blank-only']);
});

test('duplicate, case and whitespace variants count as one tag match', () => {
  const current = article({ tags: [' Nuxt ', 'nuxt', 'NUXT', ' SEO ', 'seo'] });
  const ranked = rankRelatedArticles(current, [
    article({ id: 2, slug: 'one-tag-repeated', category: '生活', tags: ['nuxt', ' NUXT', 'nuxt '], createTime: '2026-10-01' }),
    article({ id: 3, slug: 'two-real-tags', category: '生活', tags: ['seo ', ' NUXT'], createTime: '2025-01-01' }),
  ]);
  assert.deepEqual(ranked.map((entry) => entry.slug), ['two-real-tags', 'one-tag-repeated']);
});

test('category comparison stays exact and untrimmed', () => {
  const current = article({ category: 'Frontend', tags: [] });
  const ranked = rankRelatedArticles(current, [
    article({ id: 2, slug: 'case-variant', category: 'frontend', tags: [], createTime: '2026-10-01' }),
    article({ id: 3, slug: 'space-variant', category: ' Frontend ', tags: [], createTime: '2026-09-01' }),
    article({ id: 4, slug: 'exact', category: 'Frontend', tags: [], createTime: '2025-01-01' }),
  ]);
  assert.deepEqual(ranked.map((entry) => entry.slug), ['exact', 'case-variant', 'space-variant']);
});

test('shared affinity scores agree with the server rank before recency and slug ties', async () => {
  const { relatedReadingAffinity } = await import('../src/utils/related-reading.ts');
  const current = article({ tags: [' Nuxt ', '', 'nuxt', 'SEO'] });
  const candidates = [
    article({ id: 2, slug: 'blank', category: '生活', tags: [' '], createTime: '2026-12-01' }),
    article({ id: 3, slug: 'category', tags: [], createTime: '2026-11-01' }),
    article({ id: 4, slug: 'one', category: '生活', tags: ['NUXT'], createTime: '2026-10-01' }),
    article({ id: 5, slug: 'one-and-category', tags: [' nuxt '], createTime: '2025-01-01' }),
    article({ id: 6, slug: 'two', category: '生活', tags: ['seo', 'nuxt', 'SEO'], createTime: '2024-01-01' }),
  ];
  const ranked = rankRelatedArticles(current, candidates, candidates.length);
  assert.deepEqual(ranked.map((candidate) => relatedReadingAffinity(current, candidate).score), [8, 6, 4, 2, 0]);
  assert.deepEqual(ranked.map((candidate) => candidate.slug), ['two', 'one-and-category', 'one', 'category', 'blank']);
});

test('excludes matching id or matching slug independently', () => {
  const current = article();
  const other = article({ id: 3, slug: 'other' });
  assert.deepEqual(rankRelatedArticles(current, [
    article({ slug: 'same-id' }),
    article({ id: 2 }),
    current,
    other,
  ]), [other]);
});

test('ranking keeps frozen inputs, candidate identities and default or bounded limits intact', () => {
  const current = Object.freeze(article({ tags: Object.freeze(['Nuxt', 'SEO']) }));
  const candidates = Object.freeze(Array.from({ length: 6 }, (_, index) => Object.freeze(article({
    id: index + 2, slug: 'story-' + index, createTime: '2026-01-0' + (index + 1), tags: Object.freeze(index % 2 ? ['Nuxt'] : []),
  }))));
  const before = JSON.stringify({ current, candidates });
  const ranked = rankRelatedArticles(current, candidates);
  assert.equal(ranked.length, 4);
  assert.deepEqual(rankRelatedArticles(current, candidates, 0), []);
  assert.deepEqual(rankRelatedArticles(current, candidates, -2), []);
  assert.equal(rankRelatedArticles(current, candidates, 20).length, candidates.length);
  for (const candidate of ranked) assert.equal(candidate, candidates.find((item) => item.id === candidate.id));
  assert.equal(JSON.stringify({ current, candidates }), before);
});

test('related summaries retain their public schema without carrying full article fields', () => {
  const current = article({ summary: 'A warm next page', updateTime: '2026-02-01', contentHtml: '<p>private full content</p>', neighbours: { next: 'other' } });
  assert.deepEqual(relatedArticleSummary(current), {
    id: 1, slug: 'current', articleTitle: 'Current', articleCover: '', createTime: '2026-01-01', updateTime: '2026-02-01',
    category: '前端', tags: ['Nuxt', 'SEO'], summary: 'A warm next page',
  });
  assert.equal(relatedArticleSummary(current).tags, current.tags);
});
