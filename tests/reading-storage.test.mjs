import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useReadingTrail } from '../nuxt/composables/useReadingTrail.ts';
import { useStarJar } from '../nuxt/composables/useStarJar.ts';
import { useExcerpts } from '../nuxt/composables/useExcerpts.ts';

const story = (slug) => ({ slug, title: '窗边的小故事：' + slug, emoji: '🌟', category: '生活' });
// JSON storage omits optional properties whose in-memory value is undefined.
const serialized = (value) => JSON.parse(JSON.stringify(value));
const collections = [
  {
    name: 'reading trail', key: 'blackstar-reading-trail', limit: 24, field: 'items', hook: useReadingTrail,
    entry: (id) => ({ ...story(id), progress: 0.6, at: 1730000000000, headingId: 'window', headingText: '窗边' }),
    id: (item) => item.slug,
    add(store, id) { store.track({ ...story(id), progress: 0.2 }); return store.items.value[0]; },
  },
  {
    name: 'star jar', key: 'blackstar-star-jar', limit: 60, field: 'stars', hook: useStarJar,
    entry: (id) => ({ ...story(id), savedAt: 1730000000000 }),
    id: (item) => item.slug,
    add(store, id) { store.collect(story(id)); return store.stars.value[0]; },
  },
  {
    name: 'excerpts', key: 'blackstar-excerpts', limit: 80, field: 'items', hook: useExcerpts,
    entry: (id) => ({ id, slug: 'warm-story', title: '窗边的小故事', text: '把喜欢的句子好好夹进书里。', at: 1730000000000 }),
    id: (item) => item.id,
    add(store, id) { return store.add({ slug: id, title: '窗边的小故事', text: '在新的会话里也留下这句话。' }); },
  },
];

