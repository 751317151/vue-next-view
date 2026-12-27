import { expect, test } from '@playwright/test';

const clip = '/clips/river-evening.mp4';

test('the Worker exposes clip metadata and serves the original bytes for each seek', async ({ request }) => {
  const original = await request.get('/glints-media/river-evening.mp4');
  expect(original.status()).toBe(200);
  const bytes = await original.body();
  const size = bytes.length;
  const head = await request.head(clip);
  expect(head.status()).toBe(200);
  expect(head.headers()['content-type']).toContain('video/mp4');
  expect(head.headers()['accept-ranges']).toBe('bytes');
  expect(await head.body()).toHaveLength(0);

  for (const [range, start, end] of [
    ['0-1023', 0, 1023], ['102400-102783', 102400, 102783],
    ['-512', size - 512, size - 1], [String(size - 32) + '-', size - 32, size - 1],
  ] as const) {
    const part = await request.get(clip, { headers: { Range: 'bytes=' + range } });
    expect(part.status(), range).toBe(206);
    expect(part.headers()['content-range']).toBe('bytes ' + start + '-' + end + '/' + size);
    expect(part.headers()['content-length']).toBe(String(end - start + 1));
    expect((await part.body()).equals(bytes.subarray(start, end + 1))).toBe(true);
  }
  const beyond = await request.get(clip, { headers: { Range: 'bytes=' + size + '-' } });
  expect(beyond.status()).toBe(416);
  expect(beyond.headers()['content-range']).toBe('bytes */' + size);
  expect(await beyond.body()).toHaveLength(0);
});

test('the Worker serves a full clip for ordinary requests and rejects invalid clip paths and methods', async ({ request }) => {
  const full = await request.get(clip);
  expect(full.status()).toBe(200);
  const bytes = await full.body();
  expect(bytes.length).toBeGreaterThan(0);
  const stale = await request.get(clip, { headers: { Range: 'bytes=0-4', 'If-Range': '"old-clip"' } });
  expect(stale.status()).toBe(200);
  expect((await stale.body()).equals(bytes)).toBe(true);
  expect((await request.get('/clips/river-evening.webp')).status()).toBe(404);
  expect((await request.get('/clips/no-such-clip.mp4')).status()).toBe(404);
  const post = await request.post(clip);
  expect(post.status()).toBe(405);
  expect(post.headers().allow).toBe('GET, HEAD');
});
