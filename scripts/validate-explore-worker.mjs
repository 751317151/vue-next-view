/** Verify the bounded explore atlas against one isolated local Pages+D1 Worker. */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pagesDist, projectRoot, publicOrigin, withLocalPagesCheck } from './lib/local-pages-check.mjs';

assert.equal(process.argv.length, 2, 'This local-only check accepts no URL, database, or command arguments.');
for (const file of [path.join(pagesDist, 'explore/index.html'), path.join(pagesDist, 'explore.html')]) {
  assert.ok(!existsSync(file), 'Query-addressable explore must not serve static HTML. Rebuild the Pages Worker: ' + file);
}
const pageSize = 12;
const token = 'qaexplore' + randomBytes(8).toString('hex');
const categories = ['日常记录', '前端工程', '创意实验', 'CSS 设计', '', 'Moon & 星河 / 夜'];
const rows = Array.from({ length: 49 }, (_, index) => ({
  id: 83001 + index,
  slug: 'qa-explore-' + String(index + 1).padStart(2, '0'),
  title: token + ' public star ' + String(index + 1).padStart(2, '0'),
  date: String(2020 + Math.floor(index / 15)) + '-03-' + String(1 + Math.floor(index % 15 / 3)).padStart(2, '0'),
  category: index === 0 ? '远行小站' : categories[index % categories.length],
  tags: index % 6 === 5 ? ['VUE', '灵感'] : [],
  summary: index === 48 ? '星🌙'.repeat(110) : 'A warm public star with an explicit metadata summary ' + (index + 1) + '.',
  markdown: '# Public star\n\n' + 'A gentle, safely bounded preview for this local star. '.repeat(20)
    + '\n\nQA_EXPLORE_BODY_NEVER ' + 'The complete story stays in article details. '.repeat(150)
    + '\n\n<div data-private-body="QA_EXPLORE_HTML_NEVER">Full private fixture body.</div>',
}));
const newRow = { ...rows[1], id: 83100, slug: 'qa-explore-published-later', title: token + ' newly published star', date: '2024-05-20', status: 'draft' };
const hidden = [
  { ...rows[0], id: 83101, slug: 'qa-explore-hidden-draft', title: 'QA_EXPLORE_HIDDEN_DRAFT', status: 'draft' },
  { ...rows[0], id: 83102, slug: 'qa-explore-hidden-future', title: 'QA_EXPLORE_HIDDEN_FUTURE', date: '2999-01-01' },
  { ...rows[0], id: 83103, slug: 'qa-explore-hidden-withdrawn', title: 'QA_EXPLORE_HIDDEN_WITHDRAWN', status: 'archived' },
];
const quote = (value) => value == null ? 'NULL' : "'" + String(value).replaceAll("'", "''") + "'";
const seed = readFileSync(path.join(projectRoot, 'server/database/content-schema.sql'), 'utf8') + '\n'
  + [...rows, newRow, ...hidden].map((row) => 'INSERT INTO content_articles (id, slug, title, markdown, created_at, category, tags_json, summary, status) VALUES ('
    + [row.id, row.slug, row.title, row.markdown, row.date, row.category, JSON.stringify(row.tags), row.summary, row.status || 'published'].map(quote).join(',') + ');').join('\n');
const fields = ['articleCover', 'articleTitle', 'category', 'createTime', 'excerpt', 'id', 'readingMinutes', 'slug', 'summary', 'tags', 'updateTime', 'wordCount'];
const decode = (value) => value.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
  .map((match) => [match[1].toLowerCase(), decode(match[2] ?? match[3] ?? '')]));
