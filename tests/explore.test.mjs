import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { EXPLORE_MOODS, EXPLORE_PAGE_SIZE, exploreLocation, exploreQueryString, normalizeExploreOptions } from '../src/utils/explore.ts';
import { drawExploreArticle, exploreMoodMatches, toExplorePage } from '../server/utils/public-explore.ts';

const article = Object.freeze({
  id: 7, slug: '一颗种子', articleTitle: '一颗种子的创意实验', createTime: '2024-01-02',
  category: '创意', articleContent: '## 小树\n\n继续 生长 🌱', articleCover: '/cover.jpg',
  summary: '一颗种子的漫长旅程', contentHtml: '<p>private detail</p>',
  revisions: [{ summary: 'private revision' }], futureDetail: { secret: 'private future field' },
});
const defaults = { mood: 'all', category: '', year: '', page: 1 };
const story = (id, changes = {}) => ({
  ...article, id, slug: `story-${String(id).padStart(3, '0')}`, articleTitle: `第 ${id} 颗星`,
  createTime: '2026-01-02', category: '前端手记', tags: ['Nuxt'], ...changes,
});

test('normalization is shared by repeated, native-form and missing query options', () => {
  for (const value of [undefined, null, false, 'quiet', [], {}]) {
    assert.deepEqual(normalizeExploreOptions(value), defaults);
  }
  assert.deepEqual(normalizeExploreOptions({ mood: ['quiet', 'curious'], category: ['  随笔  ', '技术'], year: [' 2024 ', '2023'], page: ['002', '3'] }), {
    mood: 'quiet', category: '随笔', year: '2024', page: 2,
  });
  assert.deepEqual(normalizeExploreOptions({ mood: ['invalid', 'quiet'], category: [null, '技术'], year: ['', '2024'], page: ['bad', '2'] }), defaults);
  assert.deepEqual(normalizeExploreOptions({ mood: 'curious', category: '  技术 & 生活 / Nuxt  ', year: '1000', page: 3 }), {
    mood: 'curious', category: '技术 & 生活 / Nuxt', year: '1000', page: 3,
  });
  assert.equal(normalizeExploreOptions({ year: '9999' }).year, '9999');
  for (const year of ['0000', '0999', '10000', '24', '2024x', '+2024', '2024.0', 2024, true]) {
    assert.equal(normalizeExploreOptions({ year }).year, '', String(year));
  }
  for (const page of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '0', '-1', '+2', '2.5', '1e2', '9007199254740992', true]) {
    assert.equal(normalizeExploreOptions({ page }).page, 1, String(page));
  }
  assert.equal(normalizeExploreOptions({ page: Number.MAX_SAFE_INTEGER }).page, Number.MAX_SAFE_INTEGER);
  assert.equal(normalizeExploreOptions({ category: { name: '技术' } }).category, '');
  assert.equal(exploreQueryString([' 星星 ', '后来']), '星星');
  assert.equal(exploreQueryString([null, '后来']), '');
});

test('locations omit defaults and keep mood/category/year/page in a stable order', () => {
  assert.deepEqual(exploreLocation(), { path: '/explore', query: {} });
  assert.deepEqual(exploreLocation(defaults), { path: '/explore', query: {} });
  const location = exploreLocation({ mood: 'brave', category: '创意 & CSS', year: '2024', page: 3 });
  assert.deepEqual(location, { path: '/explore', query: { mood: 'brave', category: '创意 & CSS', year: '2024', page: '3' } });
  assert.deepEqual(Object.keys(location.query), ['mood', 'category', 'year', 'page']);
  assert.deepEqual(exploreLocation({ year: 'invalid', page: 0, star: 'omitted' }), { path: '/explore', query: {} });
  assert.deepEqual(EXPLORE_MOODS.map(({ value }) => value), ['all', 'quiet', 'curious', 'brave']);
});

test('public clues reuse the explicit list allowlist without mutating input records', () => {
  const articles = Object.freeze([article]);
  const before = JSON.stringify(articles);
  const result = toExplorePage(articles);
  assert.equal(result.pageSize, 12);
  assert.equal(EXPLORE_PAGE_SIZE, 12);
  assert.equal(result.items[0].summary, article.summary);
  assert.equal(result.items[0].readingMinutes, 1);
  assert.deepEqual(Object.keys(result.items[0]).sort(), [
    'id', 'slug', 'articleTitle', 'articleCover', 'createTime', 'updateTime',
    'category', 'tags', 'summary', 'excerpt', 'wordCount', 'readingMinutes',
  ].sort());
  assert.doesNotMatch(JSON.stringify(result), /private detail|private revision|private future field|articleContent|contentHtml|recommendations/);
  assert.equal(JSON.stringify(articles), before);
});

