import { toSlug } from '../../src/utils/slug';
import { getContentDb, type D1Database } from '../utils/d1';
import { renderMarkdown } from '../utils/markdown';
import { normalizeArticleRevisions, reconcileArticleRevisionDate } from '../utils/article-revisions';
import type { PublicArticleRecord } from '../utils/public-articles';

interface StoredArticleRow {
  id: number;
  slug: string;
  title: string;
  markdown: string;
  cover_url: string;
  created_at: string;
  updated_at: string | null;
  category: string;
  tags_json: string;
  summary: string;
  revisions_json?: string | null;
}

const isIsoDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const parseTags = (value: string, slug: string): string[] => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error(`[content] article "${slug}" has invalid tags_json`);
  }
  if (!Array.isArray(parsed) || !parsed.every((tag) => typeof tag === 'string' && tag.trim())) {
    throw new Error(`[content] article "${slug}" has invalid tags_json`);
  }
  return parsed;
};

const mapArticle = (row: StoredArticleRow): PublicArticleRecord => {
  const slug = String(row.slug || '');
  const title = String(row.title || '').trim();
  const content = String(row.markdown || '');
  const createdAt = String(row.created_at || '');
  const revisions = normalizeArticleRevisions(row.revisions_json || '[]', `article "${slug}"`);
  const updatedAt = reconcileArticleRevisionDate({
    publishedAt: createdAt,
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
    revisions,
    label: `article "${slug}"`,
  });
  if (!Number.isSafeInteger(Number(row.id)) || Number(row.id) <= 0) {
    throw new Error(`[content] article "${slug}" has an invalid id`);
  }
  if (!slug || slug !== toSlug(slug, 'article') || !title) {
    throw new Error(`[content] article "${slug}" has invalid public metadata`);
  }
  if (!isIsoDate(createdAt) || !isIsoDate(updatedAt) || updatedAt < createdAt) {
    throw new Error(`[content] article "${slug}" has invalid publication dates`);
  }

  return {
    id: Number(row.id),
    slug,
    articleTitle: title,
    articleContent: content,
    articleCover: String(row.cover_url || ''),
    createTime: createdAt,
    updateTime: updatedAt,
    category: String(row.category || '随笔'),
    tags: parseTags(String(row.tags_json || '[]'), slug),
    content,
    contentHtml: renderMarkdown(content),
    summary: String(row.summary || ''),
    ...(revisions.length ? { revisions } : {}),
  };
};

/**
 * Read the body, dates and revisions in one statement so publishing an update
 * cannot combine metadata from two database snapshots. Older D1 schemas can
 * still serve articles until the additive revisions migration is applied.
 */
const loadArticleRows = async (database: D1Database) => {
  const read = (includeRevisions: boolean) => database.prepare(`
    SELECT id, slug, title, markdown, cover_url, created_at, updated_at,
           category, tags_json, summary${includeRevisions ? ', revisions_json' : ''}
    FROM content_articles
    WHERE status = 'published' AND created_at <= date('now')
    ORDER BY created_at DESC, slug ASC
  `).all<StoredArticleRow>();

  try {
    return await read(true);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/no such column:\s*(?:content_articles\.)?revisions_json/i.test(message)) return read(false);
    throw error;
  }
};

/** Return null when the optional production content binding is not configured. */
export const listD1Articles = async (
  event?: { context?: Record<string, unknown> },
  database: D1Database | null = getContentDb(event),
): Promise<PublicArticleRecord[] | null> => {
  if (!database) return null;

  const result = await loadArticleRows(database);
  if (!result.success) throw new Error('[content] content database query failed');
  return result.results.map(mapArticle);
};
