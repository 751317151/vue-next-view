import type { SubscriptionPreview, SubscriptionPreviewArticle, SubscriptionPreviewGlint } from '../../src/types/subscription-preview';
import { articleReadingMinutes } from '../../src/utils/article-metrics';
import { articleSummary, toPlainText } from './article-summary';
import type { PublicArticleRecord } from './public-articles';
import { glintPath, type PublicGlintRecord } from './glint-records';

const MAX_GLINT_SUMMARY_LENGTH = 160;
const MAX_ARTICLE_SUMMARY_LENGTH = 120;

const compareText = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0;

const latestByDate = <T>(records: readonly T[], getDate: (record: T) => string, getSlug: (record: T) => string): T | undefined =>
  records.reduce<T | undefined>((latest, record) => {
    if (!latest) return record;
    return compareText(getDate(record), getDate(latest)) > 0
      || (getDate(record) === getDate(latest) && compareText(getSlug(record), getSlug(latest)) < 0)
      ? record
      : latest;
  }, undefined);

/** Keep summaries short and preserve full Unicode characters such as emoji. */
const boundedSummary = (value: string, maxLength: number): string => {
  const points = Array.from(value.trim());
  if (points.length <= maxLength) return points.join('');
  return points.slice(0, maxLength - 1).join('') + '…';
};

const projectArticle = (record: PublicArticleRecord): SubscriptionPreviewArticle => ({
  slug: record.slug,
  articleTitle: record.articleTitle,
  summary: boundedSummary(articleSummary(record), MAX_ARTICLE_SUMMARY_LENGTH),
  createTime: record.createTime,
  ...(record.category ? { category: record.category } : {}),
  readingMinutes: articleReadingMinutes(record.articleContent),
});

const projectGlint = (record: PublicGlintRecord): SubscriptionPreviewGlint => ({
  slug: record.slug,
  title: record.title,
  summary: boundedSummary(record.summary.trim() ? toPlainText(record.summary) : record.text, MAX_GLINT_SUMMARY_LENGTH),
  date: record.date,
  emoji: record.emoji,
  path: glintPath(record.slug),
});

/** Convert independent source results into a small, explicit public contract. */
export const toSubscriptionPreview = (
  articleResult: PromiseSettledResult<PublicArticleRecord[]>,
  glintResult: PromiseSettledResult<PublicGlintRecord[]>,
): SubscriptionPreview => {
  const articleAvailable = articleResult.status === 'fulfilled';
  const glintAvailable = glintResult.status === 'fulfilled';
  const article = articleAvailable
    ? latestByDate(articleResult.value, (record) => record.createTime, (record) => record.slug)
    : undefined;
  const glint = glintAvailable
    ? latestByDate(glintResult.value, (record) => record.date, (record) => record.slug)
    : undefined;

  return {
    article: article ? projectArticle(article) : null,
    glint: glint ? projectGlint(glint) : null,
    unavailable: { article: !articleAvailable, glint: !glintAvailable },
  };
};
