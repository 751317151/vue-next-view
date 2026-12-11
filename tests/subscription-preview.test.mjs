import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { articleRepository } from '../server/repositories/article-repository.ts';
import { toSubscriptionPreview } from '../server/utils/subscription-preview.ts';

const article = (slug, createTime, overrides = {}) => ({
  id: 1, slug, articleTitle: slug, articleContent: 'The entire article body must stay on the server.',
  articleCover: '', createTime, updateTime: createTime, category: '创意实验',
  summary: 'A short editorial note.', content: 'private-content', contentHtml: '<p>private-html</p>',
  excerpt: 'private-excerpt', futureDetail: { body: 'private-field' }, ...overrides,
});

const glint = (slug, date, overrides = {}) => ({
  id: 2, slug, title: slug, body: 'The complete glint body stays on the server.',
  html: '<p>private-glint-html</p>', text: 'A plain-text full glint body.',
  summary: 'A tiny glimmer summary.', date, emoji: '🌙', path: '/private-path',
  futureDetail: { html: 'private-field' }, ...overrides,
});

const fulfilled = (value) => ({ status: 'fulfilled', value });
const rejected = (reason = new Error('source unavailable')) => ({ status: 'rejected', reason });

test('projects only the latest article and glint fields, with bounded summaries and canonical paths', () => {
  const result = toSubscriptionPreview(
    fulfilled([
      article('older-letter', '2024-01-02'),
      article('new-letter', '2024-03-04', {
        articleTitle: 'A new letter',
        summary: '一'.repeat(200),
        articleContent: 'x'.repeat(10_000),
      }),
    ]),
    fulfilled([
      glint('older-light', '2024-01-03'),
      glint('new-light', '2024-03-05', {
        title: 'A new light',
        slug: 'new light?#',
        summary: '🌟'.repeat(200),
        body: 'y'.repeat(10_000),
        text: 'z'.repeat(10_000),
      }),
    ]),
  );

  assert.deepEqual(result, {
    article: {
      slug: 'new-letter', articleTitle: 'A new letter', summary: '一'.repeat(119) + '…',
      createTime: '2024-03-04', category: '创意实验', readingMinutes: 25,
    },
    glint: {
      slug: 'new light?#', title: 'A new light', summary: '🌟'.repeat(159) + '…',
      date: '2024-03-05', emoji: '🌙', path: '/glints/' + encodeURIComponent('new light?#'),
    },
    unavailable: { article: false, glint: false },
  });
  assert.deepEqual(Object.keys(result), ['article', 'glint', 'unavailable']);
  assert.deepEqual(Object.keys(result.article), ['slug', 'articleTitle', 'summary', 'createTime', 'category', 'readingMinutes']);
  assert.deepEqual(Object.keys(result.glint), ['slug', 'title', 'summary', 'date', 'emoji', 'path']);
  const payload = JSON.stringify(result);
  for (const privateValue of ['entire article body', 'private-content', 'private-html', 'private-excerpt', 'private-field', 'complete glint body', 'private-glint-html']) {
    assert.ok(!payload.includes(privateValue), `response must not contain ${privateValue}`);
  }
  assert.ok(payload.length < 1_000);
});

test('empty is distinct from unavailable and source failures are reported independently', () => {
  assert.deepEqual(
    toSubscriptionPreview(fulfilled([]), fulfilled([])),
    { article: null, glint: null, unavailable: { article: false, glint: false } },
  );
  assert.deepEqual(
    toSubscriptionPreview(rejected(), fulfilled([])),
    { article: null, glint: null, unavailable: { article: true, glint: false } },
  );
  assert.deepEqual(
    toSubscriptionPreview(fulfilled([]), rejected()),
    { article: null, glint: null, unavailable: { article: false, glint: true } },
  );
  assert.deepEqual(
    toSubscriptionPreview(rejected(), rejected()),
    { article: null, glint: null, unavailable: { article: true, glint: true } },
  );
});

const globalNames = ['defineEventHandler', 'setResponseHeader', 'useStorage'];
const savedGlobals = new Map(globalNames.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
const originalList = articleRepository.list;
globalThis.defineEventHandler = (handler) => handler;
globalThis.setResponseHeader = (event, name, value) => event.headers.set(name, value);
globalThis.useStorage = (name) => {
  assert.equal(name, 'assets:glints');
  const records = {
    'latest.md': '---\ntitle: 最新微光\nslug: latest\ndate: 2024-03-05\nsummary: 一束短短的光。\nemoji: 🌙\n---\n完整微光正文不应离开服务端。',
  };
  return { getKeys: async () => Object.keys(records), getItem: async (key) => records[key] };
};
const { default: route } = await import('../server/api/subscription-preview.get.ts');

after(() => {
  articleRepository.list = originalList;
  for (const [name, descriptor] of savedGlobals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
});

test('the API is no-store and returns the compact preview contract', async () => {
  articleRepository.list = async () => [article('latest-letter', '2024-03-04', { articleContent: '很短的文章正文。' })];
  const event = { headers: new Headers(), context: {} };
  const result = await route(event);

  assert.equal(event.headers.get('cache-control'), 'no-store');
  assert.deepEqual(result.article, {
    slug: 'latest-letter', articleTitle: 'latest-letter', summary: 'A short editorial note.',
    createTime: '2024-03-04', category: '创意实验', readingMinutes: 1,
  });
  assert.deepEqual(result.glint, {
    slug: 'latest', title: '最新微光', summary: '一束短短的光。',
    date: '2024-03-05', emoji: '🌙', path: '/glints/latest',
  });
  assert.deepEqual(result.unavailable, { article: false, glint: false });
  assert.ok(!JSON.stringify(result).includes('完整微光正文'));
});
