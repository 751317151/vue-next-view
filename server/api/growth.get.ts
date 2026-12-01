import { articleRepository } from '../repositories/article-repository';
import { listGlints } from '../repositories/glint-repository';
import { toGrowthSnapshot } from '../utils/public-growth';

export default defineEventHandler(async (event) => {
  // A fresh request must see publication and withdrawal without a nested API cache.
  setResponseHeader(event, 'cache-control', 'no-store');
  const [articles, glints] = await Promise.all([articleRepository.list(event), listGlints()]);
  return toGrowthSnapshot(articles, glints);
});
