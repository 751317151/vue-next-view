import type { ArchiveEntry, ArchiveOptions, PublicArchivePage } from '../../src/types/archive';
import { ARCHIVE_PAGE_SIZE, normalizeArchiveOptions } from '../../src/utils/archive';
import { articleReadingMinutes } from '../../src/utils/article-metrics';
import { articleSummary, toPlainText } from './article-summary';
import { glintPath, type PublicGlintRecord } from './glint-records';
import type { PublicArticleRecord } from './public-articles';

const MAX_SUMMARY_LENGTH = 160;

/** Stop by code point, retaining a complete emoji and room for the ellipsis. */
const boundedSummary = (value: string): string => {
  const points: string[] = [];
  for (const point of value.trim()) {
    if (points.length === MAX_SUMMARY_LENGTH) {
      points[MAX_SUMMARY_LENGTH - 1] = '…';
      break;
    }
    points.push(point);
  }
  return points.join('');
};

const articleEntry = (article: PublicArticleRecord): ArchiveEntry => ({
  key: `article:${article.slug}`,
  kind: 'article',
  id: article.id,
  slug: article.slug,
  title: article.articleTitle,
  date: article.createTime,
  // Repository summaries are already plain text; do not parse literal code twice.
  summary: boundedSummary(article.summary?.trim() || articleSummary(article, Number.MAX_SAFE_INTEGER)),
  path: `/article/${encodeURIComponent(article.slug)}`,
  category: article.category || '',
  minutes: articleReadingMinutes(article.articleContent),
  emoji: '📖',
});

const glintEntry = (glint: PublicGlintRecord): ArchiveEntry => ({
  key: `glint:${glint.slug}`,
  kind: 'glint',
  id: glint.id,
  slug: glint.slug,
  title: glint.title,
  date: glint.date,
  summary: boundedSummary(glint.summary.trim() ? toPlainText(glint.summary) : glint.text),
  path: glintPath(glint.slug),
  category: '',
  minutes: 0,
  emoji: glint.emoji,
});

/** Stable across runtimes and independent of titles, locale and input order. */
const compareText = (left: string, right: string): number => left < right ? -1 : left > right ? 1 : 0;

export const toArchivePage = (
  articles: readonly PublicArticleRecord[],
  glints: readonly PublicGlintRecord[],
  value: Partial<ArchiveOptions> = {},
): PublicArchivePage => {
  const options = normalizeArchiveOptions(value);
  const entries = [...articles.map(articleEntry), ...glints.map(glintEntry)].sort((left, right) => (
    compareText(right.date, left.date) || compareText(left.kind, right.kind) || compareText(left.slug, right.slug)
  ));
  const inYear = entries.filter((entry) => !options.year || entry.date.slice(0, 4) === options.year);
  const counts = {
    all: inYear.length,
    article: inYear.filter((entry) => entry.kind === 'article').length,
    glint: inYear.filter((entry) => entry.kind === 'glint').length,
  };
  const inKind = entries.filter((entry) => options.kind === 'all' || entry.kind === options.kind);
  const yearCounts = new Map<string, number>();
  for (const entry of inKind) {
    const year = entry.date.slice(0, 4);
    yearCounts.set(year, (yearCounts.get(year) || 0) + 1);
  }
  const years = [...yearCounts].sort(([left], [right]) => compareText(right, left))
    .map(([year, count]) => ({ year, count }));
  const filtered = inYear.filter((entry) => options.kind === 'all' || entry.kind === options.kind);
  const total = filtered.length;
  const totalPages = Math.ceil(total / ARCHIVE_PAGE_SIZE);
  const page = Math.min(options.page, totalPages || 1);
  return {
    items: filtered.slice((page - 1) * ARCHIVE_PAGE_SIZE, page * ARCHIVE_PAGE_SIZE),
    counts,
    years,
    total,
    page,
    pageSize: ARCHIVE_PAGE_SIZE,
    totalPages,
    options: { ...options, page },
  };
};
