/** Verify fresh growth SSR against one running, isolated local Pages+D1 Worker. */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pagesDist, projectRoot, publicOrigin, withLocalPagesCheck } from './lib/local-pages-check.mjs';

assert.equal(process.argv.length, 2, 'This local-only check accepts no URL, database, or command arguments.');
for (const file of [path.join(pagesDist, 'about/index.html'), path.join(pagesDist, 'about.html')]) {
  assert.ok(!existsSync(file), 'A D1 growth check must not serve a prerendered about page. Rebuild with NUXT_CONTENT_SOURCE=d1: ' + file);
}

const token = 'qagrowth' + randomBytes(8).toString('hex');
const first = {
  id: 81001, slug: 'qa-growth-first', title: token + ' first warm story', date: '2020-03-14', category: 'Growth QA',
  markdown: '# A local story\n\nQA_BODY_NEVER_GROWTH ' + 'Warm stories stay readable for people and search engines. '.repeat(45),
};
const second = {
  id: 81002, slug: 'qa-growth-second', title: token + ' newly published story', date: '2021-05-20', category: 'Another QA Room',
  markdown: '# A second local story\n\nQA_BODY_NEVER_GROWTH ' + 'Small creative updates keep this little room growing. '.repeat(18), status: 'draft',
};
const hidden = [
  { id: 81003, slug: 'qa-growth-hidden-draft', title: 'QA_GROWTH_HIDDEN_DRAFT', date: '2022-02-02', markdown: 'Private draft.', status: 'draft' },
  { id: 81004, slug: 'qa-growth-hidden-future', title: 'QA_GROWTH_HIDDEN_FUTURE', date: '2999-01-01', markdown: 'A future publication.' },
];
const quoted = (value) => value == null ? 'NULL' : "'" + String(value).replaceAll("'", "''") + "'";
const inserts = [first, second, ...hidden].map((row) => 'INSERT INTO content_articles (id, slug, title, markdown, created_at, category, tags_json, summary, status) VALUES ('
  + [row.id, row.slug, row.title, row.markdown, row.date, row.category || 'Growth QA', '[]', 'Local runtime publication fixture.', row.status || 'published'].map(quoted).join(',') + ');');
const seed = readFileSync(path.join(projectRoot, 'server/database/content-schema.sql'), 'utf8') + '\n' + inserts.join('\n');
const expectedArticle = (row) => ({ id: row.id, slug: row.slug, articleTitle: row.title, createTime: row.date, category: row.category, wordCount: row.markdown.replace(/\s+/g, '').length });
const decode = (value) => value.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
  .map((match) => [match[1].toLowerCase(), decode(match[2] ?? match[3] ?? '')]));
const tags = (html, name) => [...html.matchAll(new RegExp('<' + name + '\\b[^>]*>', 'gi'))].map((match) => attributes(match[0]));
const hasClass = (attrs, name) => (attrs.class || '').split(/\s+/).includes(name);
const withoutScripts = (html) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
const textContent = (html) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const blocks = (html, name, className) => [...html.matchAll(new RegExp('<' + name + '\\b([^>]*)>([\\s\\S]*?)<\\/' + name + '>', 'gi'))]
  .filter((match) => hasClass(attributes(match[1]), className)).map((match) => match[2]);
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
const noStore = (result, label) => assert.match(result.headers.get('cache-control') || '', /(?:^|,)\s*no-store(?:\s|,|$)/i, label + ' must not cache publication state.');
const assertPrivateAbsent = (body) => assert.doesNotMatch(body, /QA_GROWTH_HIDDEN_DRAFT|QA_GROWTH_HIDDEN_FUTURE|qa-growth-hidden-draft|qa-growth-hidden-future|QA_BODY_NEVER_GROWTH/);

