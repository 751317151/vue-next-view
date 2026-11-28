import { articleRepository } from '../../repositories/article-repository';
import { rankRelatedArticles, relatedArticleSummary } from '../../utils/related-articles';
import type { PublicArticleRecord } from '../../utils/public-articles';

export default defineEventHandler(async (event): Promise<PublicArticleRecord> => {
  const slug = getRouterParam(event, 'slug');
  const articles = await articleRepository.list(event);
  const article = slug ? articles.find((candidate) => candidate.slug === slug || String(candidate.id) === slug) : undefined;
  if (!article) {
    throw createError({ statusCode: 404, statusMessage: '文章不存在' });
  }

  // Tag overlap is the strongest signal for continuing a topic; category and
  // recency break ties. The response remains a deterministic shortlist.
  const recommendations = rankRelatedArticles(article, articles, 4).map(relatedArticleSummary);

  // 上一篇 / 下一篇按发布时间从新到旧排，跟归档页看到的顺序一致。
  // 放在接口里算，客户端就不必为了两条链接再拉一遍全部文章。
  const pick = (candidate: PublicArticleRecord | undefined) => candidate
    ? {
      id: candidate.id,
      slug: candidate.slug,
      articleTitle: candidate.articleTitle,
      articleCover: candidate.articleCover,
      createTime: candidate.createTime,
      category: candidate.category,
    }
    : null;
  const index = articles.findIndex((candidate) => candidate.id === article.id);

  return {
    ...article,
    recommendations,
    neighbours: {
      previous: pick(articles[index + 1]),
      next: pick(articles[index - 1]),
    },
    updateTime: article.updateTime || article.createTime,
  };
});