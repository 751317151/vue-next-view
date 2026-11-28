import { articleRepository } from '../../repositories/article-repository';
import { toArticleListItem } from '../../utils/article-collection';
import type { PublicArticleListItem } from '../../../src/types/article';

export default defineEventHandler(async (event): Promise<PublicArticleListItem[]> =>
  (await articleRepository.list(event)).map(toArticleListItem));