test('bounded Unicode previews contain no orphan half-emoji at truncation boundaries', () => {
  const result = toExplorePage([story(1, {
    summary: 'a'.repeat(119) + '🐈' + 'b'.repeat(50),
    articleContent: 'c'.repeat(179) + '🌱' + 'd'.repeat(50),
  })]).items[0];
  const orphan = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u;
  assert.doesNotMatch(result.summary, orphan);
  assert.doesNotMatch(result.excerpt, orphan);
  assert.ok([...result.summary].length <= 121);
  assert.ok([...result.excerpt].length <= 181);
  assert.equal(result.summary, 'a'.repeat(119) + '…');
  assert.equal(result.excerpt, 'c'.repeat(179) + '…');
  assert.equal(toExplorePage([story(2, { summary: '`literal_code` **text**' })]).items[0].summary, '`literal_code` **text**');
});

test('public previews preserve literal HTML examples from inline code', () => {
  const source = story(1, {
    summary: '检查 <h1> 与 <script> 的代码字面量。',
    articleContent: '页面需要唯一的 `<h1>`，并转义 `<script>` 示例。',
  });
  const page = toExplorePage([source]);
  assert.equal(page.items[0].summary, source.summary);
  assert.equal(page.items[0].excerpt, '页面需要唯一的 <h1>，并转义 <script> 示例。');
  assert.equal(drawExploreArticle([source]).item.excerpt, page.items[0].excerpt);
});

test('moods use existing title/category/tag hints and the displayed fallback category', () => {
  assert.equal(exploreMoodMatches(story(1, { articleTitle: '普通一日', category: '', tags: [] }), 'quiet'), true);
  assert.equal(exploreMoodMatches(story(1, { articleTitle: '一路向前', category: '记录', tags: [] }), 'quiet'), true);
  assert.equal(exploreMoodMatches(story(1, { category: '未知', tags: ['TYPESCRIPT'] }), 'curious'), true);
  assert.equal(exploreMoodMatches(story(1, { category: '未知', tags: ['CSS'] }), 'brave'), true);
  assert.equal(exploreMoodMatches(story(1, { articleTitle: '普通一日', category: '未知', tags: [] }), 'brave'), false);
  assert.equal(exploreMoodMatches(story(1, { articleTitle: '普通一日', category: '未知', tags: [] }), 'all'), true);
});

const facets = [
  story(1, { articleTitle: '今年技术', createTime: '2026-06-01', category: '前端', tags: ['Nuxt'] }),
  story(2, { articleTitle: '去年技术', createTime: '2025-06-01', category: '前端', tags: ['Vue'] }),
  story(3, { articleTitle: '今年日常', createTime: '2026-06-01', category: '生活', tags: [] }),
  story(4, { articleTitle: '去年日常', createTime: '2025-06-01', category: '生活', tags: [] }),
  story(5, { articleTitle: 'CSS 动画', createTime: '2026-06-01', category: '创意', tags: ['CSS'] }),
];

test('each facet ignores itself and preserves every other selected dimension, including zero counts', () => {
  const result = toExplorePage(facets, { mood: 'curious', category: '前端', year: '2026' });
  assert.deepEqual(result.items.map(({ id }) => id), [1]);
  assert.equal(result.total, 1);
  assert.equal(result.totalAll, 5);
  assert.deepEqual(result.facets.moods, [
    { mood: 'all', count: 1 }, { mood: 'quiet', count: 0 }, { mood: 'curious', count: 1 }, { mood: 'brave', count: 0 },
  ]);
  assert.deepEqual(result.facets.categories, [
    { name: '创意', count: 1 }, { name: '前端', count: 1 }, { name: '生活', count: 0 },
  ]);
  assert.deepEqual(result.facets.years, [{ year: '2026', count: 1 }, { year: '2025', count: 1 }]);
  const empty = toExplorePage(facets, { mood: 'quiet', category: '前端', year: '2026' });
  assert.equal(empty.total, 0);
  assert.deepEqual(empty.facets.categories, [
    { name: '创意', count: 0 }, { name: '前端', count: 0 }, { name: '生活', count: 1 },
  ]);
  assert.deepEqual(empty.facets.years, [{ year: '2026', count: 0 }, { year: '2025', count: 0 }]);
});