try {
  const summary = await withLocalPagesCheck({ name: 'growth', seed, healthPath: '/api/growth' }, async (qa) => {
    let requests = 0;
    let baselineGlints;
    let previousAboutTime;
    const get = async (pathname) => { requests++; return qa.request(pathname); };
    const growth = async (rows, stage) => {
      const response = await get('/api/growth');
      assert.equal(response.status, 200, stage + ': growth API returns HTTP 200.');
      assert.match(response.headers.get('content-type') || '', /application\/json/);
      noStore(response, '/api/growth');
      qa.save(stage + '-api.json', response.body);
      const snapshot = JSON.parse(response.body);
      assert.deepEqual(Object.keys(snapshot).sort(), ['articles', 'capturedAt', 'glints']);
      assert.equal(new Date(snapshot.capturedAt).toISOString(), snapshot.capturedAt, 'Snapshot has an explicit UTC capture instant.');
      assert.ok(Math.abs(Date.now() - Date.parse(snapshot.capturedAt)) < 60_000, 'Snapshot time comes from this runtime request.');
      assert.deepEqual(snapshot.articles, rows.map(expectedArticle).sort((a, b) => b.createTime.localeCompare(a.createTime) || a.slug.localeCompare(b.slug)), stage + ': only currently published D1 rows appear.');
      assert.ok(Array.isArray(snapshot.glints) && snapshot.glints.length > 0, 'Real bundled glints remain available in D1 article mode.');
      for (const glint of snapshot.glints) {
        assert.deepEqual(Object.keys(glint).sort(), ['date', 'emoji', 'id', 'path', 'slug', 'title']);
        assert.equal(glint.path, '/glints/' + encodeURIComponent(glint.slug));
      }
      if (baselineGlints) assert.deepEqual(snapshot.glints, baselineGlints); else baselineGlints = snapshot.glints;
      assertPrivateAbsent(response.body);
      return snapshot;
    };
    const about = async (snapshot, stage) => {
      const response = await get('/about');
      assert.equal(response.status, 200, stage + ': about SSR returns HTTP 200.');
      assert.match(response.headers.get('content-type') || '', /text\/html/);
      noStore(response, '/about');
      qa.save(stage + '-about.html', response.body);
      const html = withoutScripts(response.body);
      const profile = schemaObjects(response.body).find((value) => typeIs(value, 'ProfilePage'));
      assert.ok(profile && profile.mainEntity?.name, 'Static author identity remains present in ProfilePage.');
      const dataset = profile.subjectOf;
      assert.ok(dataset && typeIs(dataset, 'Dataset'), stage + ': successful snapshots expose a truthful Dataset.');
      const totals = {
        articles: snapshot.articles.length, glints: snapshot.glints.length,
        words: snapshot.articles.reduce((sum, article) => sum + article.wordCount, 0),
        categories: new Set(snapshot.articles.map((article) => article.category).filter(Boolean)).size,
      };
      const figures = blocks(html, 'dl', 'growth__figures');
      assert.equal(figures.length, 1, 'A glint-only timeline still renders its visible figures.');
      const visibleFigures = Object.fromEntries([...figures[0].matchAll(/<dt\b[^>]*>([\s\S]*?)<\/dt>\s*<dd\b[^>]*>([\s\S]*?)<\/dd>/gi)]
        .map((match) => [textContent(match[1]), textContent(match[2])]));
      assert.deepEqual(visibleFigures, { 文章: String(totals.articles), 微光: String(totals.glints), 留下: (totals.words / 1000).toFixed(1) + 'k 字', 小房间: String(totals.categories) }, 'Actual SSR figures match the public snapshot.');
      const badge = blocks(html, 'span', 'about__grown');
      assert.equal(badge.length, 1);
      assert.equal(Number(textContent(badge[0].match(/<b\b[^>]*>([\s\S]*?)<\/b>/i)?.[1] || '')), totals.articles + totals.glints);
      const measured = Object.fromEntries(dataset.variableMeasured.map((item) => {
        assert.ok(typeIs(item, 'PropertyValue'));
        assert.equal(typeof item.value, 'number');
        return [item.name, item.value];
      }));
      assert.deepEqual(measured, { 文章数: totals.articles, 微光数: totals.glints, 正文字数: totals.words }, 'Dataset uses the same actual counts and word total as the UI.');
      assert.equal(new Date(dataset.dateModified).toISOString(), dataset.dateModified);
      assert.ok(Math.abs(Date.now() - Date.parse(dataset.dateModified)) < 60_000);
      assert.ok(tags(html, 'time').some((tag) => tag.datetime === dataset.dateModified), 'A visible time element identifies the same snapshot as Dataset.');
      if (previousAboutTime) assert.ok(Date.parse(dataset.dateModified) > Date.parse(previousAboutTime), 'A later request re-reads the same about URL without cached HTML.');
      previousAboutTime = dataset.dateModified;
      assert.ok(tags(html, 'h2').some((tag) => tag.id === 'growth-title'));
      assert.equal(tags(html, 'link').find((tag) => tag.rel === 'canonical')?.href, publicOrigin + '/about');
      assert.equal(tags(html, 'meta').find((tag) => tag.property === 'og:url')?.content, publicOrigin + '/about');
      const entryLinks = blocks(html, 'ul', 'growth__entries').flatMap((block) => tags(block, 'a').map((tag) => tag.href));
      const expectedLinks = snapshot.articles.map((article) => '/article/' + encodeURIComponent(article.slug)).concat(snapshot.glints.map((glint) => glint.path));
      assert.deepEqual(entryLinks.sort(), expectedLinks.sort(), 'Visible entry links contain every and only public article/glint, with no Markdown article fallback.');
      const visibleText = textContent(html);
      for (const article of snapshot.articles) assert.ok(visibleText.includes(article.articleTitle));
      for (const row of [first, second].filter((row) => !snapshot.articles.some((article) => article.id === row.id))) {
        assert.ok(!visibleText.includes(row.title), 'Withdrawn and unpublished titles do not remain in SSR.');
      }
      assertPrivateAbsent(response.body);
    };
    const state = async (rows, label) => { const snapshot = await growth(rows, label); await about(snapshot, label); return snapshot; };

    // Warm the old article API cache first: growth must bypass it after updates.
    const warm = await get('/api/articles');
    assert.equal(warm.status, 200);
    assert.deepEqual(JSON.parse(warm.body).map((article) => article.slug), [first.slug]);
    await state([first], 'initial');
    await qa.sql("UPDATE content_articles SET status = 'published' WHERE id = " + second.id + ';');
    await state([first, second], 'published');
    await qa.sql("UPDATE content_articles SET status = 'archived' WHERE id IN (" + first.id + ',' + second.id + ');');
    await state([], 'glint-only');

    // A valid JSON array with an invalid tag type passes SQLite constraints but
    // deliberately fails repository validation, proving errors are not empties.
    await qa.sql("UPDATE content_articles SET status = 'published', tags_json = '[7]' WHERE id = " + first.id + ';');
    const failure = await get('/api/growth');
    assert.ok(failure.status >= 500, 'Repository failure must not become HTTP 200 with an empty snapshot.');
    noStore(failure, 'Failed /api/growth');
    const failedPage = await get('/about');
    qa.save('failure-about.html', failedPage.body);
    assert.equal(failedPage.status, 200, 'Author profile remains readable while growth is unavailable.');
    noStore(failedPage, 'Failed growth /about');
    const failedHtml = withoutScripts(failedPage.body);
    const failedSchema = schemaObjects(failedPage.body);
    assert.ok(failedSchema.some((value) => typeIs(value, 'ProfilePage')));
    assert.ok(!failedSchema.some((value) => typeIs(value, 'Dataset')), 'An error must not publish a fabricated Dataset.');
    assert.equal(blocks(failedHtml, 'span', 'about__grown').length, 0);
    assert.equal(blocks(failedHtml, 'dl', 'growth__figures').length, 0);
    assert.ok(!tags(failedHtml, 'section').some((tag) => hasClass(tag, 'growth')), 'An error hides stale or false growth rings.');
    assert.ok(tags(failedHtml, 'div').some((tag) => hasClass(tag, 'about__profile')));
    assert.ok(tags(failedHtml, 'h2').some((tag) => tag.id === 'growth-title'));
    assert.ok(tags(failedHtml, 'form').some((tag) => (tag.method || 'get').toLowerCase() === 'get' && tag.action === '/about#growth-title'), 'Failure retains a native GET retry that works without JavaScript.');
    assert.doesNotMatch(failedPage.body, /invalid tags_json|D1_ERROR|SELECT id, slug/);
    assertPrivateAbsent(failedPage.body);
    await qa.sql("UPDATE content_articles SET tags_json = '[]' WHERE id = " + first.id + ';');
    await state([first], 'repaired');
    console.log(await qa.runNode('validate-public-seo.mjs'));
    return 'Local growth Worker+D1 checks passed: publish, withdrawal, glint-only rings, corrupt-data error and repair on one Worker without rebuilding; visible SSR/Dataset counts and capture times, no-store headers, metadata-only snapshots, excluded draft/future rows, and runtime SEO; ' + requests + ' HTTP contracts.';
  });
  console.log(summary);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
