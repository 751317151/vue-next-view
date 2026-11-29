import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useExcerpts } from '../nuxt/composables/useExcerpts.ts';

const STORAGE_KEY = 'blackstar-excerpts';

const cachedExcerpt = (id, overrides = {}) => ({
  id, slug: 'warm-story', title: '窗边的小故事', text: '把喜欢的句子夹进书里。', at: 1730000000000,
  ...overrides,
});

const entry = (text = '第一句值得留下的话。', overrides = {}) => ({
  slug: 'warm-story', title: '窗边的小故事', text, ...overrides,
});

const mockEnvironment = (t, options = {}) => {
  const originals = new Map(['window', 'useState'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const states = new Map();
  let stored = options.raw ?? (options.cached ? JSON.stringify(options.cached) : null);
  let reads = 0;
  let writes = 0;
  globalThis.useState = (key, init) => {
    if (!states.has(key)) states.set(key, { value: init() });
    return states.get(key);
  };
  if (options.ssr) {
    delete globalThis.window;
  } else {
    globalThis.window = { localStorage: {
      getItem(key) {
        assert.equal(key, STORAGE_KEY);
        reads += 1;
        if (options.readError) throw new DOMException('Storage is unavailable', 'SecurityError');
        return stored;
      },
      setItem(key, value) {
        assert.equal(key, STORAGE_KEY);
        writes += 1;
        if (options.writeError) throw new DOMException('Storage is full', 'QuotaExceededError');
        stored = value;
      },
    } };
  }
  t.after(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return {
    get stored() { return stored === null ? [] : JSON.parse(stored); },
    get raw() { return stored; },
    get reads() { return reads; },
    get writes() { return writes; },
  };
};

test('hydrates, shares session state, and persists additions, removals, and clearing', (t) => {
  const initial = cachedExcerpt('initial');
  const storage = mockEnvironment(t, { cached: [initial] });
  const excerpts = useExcerpts();
  const shelf = useExcerpts();
  assert.equal(excerpts.ready.value, false);
  excerpts.hydrate();
  assert.equal(excerpts.ready.value, true);
  assert.deepEqual(excerpts.items.value, [initial]);
  assert.equal(shelf.items, excerpts.items);
  assert.equal(shelf.ready, excerpts.ready);
  assert.equal(shelf.persisted, excerpts.persisted);

  const added = excerpts.add(entry('  留下这句\n  小小的愿望。  ', { headingId: 'wish', headingText: '一枚心愿' }));
  assert.equal(added.text, '留下这句 小小的愿望。');
  assert.equal(added.headingId, 'wish');
  assert.equal(added.headingText, '一枚心愿');
  assert.equal(typeof added.id, 'string');
  assert.equal(typeof added.at, 'number');
  assert.deepEqual(storage.stored, [added, initial]);
  assert.equal(excerpts.persisted.value, true);
  assert.deepEqual(shelf.forSlug('warm-story'), [added, initial]);
  assert.deepEqual(shelf.forSlug('another-story'), []);
  shelf.remove(initial.id);
  assert.deepEqual(excerpts.items.value, [added]);
  assert.deepEqual(storage.stored, [added]);
  shelf.clear();
  assert.deepEqual(excerpts.items.value, []);
  assert.deepEqual(storage.stored, []);
  assert.equal(storage.reads, 4, 'one hydration plus raw write guards must not reload stale records into the session');
});

test('adding before explicit hydration retains the valid initial cache', (t) => {
  const initial = cachedExcerpt('initial');
  const storage = mockEnvironment(t, { cached: [initial] });
  const excerpts = useExcerpts();
  const added = excerpts.add(entry());
  assert.equal(excerpts.ready.value, true);
  assert.deepEqual(excerpts.items.value, [added, initial]);
  assert.deepEqual(storage.stored, [added, initial]);
  excerpts.hydrate();
  assert.deepEqual(excerpts.items.value, [added, initial]);
  assert.equal(storage.reads, 2);
});

test('removing before explicit hydration retains the other valid cached entries', (t) => {
  const first = cachedExcerpt('first');
  const second = cachedExcerpt('second');
  const storage = mockEnvironment(t, { cached: [first, second] });
  const excerpts = useExcerpts();
  excerpts.remove(first.id);
  assert.equal(excerpts.ready.value, true);
  assert.deepEqual(excerpts.items.value, [second]);
  assert.deepEqual(storage.stored, [second]);
  excerpts.hydrate();
  assert.deepEqual(excerpts.items.value, [second]);
  assert.equal(storage.reads, 2);
});

test('rejected writes retain every new excerpt through consecutive additions and removals', (t) => {
  const storage = mockEnvironment(t, { writeError: true });
  const excerpts = useExcerpts();
  const first = excerpts.add(entry('第一句只留在本次会话。'));
  const second = excerpts.add(entry('第二句也不能覆盖第一句。'));
  const third = excerpts.add(entry('第三句和前两句一起保留。'));
  assert.deepEqual(excerpts.items.value, [third, second, first]);
  assert.equal(excerpts.persisted.value, false);
  excerpts.remove(second.id);
  assert.deepEqual(excerpts.items.value, [third, first]);
  assert.equal(excerpts.persisted.value, false);
  useExcerpts().hydrate();
  assert.deepEqual(excerpts.items.value, [third, first]);
  assert.deepEqual(storage.stored, []);
  assert.equal(storage.reads, 5);
  assert.equal(storage.writes, 4);
});

test('rejected writes never resurrect removed cached excerpts or discard in-memory additions', (t) => {
  const initial = cachedExcerpt('initial');
  const storage = mockEnvironment(t, { cached: [initial], writeError: true });
  const excerpts = useExcerpts();
  const first = excerpts.add(entry('第一句新加入的摘抄。'));
  excerpts.remove(initial.id);
  const second = excerpts.add(entry('第二句新加入的摘抄。'));
  assert.deepEqual(excerpts.items.value, [second, first]);
  excerpts.remove(first.id);
  assert.deepEqual(excerpts.items.value, [second]);
  assert.deepEqual(storage.stored, [initial], 'the persisted cache intentionally stays stale while writes fail');
  assert.equal(storage.reads, 5);
});

test('clearing before hydration stays empty even when the stale cache cannot be overwritten', (t) => {
  const initial = cachedExcerpt('initial');
  const storage = mockEnvironment(t, { cached: [initial], writeError: true });
  const excerpts = useExcerpts();
  excerpts.clear();
  excerpts.hydrate();
  assert.equal(excerpts.ready.value, true);
  assert.deepEqual(excerpts.items.value, []);
  const added = excerpts.add(entry());
  assert.deepEqual(excerpts.items.value, [added]);
  assert.deepEqual(storage.stored, [initial]);
  assert.equal(storage.reads, 3);
});

test('a later successful write saves the entire in-memory collection and clears the warning', (t) => {
  const options = { writeError: true };
  const storage = mockEnvironment(t, options);
  const excerpts = useExcerpts();
  const first = excerpts.add(entry('第一句在暂存时留下。'));
  assert.equal(excerpts.persisted.value, false);
  options.writeError = false;
  const second = excerpts.add(entry('第二句与第一句一起重新保存。'));
  assert.deepEqual(storage.stored, [second, first]);
  assert.equal(excerpts.persisted.value, true);
  options.writeError = true;
  excerpts.remove(first.id);
  assert.equal(excerpts.persisted.value, false);
  options.writeError = false;
  excerpts.clear();
  assert.deepEqual(storage.stored, []);
  assert.equal(excerpts.persisted.value, true);
});

test('unreadable initial storage supports session mutations without ever overwriting unread old data', (t) => {
  const initial = cachedExcerpt('unread-old');
  const options = { readError: true, cached: [initial] };
  const storage = mockEnvironment(t, options);
  const excerpts = useExcerpts();
  const first = excerpts.add(entry('第一句在读取失败后留下。'));
  const second = excerpts.add(entry('第二句也在会话里留下。'));
  excerpts.remove(first.id);
  assert.deepEqual(excerpts.items.value, [second]);
  assert.deepEqual(storage.stored, [initial]);
  options.readError = false;
  assert.equal(excerpts.replace(excerpts.items.value), false);
  assert.deepEqual(excerpts.items.value, [second]);
  assert.equal(excerpts.storageStatus(), 'unreadable');
  assert.equal(excerpts.persisted.value, false);
  assert.equal(storage.writes, 0);
  assert.equal(storage.reads, 1);
});

test('a fully unavailable storage API keeps shared in-memory additions and deletions working', (t) => {
  const storage = mockEnvironment(t, { readError: true, writeError: true });
  const excerpts = useExcerpts();
  const shelf = useExcerpts();
  const first = excerpts.add(entry('第一句不依赖本地存储。'));
  const second = shelf.add(entry('第二句也不依赖本地存储。'));
  shelf.remove(first.id);
  const third = excerpts.add(entry('删除之后继续增加第三句。'));
  assert.deepEqual(shelf.items.value, [third, second]);
  shelf.clear();
  assert.deepEqual(excerpts.items.value, []);
  assert.equal(storage.reads, 1);
});

test('keeps the eighty-item and four-hundred-character limits while rejecting short text', (t) => {
  const initial = Array.from({ length: 85 }, (_, index) => cachedExcerpt('cached-' + index));
  const storage = mockEnvironment(t, { cached: initial });
  const excerpts = useExcerpts();
  excerpts.hydrate();
  assert.equal(excerpts.items.value.length, 80);
  assert.equal(excerpts.add(entry('  短  ')), null);
  assert.equal(storage.writes, 0);
  const added = excerpts.add(entry('长'.repeat(450)));
  assert.equal(added.text.length, 400);
  assert.equal(excerpts.items.value.length, 80);
  assert.deepEqual(excerpts.items.value, [added, ...initial.slice(0, 79)]);
  assert.deepEqual(storage.stored, excerpts.items.value);
});

test('filters malformed cached entries before preserving the valid ones during mutations', (t) => {
  const initial = cachedExcerpt('valid');
  mockEnvironment(t, { cached: [
    null, false, {}, cachedExcerpt('bad-time', { at: 'yesterday' }),
    cachedExcerpt('bad-text', { text: 42 }), cachedExcerpt(42),
    cachedExcerpt('bad-slug', { slug: null }), cachedExcerpt('bad-title', { title: null }), initial,
  ] });
  const excerpts = useExcerpts();
  const added = excerpts.add(entry());
  assert.deepEqual(excerpts.items.value, [added, initial]);
});

for (const raw of ['not valid JSON', '{"id":"not-an-array"}', 'null', '']) {
  test('invalid stored JSON supports a working session while protecting the original value: ' + JSON.stringify(raw), (t) => {
    const storage = mockEnvironment(t, { raw });
    const excerpts = useExcerpts();
    const added = excerpts.add(entry());
    assert.deepEqual(excerpts.items.value, [added]);
    assert.equal(storage.raw, raw);
    assert.equal(excerpts.persisted.value, false);
    assert.equal(excerpts.storageStatus(), 'unreadable');
    assert.equal(storage.writes, 0);
    assert.equal(storage.reads, 1);
  });
}

test('SSR keeps the existing no-browser return contract without hydrating or throwing', (t) => {
  mockEnvironment(t, { ssr: true });
  const excerpts = useExcerpts();
  assert.equal(excerpts.hydrate(), undefined);
  assert.equal(excerpts.ready.value, false);
  assert.equal(excerpts.add(entry()), null);
  assert.equal(excerpts.remove('missing'), undefined);
  assert.equal(excerpts.clear(), undefined);
  assert.deepEqual(excerpts.items.value, []);
  assert.deepEqual(excerpts.forSlug('warm-story'), []);
  assert.equal(excerpts.ready.value, false);
});