const rawTags = (html, name) => [...html.matchAll(new RegExp('<' + name + '\\b[^>]*>', 'gi'))].map((match) => match[0]);
const tags = (html, name) => rawTags(html, name).map(attributes);
const hasClass = (attrs, name) => (attrs.class || '').split(/\s+/).includes(name);
const withoutScripts = (html) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
const textContent = (html) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const schemaObjects = (html) => {
  const all = [];
  const walk = (value) => {
    if (!value || typeof value !== 'object') return;
    if (value['@type']) all.push(value);
    for (const child of Object.values(value)) if (child && typeof child === 'object') {
      if (Array.isArray(child)) child.forEach(walk); else walk(child);
    }
  };
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (attributes(match[1]).type === 'application/ld+json') walk(JSON.parse(match[2]));
  }
  return all;
};
const typeIs = (value, type) => value?.['@type'] === type || (Array.isArray(value?.['@type']) && value['@type'].includes(type));
const noStore = (result, label) => assert.match(result.headers.get('cache-control') || '', /(?:^|,)\s*no-store(?:\s|,|$)/i, label + ' must not cache publication or filter state.');
const assertPrivateAbsent = (body) => assert.doesNotMatch(body, /QA_EXPLORE_(?:HIDDEN_DRAFT|HIDDEN_FUTURE|HIDDEN_WITHDRAWN|BODY_NEVER|HTML_NEVER)|qa-explore-hidden-(?:draft|future|withdrawn)/);
const compare = (left, right) => left < right ? -1 : left > right ? 1 : 0;
const categoryOf = (row) => row.category || '随笔';
const moodMatches = (row, mood) => {
  const text = [row.title, categoryOf(row), ...row.tags].join(' ').toLowerCase();
  if (mood === 'quiet') return /生活|随笔|记录|心情|慢|日常|生活倒影/.test(text);
  if (mood === 'curious') return /前端|vue|nuxt|typescript|javascript|工程|开发|技术|css|架构/.test(text);
  if (mood === 'brave') return /创意|动画|css|实验|设计|灵感|故事/.test(text);
  return true;
};
const optionPath = ({ mood = 'all', category = '', year = '', page = 1 } = {}) => {
  const query = new URLSearchParams();
  if (mood !== 'all') query.set('mood', mood);
  if (category) query.set('category', category);
  if (year) query.set('year', year);
  if (page > 1) query.set('page', String(page));
  return '/explore' + (query.size ? '?' + query : '');
};
const hrefIs = (actual, expected) => {
  const left = new URL(actual, publicOrigin);
  const right = new URL(expected, publicOrigin);
  return left.origin === right.origin && left.pathname === right.pathname && left.searchParams.toString() === right.searchParams.toString();
};

