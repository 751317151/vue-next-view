/**
 * Smoke-test crawler-facing responses from a running Pages Worker.
 * Raw fetches do not execute client JavaScript, so the checks cover the HTML
 * that search and answer engines receive on their first request.
 *
 * Usage: PAGES_URL=http://127.0.0.1:8789 npm run smoke:worker
 */
const base = new URL(process.env.PAGES_URL || 'http://127.0.0.1:8789');
const errors = [];

const request = async (pathname) => {
  const url = new URL(pathname, base);
  const response = await fetch(url, {
    headers: { 'user-agent': 'BlackStar-Crawler-Smoke/1.0' },
    redirect: 'follow',
    signal: AbortSignal.timeout(60_000),
  });
  return { response, text: await response.text(), url };
};

const decodeXml = (value) => value
  .replace(/&amp;/g, '&')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'");
const stripHtml = (value) => value
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&(?:amp|lt|gt|quot|#39);/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();
const tags = (html, name) => [...html.matchAll(new RegExp('<' + name + '\\b[^>]*>', 'gi'))].map((match) => match[0]);
const attributes = (tag) => Object.fromEntries(
  [...tag.matchAll(/([:\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
    .map((match) => [match[1].toLowerCase(), (match[2] ?? match[3] ?? '').trim()]),
);
const jsonLdNodes = (html) => {
  const nodes = [];
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (attributes('<script ' + match[1] + '>').type !== 'application/ld+json') continue;
    try {
      const parsed = JSON.parse(match[2]);
      if (Array.isArray(parsed)) nodes.push(...parsed);
      else if (Array.isArray(parsed['@graph'])) nodes.push(...parsed['@graph']);
      else nodes.push(parsed);
    } catch {
      errors.push('invalid JSON-LD script in HTML response');
    }
  }
  return nodes;
};
const hasType = (node, type) => node?.['@type'] === type
  || (Array.isArray(node?.['@type']) && node['@type'].includes(type));
const metaContent = (html, name) => tags(html, 'meta')
  .map(attributes)
  .find((attrs) => attrs.name?.toLowerCase() === name.toLowerCase())?.content || '';
const hasNoindex = (html) => /\bnoindex\b/i.test(metaContent(html, 'robots'));
const robotsGroups = (text) => {
  const groups = [];
  let current = null;
  for (const rawLine of text.split('\n')) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const match = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!match) continue;
    const field = match[1].toLowerCase();
    const value = match[2].trim();
    if (field === 'user-agent') {
      if (!current || current.rules.length) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if (field === 'allow' || field === 'disallow') {
      if (!current) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.rules.push({ type: field, path: value });
    }
  }
  return groups;
};
const rulesForBot = (groups, bot) => {
  const named = groups.filter((group) => group.agents.includes(bot.toLowerCase()));
  if (named.length) return named.flatMap((group) => group.rules);
  return groups.filter((group) => group.agents.includes('*')).flatMap((group) => group.rules);
};
const blocksPath = (rules, pathname) => {
  let decision = false;
  let bestLength = -1;
  for (const rule of rules) {
    if (!rule.path || !pathname.startsWith(rule.path)) continue;
    if (rule.path.length > bestLength) {
      bestLength = rule.path.length;
      decision = rule.type === 'disallow';
    }
  }
  return decision;
};

// Keep the collection boundary small even as the published body of work grows.
// A whitelist catches future accidental spreads of repository/detail records.
const articleCollectionFields = [
  'id', 'slug', 'articleTitle', 'articleCover', 'createTime', 'updateTime',
  'category', 'tags', 'summary', 'excerpt', 'wordCount', 'readingMinutes',
];
const articleBodyFields = ['articleContent', 'content', 'contentHtml', 'recommendations', 'neighbours', 'revisions'];
const requestJson = async (pathname) => {
  try {
    const result = await request(pathname);
    if (!result.response.ok) {
      errors.push(pathname + ': returned HTTP ' + result.response.status);
      return undefined;
    }
    if (!result.response.headers.get('content-type')?.includes('application/json')) {
      errors.push(pathname + ': response is not JSON');
      return undefined;
    }
    try {
      return JSON.parse(result.text);
    } catch {
      errors.push(pathname + ': response contains invalid JSON');
      return undefined;
    }
  } catch (error) {
    errors.push(pathname + ': ' + (error instanceof Error ? error.message : String(error)));
    return undefined;
  }
};
const checkSubscriptionDownload = async (origin) => {
  const { response, text } = await request('/rss.opml');
  const fail = (message) => errors.push('/rss.opml: ' + message);
  if (!response.ok) fail('returned HTTP ' + response.status);
  if (response.headers.get('content-type') !== 'text/x-opml; charset=utf-8') fail('missing OPML UTF-8 content type');
  if (!response.headers.get('content-disposition')?.includes("filename*=UTF-8''" + encodeURIComponent('生活倒影.opml'))) fail('missing UTF-8 attachment filename');
  if (response.headers.get('x-content-type-options') !== 'nosniff') fail('missing nosniff');
  if (response.headers.get('x-robots-tag') !== 'noindex') fail('missing noindex');
  if (!/\bmax-age=300\b/.test(response.headers.get('cache-control') || '')) fail('missing bounded public cache');
  if (!/<opml version="2\.0">/.test(text) || !/<head>\s*<title>[^<]+<\/title>\s*<\/head>/.test(text)) fail('missing OPML 2.0 title');
  const outlines = tags(text, 'outline').map(attributes);
  if (outlines.length !== 1) fail('expected exactly one public feed');
  const feed = outlines[0];
  if (!feed?.text || feed.type !== 'rss' || decodeXml(feed.xmlurl || '') !== new URL('/rss.xml', origin).href
    || decodeXml(feed.htmlurl || '') !== new URL('/', origin).href) fail('outline does not match canonical RSS identity');
};
const checkArticleCollection = async () => {
  const articles = await requestJson('/api/articles');
  if (!Array.isArray(articles)) {
    if (articles !== undefined) errors.push('/api/articles: expected an array of article summaries');
    return;
  }
  const slugs = new Set();
  for (const [index, article] of articles.entries()) {
    const label = '/api/articles[' + index + ']';
    if (!article || typeof article !== 'object' || Array.isArray(article)) {
      errors.push(label + ': expected an article summary object');
      continue;
    }
    for (const field of articleBodyFields) {
      if (Object.hasOwn(article, field)) errors.push(label + ': collection leaks detail field ' + field);
    }
    for (const field of Object.keys(article)) {
      if (!articleCollectionFields.includes(field) && !articleBodyFields.includes(field)) {
        errors.push(label + ': unexpected collection field ' + field);
      }
    }
    if (!Number.isSafeInteger(article.id) || article.id <= 0) errors.push(label + ': expected a positive integer id');
    for (const field of ['slug', 'articleTitle', 'createTime', 'updateTime']) {
      if (typeof article[field] !== 'string' || !article[field].trim()) errors.push(label + ': missing ' + field);
    }
    if (typeof article.articleCover !== 'string') errors.push(label + ': articleCover must be a string');
    if (article.category !== undefined && typeof article.category !== 'string') errors.push(label + ': category must be a string');
    if (article.tags !== undefined && (!Array.isArray(article.tags) || article.tags.some((tag) => typeof tag !== 'string'))) {
      errors.push(label + ': tags must be an array of strings');
    }
    if (typeof article.summary !== 'string' || article.summary.length > 121) {
      errors.push(label + ': summary must be a string bounded to 121 characters');
    }
    if (typeof article.excerpt !== 'string' || !article.excerpt.trim() || article.excerpt.length > 181) {
      errors.push(label + ': excerpt must be nonempty and bounded to 181 characters');
    }
    if (!Number.isSafeInteger(article.wordCount) || article.wordCount < 0) errors.push(label + ': invalid wordCount');
    if (!Number.isSafeInteger(article.readingMinutes) || article.readingMinutes < 1
      || article.readingMinutes !== Math.max(1, Math.round(article.wordCount / 400))) {
      errors.push(label + ': readingMinutes does not match the published reading estimate');
    }
    if (typeof article.slug === 'string') {
      if (slugs.has(article.slug)) errors.push(label + ': duplicate article slug');
      slugs.add(article.slug);
    }
  }

  const sample = articles.find((article) => article && typeof article.slug === 'string' && article.slug.trim());
  // A freshly published site may have no articles yet; the empty collection is valid.
  if (!sample) return;
  const pathname = '/api/articles/' + encodeURIComponent(sample.slug);
  const detail = await requestJson(pathname);
  if (!detail || typeof detail !== 'object' || Array.isArray(detail)) {
    if (detail !== undefined) errors.push(pathname + ': expected a complete article object');
    return;
  }
  if (typeof detail.articleContent !== 'string') {
    errors.push(pathname + ': complete detail response lost articleContent');
    return;
  }
  const expectedWords = detail.articleContent.replace(/\s+/g, '').length;
  if (sample.wordCount !== expectedWords) errors.push(pathname + ': collection wordCount differs from complete article body');
  if (sample.readingMinutes !== Math.max(1, Math.round(expectedWords / 400))) {
    errors.push(pathname + ': collection readingMinutes differs from complete article body');
  }
  for (const field of ['id', 'slug', 'articleTitle', 'articleCover', 'createTime', 'updateTime', 'category', 'tags']) {
    if (JSON.stringify(sample[field]) !== JSON.stringify(detail[field])) {
      errors.push(pathname + ': collection ' + field + ' differs from complete article detail');
    }
  }
};

const checkArchive = async (publicOrigin) => {
  const checked = new Set();
  const check = async (query = '', expectedKind = 'all', expectedYear = '') => {
    const label = '/archive' + query;
    const result = await request('/api/archive' + query);
    if (!result.response.ok) {
      errors.push('/api/archive' + query + ': returned HTTP ' + result.response.status);
      return;
    }
    if (!/\bno-store\b/i.test(result.response.headers.get('cache-control') || '')) errors.push('/api/archive' + query + ': must be no-store');
    const archive = JSON.parse(result.text);
    if (!archive || typeof archive !== 'object' || !Array.isArray(archive.items)
      || !Array.isArray(archive.years) || !archive.options || !archive.counts) {
      errors.push('/api/archive' + query + ': expected a public paginated archive');
      return;
    }
    if (archive.pageSize !== 18 || archive.items.length > 18) errors.push(label + ': archive page must be bounded to 18 entries');
    if (!Number.isSafeInteger(archive.total) || archive.total < 0
      || archive.totalPages !== Math.ceil(archive.total / 18)
      || !Number.isSafeInteger(archive.page) || archive.page < 1 || archive.page > (archive.totalPages || 1)
      || archive.options.page !== archive.page) errors.push(label + ': invalid effective pagination');
    if (archive.options.kind !== expectedKind || archive.options.year !== expectedYear) errors.push(label + ': query options were not normalized consistently');
    if (archive.counts.all !== archive.counts.article + archive.counts.glint
      || archive.total !== archive.counts[expectedKind]) errors.push(label + ': kind counts do not match the selected year');
    const fields = ['category', 'date', 'emoji', 'id', 'key', 'kind', 'minutes', 'path', 'slug', 'summary', 'title'];
    const keys = new Set();
    for (const [index, item] of archive.items.entries()) {
      const itemLabel = label + ': entry ' + index;
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        errors.push(itemLabel + ' is not an archive summary');
        continue;
      }
      if (JSON.stringify(Object.keys(item).sort()) !== JSON.stringify(fields)) errors.push(itemLabel + ' leaks or omits archive fields');
      if (!['article', 'glint'].includes(item.kind) || (expectedKind !== 'all' && item.kind !== expectedKind)) errors.push(itemLabel + ' has an incorrect kind');
      if (!Number.isSafeInteger(item.id) || item.id <= 0) errors.push(itemLabel + ' needs a positive id');
      for (const field of ['slug', 'title', 'date']) if (typeof item[field] !== 'string' || !item[field]) errors.push(itemLabel + ' is missing ' + field);
      if (typeof item.summary !== 'string' || [...item.summary].length > 160) errors.push(itemLabel + ' needs a bounded plain-text summary');
      if (item.path !== (item.kind === 'article' ? '/article/' : '/glints/') + encodeURIComponent(item.slug)) errors.push(itemLabel + ' has a noncanonical detail path');
      if (item.key !== item.kind + ':' + item.slug || keys.has(item.key)) errors.push(itemLabel + ' has an invalid or repeated key');
      if (expectedYear && !item.date?.startsWith(expectedYear + '-')) errors.push(itemLabel + ' ignores the selected year');
      keys.add(item.key);
    }
    const response = await request(label);
    if (!response.response.ok) errors.push(label + ': returned HTTP ' + response.response.status);
    if (!/\bno-store\b/i.test(response.response.headers.get('cache-control') || '')) errors.push(label + ': must be no-store');
    const canonicalQuery = new URLSearchParams();
    if (archive.options.kind !== 'all') canonicalQuery.set('kind', archive.options.kind);
    if (archive.options.year) canonicalQuery.set('year', archive.options.year);
    if (archive.page > 1) canonicalQuery.set('page', String(archive.page));
    const canonical = publicOrigin + '/archive' + (canonicalQuery.size ? '?' + canonicalQuery : '');
    const actualCanonical = tags(response.text, 'link').map(attributes).find((tag) => tag.rel === 'canonical')?.href;
    if (decodeXml(actualCanonical || '') !== canonical) errors.push(label + ': canonical does not use effective archive options');
    if (expectedKind !== 'all' || expectedYear) {
      const robots = metaContent(response.text, 'robots');
      if (!/\bnoindex\b/i.test(robots) || !/\bfollow\b/i.test(robots)) errors.push(label + ': filtered archive must be noindex, follow');
    }
    const links = tags(response.text, 'a').map(attributes).filter((tag) => (tag.class || '').split(/\s+/).includes('timeline__item'));
    if (JSON.stringify(links.map((tag) => decodeXml(tag.href || ''))) !== JSON.stringify(archive.items.map((item) => item.path))) errors.push(label + ': SSR links do not match the current API page');
    const collection = jsonLdNodes(response.text).find((node) => hasType(node, 'CollectionPage'));
    const list = collection?.mainEntity;
    if (!hasType(list, 'ItemList') || list.numberOfItems !== archive.items.length || !Array.isArray(list.itemListElement)) {
      errors.push(label + ': missing truthful current-page ItemList');
    } else {
      const actual = list.itemListElement.map((item) => ({ name: item.name, url: item.url, position: item.position }));
      const expected = archive.items.map((item, index) => ({ name: item.title, url: publicOrigin + item.path, position: (archive.page - 1) * 18 + index + 1 }));
      if (JSON.stringify(actual) !== JSON.stringify(expected)) errors.push(label + ': ItemList entries or global positions do not match its page');
    }
    checked.add(label);
    return archive;
  };
  try {
    const first = await check();
    await check('?kind=article', 'article');
    await check('?kind=glint', 'glint');
    await check('?kind=all&year=invalid&page=0&tracking=discard');
    if (first?.totalPages > 1) await check('?page=2');
    if (first?.years[0]?.year) await check('?year=' + first.years[0].year, 'all', first.years[0].year);
  } catch (error) {
    errors.push('archive crawler contract: ' + (error instanceof Error ? error.message : String(error)));
  }
  return checked.size;
};

const checkExplore = async (publicOrigin) => {
  const checked = new Set();
  const articles = await requestJson('/api/articles');
  if (!Array.isArray(articles)) {
    if (articles !== undefined) errors.push('explore: expected the public article collection');
    return checked.size;
  }
  const published = new Map(articles.filter((item) => item && typeof item.slug === 'string').map((item) => [item.slug, item]));
  const moods = ['all', 'quiet', 'curious', 'brave'];
  const location = ({ mood = 'all', category = '', year = '', page = 1 } = {}) => {
    const query = new URLSearchParams();
    if (mood !== 'all') query.set('mood', mood);
    if (category) query.set('category', category);
    if (year) query.set('year', year);
    if (page > 1) query.set('page', String(page));
    return '/explore' + (query.size ? '?' + query : '');
  };
  const normalizedUrl = (value) => {
    const url = new URL(decodeXml(value || ''), publicOrigin);
    return url.origin + url.pathname + (url.searchParams.size ? '?' + url.searchParams : '');
  };
  const itemContract = (item, label) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) { errors.push(label + ': expected article metadata'); return; }
    for (const key of Object.keys(item)) if (!articleCollectionFields.includes(key)) errors.push(label + ': unexpected or detail field ' + key);
    if (!Number.isSafeInteger(item.id) || item.id <= 0 || typeof item.slug !== 'string' || !item.slug) errors.push(label + ': missing permanent article identity');
    for (const key of ['articleTitle', 'createTime', 'updateTime']) if (typeof item[key] !== 'string' || !item[key]) errors.push(label + ': missing ' + key);
    const source = published.get(item.slug);
    if (!source) errors.push(label + ': article is missing from the public collection');
    for (const [key, limit] of [['summary', 121], ['excerpt', 181]]) {
      if (typeof item[key] !== 'string' || item[key].length > limit || (key === 'excerpt' && !item[key].trim())) errors.push(label + ': invalid bounded plain-text ' + key);
      // Inline code can contain literal <h1> text. Compare the shared public
      // projection instead of mistaking angle brackets in JSON for HTML.
      const expected = typeof source?.[key] === 'string' ? source[key].replace(/[\uD800-\uDBFF](?=…?$)/u, '') : undefined;
      if (source && item[key] !== expected) errors.push(label + ': ' + key + ' differs from the public article collection');
    }
    if (!Number.isSafeInteger(item.wordCount) || item.wordCount < 0 || item.readingMinutes !== Math.max(1, Math.round(item.wordCount / 400))) errors.push(label + ': invalid reading estimate');
  };
  const check = async (query = '', expectedOptions = {}, expectedStar = '') => {
    const label = '/explore' + query;
    const api = await request('/api/explore' + query);
    if (!api.response.ok) { errors.push('/api/explore' + query + ': returned HTTP ' + api.response.status); return; }
    if (!/\bno-store\b/i.test(api.response.headers.get('cache-control') || '')) errors.push('/api/explore' + query + ': must be no-store');
    const atlas = JSON.parse(api.text);
    if (!atlas || !Array.isArray(atlas.items) || !atlas.options || !atlas.facets
      || !Array.isArray(atlas.facets.moods) || !Array.isArray(atlas.facets.categories) || !Array.isArray(atlas.facets.years)) {
      errors.push(label + ': missing paginated public atlas contract'); return;
    }
    const expected = { mood: 'all', category: '', year: '', ...expectedOptions };
    for (const key of ['mood', 'category', 'year']) if (atlas.options[key] !== expected[key]) errors.push(label + ': incorrectly normalized ' + key);
    if (atlas.pageSize !== 12 || atlas.items.length > 12 || !Number.isSafeInteger(atlas.total) || atlas.total < 0
      || !Number.isSafeInteger(atlas.totalAll) || atlas.totalAll < atlas.total || atlas.totalPages !== Math.ceil(atlas.total / 12)
      || !Number.isSafeInteger(atlas.page) || atlas.page < 1 || atlas.page > (atlas.totalPages || 1)
      || atlas.options.page !== atlas.page) errors.push(label + ': invalid effective bounded pagination');
    if (atlas.selectedStar !== expectedStar) errors.push(label + ': selected coordinate was not resolved inside its filter');
    if (JSON.stringify(atlas.facets.moods.map((facet) => facet.mood)) !== JSON.stringify(moods)) errors.push(label + ': expected all four mood facets');
    for (const facet of Object.values(atlas.facets).flat()) if (!Number.isSafeInteger(facet.count) || facet.count < 0) errors.push(label + ': invalid facet count');
    if (atlas.facets.moods.find((facet) => facet.mood === atlas.options.mood)?.count !== atlas.total) errors.push(label + ': selected mood count differs from the intersection');
    const slugs = new Set();
    for (const [index, item] of atlas.items.entries()) {
      itemContract(item, label + ': article ' + index);
      if (slugs.has(item.slug)) errors.push(label + ': repeated article');
      slugs.add(item.slug);
      if (expected.category && (item.category || '随笔') !== expected.category) errors.push(label + ': item ignores its category');
      if (expected.year && !item.createTime?.startsWith(expected.year + '-')) errors.push(label + ': item ignores its year');
    }
    if (expectedStar && !slugs.has(expectedStar)) errors.push(label + ': selected star does not belong to its resolved page');
    const result = await request(label);
    if (!result.response.ok) errors.push(label + ': returned HTTP ' + result.response.status);
    if (!/\bno-store\b/i.test(result.response.headers.get('cache-control') || '')) errors.push(label + ': must be no-store');
    const canonical = publicOrigin + location(atlas.options);
    const headCanonical = tags(result.text, 'link').map(attributes).find((tag) => tag.rel === 'canonical')?.href;
    if (!headCanonical || normalizedUrl(headCanonical) !== normalizedUrl(canonical)) errors.push(label + ': canonical must use effective options without star');
    const ogUrl = tags(result.text, 'meta').map(attributes).find((tag) => tag.property === 'og:url')?.content;
    if (!ogUrl || normalizedUrl(ogUrl) !== normalizedUrl(canonical)) errors.push(label + ': og:url differs from canonical');
    const robots = metaContent(result.text, 'robots');
    if (atlas.options.mood !== 'all' || atlas.options.category || atlas.options.year) {
      if (!/\bnoindex\b/i.test(robots) || !/\bfollow\b/i.test(robots)) errors.push(label + ': filtered atlas must be noindex, follow');
    } else if (/\bnoindex\b/i.test(robots)) errors.push(label + ': unfiltered pagination must remain indexable');
    const links = tags(result.text, 'a').map(attributes);
    const articleLinks = links.filter((tag) => (tag.class || '').split(/\s+/).includes('explore__result'));
    if (JSON.stringify(articleLinks.map((tag) => decodeXml(tag.href || ''))) !== JSON.stringify(atlas.items.map((item) => '/article/' + encodeURIComponent(item.slug)))) errors.push(label + ': SSR links differ from the current API page');
    const nativeLinks = new Set(links.filter((tag) => tag.href && new URL(decodeXml(tag.href), publicOrigin).pathname === '/explore').map((tag) => normalizedUrl(tag.href)));
    for (const { mood } of atlas.facets.moods) if (!nativeLinks.has(normalizedUrl(location({ ...atlas.options, mood, page: 1 })))) errors.push(label + ': missing native mood facet');
    for (const { name: category } of atlas.facets.categories) if (!nativeLinks.has(normalizedUrl(location({ ...atlas.options, category, page: 1 })))) errors.push(label + ': missing native category facet');
    for (const { year } of atlas.facets.years) if (!nativeLinks.has(normalizedUrl(location({ ...atlas.options, year, page: 1 })))) errors.push(label + ': missing native year facet');
    for (const [rel, page] of [['prev', atlas.page - 1], ['next', atlas.page + 1]]) {
      const link = links.find((tag) => (tag.rel || '').split(/\s+/).includes(rel));
      const available = page > 0 && page <= atlas.totalPages;
      if (available && (!link || normalizedUrl(link.href) !== normalizedUrl(location({ ...atlas.options, page })))) errors.push(label + ': invalid native ' + rel + ' link');
      if (!available && link) errors.push(label + ': must not link beyond the first/last sheet');
    }
    const collection = jsonLdNodes(result.text).find((node) => hasType(node, 'CollectionPage'));
    const list = collection?.mainEntity;
    if (!hasType(list, 'ItemList') || list.numberOfItems !== atlas.items.length || !Array.isArray(list.itemListElement)) errors.push(label + ': missing truthful current-page ItemList');
    else {
      const actual = list.itemListElement.map((item) => ({ name: item.name, url: item.url, position: item.position }));
      const expectedItems = atlas.items.map((item, index) => ({ name: item.articleTitle, url: publicOrigin + '/article/' + encodeURIComponent(item.slug), position: (atlas.page - 1) * 12 + index + 1 }));
      if (JSON.stringify(actual) !== JSON.stringify(expectedItems)) errors.push(label + ': structured data differs from its current page/global positions');
    }
    checked.add(label);
    return atlas;
  };
  try {
    const first = await check();
    for (const mood of ['quiet', 'curious', 'brave']) await check('?mood=' + mood, { mood });
    await check('?mood=unknown&year=20&page=-1&tracking=discard');
    await check('?year=1999', { year: '1999' });
    if (first?.facets.categories[0]?.name) {
      const category = first.facets.categories[0].name;
      await check('?category=' + encodeURIComponent(category), { category });
    }
    if (first?.facets.years[0]?.year) {
      const year = first.facets.years[0].year;
      await check('?year=' + year, { year });
    }
    if (first?.totalPages > 1) {
      const later = await check('?page=2');
      if (later?.items[0]?.slug) await check('?star=' + encodeURIComponent(later.items[0].slug), {}, later.items[0].slug);
    } else if (first?.items[0]?.slug) await check('?star=' + encodeURIComponent(first.items[0].slug), {}, first.items[0].slug);
    for (const [query, expectedTotal] of [['?page=999999', first?.total], ['?year=1999', 0]]) {
      const draw = await request('/api/explore/draw' + query);
      if (!draw.response.ok) { errors.push('/api/explore/draw' + query + ': returned HTTP ' + draw.response.status); continue; }
      if (!/\bno-store\b/i.test(draw.response.headers.get('cache-control') || '')) errors.push('/api/explore/draw' + query + ': must be no-store');
      const result = JSON.parse(draw.text);
      if (result.total !== expectedTotal || result.options?.page !== 1) errors.push('/api/explore/draw' + query + ': must sample the entire filtered pool independently of page');
      if (result.total === 0 && result.item !== null) errors.push('/api/explore/draw' + query + ': empty draw must return null');
      else if (result.total > 0) itemContract(result.item, '/api/explore/draw');
    }
  } catch (error) {
    errors.push('explore crawler contract: ' + (error instanceof Error ? error.message : String(error)));
  }
  return checked.size;
};

