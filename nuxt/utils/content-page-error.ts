type ContentResource = 'article' | 'glint' | 'category' | 'tag';

interface ContentPageErrorOptions {
  resource: ContentResource;
  source?: 'primary' | 'dependency';
}

const missingResourceMessages: Record<ContentResource, string> = {
  article: '文章不存在',
  glint: '微光不存在',
  category: '分类不存在',
  tag: '标签不存在',
};

const asRecord = (value: unknown): Record<string, unknown> | undefined => (
  value !== null && typeof value === 'object' ? value as Record<string, unknown> : undefined
);

const isHttpErrorStatus = (value: unknown): value is number => (
  typeof value === 'number' && Number.isInteger(value) && value >= 400 && value <= 599
);

/** Preserve Nuxt/ofetch HTTP errors without exposing their messages or response bodies. */
export const getContentPageError = (error: unknown, options: ContentPageErrorOptions) => {
  const details = asRecord(error);
  const response = asRecord(details?.response);
  const data = asRecord(details?.data);
  // Nuxt's current status field wins over its legacy alias; ofetch exposes both.
  const status = [details?.status, details?.statusCode, response?.status, data?.status, data?.statusCode]
    .find(isHttpErrorStatus);
  // This helper is called only when required content is missing or failed to load.
  // A failed dependency cannot prove that the requested page itself is missing.
  let statusCode = status ?? (error == null && options.source !== 'dependency' ? 404 : 503);
  if (options.source === 'dependency' && statusCode === 404) statusCode = 503;

  let statusMessage: string;
  if (statusCode === 404) statusMessage = missingResourceMessages[options.resource];
  else if (statusCode === 410) statusMessage = '这份内容已不再提供';
  else if (statusCode === 401) statusMessage = '请先登录后再查看此内容';
  else if (statusCode === 403) statusMessage = '暂时无法访问此内容';
  else if (statusCode === 429) statusMessage = '访问有些频繁，请稍后再试';
  else if (statusCode === 408 || statusCode === 504) statusMessage = '内容请求超时，请稍后重试';
  else if (statusCode >= 500) statusMessage = '内容暂时无法加载，请稍后重试';
  else statusMessage = '内容请求未能完成，请稍后重试';

  return { statusCode, statusMessage, fatal: true as const };
};
