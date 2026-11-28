import { readBody, type H3Event } from 'h3';

/** Read JSON retractions through the original Worker request when necessary. */
export const readRetractionBody = async <T>(event: H3Event): Promise<T> => {
  const request = (event.context.cloudflare as { request?: Request } | undefined)?.request;
  // This Nitro Pages adapter buffers POST/PUT/PATCH, but not DELETE. Its Node
  // shim otherwise waits for a body stream that was never forwarded. If a
  // future adapter already consumed it, H3's buffered-body path remains valid.
  if (event.method === 'DELETE' && request && !request.bodyUsed) return request.json() as Promise<T>;
  return readBody<T>(event);
};
