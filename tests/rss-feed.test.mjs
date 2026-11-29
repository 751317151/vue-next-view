import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { articleRepository } from '../server/repositories/article-repository.ts';

const origin = 'https://blog.example.test';
const newArticleUrl = origin + '/article/notes/%E6%98%9F%E5%85%89%20%23%3F';
const makeArticle = (slug, date, overrides = {}) => ({
  id: 1,
  slug,
  articleTitle: slug,
  articleContent: 'The complete story, with more to read than its summary.',
  articleCover: '',
  createTime: date,
  updateTime: date,
  summary: 'An editorial summary.',
  tags: ['RSS', 'Notes & stories'],
  contentHtml: '<p>The complete <strong>story</strong>, with its ending intact.</p>',
  ...overrides,
});
const articles = [
  makeArticle('z-story', '2024-02-02'),
  makeArticle('old-story', '2024-02-01', { updateTime: '2024-02-10' }),
  makeArticle('notes/星光 #?', '2024-02-04', {
    articleTitle: 'A new story & a warm light',
    updateTime: '2024-02-09',
    summary: 'Keep the summary & the complete body separate.',
    contentHtml: '<p>The beginning.</p><pre>A literal ]]> stays intact.</pre><p>The complete ending &amp; a light.</p>',
  }),
  makeArticle('a-story', '2024-02-02'),
];
const glints = [
  ['z-note', '2024-02-02'],
  ['new-note', '2024-02-05'],
  ['a-note', '2024-02-02'],
  ['middle-note', '2024-02-03'],
];
const assets = new Map(glints.map(([title, date]) => [
  title + '.md',
  '---\ntitle: ' + title + '\ndate: ' + date + '\nsummary: A tiny summary.\n---\n**A gentle note**\n\nThe full glimmer ends here, beyond its summary.',
]));

// Exercise the real route and real glint Markdown loader. Only the request
// context, Nitro globals and article repository boundary are supplied here.
const globalNames = ['defineEventHandler', 'useRuntimeConfig', 'setResponseHeader', 'useStorage'];
const savedGlobals = new Map(globalNames.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
const originalList = articleRepository.list;
let requestArticles = [];
articleRepository.list = async () => requestArticles;
globalThis.defineEventHandler = (handler) => handler;
globalThis.useRuntimeConfig = () => ({ public: { siteUrl: origin + '/' } });
globalThis.setResponseHeader = (event, name, value) => event.headers.set(name, value);
globalThis.useStorage = (name) => {
  assert.equal(name, 'assets:glints');
  return {
    getKeys: async () => [...assets.keys()],
    getItem: async (key) => assets.get(key),
  };
};
const { default: route } = await import('../server/routes/rss.xml.ts');
after(() => {
  articleRepository.list = originalList;
  for (const [name, descriptor] of savedGlobals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
});

const render = async (source = articles) => {
  requestArticles = source;
  const event = { headers: new Headers() };
  return { xml: await route(event), headers: event.headers };
};
const items = (xml) => [...xml.matchAll(/<item>[\s\S]*?<\/item>/g)].map(([raw]) => ({
  raw,
  guid: raw.match(/<guid isPermaLink="true">([^<]+)<\/guid>/)?.[1],
  link: raw.match(/<link>([^<]+)<\/link>/)?.[1],
  pubDate: raw.match(/<pubDate>([^<]+)<\/pubDate>/)?.[1],
}));
const fullHtml = (item) => {
  const encoded = item.raw.match(/<content:encoded>([\s\S]*?)<\/content:encoded>/)?.[1];
  assert.ok(encoded, 'every item retains its full-content element');
  const blocks = [...encoded.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>/g)];
  assert.ok(blocks.length, 'full HTML is carried in CDATA');
  assert.equal(encoded.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, ''), '');
  return blocks.map((match) => match[1]).join('');
};

