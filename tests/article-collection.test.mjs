import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toArticleListItem } from '../server/utils/article-collection.ts';
import { articleReadingMinutes, articleWordCount } from '../src/utils/article-metrics.ts';

const article = (overrides = {}) => ({
  id: 7,
  slug: 'warm-story',
  articleTitle: '一篇慢慢展开的故事',
  articleContent: '## 开始\n\n这是一段给读者的正文。',
  articleCover: '/covers/warm.webp',
  content: '## 开始\n\n这是一段给读者的正文。',
  contentHtml: '<h2>开始</h2><p>这是一段给读者的正文。</p>',
  createTime: '2026-11-20',
  updateTime: '2026-11-22',
  category: '随笔',
  tags: ['记录', '日常'],
  summary: '给读者的一小段温暖。',
  revisions: [{ date: '2026-11-22', note: '补充内容' }],
  recommendations: [{ slug: 'another-story' }],
  neighbours: { previous: { slug: 'previous-story' }, next: null },
  ...overrides,
});

const collectionKeys = [
  'id', 'slug', 'articleTitle', 'articleCover', 'createTime', 'updateTime',
  'category', 'tags', 'summary', 'excerpt', 'wordCount', 'readingMinutes',
].sort();

test('projects an explicit public allowlist and leaves the full record intact', () => {
  const source = article({ privateDraftNote: 'never expose this' });
  const original = structuredClone(source);
  const item = toArticleListItem(source);
  assert.deepEqual(Object.keys(item).sort(), collectionKeys);
  for (const key of ['id', 'slug', 'articleTitle', 'articleCover', 'createTime', 'updateTime', 'category', 'tags']) {
    assert.deepEqual(item[key], source[key]);
  }
  for (const key of ['articleContent', 'content', 'contentHtml', 'revisions', 'recommendations', 'neighbours', 'privateDraftNote']) {
    assert.equal(Object.hasOwn(item, key), false, key + ' must stay out of collections');
  }
  assert.deepEqual(source, original);
});

test('preserves the bounded editorial summary and falls back to the publication date', () => {
  const item = toArticleListItem(article({ summary: '作者写下的摘要，保持与详情一致。', updateTime: undefined }));
  assert.equal(item.summary, '作者写下的摘要，保持与详情一致。');
  assert.equal(item.updateTime, '2026-11-20');
});

test('does not parse resolved summaries again or change literal inline-code markers', () => {
  const summary = '保留 **not emphasis** 与 NUXT_PUBLIC_SITE_URL 的代码字面量。';
  assert.equal(toArticleListItem(article({ summary })).summary, summary);
});

test('uses the existing whitespace-free UTF-16 length and rounded 400-character estimate', () => {
  const markdown = '中 A\n\t😀 **B**';
  const expectedWords = markdown.replace(/\s+/g, '').length;
  const item = toArticleListItem(article({ articleContent: markdown }));
  assert.equal(item.wordCount, expectedWords);
  assert.equal(item.wordCount, articleWordCount(markdown));
  assert.equal(item.readingMinutes, articleReadingMinutes(markdown));
  for (const [length, minutes] of [[0, 1], [400, 1], [599, 1], [600, 2], [999, 2], [1000, 3]]) {
    assert.equal(toArticleListItem(article({ articleContent: '字'.repeat(length) })).readingMinutes, minutes);
  }
});

test('previews a code-only article without requiring a prose summary', () => {
  const fence = String.fromCharCode(96).repeat(3);
  const body = fence + 'ts\nconst warmStory = 42;\n' + fence;
  const item = toArticleListItem(article({ articleContent: body, content: body, summary: '' }));
  assert.equal(item.summary, '');
  assert.match(item.excerpt, /const warmStory = 42/);
  assert.equal(item.excerpt.includes(fence), false);
});

test('uses image alt text and never copies the image URL into the preview', () => {
  const body = '![窗边的一束暖光](https://example.com/full-size-image.webp)';
  const item = toArticleListItem(article({ articleContent: body, content: body, summary: '' }));
  assert.equal(item.summary, '');
  assert.equal(item.excerpt, '窗边的一束暖光');
  assert.doesNotMatch(item.excerpt, /https:/);
});

test('keeps image-only and empty articles readable when their alt text is absent', () => {
  for (const body of ['![](https://example.com/photo.webp)', '', ' \n\t']) {
    const item = toArticleListItem(article({ articleContent: body, content: body, summary: '' }));
    assert.equal(item.excerpt, '一篇慢慢展开的故事');
    assert.equal(item.readingMinutes >= 1, true);
  }
  const untitled = toArticleListItem(article({ articleTitle: '', articleContent: '', content: '', summary: '' }));
  assert.equal(untitled.excerpt.length > 0, true);
});

test('bounds summaries and previews independently of Markdown size', () => {
  const item = toArticleListItem(article({
    articleContent: '预览正文'.repeat(20_000),
    summary: '作者摘要'.repeat(2000),
  }));
  assert.equal(item.summary.length <= 121, true);
  assert.equal(item.excerpt.length <= 181, true);
  assert.equal(JSON.stringify(item).length < 1000, true);
  const longTitle = toArticleListItem(article({ articleTitle: '长标题'.repeat(200), articleContent: '', content: '', summary: '' }));
  assert.equal(longTitle.excerpt.length, 181);
});

test('does not scale collection payload with the length of the full article', () => {
  const prefix = '这是一段足够长的公开预览。'.repeat(30);
  const small = toArticleListItem(article({ articleContent: prefix }));
  const large = toArticleListItem(article({ articleContent: prefix + '只属于详情的后半篇正文'.repeat(100_000) }));
  assert.equal(small.excerpt, large.excerpt);
  assert.equal(small.summary, large.summary);
  assert.equal(large.wordCount > small.wordCount, true);
  assert.equal(JSON.stringify(large).length - JSON.stringify(small).length < 20, true);
  assert.doesNotMatch(JSON.stringify(large), /只属于详情的后半篇正文/);
});
