import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computed, isReadonly, ref } from 'vue';

const sizes = [
  { value: 'sm', label: '小', size: '.94rem' },
  { value: 'md', label: '中', size: '1rem' },
  { value: 'lg', label: '大', size: '1.12rem' },
];
const leadings = [
  { value: 'snug', label: '紧', leading: '1.7' },
  { value: 'cozy', label: '适中', leading: '1.9' },
  { value: 'loose', label: '松', leading: '2.15' },
];
const invalidValues = [undefined, null, '', 'unknown', 'SM', 'LG', 'COZY', '__proto__', 'toString', 0, false, [], {}, new String('lg'), Symbol('cozy')];
const typography = () => import('../src/utils/reading-typography.ts');

test('the typography catalogues expose the existing choices, labels, units and order', async () => {
  const { readingSizes, readingLeadings } = await typography();
  assert.deepEqual(readingSizes, sizes);
  assert.deepEqual(readingLeadings, leadings);
});

for (const size of sizes) {
  for (const leading of leadings) {
    test(`typography maps ${size.value} / ${leading.value} into only the two article variables`, async () => {
      const { readingTypography } = await typography();
      assert.deepEqual(readingTypography(size.value, leading.value), {
        '--bs-read-size': size.size, '--bs-read-leading': leading.leading,
      });
    });
  }
}

for (const [index, invalid] of invalidValues.entries()) {
  test(`invalid typography input ${index + 1} falls back independently without coercion`, async () => {
    const { readingTypography } = await typography();
    assert.deepEqual(readingTypography(invalid, 'loose'), { '--bs-read-size': '1rem', '--bs-read-leading': '2.15' });
    assert.deepEqual(readingTypography('sm', invalid), { '--bs-read-size': '.94rem', '--bs-read-leading': '1.9' });
    assert.deepEqual(readingTypography(invalid, invalid), { '--bs-read-size': '1rem', '--bs-read-leading': '1.9' });
  });
}

test('typography creates an independent style map without mutating its catalogues or inputs', async () => {
  const { readingSizes, readingLeadings, readingTypography } = await typography();
  const hostileInput = { toString() { assert.fail('unknown preferences must not be coerced'); } };
  const style = readingTypography(hostileInput, hostileInput);
  style['--bs-read-size'] = '50rem';
  assert.deepEqual(readingTypography(), { '--bs-read-size': '1rem', '--bs-read-leading': '1.9' });
  assert.deepEqual(readingSizes, sizes);
  assert.deepEqual(readingLeadings, leadings);
});

const SIZE_KEY = 'blackstar-read-size';
const LEADING_KEY = 'blackstar-read-leading';
let moduleId = 0;
const freshPrefs = async () => (await import(`../nuxt/composables/useReadingPrefs.ts?typography-test=${++moduleId}`)).useReadingPrefs;

