import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toSlug } from '../src/utils/slug.ts';
import { parseArticleRevisions, reconcileArticleRevisionDate } from '../src/utils/article-revisions.ts';
import { parseArticleDraft } from '../src/utils/article-publication.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDirectory = path.join(root, 'content', 'articles');
const outputArgument = process.argv[2];
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const fail = (fileName, message) => {
  throw new Error('[content] ' + fileName + ': ' + message);
};

const validDate = (value) => {
  if (!datePattern.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const hashId = (value) => {
  let hash = 2166136261;
  for (const character of value) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2_000_000_000 + 1;
};

const parseTags = (value) => value
  .replace(/^\[|\]$/g, '')
  .split(',')
  .map((tag) => tag.trim().replace(/^["']|["']$/g, ''))
  .filter(Boolean);

const parseArticle = async (fileName) => {
  const raw = (await readFile(path.join(contentDirectory, fileName), 'utf8')).replace(/\r\n/g, '\n');
  const frontmatter = raw.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!frontmatter) fail(fileName, 'frontmatter 格式无效');

  const metadata = {};
  for (const line of frontmatter[1].split('\n')) {
    const match = line.match(/^(\w[\w-]*):\s*(.*)$/);
    if (match) metadata[match[1]] = match[2].trim().replace(/^["']|["']$/g, '');
  }

  const title = metadata.title || '';
  const date = metadata.date || '';
  const draft = parseArticleDraft(metadata.draft, fileName);
  const revisions = metadata.revisions ? parseArticleRevisions(metadata.revisions, fileName) : [];
  const updatedAt = revisions.length
    ? reconcileArticleRevisionDate({
      publishedAt: date,
      updatedAt: metadata.updatedAt,
      revisions,
      label: fileName,
    })
    : metadata.updatedAt || date;
  if (revisions.length && revisions[0].date < date) {
    fail(fileName, '最新修订日期不能早于发布日期');
  }

  const slug = toSlug(metadata.slug || fileName.replace(/\.md$/i, ''), 'article');
  const markdown = raw.slice(frontmatter[0].length).trim();
  if (!title) fail(fileName, 'frontmatter 缺少 title');
  if (!validDate(date)) fail(fileName, 'date 必须是有效的 YYYY-MM-DD');
  if (!validDate(updatedAt) || updatedAt < date) fail(fileName, 'updatedAt 必须不早于 date');
  if (metadata.slug && metadata.slug !== slug) fail(fileName, 'slug 必须是规范形式：' + slug);

  return {
    id: metadata.id ? Number(metadata.id) : undefined,
    slug,
    title,
    markdown,
    cover: metadata.cover || '',
    createdAt: date,
    updatedAt,
    category: metadata.category || '随笔',
    tags: parseTags(metadata.tags || ''),
    summary: metadata.summary || metadata.description || '',
    revisions,
    status: draft ? 'draft' : 'published',
  };
};

const quote = (value) => "'" + String(value).replace(/'/g, "''") + "'";

const files = (await readdir(contentDirectory))
  .filter((fileName) => fileName.toLowerCase().endsWith('.md'))
  .sort();
if (!files.length) throw new Error('[content] content/articles/ does not contain Markdown files');

const articles = await Promise.all(files.map(parseArticle));
const usedSlugs = new Set();
const usedIds = new Set();
for (const article of articles) {
  if (usedSlugs.has(article.slug)) throw new Error('[content] duplicate slug: ' + article.slug);
  usedSlugs.add(article.slug);
  if (article.id !== undefined && (!Number.isSafeInteger(article.id) || article.id <= 0 || article.id > 2_000_000_000)) {
    throw new Error('[content] article "' + article.slug + '" has an invalid id');
  }
  if (article.id !== undefined) {
    if (usedIds.has(article.id)) throw new Error('[content] duplicate id: ' + article.id);
    usedIds.add(article.id);
  }
}
for (const article of articles) {
  if (article.id !== undefined) continue;
  article.id = hashId(article.slug);
  while (usedIds.has(article.id)) article.id = article.id >= 2_000_000_000 ? 1 : article.id + 1;
  usedIds.add(article.id);
}

const statements = articles.map((article) => {
  const values = [
    String(article.id), quote(article.slug), quote(article.title), quote(article.markdown),
    quote(article.cover), quote(article.createdAt), quote(article.updatedAt), quote(article.category),
    quote(JSON.stringify(article.tags)), quote(article.summary), quote(JSON.stringify(article.revisions)), quote(article.status),
  ];
  return [
    'INSERT INTO content_articles (id, slug, title, markdown, cover_url, created_at, updated_at, category, tags_json, summary, revisions_json, status)',
    'VALUES (' + values.join(', ') + ')',
    'ON CONFLICT(slug) DO UPDATE SET',
    '  title = excluded.title, markdown = excluded.markdown, cover_url = excluded.cover_url,',
    '  created_at = excluded.created_at, updated_at = excluded.updated_at, category = excluded.category,',
    '  tags_json = excluded.tags_json, summary = excluded.summary,',
    '  revisions_json = excluded.revisions_json, status = excluded.status;',
  ].join('\n');
});
const sql = '-- Generated from content/articles/*.md. Review before applying to production.\n'
  + statements.join('\n\n') + '\n';

if (outputArgument) {
  const outputPath = path.resolve(process.cwd(), outputArgument);
  await writeFile(outputPath, sql, 'utf8');
  process.stdout.write('Exported ' + articles.length + ' articles to ' + outputPath + '\n');
} else {
  process.stdout.write(sql);
}
