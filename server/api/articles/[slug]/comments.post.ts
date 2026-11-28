import { createComment, CommentRateLimitError, CommentValidationError } from '../../../utils/comment-store';
import { articleRepository } from '../../../repositories/article-repository';

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug') || '';
  const article = await articleRepository.findBySlugOrId(slug, event);
  if (!article || article.slug !== slug) throw createError({ statusCode: 404, statusMessage: '文章不存在' });
  const body = await readBody<{ name?: unknown; text?: unknown; parentId?: unknown }>(event).catch(() => null);
  if (!body || typeof body !== 'object') throw createError({ statusCode: 400, statusMessage: '请求格式不正确' });
  try {
    const created = await createComment(event, { articleSlug: slug, name: body.name, text: body.text, parentId: body.parentId });
    setHeader(event, 'Cache-Control', 'no-store');
    return created;
  } catch (error) {
    if (error instanceof CommentValidationError) throw createError({ statusCode: 422, statusMessage: error.message });
    if (error instanceof CommentRateLimitError) throw createError({ statusCode: 429, statusMessage: error.message });
    if (error instanceof Error && error.message === 'MESSAGE_DB_NOT_CONFIGURED') throw createError({ statusCode: 503, statusMessage: '评论区还没有启用共享存储' });
    console.error('[article-comments] 写入评论失败', error);
    throw createError({ statusCode: 500, statusMessage: '评论没能贴上去，请稍后再试' });
  }
});
