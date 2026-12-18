import type { ExploreOptions } from '../types/explore';

export const EXPLORE_PAGE_SIZE = 12;

export const EXPLORE_MOODS = [
  { value: 'all', label: '全部文章', emoji: '🌙', hint: '不加筛选，按时间浏览公开文章' },
  { value: 'quiet', label: '生活随笔', emoji: '🍵', hint: '标题、分类或标签里带有生活与日常线索' },
  { value: 'curious', label: '技术实践', emoji: '🧁', hint: '前端、Vue、Nuxt 与工程开发笔记' },
  { value: 'brave', label: '设计实验', emoji: '✨', hint: '创意、动画、CSS、实验与设计相关内容' },
] as const;

/** Repeated native-form and route options always use their first value. */
export const exploreQueryString = (value: unknown): string => {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === 'string' ? first.trim() : '';
};

export const normalizeExploreOptions = (value: unknown = {}): ExploreOptions => {
  const source = value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
  const first = (option: unknown) => Array.isArray(option) ? option[0] : option;
  const mood = first(source.mood);
  const year = exploreQueryString(source.year);
  const rawPage = first(source.page);
  const page = typeof rawPage === 'number' ? rawPage
    : typeof rawPage === 'string' && /^\d+$/.test(rawPage.trim()) ? Number(rawPage.trim()) : 1;
  return {
    mood: mood === 'quiet' || mood === 'curious' || mood === 'brave' ? mood : 'all',
    category: exploreQueryString(source.category),
    year: /^[1-9]\d{3}$/.test(year) ? year : '',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
};

/** Canonical facet/page order; selected stars are a separate UI deep link. */
export const exploreLocation = (value: Partial<ExploreOptions> = {}) => {
  const options = normalizeExploreOptions(value);
  const query: { mood?: Exclude<ExploreOptions['mood'], 'all'>; category?: string; year?: string; page?: string } = {};
  if (options.mood !== 'all') query.mood = options.mood;
  if (options.category) query.category = options.category;
  if (options.year) query.year = options.year;
  if (options.page > 1) query.page = String(options.page);
  return { path: '/explore', query };
};
