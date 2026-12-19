import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Check the HTML that a crawler actually receives from a default Nuxt build.
 *
 * Runtime/SWR detail routes are intentionally not required here: when a D1
 * content source is enabled they are rendered by the Pages Worker at request
 * time. The routes below are the stable public shell that the default build
 * promises to prerender.
 */
const root = process.cwd();
const dir = path.resolve(process.env.SEO_DIR || path.join(root, 'dist'));
const d1Mode = process.env.NUXT_CONTENT_SOURCE === 'd1';
const runtimeCollections = new Set(['/', '/about', '/archive', '/categories', '/explore', '/now', '/tags']);
const runtimeRoutes = d1Mode ? runtimeCollections : new Set(['/archive', '/explore']);
const routes = [
  '/',
  '/about',
  '/archive',
  '/categories',
  '/community-guidelines',
  '/colophon',
  '/desk',
  '/explore',
  '/friend',
  '/glints',
  '/message',
  '/now',
  '/subscribe',
  '/tags',
].filter((route) => !runtimeRoutes.has(route));

const fileForRoute = (route) => route === '/'
  ? path.join(dir, 'index.html')
  : path.join(dir, route.slice(1), 'index.html');

const stripHtml = (value) => value
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&(?:amp|lt|gt|quot|#39);/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const first = (html, pattern) => html.match(pattern)?.[1]?.trim() || '';
const tags = (html, name) => [...html.matchAll(new RegExp('<' + name + '\\b[^>]*>', 'gi'))].map((match) => match[0]);
const attribute = (tag, name) => {
  const match = tag.match(/\b([a-z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)
    ?.map((value) => value.match(/^\s*([a-z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/i))
    .find((value) => value?.[1]?.toLowerCase() === name.toLowerCase());
  return (match?.[2] ?? match?.[3] ?? '').trim();
};
const errors = [];
const seenTitles = new Map();

// Query-addressable archives and explore atlases always reach the Worker, including builds
// backed by Markdown. Other collections are runtime-only when D1 is enabled.
// Require static files to be absent rather than merely skipping their checks.
{
  for (const route of runtimeRoutes) {
    const candidates = route === '/' ? [fileForRoute(route)] : [fileForRoute(route), path.join(dir, route.slice(1) + '.html')];
    for (const file of candidates) {
      try {
        await fs.access(file);
        errors.push(route + ': runtime route must not have static HTML at ' + path.relative(root, file));
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
  }
}

for (const route of routes) {
  const file = fileForRoute(route);
  let html;
  try {
    html = await fs.readFile(file, 'utf8');
  } catch {
    errors.push(route + ': missing ' + path.relative(root, file));
    continue;
  }

  const title = first(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
  const description = tags(html, 'meta')
    .filter((tag) => attribute(tag, 'name').toLowerCase() === 'description')
    .map((tag) => attribute(tag, 'content'))[0] || '';
  const canonical = tags(html, 'link')
    .filter((tag) => attribute(tag, 'rel').toLowerCase() === 'canonical')
    .map((tag) => attribute(tag, 'href'))[0] || '';
  const h1Count = (html.match(/<h1\b/gi) || []).length;
  const text = stripHtml(html);

  if (!title || title.length < 4) errors.push(route + ': missing a useful <title>');
  else if (seenTitles.has(title)) errors.push(route + ': title duplicates ' + seenTitles.get(title));
  else seenTitles.set(title, route);
  if (!description || description.length < 24) errors.push(route + ': missing a useful meta description');
  if (route !== '/desk' && (!canonical || !/^https:\/\/[^\s/]+/i.test(canonical))) errors.push(route + ': canonical must be an absolute HTTPS URL');
  if (h1Count !== 1) errors.push(route + ': expected exactly one visible <h1>, found ' + h1Count);
  if (text.length < 180) errors.push(route + ': rendered text is too short (' + text.length + ' characters)');
  if (/enable javascript|javascript is required|loading\.{0,3}$/i.test(text)) errors.push(route + ': looks like a client-only shell');
}

if (errors.length) {
  console.error('Rendered route validation failed:');
  for (const error of errors) console.error('- ' + error);
  process.exitCode = 1;
} else {
  console.log('Rendered public routes look crawlable (' + (d1Mode ? routes.length - runtimeCollections.size : routes.length - 2) + ' static HTML pages plus runtime collections were checked' + (d1Mode ? '; 7 D1 collection routes verified runtime-only' : '; archive and explore verified runtime-only') + ').');
}