test('a genuinely empty publication and unknown filters remain empty with an effective first page', () => {
  const empty = toExplorePage([], { mood: 'quiet', category: '留给未来', year: '2099', page: 99 }, 'missing');
  assert.deepEqual(empty, {
    items: [], total: 0, totalAll: 0, page: 1, pageSize: 12, totalPages: 0,
    options: { mood: 'quiet', category: '留给未来', year: '2099', page: 1 },
    facets: {
      moods: ['all', 'quiet', 'curious', 'brave'].map((mood) => ({ mood, count: 0 })),
      categories: [], years: [],
    },
    selectedStar: '',
  });
  const unknown = toExplorePage(facets, { category: '不存在' });
  assert.equal(unknown.total, 0);
  assert.equal(unknown.totalAll, facets.length);
  assert.deepEqual(unknown.facets.categories.map(({ count }) => count), [1, 2, 2]);
  assert.equal(toExplorePage([story(1, { category: '' })], { category: '随笔' }).total, 1);
});

test('stable complete pagination is newest first then slug, with no gaps, duplicates or title tie-breaks', () => {
  const articles = Array.from({ length: 29 }, (_, index) => story(index, {
    slug: 'star-' + String(28 - index).padStart(2, '0'), articleTitle: 'Title ' + (index % 3),
    createTime: '2026-01-02',
  }));
  articles.push(story(90, { slug: 'newer', createTime: '2026-02-01' }));
  articles.push(story(91, { slug: 'older', createTime: '2025-12-31' }));
  const before = JSON.stringify(articles);
  const pages = [1, 2, 3].map((page) => toExplorePage(articles, { page }));
  assert.deepEqual(pages.map(({ items }) => items.length), [12, 12, 7]);
  for (const result of pages) {
    assert.equal(result.total, 31);
    assert.equal(result.totalPages, 3);
    assert.equal(result.options.page, result.page);
  }
  const slugs = pages.flatMap(({ items }) => items.map(({ slug }) => slug));
  assert.equal(new Set(slugs).size, 31);
  assert.deepEqual(slugs, ['newer', ...Array.from({ length: 29 }, (_, index) => 'star-' + String(index).padStart(2, '0')), 'older']);
  assert.deepEqual(toExplorePage(articles, { page: Number.MAX_SAFE_INTEGER }), pages[2]);
  assert.equal(JSON.stringify(articles), before);
});

test('old star deep links locate matching stories beyond the first sheet without bypassing facets', () => {
  const articles = Array.from({ length: 30 }, (_, index) => story(index));
  const result = toExplorePage(articles, { page: 1 }, 'story-027');
  assert.equal(result.page, 3);
  assert.equal(result.options.page, 3);
  assert.equal(result.selectedStar, 'story-027');
  assert.ok(result.items.some(({ slug }) => slug === result.selectedStar));
  assert.equal(toExplorePage(articles, { page: 2 }, 'missing').page, 2);
  assert.equal(toExplorePage(articles, { page: 2 }, 'missing').selectedStar, '');
  const excluded = toExplorePage(articles, { year: '2025', page: 3 }, 'story-027');
  assert.equal(excluded.page, 1);
  assert.equal(excluded.total, 0);
  assert.equal(excluded.selectedStar, '');
});

