import { articleRepository } from '../repositories/article-repository';
import { listGlints } from '../repositories/glint-repository';
import type { SubscriptionPreview } from '../../src/types/subscription-preview';
import { toSubscriptionPreview } from '../utils/subscription-preview';

export default defineEventHandler(async (event): Promise<SubscriptionPreview> => {
  setResponseHeader(event, 'cache-control', 'no-store');
  const [articles, glints] = await Promise.allSettled([
    articleRepository.list(event),
    listGlints(),
  ]);
  return toSubscriptionPreview(articles, glints);
});
