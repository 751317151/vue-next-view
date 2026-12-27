import { withVideoRange } from '../../utils/video-range';

// Keep the original MP4 in the static asset store, outside the Worker bundle.
// The player uses this route because some asset hosts ignore Range entirely.
export default defineEventHandler(async (event) => {
  if (event.method !== 'GET' && event.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const file = getRouterParam(event, 'file') || '';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*\.mp4$/.test(file)) {
    throw createError({ statusCode: 404, statusMessage: 'Clip not found' });
  }
  const path = '/glints-media/' + file;
  // Vite serves public files before Nitro and already handles byte ranges.
  if (import.meta.dev) return sendRedirect(event, path, 307);
  const platform = event.context.cloudflare as {
    request: Request;
    env: { ASSETS?: { fetch: (request: Request) => Promise<Response> } };
  } | undefined;
  const headers = new Headers(platform?.request.headers);
  if (event.method === 'HEAD') headers.delete('range');
  const source = platform?.env.ASSETS
    ? await platform.env.ASSETS.fetch(new Request(new URL(path, platform.request.url), {
      method: event.method, headers,
    }))
    : await event.fetch(path, { method: event.method });
  if (source.status === 304 || source.status === 416) return source;
  if (!source.ok || !source.headers.get('content-type')?.startsWith('video/mp4')) {
    throw createError({ statusCode: 404, statusMessage: 'Clip not found' });
  }
  setResponseHeader(event, 'accept-ranges', 'bytes');
  const range = event.method === 'GET' ? getRequestHeader(event, 'range') : undefined;
  return withVideoRange(source, range, getRequestHeader(event, 'if-range'));
});
