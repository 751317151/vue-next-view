import { normalizeArchiveOptions } from '../../src/utils/archive';
import { articleRepository } from '../repositories/article-repository';
import { listGlints } from '../repositories/glint-repository';
import { toArchivePage } from '../utils/public-archive';

export default defineEventHandler(async (event) => {
  // Failures and publication changes must be visible on the next request.
  setResponseHeader(event, 'cache-control', 'no-store');
  const options = normalizeArchiveOptions(getQuery(event));
  const [articles, glints] = await Promise.all([articleRepository.list(event), listGlints()]);
  return toArchivePage(articles, glints, options);
});
