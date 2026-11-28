import { readComments, CommentValidationError } from '../../../utils/comment-store';
import { articleRepository } from '../../../repositories/article-repository';

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug') || '';
  const article = await articleRepository.findBySlugOrId(slug, event);
  if (!article || article.slug !== slug) throw createError({ statusCode: 404, statusMessage: '文章不存在' });
  const query = getQuery(event);
  try {
    const result = await readComments(event, slug, Number(query.limit ?? 20), query.before);
    setHeader(event, 'Cache-Control', 'no-store');
    return result;
  } catch (error) {
    if (error instanceof CommentValidationError) throw createError({ statusCode: 422, statusMessage: error.message });
    throw error;
  }
});
