import {
  parseArticleRevisions,
  reconcileArticleRevisionDate,
  type ArticleRevision,
} from '../../src/utils/article-revisions';

export type { ArticleRevision } from '../../src/utils/article-revisions';

/**
 * D1 stores revision records as JSON text. Reuse the same strict parser as
 * Markdown so a malformed row fails loudly instead of rendering a broken date.
 */
export const normalizeArticleRevisions = (value: string | null | undefined, label = 'article'): ArticleRevision[] => (
  parseArticleRevisions(value || '[]', label)
);

export { reconcileArticleRevisionDate };