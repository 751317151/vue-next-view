import { exploreQueryString, normalizeExploreOptions } from '../../../src/utils/explore';
import { articleRepository } from '../../repositories/article-repository';
import { toExplorePage } from '../../utils/public-explore';

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'cache-control', 'no-store');
  const query = getQuery(event);
  const articles = await articleRepository.list(event);
  return toExplorePage(articles, normalizeExploreOptions(query), exploreQueryString(query.star));
});
