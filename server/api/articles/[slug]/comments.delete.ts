import { deleteComment, CommentValidationError } from '../../../utils/comment-store';
import { articleRepository } from '../../../repositories/article-repository';
import { readRetractionBody } from '../../../utils/request-body';

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug') || '';
  const article = await articleRepository.findBySlugOrId(slug, event);
  if (!article || article.slug !== slug) throw createError({ statusCode: 404, statusMessage: '文章不存在' });
  const body = await readRetractionBody<{ id?: unknown; token?: unknown }>(event).catch(() => null);
  if (!body || typeof body !== 'object') throw createError({ statusCode: 400, statusMessage: '请求格式不正确' });
  try {
    const removed = await deleteComment(event, slug, body.id, body.token);
    if (!removed) throw createError({ statusCode: 403, statusMessage: '没有权限删除这条评论' });
    setHeader(event, 'Cache-Control', 'no-store');
    return { ok: true };
  } catch (error) {
    if (error instanceof CommentValidationError) throw createError({ statusCode: 422, statusMessage: error.message });
    if (error instanceof Error && error.message === 'MESSAGE_DB_NOT_CONFIGURED') throw createError({ statusCode: 503, statusMessage: '评论区还没有启用共享存储' });
    throw error;
  }
});
