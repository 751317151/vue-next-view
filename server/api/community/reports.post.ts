import { getRequestHeader, getRequestURL, getRequestWebStream, type H3Event } from 'h3';
import { createReport, ReportRateLimitError, ReportTargetNotFoundError, ReportUnavailableError, ReportValidationError } from '../../utils/report-store';

const MAX_BODY_BYTES = 8 * 1024;

const assertReportRequest = (event: H3Event) => {
  if (getRequestHeader(event, 'content-type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') {
    throw createError({ statusCode: 415, statusMessage: '请使用 JSON 提交举报' });
  }
  const request = (event.context.cloudflare as { request?: Request } | undefined)?.request ?? event.web?.request;
  // Compare with the request that actually reached the Worker. Forwarded host
  // and protocol headers must not make an unrelated Origin look same-origin.
  const requestOrigin = request ? new URL(request.url).origin
    : getRequestURL(event, { xForwardedHost: false, xForwardedProto: false }).origin;
  const origin = getRequestHeader(event, 'origin');
  if ((origin !== undefined && origin !== requestOrigin)
    || getRequestHeader(event, 'sec-fetch-site')?.trim().toLowerCase() === 'cross-site') {
    throw createError({ statusCode: 403, statusMessage: '请从本站提交举报' });
  }
  const length = getRequestHeader(event, 'content-length');
  if (length !== undefined && /^\d+$/.test(length) && Number(length) > MAX_BODY_BYTES) {
    throw createError({ statusCode: 413, statusMessage: '举报请求太长了' });
  }
};

const readReportBody = async (event: H3Event): Promise<Record<string, unknown>> => {
  const reader = getRequestWebStream(event)?.getReader();
  if (!reader) throw createError({ statusCode: 400, statusMessage: '请求格式不正确' });
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      // Count actual bytes, including requests sent without Content-Length.
      // Nitro's Pages adapter can buffer before this handler; this bounds our
      // own decoding/JSON parsing and must not be described as an edge limit.
      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        throw createError({ statusCode: 413, statusMessage: '举报请求太长了' });
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  try {
    const buffer = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.byteLength; }
    const body: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body as Record<string, unknown>;
  } catch { throw createError({ statusCode: 400, statusMessage: '请求格式不正确' }); }
};

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store');
  assertReportRequest(event);
  const body = await readReportBody(event);
  try {
    await createReport(event, {
      targetKind: body.targetKind, targetId: body.targetId, articleSlug: body.articleSlug,
      reason: body.reason, details: body.details,
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof ReportValidationError) throw createError({ statusCode: 422, statusMessage: error.message });
    if (error instanceof ReportTargetNotFoundError) throw createError({ statusCode: 404, statusMessage: error.message });
    if (error instanceof ReportRateLimitError) throw createError({ statusCode: 429, statusMessage: error.message });
    if (error instanceof ReportUnavailableError) throw createError({ statusCode: 503, statusMessage: error.message });
    if (error instanceof Error && error.message === 'MESSAGE_DB_NOT_CONFIGURED') throw createError({ statusCode: 503, statusMessage: '社区举报暂未启用' });
    console.error('[community-reports] 写入举报失败', error);
    throw createError({ statusCode: 500, statusMessage: '举报没有送达，请稍后再试' });
  }
});
