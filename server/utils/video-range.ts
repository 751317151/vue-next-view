/** Honour single byte ranges for short MP4s when the static store returns the entire file. */
export const withVideoRange = async (source: Response, range?: string, ifRange?: string) => {
  // Stream the original response when the host already serves byte ranges.
  if (source.status !== 200 || !range) return source;
  if (ifRange && ifRange !== source.headers.get('etag') && ifRange !== source.headers.get('last-modified')) return source;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
  if (!match || (!match[1] && !match[2])) return source;

  const bytes = await source.arrayBuffer();
  const size = bytes.byteLength;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  const headers = new Headers(source.headers);
  headers.set('accept-ranges', 'bytes');
  headers.delete('transfer-encoding');
  headers.delete('content-encoding');
  if (start > end) {
    headers.set('content-range', 'bytes */' + size);
    headers.set('content-length', '0');
    return new Response(null, { status: 416, headers });
  }
  headers.set('content-range', 'bytes ' + start + '-' + end + '/' + size);
  headers.set('content-length', String(end - start + 1));
  return new Response(new Uint8Array(bytes, start, end - start + 1), { status: 206, headers });
};
