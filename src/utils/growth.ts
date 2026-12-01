import type { GrowthArticle, GrowthGlint } from '../types/growth';

/** The visible figures and their structured-data description use one count. */
export const growthTotals = (articles: readonly GrowthArticle[], glints: readonly GrowthGlint[]) => ({
  articles: articles.length,
  glints: glints.length,
  total: articles.length + glints.length,
  words: articles.reduce((sum, article) => sum + article.wordCount, 0),
  categories: new Set(articles.map((article) => article.category).filter(Boolean)).size,
});