try {
  const summary = await withLocalPagesCheck({ name: 'explore', seed, healthPath: '/api/explore' }, async (qa) => {
    let requests = 0;
    const get = async (pathname) => { requests++; return qa.request(pathname); };
    let published = [...rows];
    const allEntries = () => [...published].sort((left, right) => compare(right.date, left.date) || compare(left.slug, right.slug));
    const matches = (row, options) => moodMatches(row, options.mood)
      && (!options.category || categoryOf(row) === options.category) && (!options.year || row.date.slice(0, 4) === options.year);
    const expectedPage = (value = {}, star = '') => {
      const options = { mood: 'all', category: '', year: '', page: 1, ...value };
      const entries = allEntries();
      const filtered = entries.filter((row) => matches(row, options));
      const totalPages = Math.ceil(filtered.length / pageSize);
      const selected = star ? filtered.findIndex((row) => row.slug === star) : -1;
      const page = selected >= 0 ? Math.floor(selected / pageSize) + 1 : Math.min(options.page, totalPages || 1);
      return {
        items: filtered.slice((page - 1) * pageSize, page * pageSize),
        total: filtered.length, totalAll: entries.length, page, pageSize, totalPages, options: { ...options, page }, selectedStar: selected >= 0 ? star : '',
        facets: {
          moods: ['all', 'quiet', 'curious', 'brave'].map((mood) => ({ mood, count: entries.filter((row) => matches(row, { ...options, mood })).length })),
          categories: [...new Set(entries.map(categoryOf))].sort(compare).map((name) => ({ name, count: entries.filter((row) => matches(row, { ...options, category: name })).length })),
          years: [...new Set(entries.map((row) => row.date.slice(0, 4)))].sort((left, right) => compare(right, left)).map((year) => ({ year, count: entries.filter((row) => matches(row, { ...options, year })).length })),
        },
      };
    };
    const checkItem = (item) => {
      assert.deepEqual(Object.keys(item).sort(), fields, 'Only explicit article-list metadata leaves explore.');
      const row = published.find((row) => row.id === item.id);
      assert.ok(row, 'The item belongs to the complete current publication.');
      assert.equal(item.slug, row.slug);
      assert.equal(item.articleTitle, row.title);
      assert.equal(item.createTime, row.date);
      assert.equal(item.category, categoryOf(row));
      assert.deepEqual(item.tags, row.tags);
      for (const [key, limit] of [['summary', 121], ['excerpt', 181]]) {
        assert.equal(typeof item[key], 'string');
        assert.ok(item[key].length > 0 && item[key].length <= limit, key + ' is a bounded preview.');
        assert.doesNotMatch(item[key], /<[^>]+>/, key + ' is plain text.');
        assert.equal(Buffer.from(item[key], 'utf8').toString('utf8'), item[key], key + ' cannot split a surrogate pair.');
      }
      assert.equal(item.wordCount, row.markdown.replace(/\s+/g, '').length);
      assert.equal(item.readingMinutes, Math.max(1, Math.round(item.wordCount / 400)));
    };
    const atlas = async (query = '', options = {}, stage = 'atlas', star = '') => {
      const response = await get('/api/explore' + query);
      qa.save(stage + '-api.json', response.body);
      assert.equal(response.status, 200, stage + ': explore API returns HTTP 200.');
      assert.match(response.headers.get('content-type') || '', /application\/json/);
      noStore(response, '/api/explore' + query);
      const page = JSON.parse(response.body);
      const expected = expectedPage(options, star);
      assert.deepEqual(Object.keys(page).sort(), ['facets', 'items', 'options', 'page', 'pageSize', 'selectedStar', 'total', 'totalAll', 'totalPages']);
      for (const key of ['facets', 'total', 'totalAll', 'page', 'pageSize', 'totalPages', 'options', 'selectedStar']) assert.deepEqual(page[key], expected[key], stage + ': ' + key);
      assert.deepEqual(page.items.map((item) => item.slug), expected.items.map((row) => row.slug), stage + ': stable current-page order.');
      assert.ok(page.items.length <= pageSize, 'The atlas stays bounded to 12 stars.');
      page.items.forEach(checkItem);
      assertPrivateAbsent(response.body);
      return page;
    };
    const htmlPage = async (query, page, stage) => {
      const response = await get('/explore' + query);
      qa.save(stage + '-explore.html', response.body);
      assert.equal(response.status, 200, stage + ': explore SSR returns HTTP 200.');
      assert.match(response.headers.get('content-type') || '', /text\/html/);
      noStore(response, '/explore' + query);
      const html = withoutScripts(response.body);
      assert.ok(![...html.matchAll(/<[^>]+>/g)].some((match) => hasClass(attributes(match[0]), 'atlas__error')), 'A successful atlas has no unavailable notice.');
      const expectedCanonical = publicOrigin + optionPath(page.options);
      const actualCanonical = tags(html, 'link').find((tag) => tag.rel === 'canonical')?.href;
      assert.ok(actualCanonical && hrefIs(actualCanonical, expectedCanonical), 'Canonical uses effective options and omits star.');
      assert.ok(hrefIs(tags(html, 'meta').find((tag) => tag.property === 'og:url')?.content || '', expectedCanonical));
      const robots = tags(html, 'meta').find((tag) => tag.name === 'robots')?.content || '';
      if (page.options.mood !== 'all' || page.options.category || page.options.year) {
        assert.match(robots, /\bnoindex\b/i);
        assert.match(robots, /\bfollow\b/i);
      } else if (page.total) assert.doesNotMatch(robots, /\bnoindex\b/i, 'Non-empty unfiltered sheets remain indexable.');
      else assert.match(robots, /\bnoindex\b/i, 'A genuinely empty publication stays out of the index.');
      const status = [...html.matchAll(/<[^>]+>/g)].map((match) => attributes(match[0])).find((tag) => tag.id === 'explore-status');
      assert.equal(status?.role, 'status');
      assert.equal(status?.tabindex, '-1');
      const links = tags(html, 'a');
      assert.deepEqual(links.filter((tag) => hasClass(tag, 'explore__result')).map((tag) => tag.href), page.items.map((item) => '/article/' + encodeURIComponent(item.slug)), 'Raw HTML exposes exactly this sheet of article links.');
      const stars = rawTags(html, 'button').filter((tag) => hasClass(attributes(tag), 'explore__star'));
      assert.equal(stars.length, page.items.length);
      assert.ok(stars.every((tag) => /\sdisabled(?:[\s=>])/.test(tag)), 'Without JavaScript the visual controls stay disabled while native links remain readable.');
      const visibleText = textContent(html);
      for (const item of page.items) assert.ok(visibleText.includes(item.articleTitle), 'Current titles render without JavaScript.');
      for (const row of [...rows, newRow].filter((row) => !page.items.some((item) => item.id === row.id))) assert.ok(!visibleText.includes(row.title), 'Off-page and withdrawn titles stay outside visible SSR.');
      const collections = schemaObjects(response.body).filter((node) => typeIs(node, 'CollectionPage'));
      assert.equal(collections.length, 1, 'A successful atlas has one truthful CollectionPage, including genuine empties.');
      const list = collections[0].mainEntity;
      assert.ok(typeIs(list, 'ItemList'));
      assert.equal(list.numberOfItems, page.items.length);
      assert.deepEqual(list.itemListElement.map((item) => ({ position: item.position, name: item.name, url: item.url })), page.items.map((item, index) => ({ position: (page.page - 1) * pageSize + index + 1, name: item.articleTitle, url: publicOrigin + '/article/' + encodeURIComponent(item.slug) })), 'Structured data has only this page and global positions.');
      const exploreLinks = links.filter((tag) => tag.href && new URL(tag.href, publicOrigin).pathname === '/explore');
      const containsLink = (href) => exploreLinks.some((tag) => hrefIs(tag.href, href));
      for (const { mood } of page.facets.moods) assert.ok(containsLink(optionPath({ ...page.options, mood, page: 1 })), 'Native mood links preserve category/year and reset page.');
      for (const { name: category } of page.facets.categories) assert.ok(containsLink(optionPath({ ...page.options, category, page: 1 })), 'Native category links preserve mood/year, including zero counts.');
      for (const { year } of page.facets.years) assert.ok(containsLink(optionPath({ ...page.options, year, page: 1 })), 'Native year links preserve mood/category, including zero counts.');
      for (const item of page.items) assert.ok(exploreLinks.some((tag) => new URL(tag.href, publicOrigin).searchParams.get('star') === item.slug), 'Each star has a native coordinate link.');
      const relation = (rel) => exploreLinks.find((tag) => (tag.rel || '').split(/\s+/).includes(rel));
      if (page.page > 1) assert.ok(relation('prev') && hrefIs(relation('prev').href, optionPath({ ...page.options, page: page.page - 1 })));
      else assert.equal(relation('prev'), undefined);
      if (page.page < page.totalPages) assert.ok(relation('next') && hrefIs(relation('next').href, optionPath({ ...page.options, page: page.page + 1 })));
      else assert.equal(relation('next'), undefined);
      assertPrivateAbsent(response.body);
    };
    const state = async (query, options, stage, star = '') => { const page = await atlas(query, options, stage, star); await htmlPage(query, page, stage); return page; };
    const draw = async (query = '', options = {}) => {
      const response = await get('/api/explore/draw' + query);
      assert.equal(response.status, 200);
      noStore(response, '/api/explore/draw' + query);
      const result = JSON.parse(response.body);
      const expected = expectedPage({ ...options, page: 1 });
      assert.deepEqual(Object.keys(result).sort(), ['item', 'options', 'total']);
      assert.equal(result.total, expected.total, 'Draw totals use every page of the filtered publication.');
      assert.deepEqual(result.options, expected.options);
      if (!expected.total) assert.equal(result.item, null);
      else { checkItem(result.item); assert.ok(matches(published.find((row) => row.id === result.item.id), expected.options)); }
      assertPrivateAbsent(response.body);
      return result;
    };

    assert.equal((await get('/api/articles')).status, 200, 'Warm the old cached article collection before live edits.');
    const first = await state('', {}, 'initial');
    assert.ok(first.totalPages >= 4);
    const seen = [...first.items.map((item) => item.slug)];
    for (let page = 2; page <= first.totalPages; page++) seen.push(...(await state('?page=' + page, { page }, 'page-' + page)).items.map((item) => item.slug));
    assert.deepEqual(seen, allEntries().map((row) => row.slug), 'Sheets cover the complete publication without gaps.');
    assert.equal(new Set(seen).size, seen.length, 'A star cannot repeat across sheets.');
    for (const mood of ['quiet', 'curious', 'brave']) await state('?mood=' + mood, { mood }, 'mood-' + mood);
    await state('?mood=curious&category=' + encodeURIComponent('Moon & 星河 / 夜') + '&year=2021', { mood: 'curious', category: 'Moon & 星河 / 夜', year: '2021' }, 'intersection');
    await state('?category=' + encodeURIComponent('随笔'), { category: '随笔' }, 'fallback-category');
    await state('?mood=quiet&category=' + encodeURIComponent('创意实验'), { mood: 'quiet', category: '创意实验' }, 'empty-intersection');
    const empty = await state('?year=1999', { year: '1999' }, 'empty-year');
    assert.equal(empty.total, 0);
    assert.equal(empty.totalPages, 0);
    for (const [query, options, stage] of [
      ['?mood=unknown&year=20&page=-1&tracking=discard', {}, 'invalid'],
      ['?page=9007199254740992', {}, 'unsafe-page'],
      ['?page=999999', { page: 999999 }, 'clamped-page'],
      ['?mood=curious&mood=quiet&category=' + encodeURIComponent(' 前端工程 ') + '&category=none&year=2021&year=2020&page=1&page=2', { mood: 'curious', category: '前端工程', year: '2021' }, 'repeated'],
      ['?page=1e2&year=0000', {}, 'invalid-shape'],
    ]) await state(query, options, stage);
    const last = allEntries().at(-1);
    await state('?star=' + last.slug, {}, 'old-coordinate', last.slug);
    await state('?page=2&star=missing-star', { page: 2 }, 'missing-coordinate', 'missing-star');
    await state('?mood=curious&star=' + last.slug, { mood: 'curious' }, 'out-of-scope-coordinate', last.slug);
    await state('?star=' + last.slug + '&star=' + first.items[0].slug, {}, 'first-coordinate', last.slug);
    await draw('?page=999999');
    await draw('?mood=brave&year=2021', { mood: 'brave', year: '2021' });
    await draw('?year=1999', { year: '1999' });
    // A unique older category is outside the first global sheet, exercising
    // filtering before pagination without a probabilistic random assertion.
    await draw('?category=' + encodeURIComponent('远行小站') + '&page=999999', { category: '远行小站' });

    await qa.sql("UPDATE content_articles SET status = 'published' WHERE id = " + newRow.id + ';');
    published.push(newRow);
    await state('', {}, 'published');
    await draw('?year=2024', { year: '2024' });
    await qa.sql("UPDATE content_articles SET status = 'archived' WHERE id = " + newRow.id + ';');
    published = published.filter((row) => row.id !== newRow.id);
    await state('', {}, 'withdrawn');
    await draw('?year=2024', { year: '2024' });

    await qa.sql("UPDATE content_articles SET tags_json = '[7]' WHERE id = " + rows[0].id + ';');
    for (const route of ['/api/explore', '/api/explore/draw']) {
      const failure = await get(route);
      assert.ok(failure.status >= 500, 'Repository failure must not become an empty ' + route);
      noStore(failure, 'Failed ' + route);
      assertPrivateAbsent(failure.body);
    }
    const failedPage = await get('/explore?mood=curious&year=2021&page=2');
    qa.save('failure-explore.html', failedPage.body);
    assert.equal(failedPage.status, 503, 'An initial repository failure returns retriable HTTP 503.');
    noStore(failedPage, 'Failed /explore');
    const failedHtml = withoutScripts(failedPage.body);
    assert.ok([...failedHtml.matchAll(/<[^>]+>/g)].some((match) => hasClass(attributes(match[0]), 'atlas__error')));
    assert.ok(!schemaObjects(failedPage.body).some((node) => typeIs(node, 'CollectionPage')));
    assert.equal(tags(failedHtml, 'a').filter((tag) => hasClass(tag, 'explore__result')).length, 0);
    assert.equal(rawTags(failedHtml, 'button').filter((tag) => hasClass(attributes(tag), 'explore__star')).length, 0);
    const retry = tags(failedHtml, 'form').find((tag) => tag.action === '/explore');
    assert.equal((retry?.method || 'get').toLowerCase(), 'get', 'Failure retry is a native GET form.');
    assert.ok(retry, 'A failed atlas offers a native retry.');
    const retryValues = tags(failedHtml, 'input');
    for (const [name, value] of [['mood', 'curious'], ['year', '2021'], ['page', '2']]) assert.ok(retryValues.some((tag) => tag.name === name && tag.value === value), 'Retry retains ' + name);
    assert.doesNotMatch(failedPage.body, /invalid tags_json|D1_ERROR|SELECT id, slug/);
    for (const row of [...rows, newRow]) assert.ok(!textContent(failedHtml).includes(row.title));
    assertPrivateAbsent(failedPage.body);
    await qa.sql("UPDATE content_articles SET tags_json = '[]' WHERE id = " + rows[0].id + ';');
    await state('', {}, 'repaired');
    // A publication with no rows is distinct from the unavailable state above.
    await qa.sql("UPDATE content_articles SET status = 'archived';");
    published = [];
    await state('', {}, 'empty-publication');
    await draw();
    return 'Local explore Worker+D1 checks passed: bounded deterministic sheets, independent native facets, query normalization, deep-link page resolution, current-page SSR/ItemList/global positions, canonical/robots, full-pool draws, no-store metadata, hidden rows, live publish/withdrawal, true empty and failure/repair on one Worker; ' + requests + ' HTTP contracts.';
  });
  console.log(summary);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
