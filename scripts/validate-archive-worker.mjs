/** Verify query-addressable archive SSR against one isolated local Pages+D1 Worker. */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pagesDist, projectRoot, publicOrigin, withLocalPagesCheck } from './lib/local-pages-check.mjs';

assert.equal(process.argv.length, 2, 'This local-only check accepts no URL, database, or command arguments.');
for (const file of [path.join(pagesDist, 'archive/index.html'), path.join(pagesDist, 'archive.html')]) {
  assert.ok(!existsSync(file), 'Query-addressable archives must not serve static HTML. Rebuild the Pages Worker: ' + file);
}

const pageSize = 18;
const token = 'qaarchive' + randomBytes(8).toString('hex');
const rows = Array.from({ length: 43 }, (_, index) => ({
  id: 82001 + index,
  slug: 'qa-archive-' + String(index + 1).padStart(2, '0'),
  title: token + ' public capsule ' + String(index + 1).padStart(2, '0'),
  // Three articles share each publication day, exercising stable tie-breaks.
  date: String(2020 + Math.floor(index / 15)) + '-03-' + String(1 + Math.floor(index % 15 / 3)).padStart(2, '0'),
  category: index % 2 ? 'Archive QA Room' : 'Local Story Room',
  summary: index === 42 ? '星🌙'.repeat(110) : 'A warm local capsule with a deliberately explicit, metadata-only summary ' + (index + 1) + '.',
  markdown: '# Local capsule\n\nQA_ARCHIVE_BODY_NEVER ' + 'The complete story stays on its detail page. '.repeat(180)
    + '\n\n<div data-private-body="QA_ARCHIVE_HTML_NEVER">A long body is not archive metadata.</div>',
}));
const newRow = {
  ...rows[0], id: 82100, slug: 'qa-archive-published-later', title: token + ' newly published capsule',
  date: '2023-05-20', status: 'draft',
};
const hidden = [
  { ...rows[0], id: 82101, slug: 'qa-archive-hidden-draft', title: 'QA_ARCHIVE_HIDDEN_DRAFT', status: 'draft' },
  { ...rows[0], id: 82102, slug: 'qa-archive-hidden-future', title: 'QA_ARCHIVE_HIDDEN_FUTURE', date: '2999-01-01' },
  { ...rows[0], id: 82103, slug: 'qa-archive-hidden-withdrawn', title: 'QA_ARCHIVE_HIDDEN_WITHDRAWN', status: 'archived' },
];
const quote = (value) => value == null ? 'NULL' : "'" + String(value).replaceAll("'", "''") + "'";
const inserts = [...rows, newRow, ...hidden].map((row) => 'INSERT INTO content_articles (id, slug, title, markdown, created_at, category, tags_json, summary, status) VALUES ('
  + [row.id, row.slug, row.title, row.markdown, row.date, row.category, '[]', row.summary, row.status || 'published'].map(quote).join(',') + ');');
const seed = readFileSync(path.join(projectRoot, 'server/database/content-schema.sql'), 'utf8') + '\n' + inserts.join('\n');
const fields = ['category', 'date', 'emoji', 'id', 'key', 'kind', 'minutes', 'path', 'slug', 'summary', 'title'];
const decode = (value) => value.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
  .map((match) => [match[1].toLowerCase(), decode(match[2] ?? match[3] ?? '')]));
const tags = (html, name) => [...html.matchAll(new RegExp('<' + name + '\\b[^>]*>', 'gi'))].map((match) => attributes(match[0]));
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
const typeIs = (value, type) => value['@type'] === type || (Array.isArray(value['@type']) && value['@type'].includes(type));
const noStore = (result, label) => assert.match(result.headers.get('cache-control') || '', /(?:^|,)\s*no-store(?:\s|,|$)/i, label + ' must not cache publication or filter state.');
const assertPrivateAbsent = (body) => assert.doesNotMatch(body, /QA_ARCHIVE_(?:HIDDEN_DRAFT|HIDDEN_FUTURE|HIDDEN_WITHDRAWN|BODY_NEVER|HTML_NEVER)|qa-archive-hidden-(?:draft|future|withdrawn)/);
const compare = (left, right) => left < right ? -1 : left > right ? 1 : 0;
const sorted = (entries) => [...entries].sort((left, right) => compare(right.date, left.date) || compare(left.kind, right.kind) || compare(left.slug, right.slug));
const optionPath = ({ kind = 'all', year = '', page = 1 } = {}) => {
  const query = new URLSearchParams();
  if (kind !== 'all') query.set('kind', kind);
  if (year) query.set('year', year);
  if (page > 1) query.set('page', String(page));
  return '/archive' + (query.size ? '?' + query : '');
};
const entryClue = (row) => ({ kind: 'article', key: 'article:' + row.slug, id: row.id, slug: row.slug, title: row.title, date: row.date, path: '/article/' + encodeURIComponent(row.slug) });

