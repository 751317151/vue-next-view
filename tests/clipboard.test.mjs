import test from 'node:test';
import assert from 'node:assert/strict';
import { writeClipboardText } from '../nuxt/utils/clipboard.ts';

const clipboard = (t, value) => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value });
  t.after(() => { if (descriptor) Object.defineProperty(globalThis, 'navigator', descriptor); else delete globalThis.navigator; });
};

test('only a completed native write earns a copied result', async (t) => {
  let written;
  let resolve;
  clipboard(t, { clipboard: { writeText: (text) => { written = text; return new Promise((done) => { resolve = done; }); } } });
  const result = writeClipboardText('一颗星 ✦');
  assert.equal(written, '一颗星 ✦', 'the write starts in the user gesture');
  resolve();
  assert.equal(await result, 'copied');
});

test('missing API, denial and synchronous browser errors cannot claim success', async (t) => {
  clipboard(t, {});
  assert.equal(await writeClipboardText('text'), 'unavailable');
  navigator.clipboard = { writeText: async () => { throw new Error('Denied'); } };
  assert.equal(await writeClipboardText('text'), 'unavailable');
  navigator.clipboard = { writeText: () => { throw new Error('Blocked'); } };
  assert.equal(await writeClipboardText('text'), 'unavailable');
});

test('timeout releases the UI and a late rejection cannot become unhandled', async (t) => {
  let reject;
  clipboard(t, { clipboard: { writeText: () => new Promise((_, fail) => { reject = fail; }) } });
  const result = await writeClipboardText('text', { timeout: 10 });
  assert.equal(result, 'timed-out');
  reject(new Error('The old permission prompt was denied later'));
  await new Promise((done) => setImmediate(done));
  assert.equal(result, 'timed-out');
});

test('disposal settles pending work immediately and ignores native completion', async (t) => {
  let resolve;
  let writes = 0;
  clipboard(t, { clipboard: { writeText: () => { writes += 1; return new Promise((done) => { resolve = done; }); } } });
  const controller = new AbortController();
  const result = writeClipboardText('text', { signal: controller.signal });
  controller.abort();
  assert.equal(await result, 'cancelled');
  resolve();
  assert.equal(await writeClipboardText('again', { signal: controller.signal }), 'cancelled');
  assert.equal(writes, 1);
});
