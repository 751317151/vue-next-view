export interface ArticleRevision {
  date: string;
  note: string;
}

export class ArticleRevisionError extends Error {}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_REVISIONS = 12;
const MAX_NOTE_LENGTH = 160;

const validDate = (value: string) => {
  if (!ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

/**
 * Parse the optional `revisions` frontmatter/JSON field.
 *
 * The shape is deliberately tiny so it can live in Markdown frontmatter,
 * a D1 text column and an exporter without a second content model:
 * `[{"date":"2026-11-27","note":"补充了迁移说明"}]`.
 */
export const parseArticleRevisions = (value: unknown, label = 'article'): ArticleRevision[] => {
  if (value == null || value === '') return [];
  let parsed: unknown = value;
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value);
    } catch {
      throw new ArticleRevisionError(`[content] ${label}: revisions 必须是合法 JSON 数组`);
    }
  }
  if (!Array.isArray(parsed)) {
    throw new ArticleRevisionError(`[content] ${label}: revisions 必须是数组`);
  }

  const seen = new Set<string>();
  const revisions = parsed.map((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new ArticleRevisionError(`[content] ${label}: revisions[${index}] 必须是对象`);
    }
    const candidate = entry as { date?: unknown; note?: unknown };
    const date = typeof candidate.date === 'string' ? candidate.date.trim() : '';
    const note = typeof candidate.note === 'string' ? candidate.note.trim() : '';
    if (!validDate(date)) {
      throw new ArticleRevisionError(`[content] ${label}: revisions[${index}].date 必须是有效的 YYYY-MM-DD 日期`);
    }
    if (!note) {
      throw new ArticleRevisionError(`[content] ${label}: revisions[${index}].note 不能为空`);
    }
    if (note.length > MAX_NOTE_LENGTH) {
      throw new ArticleRevisionError(`[content] ${label}: revisions[${index}].note 不能超过 ${MAX_NOTE_LENGTH} 个字符`);
    }
    if (seen.has(date)) {
      throw new ArticleRevisionError(`[content] ${label}: 同一天只能记录一次修订`);
    }
    seen.add(date);
    return { date, note };
  });
  if (revisions.length > MAX_REVISIONS) {
    throw new ArticleRevisionError(`[content] ${label}: revisions 最多保留 ${MAX_REVISIONS} 条`);
  }

  return revisions.sort((left, right) => right.date.localeCompare(left.date));
};

/**
 * Keep the visible revision date, sitemap lastmod and JSON-LD dateModified
 * pointing at the same day. If the author omitted `updatedAt`, the newest
 * revision becomes the effective update date.
 */
export const reconcileArticleRevisionDate = (input: {
  publishedAt: string;
  updatedAt?: string;
  revisions: ArticleRevision[];
  label?: string;
}): string => {
  const label = input.label || 'article';
  const latest = input.revisions[0]?.date;
  if (input.revisions.some((revision) => revision.date < input.publishedAt)) {
    throw new ArticleRevisionError(`[content] ${label}: 修订日期不能早于发布日期`);
  }
  if (input.updatedAt && latest && input.updatedAt !== latest) {
    throw new ArticleRevisionError(`[content] ${label}: updatedAt 必须等于最新修订日期 ${latest}`);
  }
  return latest || input.updatedAt || input.publishedAt;
};