const mockEnvironment = (t, options = {}) => {
  const originals = new Map(['window', 'document', 'ref', 'computed'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const stored = new Map(Object.entries(options.seed || {}));
  const reads = [];
  const writes = [];
  const dataset = {};
  globalThis.ref = ref;
  globalThis.computed = computed;
  const installBrowser = () => {
    globalThis.document = { documentElement: { dataset } };
    globalThis.window = {};
    Object.defineProperty(globalThis.window, 'localStorage', { get() {
      if (options.getterError) throw new DOMException('Storage blocked', 'SecurityError');
      return {
        getItem(key) {
          reads.push(key);
          if (options.readError || options.failedReads?.has(key)) throw new DOMException('Storage unavailable', 'SecurityError');
          return stored.get(key) ?? null;
        },
        setItem(key, value) {
          writes.push([key, value]);
          if (options.writeError) throw new DOMException('Storage full', 'QuotaExceededError');
          stored.set(key, value);
        },
      };
    } });
  };
  if (options.ssr) { delete globalThis.window; delete globalThis.document; }
  else installBrowser();
  t.after(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return { stored, reads, writes, dataset, installBrowser };
};

test('preference initialisation reads the two existing keys only once and shares its refs', async (t) => {
  const browser = mockEnvironment(t, { seed: { [SIZE_KEY]: 'lg', [LEADING_KEY]: 'loose' } });
  const useReadingPrefs = await freshPrefs();
  const first = useReadingPrefs();
  const second = useReadingPrefs();
  assert.equal(first.fontSize.value, 'md');
  assert.equal(first.leading.value, 'cozy');
  assert.equal(first.fontSize, second.fontSize);
  assert.equal(first.leading, second.leading);
  assert.deepEqual(browser.reads, []);
  assert.deepEqual(browser.dataset, {});
  first.init();
  assert.equal(second.fontSize.value, 'lg');
  assert.equal(second.leading.value, 'loose');
  assert.deepEqual(browser.dataset, { readSize: 'lg', readLeading: 'loose' });
  browser.stored.set(SIZE_KEY, 'sm');
  browser.stored.set(LEADING_KEY, 'snug');
  second.init();
  assert.equal(first.fontSize.value, 'lg');
  assert.equal(first.leading.value, 'loose');
  assert.deepEqual(browser.reads, [SIZE_KEY, LEADING_KEY]);
  assert.deepEqual(browser.writes, []);
});

for (const [size, leading, expectedSize, expectedLeading] of [
  [undefined, undefined, 'md', 'cozy'],
  ['SM', 'loose', 'md', 'loose'],
  ['sm', 'COZY', 'sm', 'cozy'],
  ['toString', '__proto__', 'md', 'cozy'],
]) {
  test(`initialisation validates stored size ${size} and leading ${leading} independently`, async (t) => {
    const browser = mockEnvironment(t, { seed: { [SIZE_KEY]: size, [LEADING_KEY]: leading } });
    const store = (await freshPrefs())();
    store.init();
    assert.equal(store.fontSize.value, expectedSize);
    assert.equal(store.leading.value, expectedLeading);
    assert.deepEqual(browser.dataset, { readSize: expectedSize, readLeading: expectedLeading });
    assert.deepEqual(browser.writes, []);
  });
}

for (const fault of ['readError', 'getterError']) {
  test(`initialisation tolerates ${fault}, applies defaults and still runs only once`, async (t) => {
    const options = { [fault]: true, seed: { [SIZE_KEY]: 'lg', [LEADING_KEY]: 'loose' } };
    const browser = mockEnvironment(t, options);
    const store = (await freshPrefs())();
    assert.doesNotThrow(store.init);
    assert.deepEqual(browser.dataset, { readSize: 'md', readLeading: 'cozy' });
    options[fault] = false;
    store.init();
    assert.equal(store.fontSize.value, 'md');
    assert.equal(store.leading.value, 'cozy');
    assert.equal(browser.reads.length, fault === 'readError' ? 2 : 0);
    assert.deepEqual(browser.writes, []);
  });
}

test('each valid setter reports success, saves only its original key and applies the shared preference', async (t) => {
  const browser = mockEnvironment(t);
  const useReadingPrefs = await freshPrefs();
  const store = useReadingPrefs();
  const companion = useReadingPrefs();
  for (const { value } of sizes) {
    assert.equal(store.setFontSize(value), true);
    assert.equal(companion.fontSize.value, value);
    assert.equal(companion.leading.value, 'cozy');
    assert.equal(browser.stored.get(SIZE_KEY), value);
    assert.deepEqual(browser.dataset, { readSize: value, readLeading: 'cozy' });
  }
  for (const { value } of leadings) {
    assert.equal(store.setLeading(value), true);
    assert.equal(companion.leading.value, value);
    assert.equal(companion.fontSize.value, 'lg');
    assert.equal(browser.stored.get(LEADING_KEY), value);
    assert.deepEqual(browser.dataset, { readSize: 'lg', readLeading: value });
  }
  assert.deepEqual(browser.writes, [
    ...sizes.map(({ value }) => [SIZE_KEY, value]),
    ...leadings.map(({ value }) => [LEADING_KEY, value]),
  ]);
});

for (const fault of ['writeError', 'getterError']) {
  test(`setters report ${fault} while keeping the current reading experience and can later save`, async (t) => {
    const options = { [fault]: true, seed: { [SIZE_KEY]: 'md', [LEADING_KEY]: 'cozy' } };
    const browser = mockEnvironment(t, options);
    const store = (await freshPrefs())();
    assert.equal(store.setFontSize('lg'), false);
    assert.equal(store.setLeading('loose'), false);
    assert.equal(store.fontSize.value, 'lg');
    assert.equal(store.leading.value, 'loose');
    assert.deepEqual(browser.dataset, { readSize: 'lg', readLeading: 'loose' });
    assert.equal(browser.stored.get(SIZE_KEY), 'md');
    assert.equal(browser.stored.get(LEADING_KEY), 'cozy');
    options[fault] = false;
    assert.equal(store.setFontSize('sm'), true);
    assert.equal(store.setLeading('snug'), true);
    assert.deepEqual(browser.dataset, { readSize: 'sm', readLeading: 'snug' });
    assert.equal(browser.stored.get(SIZE_KEY), 'sm');
    assert.equal(browser.stored.get(LEADING_KEY), 'snug');
  });
}

test('invalid setters preserve memory, the html dataset and disk without attempting a write', async (t) => {
  const browser = mockEnvironment(t, { seed: { [SIZE_KEY]: 'lg', [LEADING_KEY]: 'loose' } });
  const store = (await freshPrefs())();
  store.init();
  for (const invalid of invalidValues) {
    assert.equal(store.setFontSize(invalid), false);
    assert.equal(store.setLeading(invalid), false);
    assert.equal(store.fontSize.value, 'lg');
    assert.equal(store.leading.value, 'loose');
    assert.deepEqual(browser.dataset, { readSize: 'lg', readLeading: 'loose' });
  }
  assert.deepEqual(browser.writes, []);
  assert.deepEqual([...browser.stored], [[SIZE_KEY, 'lg'], [LEADING_KEY, 'loose']]);
});

test('SSR setters never mutate shared refs and SSR init does not consume the first client initialisation', async (t) => {
  const browser = mockEnvironment(t, { ssr: true, seed: { [SIZE_KEY]: 'sm', [LEADING_KEY]: 'snug' } });
  const useReadingPrefs = await freshPrefs();
  const store = useReadingPrefs();
  const nextRequest = useReadingPrefs();
  assert.equal(store.setFontSize('lg'), false);
  assert.equal(store.setLeading('loose'), false);
  assert.doesNotThrow(store.init);
  assert.equal(nextRequest.fontSize.value, 'md');
  assert.equal(nextRequest.leading.value, 'cozy');
  assert.deepEqual(browser.reads, []);
  assert.deepEqual(browser.writes, []);
  browser.installBrowser();
  store.init();
  assert.equal(nextRequest.fontSize.value, 'sm');
  assert.equal(nextRequest.leading.value, 'snug');
  assert.deepEqual(browser.dataset, { readSize: 'sm', readLeading: 'snug' });
});

test('whole-layout persistence is shared, read-only and unknown until the stored preferences are read', async (t) => {
  const browser = mockEnvironment(t);
  const useReadingPrefs = await freshPrefs();
  const store = useReadingPrefs();
  const companion = useReadingPrefs();
  assert.equal(store.persistence, companion.persistence);
  assert.equal(isReadonly(store.persistence), true);
  assert.equal(store.persistence.value, false);
  store.init();
  assert.equal(store.persistence.value, true, 'missing keys restore the same md/cozy defaults');
  assert.equal(companion.persistence.value, true);
  assert.deepEqual(browser.reads, [SIZE_KEY, LEADING_KEY]);
  assert.deepEqual(browser.writes, []);
});

test('a successful leading save cannot hide an earlier size failure, including after SPA reuse', async (t) => {
  const options = { seed: { [SIZE_KEY]: 'md', [LEADING_KEY]: 'cozy' } };
  const browser = mockEnvironment(t, options);
  const useReadingPrefs = await freshPrefs();
  const store = useReadingPrefs();
  store.init();
  assert.equal(store.persistence.value, true);
  options.writeError = true;
  assert.equal(store.setFontSize('lg'), false);
  assert.equal(store.persistence.value, false);
  options.writeError = false;
  assert.equal(store.setLeading('loose'), true);
  assert.equal(store.persistence.value, false);
  const reused = useReadingPrefs();
  reused.init();
  assert.equal(reused.fontSize.value, 'lg');
  assert.equal(reused.leading.value, 'loose');
  assert.equal(reused.persistence, store.persistence);
  assert.equal(reused.persistence.value, false);
  assert.equal(reused.setFontSize('lg'), true, 'retrying the unchanged in-memory size must confirm its snapshot');
  assert.equal(store.persistence.value, true);
  assert.deepEqual(browser.reads, [SIZE_KEY, LEADING_KEY], 'setters never read back to verify a write');
  assert.equal(browser.stored.get(SIZE_KEY), 'lg');
  assert.equal(browser.stored.get(LEADING_KEY), 'loose');
});

test('a successful size save cannot hide an earlier leading failure', async (t) => {
  const options = {};
  const browser = mockEnvironment(t, options);
  const store = (await freshPrefs())();
  store.init();
  options.writeError = true;
  assert.equal(store.setLeading('loose'), false);
  options.writeError = false;
  assert.equal(store.setFontSize('sm'), true);
  assert.equal(store.persistence.value, false);
  assert.equal(store.setLeading('loose'), true);
  assert.equal(store.persistence.value, true);
  assert.deepEqual(browser.reads, [SIZE_KEY, LEADING_KEY]);
});

for (const fault of ['readError', 'getterError']) {
  test(`unknown ${fault} snapshots need both successful saves before the layout is confirmed`, async (t) => {
    const options = { [fault]: true };
    const browser = mockEnvironment(t, options);
    const useReadingPrefs = await freshPrefs();
    const store = useReadingPrefs();
    store.init();
    assert.equal(store.persistence.value, false);
    options[fault] = false;
    assert.equal(store.setFontSize('md'), true);
    assert.equal(store.persistence.value, false);
    const reused = useReadingPrefs();
    reused.init();
    assert.equal(reused.persistence.value, false, 'SPA reuse must not turn an unread snapshot into a confirmed one');
    assert.equal(reused.setLeading('cozy'), true);
    assert.equal(store.persistence.value, true);
    assert.equal(browser.reads.length, fault === 'readError' ? 2 : 0);
  });
}

test('invalid stored choices stay unconfirmed until that preference is successfully saved', async (t) => {
  const browser = mockEnvironment(t, { seed: { [SIZE_KEY]: 'unknown', [LEADING_KEY]: 'cozy' } });
  const store = (await freshPrefs())();
  store.init();
  assert.equal(store.fontSize.value, 'md');
  assert.equal(store.persistence.value, false);
  assert.equal(store.setFontSize('md'), true);
  assert.equal(store.persistence.value, true);
  assert.deepEqual(browser.reads, [SIZE_KEY, LEADING_KEY]);
});

test('a rejected redundant save preserves an already confirmed and recoverable layout', async (t) => {
  const options = {};
  mockEnvironment(t, options);
  const store = (await freshPrefs())();
  store.init();
  options.writeError = true;
  assert.equal(store.setFontSize('md'), false);
  assert.equal(store.setLeading('cozy'), false);
  assert.equal(store.persistence.value, true);
  assert.equal(store.setLeading('loose'), false);
  assert.equal(store.persistence.value, false);
  assert.equal(store.setLeading('cozy'), false);
  assert.equal(store.persistence.value, true, 'returning to the known stored value is still recoverable');
});

test('SSR setters preserve the existing shared preferences and their confirmation snapshots', async (t) => {
  const browser = mockEnvironment(t);
  const store = (await freshPrefs())();
  store.init();
  assert.equal(store.setFontSize('lg'), true);
  assert.equal(store.setLeading('loose'), true);
  delete globalThis.window;
  delete globalThis.document;
  assert.equal(store.setFontSize('sm'), false);
  assert.equal(store.setLeading('snug'), false);
  store.init();
  assert.equal(store.fontSize.value, 'lg');
  assert.equal(store.leading.value, 'loose');
  browser.installBrowser();
  assert.equal(store.persistence.value, true);
});

test('one shared reading session recovers from a partial read failure and failed saves without reinitialising', async (t) => {
  const options = { ssr: true, failedReads: new Set([SIZE_KEY]), seed: { [SIZE_KEY]: 'lg', [LEADING_KEY]: 'loose' } };
  const browser = mockEnvironment(t, options);
  const useReadingPrefs = await freshPrefs();
  const store = useReadingPrefs();
  const companion = useReadingPrefs();
  assert.equal(store.persistence.value, false);
  store.init();
  assert.equal(store.setFontSize('lg'), false);
  assert.equal(store.setLeading('loose'), false);
  assert.equal(companion.fontSize.value, 'md');
  assert.equal(companion.leading.value, 'cozy');
  assert.equal(store.persistence.value, false);
  browser.installBrowser();
  store.init();
  assert.equal(companion.fontSize.value, 'md');
  assert.equal(companion.leading.value, 'loose');
  assert.equal(store.persistence.value, false);
  assert.deepEqual(browser.dataset, { readSize: 'md', readLeading: 'loose' });
  options.failedReads.clear();
  options.writeError = true;
  assert.equal(store.setFontSize('lg'), false);
  assert.equal(store.setLeading('snug'), false);
  assert.deepEqual(browser.dataset, { readSize: 'lg', readLeading: 'snug' });
  assert.equal(browser.stored.get(LEADING_KEY), 'loose');
  assert.equal(store.persistence.value, false);
  options.writeError = false;
  assert.equal(store.setFontSize('sm'), true);
  assert.equal(store.persistence.value, false);
  assert.equal(store.setLeading('cozy'), true);
  assert.equal(companion.persistence.value, true);
  const savedWrites = browser.writes.length;
  assert.equal(store.setFontSize('not-a-size'), false);
  assert.equal(store.setLeading('not-a-leading'), false);
  assert.equal(browser.writes.length, savedWrites);
  assert.equal(store.persistence.value, true);
  assert.deepEqual(browser.dataset, { readSize: 'sm', readLeading: 'cozy' });
  companion.init();
  assert.equal(store.fontSize.value, 'sm');
  assert.equal(store.leading.value, 'cozy');
  assert.deepEqual(browser.reads, [SIZE_KEY, LEADING_KEY]);
  assert.equal(browser.stored.get(SIZE_KEY), 'sm');
  assert.equal(browser.stored.get(LEADING_KEY), 'cozy');
});