try {
  const [robotsResult, sitemapResult] = await Promise.all([request('/robots.txt'), request('/sitemap.xml')]);
  if (!robotsResult.response.ok) errors.push('/robots.txt returned HTTP ' + robotsResult.response.status);
  if (!sitemapResult.response.ok) errors.push('/sitemap.xml returned HTTP ' + sitemapResult.response.status);

  const robots = robotsResult.text;
  const groups = robotsGroups(robots);
  for (const bot of ['OAI-SearchBot', 'GPTBot']) {
    const rules = rulesForBot(groups, bot);
    if (!rules.some((rule) => rule.type === 'allow' && rule.path === '/')) {
      errors.push('robots.txt does not allow ' + bot + ' to crawl /');
    }
    for (const pathname of ['/api/', '/admin/']) {
      if (!blocksPath(rules, pathname)) {
        errors.push('robots.txt does not block ' + bot + ' from ' + pathname);
      }
    }
  }
  if (!/^Disallow:\s*\/api\//im.test(robots)) errors.push('robots.txt does not disallow /api/');

  const locations = [...sitemapResult.text.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)]
    .map((match) => new URL(decodeXml(match[1].trim())));
  if (!locations.length) errors.push('sitemap.xml has no URLs for the configured site origin');
  if (new Set(locations.map((url) => url.origin)).size > 1) errors.push('sitemap.xml mixes multiple site origins');
  if (locations.some((url) => url.pathname === '/desk')) errors.push('private /desk route is present in sitemap.xml');

  const checked = [];
  let cursor = 0;
  const workers = Array.from({ length: Math.min(6, locations.length) }, async () => {
    while (cursor < locations.length) {
      const location = locations[cursor++];
      const route = location.pathname + location.search;
      try {
        const { response, text } = await request(route);
        const title = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() || '';
        const description = metaContent(text, 'description');
        const canonical = tags(text, 'link')
          .map(attributes)
          .find((attrs) => attrs.rel?.toLowerCase() === 'canonical')?.href || '';
        const h1Count = (text.match(/<h1\b/gi) || []).length;
        const visibleText = stripHtml(text);

        if (!response.ok) errors.push(route + ': returned HTTP ' + response.status);
        if (!response.headers.get('content-type')?.includes('text/html')) errors.push(route + ': response is not HTML');
        if (title.length < 4) errors.push(route + ': missing a useful title');
        if (description.length < 24) errors.push(route + ': missing a useful meta description');
        if (canonical !== location.href) errors.push(route + ': canonical does not match sitemap URL (' + (canonical || 'missing') + ')');
        if (h1Count !== 1) errors.push(route + ': expected one H1, found ' + h1Count);
        if (visibleText.length < 180) errors.push(route + ': initial HTML has too little readable content (' + visibleText.length + ' characters)');
        if (route.startsWith('/article/') && !/"@type"\s*:\s*"BlogPosting"/.test(text)) {
          errors.push(route + ': missing BlogPosting JSON-LD');
        }
        if (route.startsWith('/article/')) {
          const social = tags(text, 'meta').map(attributes);
          const ogUrl = social.find((attrs) => attrs.property === 'og:url')?.content;
          const ogImage = decodeXml(social.find((attrs) => attrs.property === 'og:image')?.content || '');
          const twitterImage = decodeXml(social.find((attrs) => attrs.name === 'twitter:image')?.content || '');
          if (ogUrl !== location.href) errors.push(route + ': og:url does not match sitemap URL');
          if (!ogImage || twitterImage !== ogImage) errors.push(route + ': social image identities disagree');
          for (const article of jsonLdNodes(text).filter((node) => hasType(node, 'BlogPosting'))) {
            if (article.mainEntityOfPage?.['@id'] !== location.href) {
              errors.push(route + ': BlogPosting identity does not match sitemap URL');
            }
            if (!Array.isArray(article.image) || article.image[0] !== ogImage) {
              errors.push(route + ': BlogPosting image does not match social image');
            }
            if (!Array.isArray(article.hasPart) || !article.hasPart.length) continue;
            const revisionIds = new Set(tags(text, 'li').map(attributes).map((attrs) => attrs.id));
            if (article.dateModified !== article.hasPart[0].dateModified) {
              errors.push(route + ': latest revision does not match article dateModified');
            }
            for (const revision of article.hasPart) {
              const id = 'revision-' + revision.dateModified;
              const expectedUrl = location.href + '#' + id;
              if (!revisionIds.has(id)) errors.push(route + ': revision is missing its own HTML anchor (' + id + ')');
              if (revision.url !== expectedUrl || revision['@id'] !== expectedUrl) {
                errors.push(route + ': revision identity does not match its HTML permalink (' + id + ')');
              }
            }
          }
        }
        if (route === '/article/nuxt4-seo-checklist') {
          if (!/reading__revisions/.test(text)) errors.push(route + ': missing server-rendered revision history');
          if (!/"hasPart"\s*:/.test(text)) errors.push(route + ': revision history is missing from BlogPosting JSON-LD');
          if (!/id="revision-\d{4}-\d{2}-\d{2}"/.test(text)) errors.push(route + ': missing a stable revision anchor');
        }
        if (route === '/categories' || route === '/tags') {
          const collectionPages = jsonLdNodes(text).filter((node) => hasType(node, 'CollectionPage'));
          if (collectionPages.length !== 1) {
            errors.push(route + ': expected one server-rendered CollectionPage JSON-LD');
          } else {
            const page = collectionPages[0];
            const entity = page.mainEntity;
            const items = entity?.itemListElement;
            if (!hasType(entity, 'ItemList') || !Array.isArray(items)) {
              errors.push(route + ': CollectionPage is missing its ItemList');
            } else {
              if (Number(entity.numberOfItems) !== items.length) {
                errors.push(route + ': ItemList numberOfItems does not match itemListElement');
              }
              const actualPaths = items.map((item) => {
                try {
                  const itemUrl = new URL(item.url);
                  if (itemUrl.origin !== location.origin) errors.push(route + ': ItemList contains an external or mismatched origin');
                  return itemUrl.pathname;
                } catch {
                  errors.push(route + ': ItemList contains an invalid item URL');
                  return '';
                }
              }).sort();
              const expectedPaths = locations
                .filter((location) => location.pathname.startsWith(route + '/'))
                .map((location) => location.pathname)
                .sort();
              if (JSON.stringify(actualPaths) !== JSON.stringify(expectedPaths)) {
                errors.push(route + ': ItemList URLs do not match the taxonomy detail routes in sitemap.xml');
              }
            }
          }
        }
        checked.push(route);
      } catch (error) {
        errors.push(route + ': ' + (error instanceof Error ? error.message : String(error)));
      }
    }
  });
  await Promise.all(workers);

  for (const route of ['/desk', '/search']) {
    const { response, text } = await request(route);
    if (!response.ok) errors.push(route + ': returned HTTP ' + response.status);
    if (!hasNoindex(text)) errors.push(route + ': expected a noindex robots directive');
  }

  const searchQuery = process.env.SMOKE_SEARCH_QUERY || 'Nuxt';
  const search = await request('/search?q=' + encodeURIComponent(searchQuery));
  if (!search.response.ok) errors.push('/search?q=… returned HTTP ' + search.response.status);
  if (!search.text.includes(searchQuery)) errors.push('/search?q=… did not render the query in initial HTML');
  if (!hasNoindex(search.text)) errors.push('/search?q=… should remain noindex');

  await checkArticleCollection();
  await checkSubscriptionDownload(locations[0]?.origin || base.origin);
  const archiveChecks = await checkArchive(locations[0]?.origin || base.origin);
  const exploreChecks = await checkExplore(locations[0]?.origin || base.origin);

  if (errors.length) {
    console.error('Pages Worker crawler smoke test failed:');
    for (const error of errors) console.error('- ' + error);
    process.exitCode = 1;
  } else {
    console.log('Pages Worker returned crawlable, server-rendered HTML for ' + checked.length + ' sitemap routes.');
    console.log('robots.txt, private-page exclusions, article and taxonomy JSON-LD, server-rendered search, article collection/detail contracts, OPML attachment/identity, ' + archiveChecks + ' archive variants, and ' + exploreChecks + ' query-addressable explore variants/full-pool draws also passed.');
  }
} catch (error) {
  console.error('Could not reach Pages Worker at ' + base.origin + ': ' + (error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
}