test('interleaves articles and glints by actual publication date, newest first', async () => {
  const { xml, headers } = await render();
  assert.deepEqual(items(xml).map((item) => item.guid), [
    origin + '/glints/new-note',
    newArticleUrl,
    origin + '/glints/middle-note',
    origin + '/article/a-story',
    origin + '/article/z-story',
    origin + '/glints/a-note',
    origin + '/glints/z-note',
    origin + '/article/old-story',
  ]);
  assert.equal(headers.get('content-type'), 'application/rss+xml; charset=utf-8');
  assert.equal(headers.get('cache-control'), 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600');
});

test('same-day items have a stable permalink order across repository orderings and repeat requests', async () => {
  const original = structuredClone(articles);
  const { xml: first } = await render(articles);
  const { xml: reversed } = await render([...articles].reverse());
  const { xml: rotated } = await render([...articles.slice(1), articles[0]]);
  assert.equal(reversed, first);
  assert.equal(rotated, first);
  assert.deepEqual(articles, original, 'feed ordering must not mutate repository records');
});

test('reordering retains original permalinks, GUIDs, publication dates and complete HTML', async () => {
  const { xml } = await render();
  const entries = items(xml);
  assert.equal(entries.length, articles.length + glints.length);
  assert.equal(new Set(entries.map((item) => item.guid)).size, entries.length);
  for (const article of articles) {
    const url = article.slug === 'notes/星光 #?' ? newArticleUrl : origin + '/article/' + article.slug;
    const entry = entries.find((item) => item.guid === url);
    assert.ok(entry, 'an existing article must remain addressable: ' + article.slug);
    assert.equal(entry.link, url);
    assert.equal(entry.pubDate, new Date(article.createTime + 'T00:00:00Z').toUTCString());
    assert.equal(fullHtml(entry), article.contentHtml);
    assert.ok(entry.raw.includes('<category>Notes &amp; stories</category>'));
  }
  for (const [slug, date] of glints) {
    const url = origin + '/glints/' + slug;
    const entry = entries.find((item) => item.guid === url);
    assert.ok(entry, 'an existing glint must keep its permanent detail URL: ' + slug);
    assert.equal(entry.link, url);
    assert.equal(entry.pubDate, new Date(date + 'T00:00:00Z').toUTCString());
    assert.equal(fullHtml(entry), '<p><strong>A gentle note</strong></p>\n<p>The full glimmer ends here, beyond its summary.</p>\n');
    assert.ok(entry.raw.includes('<category>微光</category>'));
  }
  const special = entries.find((item) => item.guid === newArticleUrl);
  assert.ok(special.raw.includes('<title>A new story &amp; a warm light</title>'));
  assert.ok(special.raw.includes('<description>Keep the summary &amp; the complete body separate.</description>'));
  assert.ok(xml.includes('<atom:link href="' + origin + '/rss.xml" rel="self" type="application/rss+xml" />'));
});

test('an editorial update changes the channel date without republishing or changing item identity', async () => {
  const { xml: before } = await render();
  const revised = articles.map((article) => article.slug === 'old-story'
    ? { ...article, updateTime: '2024-02-11' }
    : article);
  const { xml: afterUpdate } = await render(revised);
  assert.deepEqual(items(afterUpdate), items(before));
  assert.ok(before.includes('<lastBuildDate>Sat, 10 Feb 2024 00:00:00 GMT</lastBuildDate>'));
  assert.ok(afterUpdate.includes('<lastBuildDate>Sun, 11 Feb 2024 00:00:00 GMT</lastBuildDate>'));
  const { xml: repeated } = await render(revised);
  assert.equal(repeated, afterUpdate, 'rebuilding alone must not create fresh content dates');
});

test('an empty article collection keeps the glint feed usable and ordered', async () => {
  const { xml } = await render([]);
  assert.deepEqual(items(xml).map((item) => item.guid), [
    origin + '/glints/new-note',
    origin + '/glints/middle-note',
    origin + '/glints/a-note',
    origin + '/glints/z-note',
  ]);
  assert.ok(xml.includes('<lastBuildDate>Mon, 05 Feb 2024 00:00:00 GMT</lastBuildDate>'));
});