const mockEnvironment = (t, options = {}) => {
  const originals = new Map(['window', 'useState'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const states = new Map();
  const stored = new Map([
    ...Object.entries(options.seed ?? {}).map(([key, value]) => [key, JSON.stringify(value)]),
    ...Object.entries(options.rawSeed ?? {}),
  ]);
  const reads = new Map();
  const writes = new Map();
  let storageAccesses = 0;
  globalThis.useState = (key, init) => {
    if (!states.has(key)) states.set(key, { value: init() });
    return states.get(key);
  };
  if (options.ssr) {
    delete globalThis.window;
  } else {
    const storage = {
      getItem(key) {
        reads.set(key, (reads.get(key) ?? 0) + 1);
        if (options.readError) throw new DOMException('Storage unavailable', 'SecurityError');
        return stored.get(key) ?? null;
      },
      setItem(key, value) {
        writes.set(key, (writes.get(key) ?? 0) + 1);
        if (options.writeError || options.failedKeys?.has(key)) throw new DOMException('Storage full', 'QuotaExceededError');
        stored.set(key, value);
      },
    };
    globalThis.window = {};
    Object.defineProperty(globalThis.window, 'localStorage', { get() {
      storageAccesses += 1;
      if (options.getterError) throw new DOMException('Storage blocked', 'SecurityError');
      return storage;
    } });
  }
  t.after(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return {
    read: (key) => JSON.parse(stored.get(key) ?? '[]'),
    raw: (key) => stored.get(key) ?? null,
    setRaw(key, value) { if (value === null) stored.delete(key); else stored.set(key, value); },
    reads: (key) => reads.get(key) ?? 0,
    writes: (key) => writes.get(key) ?? 0,
    get storageAccesses() { return storageAccesses; },
  };
};

for (const config of collections) {
  const list = (store) => store[config.field].value;

  test(config.name + ': replacement clones restored entries, caps capacity, and shares the result', (t) => {
    const storage = mockEnvironment(t, { seed: { [config.key]: [config.entry('old')] } });
    const store = config.hook();
    const companion = config.hook();
    const restored = Array.from({ length: config.limit + 3 }, (_, index) => config.entry('restored-' + index));
    assert.equal(store.replace(restored), true);
    assert.equal(store.ready.value, true);
    assert.equal(store.persisted.value, true);
    assert.equal(companion[config.field], store[config.field]);
    assert.equal(companion.ready, store.ready);
    assert.equal(companion.persisted, store.persisted);
    assert.deepEqual(list(store), restored.slice(0, config.limit));
    assert.notEqual(list(store), restored);
    assert.notEqual(list(store)[0], restored[0]);
    restored[0].title = '不能穿透到书桌的外部改动';
    restored.push(config.entry('extra'));
    assert.notEqual(list(store)[0].title, restored[0].title);
    assert.equal(list(store).length, config.limit);
    assert.deepEqual(storage.read(config.key), serialized(list(store)));
    companion.hydrate();
    assert.equal(storage.reads(config.key), 2, 'one hydration and one read-only write guard');
    assert.equal(storage.writes(config.key), 1);
    assert.equal(companion.replace([]), true);
    assert.deepEqual(list(store), []);
    assert.deepEqual(storage.read(config.key), []);
  });

  test(config.name + ': failed restore retains session changes and later saves the entire collection', (t) => {
    const old = config.entry('old');
    const options = { seed: { [config.key]: [old] }, writeError: true };
    const storage = mockEnvironment(t, options);
    const store = config.hook();
    const companion = config.hook();
    const first = config.entry('restored-first');
    const second = config.entry('restored-second');
    assert.equal(store.replace([first, second]), false);
    assert.equal(store.persisted.value, false);
    companion.remove(config.id(first));
    const added = config.add(store, 'new-first');
    companion.hydrate();
    assert.deepEqual(list(companion), [added, second]);
    assert.deepEqual(storage.read(config.key), [old]);
    assert.equal(storage.reads(config.key), 4, 'write guards read raw values but never hydrate the stale cache into session state');
    options.writeError = false;
    const final = config.add(companion, 'new-second');
    assert.deepEqual(list(store), [final, added, second]);
    assert.deepEqual(storage.read(config.key), serialized(list(store)));
    assert.equal(store.persisted.value, true);
  });

  test(config.name + ': an initially blocked getter never authorizes overwriting unread old data after recovery', (t) => {
    const old = config.entry('unread-old');
    const options = { getterError: true, seed: { [config.key]: [old] } };
    const storage = mockEnvironment(t, options);
    const store = config.hook();
    const restored = config.entry('restored');
    assert.equal(store.replace([restored]), false);
    assert.equal(store.ready.value, true);
    const companion = config.hook();
    const added = config.add(companion, 'first-added');
    store.remove(config.id(restored));
    assert.deepEqual(list(store), [added]);
    assert.equal(companion.persisted.value, false);
    assert.equal(storage.reads(config.key), 0, 'the property getter fails before getItem is reached');
    assert.equal(storage.storageAccesses, 1, 'unknown initial data stays protected without repeated hydration');
    options.getterError = false;
    const next = config.add(store, 'second-added');
    assert.deepEqual(list(store), [next, added]);
    assert.deepEqual(storage.read(config.key), [old]);
    assert.equal(store.persisted.value, false);
    assert.equal(store.storageStatus(), 'unreadable');
    assert.equal(storage.writes(config.key), 0);
    assert.equal(storage.reads(config.key), 0, 'recovering the API must not reload stale disk data');
  });

  test(config.name + ': addition before explicit hydration preserves the existing cache', (t) => {
    const old = config.entry('old');
    const storage = mockEnvironment(t, { seed: { [config.key]: [old] } });
    const store = config.hook();
    const added = config.add(store, 'new');
    assert.deepEqual(list(store), [added, old]);
    assert.deepEqual(storage.read(config.key), serialized([added, old]));
    assert.equal(store.ready.value, true);
    assert.equal(storage.reads(config.key), 2);
  });

  test(config.name + ': removal before explicit hydration preserves other cached entries', (t) => {
    const first = config.entry('first');
    const second = config.entry('second');
    const storage = mockEnvironment(t, { seed: { [config.key]: [first, second] } });
    const store = config.hook();
    store.remove(config.id(first));
    assert.deepEqual(list(store), [second]);
    assert.deepEqual(storage.read(config.key), serialized([second]));
    assert.equal(store.ready.value, true);
    assert.equal(storage.reads(config.key), 2);
  });

  test(config.name + ': a failed clear before hydration never revives the old cache', (t) => {
    const old = config.entry('old');
    const storage = mockEnvironment(t, { seed: { [config.key]: [old] }, writeError: true });
    const store = config.hook();
    store.clear();
    config.hook().hydrate();
    assert.deepEqual(list(store), []);
    const added = config.add(store, 'new');
    assert.deepEqual(list(store), [added]);
    assert.deepEqual(storage.read(config.key), [old]);
    assert.equal(store.persisted.value, false);
    assert.equal(storage.reads(config.key), 3);
  });

  test(config.name + ': unreadable storage allows consecutive changes without repeated hydration', (t) => {
    const old = config.entry('unread-old');
    const options = { readError: true, seed: { [config.key]: [old] } };
    const storage = mockEnvironment(t, options);
    const store = config.hook();
    const first = config.add(store, 'first');
    const second = config.add(config.hook(), 'second');
    store.remove(config.id(first));
    assert.deepEqual(list(store), [second]);
    assert.deepEqual(storage.read(config.key), [old]);
    options.readError = false;
    assert.equal(store.replace(list(store)), false, 'a recovered API does not prove the original contents were read');
    assert.equal(store.storageStatus(), 'unreadable');
    assert.equal(store.persisted.value, false);
    assert.equal(storage.writes(config.key), 0);
    assert.equal(storage.reads(config.key), 1);
  });

  test(config.name + ': SSR replacement and mutations are no-ops and do not mark state ready', (t) => {
    const storage = mockEnvironment(t, { ssr: true });
    const store = config.hook();
    const old = config.entry('server-owned');
    store[config.field].value = [old];
    assert.equal(store.replace([config.entry('restored')]), false);
    assert.equal(store.hydrate(), undefined);
    config.add(store, 'added');
    store.remove(config.id(old));
    store.clear();
    assert.deepEqual(list(store), [old]);
    assert.equal(store.ready.value, false);
    assert.equal(store.persisted.value, true);
    assert.equal(store.storageStatus(), 'unreadable');
    assert.equal(storage.storageAccesses, 0);
  });

  test(config.name + ': external changes block every write while preserving independent session mutations', (t) => {
    const old = config.entry('old');
    const outside = config.entry('other-tab');
    const storage = mockEnvironment(t, { seed: { [config.key]: [old] } });
    const store = config.hook();
    store.hydrate();
    assert.equal(store.storageStatus(), 'unchanged');
    storage.setRaw(config.key, JSON.stringify([outside]));
    assert.equal(config.hook().storageStatus(), 'changed');
    const added = config.add(store, 'session-new');
    assert.deepEqual(list(store), [added, old]);
    assert.equal(store.persisted.value, false);
    store.remove(config.id(old));
    assert.deepEqual(list(store), [added]);
    const restored = config.entry('session-restored');
    assert.equal(config.hook().replace([restored, ...list(store)]), false);
    assert.deepEqual(list(store), [restored, added]);
    store.clear();
    assert.deepEqual(list(store), []);
    assert.deepEqual(storage.read(config.key), [outside]);
    assert.equal(storage.writes(config.key), 0);
    assert.equal(store.storageStatus(), 'changed');
  });

  test(config.name + ': changes to other keys do not block its own writes', (t) => {
    const old = config.entry('old');
    const storage = mockEnvironment(t, { seed: { [config.key]: [old] } });
    const store = config.hook();
    store.hydrate();
    const otherKey = collections.find((item) => item.key !== config.key).key;
    const outsideRaw = '[{"external":"untouched"}]';
    storage.setRaw(otherKey, outsideRaw);
    assert.equal(store.storageStatus(), 'unchanged');
    const added = config.add(store, 'new');
    assert.deepEqual(storage.read(config.key), serialized([added, old]));
    assert.equal(store.persisted.value, true);
    assert.equal(storage.raw(otherKey), outsideRaw);
    assert.equal(store.storageStatus(), 'unchanged', 'a successful write advances the shared baseline');
    assert.equal(config.hook().replace(list(store)), true);
  });

  for (const failure of ['getterError', 'readError']) {
    test(config.name + ': a later ' + failure + ' can recover when the known baseline remains unchanged', (t) => {
      const old = config.entry('old');
      const options = { seed: { [config.key]: [old] } };
      const storage = mockEnvironment(t, options);
      const store = config.hook();
      store.hydrate();
      options[failure] = true;
      assert.equal(store.storageStatus(), 'unreadable');
      const added = config.add(store, 'session-new');
      assert.equal(store.persisted.value, false);
      assert.deepEqual(storage.read(config.key), [old]);
      options[failure] = false;
      assert.equal(store.storageStatus(), 'unchanged');
      assert.equal(config.hook().replace(list(store)), true);
      assert.deepEqual(storage.read(config.key), serialized([added, old]));
      assert.equal(store.persisted.value, true);
    });
  }

  test(config.name + ': restoring the exact original raw value after quota and external failures saves the full session', (t) => {
    const old = config.entry('old');
    const originalRaw = ' \n' + JSON.stringify([old]) + '\n';
    const options = { rawSeed: { [config.key]: originalRaw }, writeError: true };
    const storage = mockEnvironment(t, options);
    const store = config.hook();
    store.hydrate();
    assert.equal(store.storageStatus(), 'unchanged', 'the baseline is the raw string rather than reserialized objects');
    const first = config.add(store, 'first');
    assert.equal(store.persisted.value, false);
    assert.equal(storage.raw(config.key), originalRaw);
    storage.setRaw(config.key, JSON.stringify([config.entry('outside')]));
    options.writeError = false;
    const second = config.add(store, 'second');
    assert.equal(store.storageStatus(), 'changed');
    assert.equal(store.persisted.value, false);
    storage.setRaw(config.key, originalRaw);
    assert.equal(config.hook().storageStatus(), 'unchanged');
    assert.equal(store.replace(list(store)), true);
    assert.deepEqual(storage.read(config.key), serialized([second, first, old]));
    assert.equal(store.persisted.value, true);
  });

  for (const raw of ['not JSON', 'null', '{}', '']) {
    test(config.name + ': invalid original JSON remains protected: ' + JSON.stringify(raw), (t) => {
      const storage = mockEnvironment(t, { rawSeed: { [config.key]: raw } });
      const store = config.hook();
      store.hydrate();
      assert.equal(store.ready.value, true);
      assert.equal(store.persisted.value, false);
      assert.equal(store.storageStatus(), 'unreadable');
      const added = config.add(store, 'session-only');
      assert.deepEqual(list(store), [added]);
      assert.equal(config.hook().replace(list(store)), false);
      assert.equal(storage.raw(config.key), raw);
      assert.equal(storage.reads(config.key), 1);
      assert.equal(storage.writes(config.key), 0);
    });
  }

  test(config.name + ': a clean tab receives the latest whole snapshot without writing it back', (t) => {
    const old = config.entry('old');
    const next = config.entry('new-window');
    const storage = mockEnvironment(t, { seed: { [config.key]: [old] } });
    const store = config.hook();
    const companion = config.hook();
    store.hydrate();
    storage.setRaw(config.key, JSON.stringify([next]));
    assert.equal(store.syncFromStorage(), 'updated');
    assert.deepEqual(list(companion), [next]);
    assert.equal(store.persisted.value, true);
    assert.equal(companion.received.value, 1);
    assert.equal(store.syncIssue.value, '');
    assert.equal(storage.writes(config.key), 0);
    assert.equal(store.syncFromStorage(), 'unchanged');
    assert.equal(store.received.value, 1, 'repeated focus/storage notifications do not replay the receipt');
    const added = config.add(companion, 'after-sync');
    assert.deepEqual(storage.read(config.key), serialized([added, next]), 'received snapshots advance the write baseline');
  });

  for (const empty of [null, '[]']) {
    test(config.name + ': receiving deletion never unions the removed records back in: ' + empty, (t) => {
      const storage = mockEnvironment(t, { seed: { [config.key]: [config.entry('deleted')] } });
      const store = config.hook();
      store.hydrate();
      storage.setRaw(config.key, empty);
      assert.equal(store.syncFromStorage(), 'updated');
      assert.deepEqual(list(store), []);
      assert.equal(storage.raw(config.key), empty);
      assert.equal(storage.writes(config.key), 0);
      assert.equal(store.persisted.value, true);
    });
  }

  test(config.name + ': a failed local deletion stays deleted when another tab changes the disk', (t) => {
    const old = config.entry('old');
    const outside = config.entry('outside');
    const options = { seed: { [config.key]: [old] }, writeError: true };
    const storage = mockEnvironment(t, options);
    const store = config.hook();
    store.remove(config.id(old));
    storage.setRaw(config.key, JSON.stringify([outside]));
    assert.equal(store.syncFromStorage(), 'changed');
    assert.equal(store.syncIssue.value, 'changed');
    assert.deepEqual(list(store), []);
    assert.deepEqual(storage.read(config.key), [outside]);
    assert.equal(store.persisted.value, false);
    assert.equal(store.received.value, 0);
    options.writeError = false;
    assert.equal(store.replace(list(store)), false, 'conflicts still block explicit retries');
    assert.deepEqual(storage.read(config.key), [outside]);
  });

  test(config.name + ': synchronization never upgrades an unknown initial baseline to write authority', (t) => {
    const options = { readError: true };
    const storage = mockEnvironment(t, options);
    const store = config.hook();
    const local = config.add(store, 'session');
    options.readError = false;
    storage.setRaw(config.key, JSON.stringify([config.entry('outside')]));
    assert.equal(store.syncFromStorage(), 'unreadable');
    assert.deepEqual(list(store), [local]);
    assert.equal(store.syncIssue.value, 'unreadable');
    assert.equal(store.replace(list(store)), false);
    assert.equal(storage.writes(config.key), 0);
    assert.equal(storage.reads(config.key), 1);
  });

  for (const raw of ['{', '{}', 'null', '[{}]']) {
    test(config.name + ': a damaged external snapshot preserves the last readable session: ' + raw, (t) => {
      const old = config.entry('old');
      const storage = mockEnvironment(t, { seed: { [config.key]: [old] } });
      const store = config.hook();
      store.hydrate();
      storage.setRaw(config.key, raw);
      assert.equal(store.syncFromStorage(), 'unreadable');
      assert.equal(store.syncIssue.value, 'unreadable');
      assert.deepEqual(list(store), [old]);
      assert.equal(storage.writes(config.key), 0);
      assert.equal(store.received.value, 0);
      storage.setRaw(config.key, JSON.stringify([config.entry('recovered')]));
      assert.equal(store.syncFromStorage(), 'updated');
      assert.equal(store.syncIssue.value, '');
      assert.equal(list(store)[0][config.field === 'stars' ? 'slug' : config.field === 'items' && config.name === 'excerpts' ? 'id' : 'slug'], 'recovered');
    });
  }

  test(config.name + ': receiving notifications before hydration does not read private storage', (t) => {
    const storage = mockEnvironment(t);
    const store = config.hook();
    assert.equal(store.syncFromStorage(), 'idle');
    assert.equal(storage.storageAccesses, 0);
    assert.equal(store.ready.value, false);
  });

  test(config.name + ': a temporary session can retry when its original disk is unchanged', (t) => {
    const options = { writeError: true };
    const storage = mockEnvironment(t, options);
    const store = config.hook();
    const local = config.add(store, 'local');
    options.writeError = false;
    assert.equal(store.syncFromStorage(), 'unchanged');
    assert.equal(store.persisted.value, false, 'a notification cannot claim an unsaved session was saved');
    assert.deepEqual(list(store), [local]);
    assert.equal(store.replace(list(store)), true);
    assert.equal(store.persisted.value, true);
    assert.deepEqual(storage.read(config.key), serialized([local]));
  });

  for (const failure of ['getterError', 'readError']) {
    test(config.name + ': synchronization retains a clean session through a later ' + failure + ' and receives after recovery', (t) => {
      const old = config.entry('known-before-denial');
      const outside = config.entry('arrived-during-denial');
      const options = { seed: { [config.key]: [old] } };
      const storage = mockEnvironment(t, options);
      const store = config.hook();
      store.hydrate();
      options[failure] = true;
      storage.setRaw(config.key, JSON.stringify([outside]));
      assert.equal(store.syncFromStorage(), 'unreadable');
      assert.equal(store.syncIssue.value, 'unreadable');
      assert.equal(store.received.value, 0);
      assert.equal(store.persisted.value, true, 'read denial is not a failed local write');
      assert.deepEqual(list(store), [old]);
      assert.equal(storage.writes(config.key), 0);
      options[failure] = false;
      assert.equal(config.hook().syncFromStorage(), 'updated');
      assert.deepEqual(list(store), [outside]);
      assert.equal(store.syncIssue.value, '');
      assert.equal(store.received.value, 1);
      assert.equal(store.persisted.value, true);
      assert.deepEqual(storage.read(config.key), [outside]);
      assert.equal(storage.writes(config.key), 0, 'recovering reads must not write the received snapshot back');
    });
  }

  test(config.name + ': synchronization during SSR leaves all shared state untouched without storage access', (t) => {
    const storage = mockEnvironment(t, { ssr: true });
    const store = config.hook();
    const before = config.entry('server-private-placeholder');
    store[config.field].value = [before];
    assert.equal(store.syncFromStorage(), 'idle');
    assert.equal(store.ready.value, false);
    // Even a pre-existing ready ref must not make an SSR call read the browser.
    store.ready.value = true;
    store.persisted.value = false;
    store.syncIssue.value = 'changed';
    store.received.value = 4;
    assert.equal(config.hook().syncFromStorage(), 'idle');
    assert.deepEqual(list(store), [before]);
    assert.equal(store.ready.value, true);
    assert.equal(store.persisted.value, false);
    assert.equal(store.syncIssue.value, 'changed');
    assert.equal(store.received.value, 4);
    assert.equal(storage.storageAccesses, 0);
    assert.equal(storage.reads(config.key), 0);
    assert.equal(storage.writes(config.key), 0);
  });

  test(config.name + ': external snapshots are capped for the session without truncating their persisted source', (t) => {
    const storage = mockEnvironment(t, { seed: { [config.key]: [config.entry('old')] } });
    const store = config.hook();
    const outside = Array.from({ length: config.limit + 5 }, (_, index) => config.entry('outside-' + index));
    const raw = JSON.stringify(outside);
    store.hydrate();
    storage.setRaw(config.key, raw);
    assert.equal(store.syncFromStorage(), 'updated');
    assert.deepEqual(list(store), outside.slice(0, config.limit));
    assert.equal(store.syncIssue.value, '');
    assert.equal(store.persisted.value, true);
    assert.equal(store.received.value, 1);
    assert.equal(storage.raw(config.key), raw, 'receiving a capped view does not destroy excess source records');
    assert.equal(storage.writes(config.key), 0);
    assert.equal(store.storageStatus(), 'unchanged', 'the write baseline is the actual full snapshot');
    assert.equal(store.syncFromStorage(), 'unchanged');
    assert.equal(store.received.value, 1);
    assert.equal(storage.writes(config.key), 0);
  });

  test(config.name + ': a write guard still blocks a new external change arriving after the last received snapshot', (t) => {
    const first = config.entry('first-received');
    const latest = config.entry('arrived-before-write');
    const storage = mockEnvironment(t, { seed: { [config.key]: [] } });
    const store = config.hook();
    store.hydrate();
    storage.setRaw(config.key, JSON.stringify([first]));
    assert.equal(store.syncFromStorage(), 'updated');
    storage.setRaw(config.key, JSON.stringify([latest]));
    const local = config.add(store, 'local-after-receipt');
    assert.deepEqual(list(store), [local, first]);
    assert.equal(store.persisted.value, false);
    assert.equal(store.syncIssue.value, 'changed');
    assert.equal(store.received.value, 1);
    assert.deepEqual(storage.read(config.key), [latest]);
    assert.equal(storage.writes(config.key), 0);
    assert.equal(store.syncFromStorage(), 'changed');
    assert.deepEqual(list(store), [local, first]);
    assert.equal(store.received.value, 1, 'a rejected external snapshot does not produce an acceptance receipt');
    assert.equal(store.replace(list(store)), false);
    assert.deepEqual(storage.read(config.key), [latest]);
    assert.equal(storage.writes(config.key), 0);
  });

  test(config.name + ': a dirty local addition survives an external key deletion without reviving either side on disk', (t) => {
    const old = config.entry('known-old');
    const options = { seed: { [config.key]: [old] }, writeError: true };
    const storage = mockEnvironment(t, options);
    const store = config.hook();
    const local = config.add(store, 'unsaved-new');
    assert.equal(store.persisted.value, false);
    assert.equal(storage.writes(config.key), 1);
    storage.setRaw(config.key, null);
    assert.equal(store.syncFromStorage(), 'changed');
    assert.deepEqual(list(store), [local, old]);
    assert.equal(store.persisted.value, false);
    assert.equal(store.syncIssue.value, 'changed');
    assert.equal(store.received.value, 0);
    assert.equal(storage.raw(config.key), null);
    assert.equal(storage.writes(config.key), 1, 'sync does not turn protected session data into an implicit restore');
    options.writeError = false;
    assert.equal(store.replace(list(store)), false);
    assert.deepEqual(list(store), [local, old]);
    assert.equal(storage.raw(config.key), null);
    assert.equal(storage.writes(config.key), 1);
  });

  test(config.name + ': recovering problem status never labels an unsaved session as persisted', (t) => {
    const old = config.entry('baseline');
    const originalRaw = ' \n' + JSON.stringify([old]) + '\n';
    const options = { rawSeed: { [config.key]: originalRaw }, writeError: true };
    const storage = mockEnvironment(t, options);
    const store = config.hook();
    const local = config.add(store, 'session-only');
    storage.setRaw(config.key, JSON.stringify([config.entry('outside')]));
    assert.equal(store.syncFromStorage(), 'changed');
    assert.equal(store.syncIssue.value, 'changed');
    storage.setRaw(config.key, originalRaw);
    assert.equal(store.syncFromStorage(), 'unchanged');
    assert.equal(store.syncIssue.value, '');
    assert.equal(store.persisted.value, false);
    assert.deepEqual(list(store), [local, old]);
    options.readError = true;
    assert.equal(store.syncFromStorage(), 'unreadable');
    assert.equal(store.syncIssue.value, 'unreadable');
    options.readError = false;
    assert.equal(store.syncFromStorage(), 'unchanged');
    assert.equal(store.syncIssue.value, '');
    assert.equal(store.persisted.value, false);
    assert.equal(store.received.value, 0);
    assert.deepEqual(list(store), [local, old]);
    assert.equal(storage.raw(config.key), originalRaw);
    assert.equal(storage.writes(config.key), 1);
    options.writeError = false;
    assert.equal(store.replace(list(store)), true);
    assert.equal(store.persisted.value, true, 'only the explicit successful write clears temporary persistence');
    assert.equal(store.syncIssue.value, '');
    assert.equal(store.received.value, 0);
    assert.equal(storage.writes(config.key), 2);
    assert.deepEqual(storage.read(config.key), serialized([local, old]));
  });
}

test('reading trail: failed writes preserve the furthest bookmark and make find use shared session data', (t) => {
  const config = collections[0];
  const old = config.entry('warm-story');
  const storage = mockEnvironment(t, { seed: { [config.key]: [old] }, writeError: true });
  const trail = useReadingTrail();
  assert.deepEqual(trail.find(old.slug), old, 'find hydrates before the first article visit');
  trail.track({ ...story(old.slug), progress: 0.9, headingId: 'lamp', headingText: '台灯' });
  useReadingTrail().track({ ...story(old.slug), progress: 0.3, headingId: 'intro', headingText: '开篇' });
  assert.equal(trail.find(old.slug).progress, 0.9);
  assert.equal(trail.find(old.slug).headingId, 'lamp');
  assert.equal(trail.find(old.slug).headingText, '台灯');
  trail.remove(old.slug);
  assert.equal(useReadingTrail().find(old.slug), undefined);
  config.add(trail, 'next-story');
  assert.equal(trail.find(old.slug), undefined);
  assert.deepEqual(storage.read(config.key), [old]);
  assert.equal(storage.reads(config.key), 5);
});

test('star jar: toggle before hydration removes a cached star and preserves other favorites', (t) => {
  const config = collections[1];
  const first = config.entry('first');
  const second = config.entry('second');
  const storage = mockEnvironment(t, { seed: { [config.key]: [first, second] } });
  const jar = useStarJar();
  assert.equal(jar.toggle(story(first.slug)), false);
  assert.deepEqual(jar.stars.value, [second]);
  assert.deepEqual(storage.read(config.key), [second]);
  assert.equal(storage.reads(config.key), 2);
});

test('independent store writes expose partial persistence without dropping any restored session data', (t) => {
  const failedKeys = new Set([collections[1].key]);
  const storage = mockEnvironment(t, { failedKeys });
  const restored = collections.map((config) => [config.entry('restored')]);
  const stores = collections.map((config) => config.hook());
  assert.deepEqual(stores.map((store, index) => store.replace(restored[index])), [true, false, true]);
  for (const [index, config] of collections.entries()) {
    assert.deepEqual(stores[index][config.field].value, restored[index]);
    assert.equal(stores[index].persisted.value, index !== 1);
    assert.deepEqual(storage.read(config.key), index === 1 ? [] : restored[index]);
  }
  failedKeys.clear();
  assert.deepEqual(stores.map((store, index) => store.replace(store[collections[index].field].value)), [true, true, true]);
  for (const [index, config] of collections.entries()) assert.deepEqual(storage.read(config.key), restored[index]);
});