test('surprise draws cover the whole filtered publication rather than only the visible page', () => {
  const articles = Array.from({ length: 29 }, (_, index) => story(index));
  const first = drawExploreArticle(articles, { page: 3, mood: 'curious' }, () => 0);
  const last = drawExploreArticle(articles, { page: 1, mood: 'curious' }, () => 0.999999);
  assert.equal(first.item.slug, 'story-000');
  assert.equal(last.item.slug, 'story-028');
  assert.equal(first.total, 29);
  assert.equal(last.total, 29);
  assert.equal(first.options.page, 1);
  assert.doesNotMatch(JSON.stringify(last), /private detail|articleContent|contentHtml/);
  for (let index = 0; index < articles.length; index++) {
    assert.equal(drawExploreArticle(articles, {}, () => (index + 0.5) / articles.length).item.slug, articles[index].slug);
  }
  const one = drawExploreArticle(facets, { mood: 'quiet', category: '生活', year: '2025', page: 7 }, () => 0.9);
  assert.equal(one.total, 1);
  assert.equal(one.item.id, 4);
  assert.deepEqual(one.options, { mood: 'quiet', category: '生活', year: '2025', page: 1 });
  let called = false;
  assert.deepEqual(drawExploreArticle(facets, { year: '2099' }, () => { called = true; return 0; }), {
    item: null, total: 0, options: { ...defaults, year: '2099' },
  });
  assert.equal(called, false);
  assert.equal(drawExploreArticle(articles, {}, () => 1).item.slug, 'story-028');
  assert.equal(drawExploreArticle(articles, {}, () => NaN).item.slug, 'story-000');
});

const names = ['defineEventHandler', 'setResponseHeader', 'getQuery'];
const saved = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
globalThis.defineEventHandler = (handler) => handler;
globalThis.setResponseHeader = (event, name, value) => event.headers.set(name, value);
globalThis.getQuery = (event) => event.query || {};
const { default: pageRoute } = await import('../server/api/explore/index.get.ts');
const { default: drawRoute } = await import('../server/api/explore/draw.get.ts');
after(() => {
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
});
const row = {
  id: 7, slug: 'a-seed', title: '一颗种子的创意实验', markdown: '## 小树\n\n继续 生长 🌱',
  cover_url: '', created_at: '2024-01-02', updated_at: '2024-01-02',
  category: '创意', tags_json: '[]', summary: '', revisions_json: '[]',
};
const event = (rows, queries = [], { query = {}, failure } = {}) => {
  const request = {
    headers: new Headers(), query, context: { cloudflare: { env: { BLOG_CONTENT_DB: {
      prepare(sql) {
        queries.push(sql);
        assert.equal(request.headers.get('cache-control'), 'no-store');
        assert.match(sql, /FROM content_articles/);
        assert.match(sql, /status = 'published'/);
        assert.match(sql, /created_at <= date\('now'\)/);
        return { all: async () => {
          if (failure) throw failure;
          return { success: true, results: rows };
        } };
      },
    } } } },
  };
  return request;
};

test('real page and draw APIs read the request repository directly after setting no-store', async () => {
  const queries = [];
  const request = event([row], queries, { query: {
    mood: ['brave', 'quiet'], category: [' 创意 ', '前端'], year: ['2024', '2023'], page: '99', star: ['a-seed', 'other'],
  } });
  const page = await pageRoute(request);
  assert.deepEqual(page.options, { mood: 'brave', category: '创意', year: '2024', page: 1 });
  assert.equal(page.selectedStar, 'a-seed');
  assert.equal(page.items[0].summary, '继续 生长 🌱');
  assert.equal(page.totalAll, 1);
  const draw = await drawRoute(event([row], queries, { query: request.query }));
  assert.deepEqual(draw.options, page.options);
  assert.equal(draw.item.slug, 'a-seed');
  assert.equal(draw.total, 1);
  assert.equal(queries.length, 2);
});

test('fresh API request events observe new publication values and a genuinely empty D1', async () => {
  const queries = [];
  const first = await pageRoute(event([row], queries));
  const next = await pageRoute(event([{ ...row, title: '已更新的创意实验' }], queries));
  assert.equal(first.total, 1);
  assert.equal(next.items[0].articleTitle, '已更新的创意实验');
  const withdrawn = await pageRoute(event([], queries));
  assert.equal(withdrawn.total, 0);
  assert.deepEqual(withdrawn.items, []);
  const emptyDraw = await drawRoute(event([], queries));
  assert.deepEqual(emptyDraw, { item: null, total: 0, options: defaults });
  assert.equal(queries.length, 4);
});

test('both API failures propagate rather than returning successful empty constellations', async () => {
  for (const route of [pageRoute, drawRoute]) {
    const request = event([], [], { failure: new Error('D1 is unavailable') });
    await assert.rejects(route(request), /D1 is unavailable/);
    assert.equal(request.headers.get('cache-control'), 'no-store');
    const malformed = event([{ ...row, tags_json: '{oops' }]);
    await assert.rejects(route(malformed), /tags/);
    assert.equal(malformed.headers.get('cache-control'), 'no-store');
  }
});
