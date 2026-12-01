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

  if (errors.length) {
    console.error('Pages Worker crawler smoke test failed:');
    for (const error of errors) console.error('- ' + error);
    process.exitCode = 1;
  } else {
    console.log('Pages Worker returned crawlable, server-rendered HTML for ' + checked.length + ' sitemap routes.');
    console.log('robots.txt, private-page exclusions, article and taxonomy JSON-LD, server-rendered search, and article collection/detail contracts also passed.');
  }
} catch (error) {
  console.error('Could not reach Pages Worker at ' + base.origin + ': ' + (error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
}
