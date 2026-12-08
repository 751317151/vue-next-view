import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  SEARCH_HISTORY_KEY, normalizeSearchHistory, parseSearchHistory,
  readSearchHistory, rememberSearchHistory, clearSearchHistory,
} from '../src/utils/search-history.ts';

const memory = (entries = []) => {
  let raw = JSON.stringify(entries);
  return {
    getItem: (key) => { assert.equal(key, SEARCH_HISTORY_KEY); return raw; },
    setItem: (key, value) => { assert.equal(key, SEARCH_HISTORY_KEY); raw = value; },
    removeItem: (key) => { assert.equal(key, SEARCH_HISTORY_KEY); raw = null; },
  };
};

test('recent clues are bounded strings, normalized and unique with newest spelling retained', () => {
  assert.deepEqual(normalizeSearchHistory(['  NUXT  动画 ', 'nuxt 动画', null, 7, ['猫'], '', '猫', '雨', 'CSS', '风', '光']), ['NUXT 动画', '猫', '雨', 'CSS', '风']);
  assert.deepEqual(normalizeSearchHistory({ query: '猫' }), []);
  const [long] = normalizeSearchHistory(['🌟'.repeat(150)]);
  assert.equal(Array.from(long).length, 120);
  assert.ok(long.isWellFormed());
});

test('untrusted storage cannot inject objects, malformed JSON or unbounded input into the tray', () => {
  assert.deepEqual(parseSearchHistory(null), []);
  assert.deepEqual(parseSearchHistory('{broken'), []);
  assert.deepEqual(parseSearchHistory('{"__proto__":{"polluted":true}}'), []);
  assert.deepEqual(parseSearchHistory(' '.repeat(32_769)), []);
  assert.deepEqual(parseSearchHistory('["<img src=x onerror=alert(1)>","CSS"]'), ['<img src=x onerror=alert(1)>', 'CSS']);
  assert.equal({}.polluted, undefined);
});

test('recording a clue moves it to the front and writes only five normalized words', () => {
  const storage = memory(['猫', 'Nuxt', '雨', '风', 'CSS']);
  const saved = rememberSearchHistory(storage, [], ' nuxt ');
  assert.deepEqual(saved, { terms: ['nuxt', '猫', '雨', '风', 'CSS'], problem: null });
  assert.deepEqual(JSON.parse(storage.getItem(SEARCH_HISTORY_KEY)), saved.terms);
});

test('writes re-read the latest other-tab collection and do not resurrect a cleared snapshot', () => {
  const storage = memory(['猫', '雨']);
  storage.removeItem(SEARCH_HISTORY_KEY);
  assert.deepEqual(rememberSearchHistory(storage, ['猫', '雨'], '风').terms, ['风']);
  storage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(['CSS']));
  assert.deepEqual(rememberSearchHistory(storage, ['风'], 'Vue').terms, ['Vue', 'CSS']);
});

test('unavailable reads and failed writes preserve a truthful usable page-local collection', () => {
  assert.deepEqual(readSearchHistory(null), { terms: [], problem: 'read' });
  const unreadable = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('must not write'); }, removeItem() {} };
  assert.deepEqual(rememberSearchHistory(unreadable, ['猫'], '雨'), { terms: ['雨', '猫'], problem: 'write' });
  const quota = { ...memory(['猫']), setItem() { throw new Error('quota'); } };
  assert.deepEqual(rememberSearchHistory(quota, [], '雨'), { terms: ['雨', '猫'], problem: 'write', writeBaseline: ['猫'] });
});

test('consecutive quota failures retain page-only clues until persistence recovers', () => {
  const disk = memory(['猫']);
  let blocked = true;
  const storage = { ...disk, setItem(key, value) { if (blocked) throw new Error('quota'); disk.setItem(key, value); } };
  const first = rememberSearchHistory(storage, [], '雨');
  const second = rememberSearchHistory(storage, first.terms, '风', first.writeBaseline);
  assert.deepEqual(second.terms, ['风', '雨', '猫']);
  assert.deepEqual(JSON.parse(disk.getItem(SEARCH_HISTORY_KEY)), ['猫']);
  blocked = false;
  const saved = rememberSearchHistory(storage, second.terms, 'CSS', second.writeBaseline);
  assert.deepEqual(saved, { terms: ['CSS', '风', '雨', '猫'], problem: null });
  assert.deepEqual(JSON.parse(disk.getItem(SEARCH_HISTORY_KEY)), saved.terms);
});

test('a disk clear or another-tab change wins over an earlier quota failure', () => {
  const disk = memory(['旧线索']);
  const storage = { ...disk, setItem() { throw new Error('quota'); } };
  const first = rememberSearchHistory(storage, [], '本页草稿');
  disk.removeItem(SEARCH_HISTORY_KEY);
  const afterClear = rememberSearchHistory(storage, first.terms, '新线索', first.writeBaseline);
  assert.deepEqual(afterClear.terms, ['新线索']);
  disk.setItem(SEARCH_HISTORY_KEY, JSON.stringify(['来自另一页']));
  const changed = rememberSearchHistory(storage, afterClear.terms, '再一束光', afterClear.writeBaseline);
  assert.deepEqual(changed.terms, ['再一束光', '来自另一页']);
});

test('clear removes only the history key and reports failure without claiming persistence', () => {
  const storage = memory(['猫']);
  assert.deepEqual(clearSearchHistory(storage), { terms: [], problem: null });
  assert.equal(storage.getItem(SEARCH_HISTORY_KEY), null);
  assert.deepEqual(clearSearchHistory({ ...storage, removeItem() { throw new Error('blocked'); } }), { terms: [], problem: 'clear' });
});