try {
  const summary = await withLocalPagesCheck({ name: 'archive', seed, healthPath: '/api/archive' }, async (qa) => {
    let requests = 0;
    const get = async (pathname) => { requests++; return qa.request(pathname); };
    const glintResult = await get('/api/glints');
    assert.equal(glintResult.status, 200, 'Bundled glints are available in D1 article mode.');
    const glints = JSON.parse(glintResult.body).map((glint) => ({
      kind: 'glint', key: 'glint:' + glint.slug, id: glint.id, slug: glint.slug,
      title: glint.title, date: glint.date, path: '/glints/' + encodeURIComponent(glint.slug),
    }));
    assert.ok(glints.length > 0, 'The check exercises actual bundled glints alongside D1 articles.');
    let published = [...rows];
    const allEntries = () => sorted([...published.map(entryClue), ...glints]);
    const expectedPage = ({ kind = 'all', year = '', page = 1 } = {}) => {
      const entries = allEntries();
      const inYear = entries.filter((entry) => !year || entry.date.slice(0, 4) === year);
      const filtered = inYear.filter((entry) => kind === 'all' || entry.kind === kind);
      const totalPages = Math.ceil(filtered.length / pageSize);
      const effectivePage = Math.min(page, totalPages || 1);
      const years = new Map();
      for (const entry of entries.filter((entry) => kind === 'all' || entry.kind === kind)) {
        const key = entry.date.slice(0, 4);
        years.set(key, (years.get(key) || 0) + 1);
      }
      return {
        items: filtered.slice((effectivePage - 1) * pageSize, effectivePage * pageSize),
        counts: { all: inYear.length, article: inYear.filter((entry) => entry.kind === 'article').length, glint: inYear.filter((entry) => entry.kind === 'glint').length },
        years: [...years].sort(([left], [right]) => compare(right, left)).map(([year, count]) => ({ year, count })),
        total: filtered.length, page: effectivePage, pageSize, totalPages,
        options: { kind, year, page: effectivePage },
      };
    };
    const archive = async (query = '', options = {}, stage = 'archive') => {
      const response = await get('/api/archive' + query);
      qa.save(stage + '-api.json', response.body);
      assert.equal(response.status, 200, stage + ': archive API returns HTTP 200.');
      assert.match(response.headers.get('content-type') || '', /application\/json/);
      noStore(response, '/api/archive' + query);
      const page = JSON.parse(response.body);
      const expected = expectedPage(options);
      assert.deepEqual(Object.keys(page).sort(), ['counts', 'items', 'options', 'page', 'pageSize', 'total', 'totalPages', 'years']);
      for (const field of ['counts', 'years', 'total', 'page', 'pageSize', 'totalPages', 'options']) assert.deepEqual(page[field], expected[field], stage + ': ' + field);
      assert.deepEqual(page.items.map((item) => Object.fromEntries(Object.keys(expected.items[0] || {}).map((key) => [key, item[key]]))), expected.items, stage + ': stable current-page public entries.');
      assert.ok(page.items.length <= pageSize, 'The archive API stays bounded as the full collection grows.');
      for (const item of page.items) {
        assert.deepEqual(Object.keys(item).sort(), fields, 'Only explicit archive metadata leaves the repository.');
        assert.equal(typeof item.summary, 'string');
        assert.ok([...item.summary].length <= 160, 'Summaries are bounded by Unicode code point.');
        assert.doesNotMatch(item.summary, /<[^>]+>/, 'Archive summaries are plain text.');
        assert.ok(Number.isSafeInteger(item.minutes) && item.minutes >= 0);
        assert.equal(typeof item.category, 'string');
        assert.equal(typeof item.emoji, 'string');
        if (item.kind === 'article') {
          const row = published.find((row) => row.id === item.id);
          assert.equal(item.category, row.category);
          assert.equal(item.minutes, Math.max(1, Math.round(row.markdown.replace(/\s+/g, '').length / 400)));
          // Repository summaries may already be shorter than the archive's
          // upper bound. Preserve that public prefix rather than requiring the
          // archive to reconstruct or lengthen the author's original summary.
          assert.ok(item.summary.length > 0 && (item.summary === row.summary
            || (item.summary.endsWith('…') && row.summary.startsWith(item.summary.slice(0, -1)))), 'The archive preserves the repository summary or its bounded prefix.');
        } else assert.equal(item.minutes, 0);
      }
      assertPrivateAbsent(response.body);
      return page;
    };
    const htmlPage = async (query, page, stage) => {
      const response = await get('/archive' + query);
      assert.equal(response.status, 200, stage + ': archive SSR returns HTTP 200.');
      assert.match(response.headers.get('content-type') || '', /text\/html/);
      noStore(response, '/archive' + query);
      qa.save(stage + '-archive.html', response.body);
      const html = withoutScripts(response.body);
      assert.ok(![...html.matchAll(/<[^>]+>/g)].some((match) => hasClass(attributes(match[0]), 'archive-error')), 'A successful archive has no unavailable notice.');
      if (!page.items.length) assert.ok([...html.matchAll(/<[^>]+>/g)].some((match) => hasClass(attributes(match[0]), 'timeline__empty')), 'A genuine empty query has a distinct successful empty state.');
      const expectedCanonical = publicOrigin + optionPath(page.options);
      assert.equal(tags(html, 'link').find((tag) => tag.rel === 'canonical')?.href, expectedCanonical, 'Canonical uses effective, normalized archive options.');
      assert.equal(tags(html, 'meta').find((tag) => tag.property === 'og:url')?.content, expectedCanonical);
      const robots = tags(html, 'meta').find((tag) => tag.name === 'robots')?.content || '';
      if (page.options.kind !== 'all' || page.options.year) {
        assert.match(robots, /\bnoindex\b/i, 'Filtered archives remain crawlable without multiplying indexed facet pages.');
        assert.match(robots, /\bfollow\b/i);
      } else assert.doesNotMatch(robots, /\bnoindex\b/i, 'Unfiltered archive pagination remains indexable.');
      const status = [...html.matchAll(/<[^>]+>/g)].map((match) => attributes(match[0])).find((tag) => tag.id === 'archive-status');
      assert.equal(status?.role, 'status');
      assert.equal(status?.tabindex, '-1', 'Query navigation has a real focus destination.');
      const links = tags(html, 'a');
      assert.deepEqual(links.filter((tag) => hasClass(tag, 'timeline__item')).map((tag) => tag.href), page.items.map((item) => item.path), 'Raw HTML exposes exactly the current page of permanent entry links.');
      const visibleText = textContent(html);
      for (const entry of page.items) assert.ok(visibleText.includes(entry.title), 'Entry titles render without JavaScript.');
      for (const row of [...rows, newRow].filter((row) => !page.items.some((item) => item.id === row.id && item.kind === 'article'))) {
        assert.ok(!visibleText.includes(row.title), 'Unselected, off-page and withdrawn article titles stay out of visible SSR.');
      }
      const collections = schemaObjects(response.body).filter((node) => typeIs(node, 'CollectionPage'));
      assert.equal(collections.length, 1, 'A successful archive has one truthful CollectionPage.');
      const list = collections[0].mainEntity;
      assert.ok(list && typeIs(list, 'ItemList'), 'The archive CollectionPage owns its current-page ItemList.');
      assert.equal(list.numberOfItems, page.items.length);
      assert.deepEqual(list.itemListElement.map((item) => ({ position: item.position, name: item.name, url: item.url })), page.items.map((item, index) => ({ position: (page.page - 1) * pageSize + index + 1, name: item.title, url: publicOrigin + item.path })), 'Structured data contains only this page, with global pagination positions.');
      const archiveLinks = links.filter((tag) => tag.href && new URL(tag.href, publicOrigin).pathname === '/archive');
      for (const kind of ['all', 'article', 'glint']) {
        const href = optionPath({ kind, year: page.options.year });
        assert.ok(archiveLinks.some((tag) => tag.href === href), 'Native kind filter resets page and preserves year: ' + href);
      }
      for (const facet of page.years) {
        const href = optionPath({ kind: page.options.kind, year: facet.year });
        assert.ok(archiveLinks.some((tag) => tag.href === href), 'Native year filter resets page and preserves kind: ' + href);
      }
      const relation = (rel) => archiveLinks.find((tag) => (tag.rel || '').split(/\s+/).includes(rel));
      if (page.page > 1) assert.equal(relation('prev')?.href, optionPath({ ...page.options, page: page.page - 1 }));
      else assert.equal(relation('prev'), undefined, 'The first page cannot link to a negative page.');
      if (page.page < page.totalPages) assert.equal(relation('next')?.href, optionPath({ ...page.options, page: page.page + 1 }));
      else assert.equal(relation('next'), undefined, 'The last or empty page cannot link past its end.');
      assertPrivateAbsent(response.body);
      return response;
    };
    const state = async (query, options, stage) => { const page = await archive(query, options, stage); await htmlPage(query, page, stage); return page; };

    // Deliberately warm the older article-list endpoint before publishing. The
    // archive must read the repository directly instead of inheriting its cache.
    const warm = await get('/api/articles');
    assert.equal(warm.status, 200);
    const first = await state('', {}, 'initial');
    assert.ok(first.totalPages >= 3, 'The seed exercises more than two pages.');
    const seen = [...first.items.map((item) => item.key)];
    for (let page = 2; page <= first.totalPages; page++) {
      const current = await state('?page=' + page, { page }, 'page-' + page);
      seen.push(...current.items.map((item) => item.key));
    }
    assert.deepEqual(seen, allEntries().map((item) => item.key), 'Pagination covers the complete deterministic order without gaps.');
    assert.equal(new Set(seen).size, seen.length, 'No capsule repeats across pages.');
    await state('?kind=article&page=2', { kind: 'article', page: 2 }, 'articles-page-two');
    await state('?kind=glint', { kind: 'glint' }, 'glints');
    await state('?kind=article&year=2021', { kind: 'article', year: '2021' }, 'articles-year');
    await state('?year=2020', { year: '2020' }, 'mixed-year');
    const empty = await state('?year=1999', { year: '1999' }, 'empty-year');
    assert.equal(empty.total, 0);
    assert.equal(empty.totalPages, 0, 'A genuine empty result has no phantom first page of items.');
    for (const [query, options, stage] of [
      ['?kind=unknown&year=20&page=-1&tracking=discard', {}, 'invalid'],
      ['?page=9007199254740992', {}, 'unsafe-page'],
      ['?page=999999', { page: 999999 }, 'clamped-page'],
      ['?kind=article&kind=glint&year=2021&year=2020&page=1&page=2', { kind: 'article', year: '2021' }, 'repeated'],
      ['?page=1e2&year=0000', {}, 'invalid-shape'],
    ]) await state(query, options, stage);

    await qa.sql("UPDATE content_articles SET status = 'published' WHERE id = " + newRow.id + ';');
    published.push(newRow);
    await state('', {}, 'published');
    await qa.sql("UPDATE content_articles SET status = 'archived' WHERE id = " + newRow.id + ';');
    published = published.filter((row) => row.id !== newRow.id);
    await state('', {}, 'withdrawn');

    // SQLite accepts this JSON array but the repository rejects its tag type.
    // Keep the same running Worker: failures must not turn into cached empties.
    await qa.sql("UPDATE content_articles SET tags_json = '[7]' WHERE id = " + rows[0].id + ';');
    const failure = await get('/api/archive');
    qa.save('failure-api.json', failure.body);
    assert.ok(failure.status >= 500, 'Repository failure must not masquerade as an empty archive.');
    noStore(failure, 'Failed /api/archive');
    const failedPage = await get('/archive');
    qa.save('failure-archive.html', failedPage.body);
    assert.equal(failedPage.status, 503, 'An initial archive read failure returns retriable HTTP 503.');
    noStore(failedPage, 'Failed /archive');
    const failedHtml = withoutScripts(failedPage.body);
    assert.ok([...failedHtml.matchAll(/<[^>]+>/g)].some((match) => hasClass(attributes(match[0]), 'archive-error')), 'Readers receive a warm archive-specific error state.');
    assert.ok(!schemaObjects(failedPage.body).some((node) => typeIs(node, 'CollectionPage')), 'Failure must not publish an archive CollectionPage or its fabricated empty ItemList.');
    assert.equal(tags(failedHtml, 'a').filter((tag) => hasClass(tag, 'timeline__item')).length, 0);
    assert.doesNotMatch(failedPage.body, /invalid tags_json|D1_ERROR|SELECT id, slug/);
    assertPrivateAbsent(failedPage.body);
    await qa.sql("UPDATE content_articles SET tags_json = '[]' WHERE id = " + rows[0].id + ';');
    await state('', {}, 'repaired');
    return 'Local archive Worker+D1 checks passed: bounded pagination and complete deterministic order, native kind/year/page links, query normalization and clamping, current-page SSR/ItemList/global positions, canonical and robots, no-store metadata-only responses, hidden rows, live publish/withdrawal, and failure/repair on one Worker; ' + requests + ' HTTP contracts.';
  });
  console.log(summary);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
