import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connectReaderSync } from '../nuxt/utils/reader-sync.ts';

function environment() {
  const browser = new EventTarget();
  const document = new EventTarget();
  const local = {};
  const session = {};
  browser.localStorage = local;
  document.visibilityState = 'visible';
  const calls = { trail: 0, stars: 0, excerpts: 0 };
  const connection = connectReaderSync(browser, document, Object.fromEntries(Object.keys(calls).map((key) => [key, () => calls[key]++])));
  const storage = (key, storageArea = local) => browser.dispatchEvent(Object.assign(new Event('storage'), { key, storageArea, newValue: 'ignored-old-snapshot' }));
  return { browser, document, local, session, calls, connection, storage };
}

test('only known own localStorage keys notify the corresponding drawer', () => {
  const env = environment();
  assert.deepEqual(env.calls, { trail: 0, stars: 0, excerpts: 0 });
  for (const key of ['other-key', '__proto__', 'toString']) env.storage(key);
  env.storage('trail', env.session);
  env.storage('stars', null);
  assert.deepEqual(env.calls, { trail: 0, stars: 0, excerpts: 0 });
  env.storage('stars');
  assert.deepEqual(env.calls, { trail: 0, stars: 1, excerpts: 0 });
  env.storage(null);
  assert.deepEqual(env.calls, { trail: 1, stars: 2, excerpts: 1 });
  env.connection.disconnect();
});

test('returning to a visible document rechecks all drawers; hidden visibility changes stay quiet', () => {
  const { browser, document, calls, connection } = environment();
  document.visibilityState = 'hidden';
  document.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(calls, { trail: 0, stars: 0, excerpts: 0 });
  document.visibilityState = 'visible';
  document.dispatchEvent(new Event('visibilitychange'));
  browser.dispatchEvent(new Event('focus'));
  browser.dispatchEvent(new Event('pageshow'));
  connection.syncAll();
  assert.deepEqual(calls, { trail: 4, stars: 4, excerpts: 4 });
  connection.disconnect();
});

test('a blocked storage getter asks drawers to surface their read problem', () => {
  const env = environment();
  Object.defineProperty(env.browser, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } });
  env.storage('trail');
  assert.deepEqual(env.calls, { trail: 1, stars: 1, excerpts: 1 });
  env.connection.disconnect();
});

test('disconnect removes every owned event listener and repeated cleanup is harmless', () => {
  const env = environment();
  env.connection.disconnect();
  env.connection.disconnect();
  env.storage('trail');
  env.storage(null);
  env.browser.dispatchEvent(new Event('focus'));
  env.browser.dispatchEvent(new Event('pageshow'));
  env.document.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(env.calls, { trail: 0, stars: 0, excerpts: 0 });
});
