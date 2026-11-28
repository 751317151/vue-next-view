import type { PublicArticleListItem } from '../../src/types/article';
import { articleReadingMinutes, articleWordCount } from '../../src/utils/article-metrics.ts';
import { articleSummary, toPlainText } from './article-summary.ts';
import type { PublicArticleRecord } from './public-articles';

const EXCERPT_LENGTH = 180;

const collectionSummary = (article: PublicArticleRecord): string => {
  // Repository summaries are already plain text. Parsing them again would turn
  // literal Markdown from an inline-code span into emphasis and change SEO copy.
  const summary = article.summary === undefined ? articleSummary(article) : article.summary.trim();
  return summary.length > 121 ? summary.slice(0, 120) + '…' : summary;
};

/** Retain a readable fallback even when a post contains only code or images. */
const articleExcerpt = (article: PublicArticleRecord): string => {
  const text = toPlainText((article.articleContent || '')
    .replace(/^\s*(?:`{3,}|~{3,})[^\n]*(?:\n|$)/gm, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1'))
    || toPlainText(article.articleTitle)
    || '这篇故事还在慢慢展开，点进来看看吧。';
  return text.length > EXCERPT_LENGTH ? `${text.slice(0, EXCERPT_LENGTH)}…` : text;
};

/** An explicit allowlist keeps future detail fields out of collection payloads. */
export const toArticleListItem = (article: PublicArticleRecord): PublicArticleListItem => ({
  id: article.id,
  slug: article.slug,
  articleTitle: article.articleTitle,
  articleCover: article.articleCover,
  createTime: article.createTime,
  updateTime: article.updateTime || article.createTime,
  category: article.category,
  tags: article.tags,
  summary: collectionSummary(article),
  excerpt: articleExcerpt(article),
  wordCount: articleWordCount(article.articleContent),
  readingMinutes: articleReadingMinutes(article.articleContent),
});
