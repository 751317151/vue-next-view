import type { ExploreMood, ExploreOptions, PublicExploreDraw, PublicExplorePage } from '../../src/types/explore';
import { EXPLORE_MOODS, EXPLORE_PAGE_SIZE, normalizeExploreOptions } from '../../src/utils/explore';
import { toArticleListItem } from './article-collection';
import type { PublicArticleRecord } from './public-articles';

const compareText = (left: string, right: string): number => left < right ? -1 : left > right ? 1 : 0;
const categoryOf = (article: PublicArticleRecord): string => article.category || '随笔';
const yearOf = (article: PublicArticleRecord): string => article.createTime.slice(0, 4);

/** The original interest clues stay editorial hints, never invented tags. */
export const exploreMoodMatches = (article: PublicArticleRecord, mood: ExploreMood): boolean => {
  if (mood === 'all') return true;
  const text = [article.articleTitle, categoryOf(article), ...(article.tags || [])].join(' ').toLowerCase();
  if (mood === 'quiet') return /生活|随笔|记录|心情|慢|日常|生活倒影/.test(text);
  if (mood === 'curious') return /前端|vue|nuxt|typescript|javascript|工程|开发|技术|css|架构/.test(text);
  return /创意|动画|css|实验|设计|灵感|故事/.test(text);
};

const matches = (article: PublicArticleRecord, options: ExploreOptions): boolean => (
  exploreMoodMatches(article, options.mood)
  && (!options.category || categoryOf(article) === options.category)
  && (!options.year || yearOf(article) === options.year)
);

const ordered = (articles: readonly PublicArticleRecord[]) => [...articles].sort((left, right) => (
  compareText(right.createTime, left.createTime) || compareText(left.slug, right.slug)
));

// The shared list projection bounds previews by UTF-16. A boundary may bisect
// an emoji; omit that incomplete character rather than send a lone surrogate.
const completePreview = (value: string): string => value.replace(/[\uD800-\uDBFF](?=…?$)/u, '');
const clue = (article: PublicArticleRecord) => {
  const item = toArticleListItem(article);
  return { ...item, summary: completePreview(item.summary), excerpt: completePreview(item.excerpt) };
};

export const toExplorePage = (
  articles: readonly PublicArticleRecord[],
  value: Partial<ExploreOptions> = {},
  requestedStar = '',
): PublicExplorePage => {
  const options = normalizeExploreOptions(value);
  const entries = ordered(articles);
  const filtered = entries.filter((article) => matches(article, options));
  const total = filtered.length;
  const totalPages = Math.ceil(total / EXPLORE_PAGE_SIZE);
  const selectedIndex = requestedStar ? filtered.findIndex((article) => article.slug === requestedStar) : -1;
  const page = selectedIndex >= 0 ? Math.floor(selectedIndex / EXPLORE_PAGE_SIZE) + 1
    : Math.min(options.page, totalPages || 1);
  const categories = [...new Set(entries.map(categoryOf))].sort(compareText);
  const years = [...new Set(entries.map(yearOf))].sort((left, right) => compareText(right, left));
  const moodCounts = new Map<ExploreMood, number>(EXPLORE_MOODS.map(({ value: mood }) => [mood, 0]));
  const categoryCounts = new Map(categories.map((name) => [name, 0]));
  const yearCounts = new Map(years.map((year) => [year, 0]));
  // One pass avoids a scan per category/year as the publication grows. Each
  // facet ignores only itself, so it can offer a route out of an empty cross.
  for (const article of entries) {
    const category = categoryOf(article);
    const year = yearOf(article);
    const inCategory = !options.category || category === options.category;
    const inYear = !options.year || year === options.year;
    const inMood = exploreMoodMatches(article, options.mood);
    if (inCategory && inYear) {
      for (const { value: mood } of EXPLORE_MOODS) {
        if (exploreMoodMatches(article, mood)) moodCounts.set(mood, moodCounts.get(mood)! + 1);
      }
    }
    if (inMood && inYear) categoryCounts.set(category, categoryCounts.get(category)! + 1);
    if (inMood && inCategory) yearCounts.set(year, yearCounts.get(year)! + 1);
  }
  return {
    items: filtered.slice((page - 1) * EXPLORE_PAGE_SIZE, page * EXPLORE_PAGE_SIZE).map(clue),
    total,
    totalAll: entries.length,
    page,
    pageSize: EXPLORE_PAGE_SIZE,
    totalPages,
    options: { ...options, page },
    facets: {
      moods: EXPLORE_MOODS.map(({ value: mood }) => ({ mood, count: moodCounts.get(mood)! })),
      categories: categories.map((name) => ({ name, count: categoryCounts.get(name)! })),
      years: years.map((year) => ({ year, count: yearCounts.get(year)! })),
    },
    selectedStar: selectedIndex >= 0 ? requestedStar : '',
  };
};

export const drawExploreArticle = (
  articles: readonly PublicArticleRecord[],
  value: Partial<ExploreOptions> = {},
  random: () => number = Math.random,
): PublicExploreDraw => {
  const options = { ...normalizeExploreOptions(value), page: 1 };
  const filtered = ordered(articles).filter((article) => matches(article, options));
  if (!filtered.length) return { item: null, total: 0, options };
  const sample = random();
  const index = Number.isFinite(sample) ? Math.min(filtered.length - 1, Math.max(0, Math.floor(sample * filtered.length))) : 0;
  return { item: clue(filtered[index]!), total: filtered.length, options };
};
