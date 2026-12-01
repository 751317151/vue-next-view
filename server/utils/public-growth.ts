import type { PublicGrowthSnapshot } from '../../src/types/growth';
import { articleWordCount } from '../../src/utils/article-metrics';
import { glintPath, type PublicGlintRecord } from './glint-records';
import type { PublicArticleRecord } from './public-articles';

/** Never serialize bodies, excerpts or future detail fields into the about page. */
export const toGrowthSnapshot = (
  articles: readonly PublicArticleRecord[],
  glints: readonly PublicGlintRecord[],
  capturedAt = new Date().toISOString(),
): PublicGrowthSnapshot => ({
  capturedAt,
  articles: articles.map((article) => ({
    id: article.id,
    slug: article.slug,
    articleTitle: article.articleTitle,
    createTime: article.createTime,
    category: article.category,
    wordCount: articleWordCount(article.articleContent),
  })),
  glints: glints.map((glint) => ({
    id: glint.id,
    slug: glint.slug,
    title: glint.title,
    date: glint.date,
    emoji: glint.emoji,
    path: glintPath(glint.slug),
  })),
});
