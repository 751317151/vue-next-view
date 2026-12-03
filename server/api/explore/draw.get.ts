import { normalizeExploreOptions } from '../../../src/utils/explore';
import { articleRepository } from '../../repositories/article-repository';
import { drawExploreArticle } from '../../utils/public-explore';

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'cache-control', 'no-store');
  const articles = await articleRepository.list(event);
  return drawExploreArticle(articles, normalizeExploreOptions(getQuery(event)));
});
