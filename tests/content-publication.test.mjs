import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const origin = 'https://publication.example.test';
const scenarioArgument = '--publication-scenario=';
const scenario = process.argv.find((value) => value.startsWith(scenarioArgument))?.slice(scenarioArgument.length);

const article = (name, { draft, date = '2024-02-01', id = 9001 } = {}) => [
  '---',
  'title: ' + name,
  'slug: ' + name,
  'id: ' + id,
  'date: ' + date,
  'category: ' + name + '-category',
  'tags: [' + name + '-tag]',
  'summary: ' + name + '-summary',
  ...(draft === undefined ? [] : ['draft: ' + draft]),
  '---',
  '## A real chapter',
  '',
  name + '-needle. The complete body must follow the same publication rules.',
].join('\n');

const scenarios = {
  empty: { files: {}, published: [] },
  drafts: {
    files: {
      'draft.md': article('withheld-lowercase', { draft: 'true', id: 9002 }),
      'draft-titlecase.md': article('withheld-titlecase', { draft: 'True', id: 9003 }),
      'draft-uppercase.md': article('withheld-uppercase', { draft: 'TRUE', id: 9004 }),
    },
    published: [],
  },
  future: {
    files: { 'future.md': article('withheld-future', { date: '2999-01-01', id: 9005 }) },
    published: [],
  },
  mixed: {
    files: {
      'public.md': article('public-note'),
      'draft.md': article('withheld-draft', { draft: 'true', id: 9002 }),
      'future.md': article('withheld-future', { date: '2999-01-01', id: 9005 }),
    },
    published: ['public-note'],
  },
  'explicit-false': {
    files: {
      'false.md': article('public-false', { draft: 'false' }),
      'false-titlecase.md': article('public-titlecase', { draft: 'False', id: 9002 }),
      'false-uppercase.md': article('public-uppercase', { draft: 'FALSE', id: 9003 }),
    },
    published: ['public-false', 'public-titlecase', 'public-uppercase'],
  },
  'invalid-draft': { files: { 'invalid.md': article('withheld-invalid', { draft: 'tru' }) }, invalid: true },
  'empty-draft': { files: { 'invalid.md': article('withheld-invalid', { draft: '' }) }, invalid: true },
};

