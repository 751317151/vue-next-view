import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { articleRepository } from '../server/repositories/article-repository.ts';

const globals = ['useRequestURL', 'getRequestURL', 'useRuntimeConfig', 'useSeoMeta', 'useHead', 'defineEventHandler', 'setResponseHeader', 'useStorage'];
const saved = new Map(globals.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
const originalList = articleRepository.list;
const publicOrigin = 'https://blog.example.test';
const slug = '星光-故事';
const articlePath = '/article/' + encodeURIComponent(slug);
const categoryPath = '/categories/' + encodeURIComponent('创意实验');
let configured;
let requestUrl;
let meta;
let head;

globalThis.useRequestURL = () => requestUrl;
globalThis.getRequestURL = () => requestUrl;
globalThis.useRuntimeConfig = () => ({ public: { siteUrl: configured } });
globalThis.useSeoMeta = (value) => { meta = value; };
globalThis.useHead = (value) => { head = value; };
globalThis.defineEventHandler = (handler) => handler;
globalThis.setResponseHeader = (event, name, value) => event.headers.set(name, value);
globalThis.useStorage = (name) => {
  assert.equal(name, 'assets:glints');
  return { getKeys: async () => [], getItem: async () => undefined };
};
articleRepository.list = async () => [{
  id: 5001, slug, articleTitle: '把星光留下来', articleContent: '一段完整的故事。',
  summary: '一份温暖的摘要。', createTime: '2024-01-02', updateTime: '2024-02-03',
  articleCover: '', category: '创意实验', tags: [],
}];
const [{ useArticleSeo }, { default: sitemap }, { default: feed }] = await Promise.all([
  import('../nuxt/composables/useArticleSeo.ts'),
  import('../server/routes/sitemap.xml.ts'),
  import('../server/routes/rss.xml.ts'),
]);
after(() => {
  articleRepository.list = originalList;
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
});

const render = (origin, requestOrigin, article = {}) => {
  configured = origin;
  requestUrl = new URL(articlePath + '?from=reader#chapter', requestOrigin);
  meta = undefined; head = undefined;
  const seo = useArticleSeo({
    title: '把星光留下来', description: '一份温暖的摘要。', url: articlePath,
    category: '创意实验', categoryUrl: categoryPath, publishedAt: '2024-01-02', updatedAt: '2024-02-03',
    revisions: [{ date: '2024-02-03', note: '补上故事的结尾' }], ...article,
  });
  return { seo, meta, head, graph: seo.jsonLd['@graph'] };
};
const assertIdentities = ({ seo, meta, head, graph }, origin) => {
  const canonical = origin + articlePath;
  const [posting, breadcrumb] = graph;
  assert.equal(seo.canonical, canonical);
  assert.equal(meta.ogUrl, canonical);
  assert.equal(head.link.find((item) => item.rel === 'canonical').href, canonical);
  assert.equal(posting.mainEntityOfPage['@id'], canonical);
  assert.equal(posting.hasPart[0]['@id'], canonical + '#revision-2024-02-03');
  assert.equal(posting.hasPart[0].url, canonical + '#revision-2024-02-03');
  assert.deepEqual(breadcrumb.itemListElement.map((entry) => entry.item), [origin + '/', origin + categoryPath, canonical]);
  assert.equal(new URL(canonical).pathname, articlePath, 'Unicode and reserved slug characters are encoded exactly once');
  assert.equal(new URL(canonical).search, '');
  assert.equal(new URL(canonical).hash, '');
  const serialized = head.script.find((entry) => entry.key === 'article-ld');
  assert.deepEqual(JSON.parse(serialized.innerHTML), JSON.parse(JSON.stringify(seo.jsonLd)));
};

test('trailing-slash configuration gives article metadata the same Unicode identity as real sitemap and RSS routes', async () => {
  for (const configuredOrigin of [publicOrigin, publicOrigin + '/']) {
    for (const runtimeOrigin of ['https://temporary-preview.pages.dev', 'http://localhost:4173']) {
      const result = render(configuredOrigin, runtimeOrigin);
      assertIdentities(result, publicOrigin);
      assert.equal(result.meta.ogImage, publicOrigin + '/bg1.jpg');
      assert.equal(result.meta.twitterImage, result.meta.ogImage);
      assert.deepEqual(result.graph[0].image, [result.meta.ogImage]);
      const event = { context: {}, headers: new Headers() };
      const [xml, rss] = await Promise.all([sitemap(event), feed(event)]);
      assert.ok(xml.includes('<loc>' + result.seo.canonical + '</loc>'));
      assert.ok(xml.includes('<loc>' + publicOrigin + categoryPath + '</loc>'));
      assert.ok(rss.includes('<guid isPermaLink="true">' + result.seo.canonical + '</guid>'));
      assert.ok(rss.includes('<link>' + result.seo.canonical + '</link>'));
      assert.ok(!JSON.stringify(result).includes(runtimeOrigin));
    }
  }
});

test('without a configured origin the request origin supports canonical, category, image and crawler fallbacks', async () => {
  for (const origin of ['', undefined]) {
    const runtimeOrigin = 'https://runtime.example.test';
    const result = render(origin, runtimeOrigin, { url: '' });
    assertIdentities(result, runtimeOrigin);
    assert.equal(result.meta.ogImage, runtimeOrigin + '/bg1.jpg');
    assert.deepEqual(result.graph[0].image, [result.meta.ogImage]);
    const event = { context: {}, headers: new Headers() };
    assert.ok((await sitemap(event)).includes('<loc>' + result.seo.canonical + '</loc>'));
    assert.ok((await feed(event)).includes('<link>' + result.seo.canonical + '</link>'));
  }
});

test('relative covers use the public origin while explicit CDN cover URLs retain their own identity', () => {
  for (const [image, expected] of [
    ['covers/star.jpg', publicOrigin + '/covers/star.jpg'],
    ['/covers/star.jpg?width=1200', publicOrigin + '/covers/star.jpg?width=1200'],
    ['https://images.example.test/star.jpg?width=1200', 'https://images.example.test/star.jpg?width=1200'],
  ]) {
    const result = render(publicOrigin + '/', 'https://preview.pages.dev', { image });
    assertIdentities(result, publicOrigin);
    assert.equal(result.meta.ogImage, expected);
    assert.equal(result.meta.twitterImage, expected);
    assert.deepEqual(result.graph[0].image, [expected]);
  }
});

test('existing absolute public URLs remain intact and missing categories do not invent breadcrumb links', () => {
  const result = render(publicOrigin + '/', 'https://preview.pages.dev', {
    url: publicOrigin + articlePath, category: undefined, categoryUrl: undefined,
  });
  assert.equal(result.seo.canonical, publicOrigin + articlePath);
  assert.deepEqual(result.graph[1].itemListElement.map((entry) => entry.item), [publicOrigin + '/', result.seo.canonical]);
});

test('an already encoded path retains reserved characters without becoming a query, hash or double encoding', () => {
  const path = '/article/' + encodeURIComponent('星光 #?%');
  const result = render(publicOrigin + '/', 'https://preview.pages.dev', { url: path });
  assert.equal(result.seo.canonical, publicOrigin + path);
  assert.equal(result.meta.ogUrl, publicOrigin + path);
  assert.equal(result.graph[0].mainEntityOfPage['@id'], publicOrigin + path);
  assert.equal(new URL(result.seo.canonical).pathname, path);
  assert.equal(new URL(result.seo.canonical).search, '');
  assert.equal(new URL(result.seo.canonical).hash, '');
});