const exercisePublication = async (name) => {
  const fixture = scenarios[name];
  assert.ok(fixture, 'only known isolated fixtures can run');
  const assets = new Map(Object.entries(fixture.files));
  // Each scenario gets a fresh process: real module caches and all route imports
  // stay intact. Only Nitro's host globals and bundled asset storage are supplied.
  globalThis.defineEventHandler = (handler) => handler;
  globalThis.useRuntimeConfig = () => ({ public: { siteUrl: origin } });
  globalThis.setResponseHeader = (event, key, value) => event.headers.set(key, value);
  globalThis.getRouterParam = (event, key) => event.params[key];
  globalThis.getQuery = (event) => event.query;
  globalThis.createError = (options) => Object.assign(new Error(options.statusMessage), options);
  globalThis.useStorage = (key) => {
    assert.ok(key === 'assets:articles' || key === 'assets:glints');
    const files = key === 'assets:articles' ? assets : new Map();
    return { getKeys: async () => [...files.keys()], getItem: async (file) => files.get(file) };
  };
  const event = (params = {}, query = {}) => ({ context: {}, headers: new Headers(), params, query });
  const [
    { articleRepository }, { publicCategories, publicTags }, { default: list },
    { default: detail }, { default: search }, { default: feed },
    { default: sitemap }, { default: llms }, { default: full },
  ] = await Promise.all([
    import('../server/repositories/article-repository.ts'),
    import('../server/utils/public-taxonomy.ts'),
    import('../server/api/articles/index.get.ts'),
    import('../server/api/articles/[slug].get.ts'),
    import('../server/api/search.get.ts'),
    import('../server/routes/rss.xml.ts'),
    import('../server/routes/sitemap.xml.ts'),
    import('../server/routes/llms.txt.ts'),
    import('../server/routes/llms-full.txt.ts'),
  ]);

  if (fixture.invalid) {
    await assert.rejects(articleRepository.list(event()), /draft .*必须是 true 或 false/);
    for (const route of [list, feed, sitemap, llms, full]) {
      await assert.rejects(route(event()), /draft .*必须是 true 或 false/);
    }
    return { scenario: name, validation: 'rejected-before-publication' };
  }

  const published = fixture.published;
  const records = await articleRepository.list(event());
  assert.deepEqual(records.map((record) => record.slug).sort(), published);
  assert.deepEqual((await list(event())).map((record) => record.slug).sort(), published);
  assert.deepEqual((await publicCategories(event())).map((value) => value.categoryName).sort(), published.map((slug) => slug + '-category'));
  assert.deepEqual((await publicTags(event())).map((value) => value.tagName).sort(), published.map((slug) => slug + '-tag'));

  for (const record of records) {
    assert.equal((await detail(event({ slug: record.slug }))).id, record.id);
    assert.equal((await detail(event({ slug: String(record.id) }))).slug, record.slug);
    assert.match(record.contentHtml, /<h2 id="a-real-chapter">/);
  }
  const hiddenIdentities = [...assets.values()]
    .filter((raw) => !published.some((slug) => raw.includes('slug: ' + slug + '\n')))
    .flatMap((raw) => [raw.match(/^slug: (.+)$/m)[1], raw.match(/^id: (.+)$/m)[1]]);
  // Numeric and slug demo endpoints must not reappear after withdrawing content.
  for (const slug of [...hiddenIdentities, 'nuxt4-seo-checklist', '1']) {
    assert.equal(await articleRepository.findBySlugOrId(slug, event()), undefined);
    await assert.rejects(detail(event({ slug })), (error) => error.statusCode === 404);
  }
  const results = await search(event({}, { q: 'needle' }));
  assert.deepEqual(results.map((value) => value.slug).sort(), published);

  const [xml, map, index, corpus] = await Promise.all([feed(event()), sitemap(event()), llms(event()), full(event())]);
  const expectedUrls = published.map((slug) => origin + '/article/' + slug).sort();
  assert.deepEqual([...xml.matchAll(/<guid isPermaLink="true">([^<]+)<\/guid>/g)].map((match) => match[1]).sort(), expectedUrls);
  assert.deepEqual([...map.matchAll(/<loc>([^<]+\/article\/[^<]+)<\/loc>/g)].map((match) => match[1]).sort(), expectedUrls);
  assert.match(index, new RegExp('共 ' + published.length + ' 篇文章、0 则微光'));
  assert.match(corpus, new RegExp('共 ' + published.length + ' 篇文章、0 则微光'));
  for (const output of [xml, map, index, corpus]) {
    assert.doesNotMatch(output, /withheld-|nuxt4-seo-checklist/);
    for (const url of expectedUrls) assert.ok(output.includes(url));
  }
  return { scenario: name, published: records.length, crawlerRoutes: 4, searchResults: results.length };
};

if (scenario) {
  process.stdout.write(JSON.stringify(await exercisePublication(scenario)) + '\n');
} else {
  const { test } = await import('node:test');
  for (const [name, fixture] of Object.entries(scenarios)) {
    test('Markdown publication contract: ' + name, () => {
      const output = execFileSync(process.execPath, [
        path.join(root, 'node_modules/vite-node/dist/cli.mjs'),
        fileURLToPath(import.meta.url),
        scenarioArgument + name,
      ], { cwd: root, encoding: 'utf8', timeout: 30_000 });
      const result = JSON.parse(output.trim());
      assert.equal(result.scenario, name);
      if (fixture.invalid) assert.equal(result.validation, 'rejected-before-publication');
      else {
        assert.equal(result.published, fixture.published.length);
        assert.equal(result.searchResults, fixture.published.length);
        assert.equal(result.crawlerRoutes, 4);
      }
    });
  }
}
