import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EXCERPT_JUMP_EVENT, EXCERPT_JUMP_STORAGE_KEY,
  encodeExcerptJump, decodeExcerptJump, excerptJumpMatchesPath, isExcerptJumpActivation,
} from '../src/utils/excerpt-jump.ts';
import { useExcerptJump } from '../nuxt/composables/useExcerptJump.ts';

const target = { slug: '纸页 / # 中文', headingId: '窗边 / # 一', text: '在窗边读书，把一场雨慢慢听完。' };
const path = '/article/' + encodeURIComponent(target.slug);
const click = (extra = {}) => ({ button: 0, defaultPrevented: false, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...extra });
const memory = (initial = null) => {
  let raw = initial;
  return {
    getItem(key) { assert.equal(key, EXCERPT_JUMP_STORAGE_KEY); return raw; },
    setItem(key, value) { assert.equal(key, EXCERPT_JUMP_STORAGE_KEY); raw = value; },
    removeItem(key) { assert.equal(key, EXCERPT_JUMP_STORAGE_KEY); raw = null; },
  };
};
const withWindow = (storage, run) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const browser = new EventTarget();
  Object.defineProperty(browser, 'sessionStorage', { get: typeof storage === 'function' ? storage : () => storage });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: browser });
  try { run(browser); } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else delete globalThis.window;
  }
};

test('jump protocol keeps only bounded article identity, optional chapter and exact text', () => {
  const raw = encodeExcerptJump({ ...target, title: 'private', ignored: { anything: true } });
  assert.deepEqual(JSON.parse(raw), target);
  assert.deepEqual(decodeExcerptJump(raw), target);
  const withoutChapter = { slug: 'notes', text: '只有原句也能回到这一篇。' };
  assert.deepEqual(decodeExcerptJump(encodeExcerptJump(withoutChapter)), withoutChapter);
  const literal = { slug: 'notes', text: '<img src=x onerror=alert(1)>' };
  assert.deepEqual(decodeExcerptJump(encodeExcerptJump(literal)), literal);
});

test('old plain text, malformed storage and wrong shapes cannot become cross-article hints', () => {
  for (const raw of [null, '', target.text, JSON.stringify(target.text), '{broken', ' '.repeat(8193)]) assert.equal(decodeExcerptJump(raw), null);
  for (const value of [null, [], {}, { text: target.text }, { ...target, slug: '' }, { ...target, slug: '  ' }, { ...target, text: '' }, { ...target, headingId: 42 }]) {
    assert.equal(encodeExcerptJump(value), null);
    assert.equal(decodeExcerptJump(JSON.stringify(value)), null);
  }
});

test('identity and quote lengths are bounded without cutting Unicode or accepting control characters', () => {
  for (const value of [
    { ...target, slug: 's'.repeat(513) }, { ...target, headingId: 'h'.repeat(513) },
    { ...target, text: 't'.repeat(401) }, { ...target, slug: 'bad\u0000slug' },
    { ...target, headingId: 'bad\nchapter' }, { ...target, text: '\ud800' },
  ]) assert.equal(encodeExcerptJump(value), null);
  const boundary = { slug: 's'.repeat(512), headingId: 'h'.repeat(512), text: '🌟'.repeat(200) };
  assert.deepEqual(decodeExcerptJump(encodeExcerptJump(boundary)), boundary);
});

test('route matching decodes exactly one article segment and preserves literal slug identity', () => {
  assert.equal(excerptJumpMatchesPath(target, path), true);
  assert.equal(excerptJumpMatchesPath(target, path + '/'), true);
  assert.equal(excerptJumpMatchesPath(target, path.replaceAll('%2F', '%2f')), true);
  for (const candidate of ['/desk', '/article/other', path + '/extra', path + '?quote=x', path + '#chapter', '/article/%ZZ', '/article/', 'https://other.example' + path]) {
    assert.equal(excerptJumpMatchesPath(target, candidate), false);
  }
  assert.equal(excerptJumpMatchesPath({ slug: '%2F', text: '原样的百分号。' }, '/article/%252F'), true);
  assert.equal(excerptJumpMatchesPath({ slug: '%2F', text: '原样的百分号。' }, '/article/%2F'), false);
});

test('only an ordinary unhandled activation can write or dispatch a hint', () => {
  assert.equal(isExcerptJumpActivation(click()), true);
  for (const extra of [{ button: 1 }, { button: 2 }, { defaultPrevented: true }, { metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }]) {
    assert.equal(isExcerptJumpActivation(click(extra)), false);
  }
  withWindow(memory('untouched'), (browser) => {
    const { request } = useExcerptJump();
    let emitted = 0;
    browser.addEventListener(EXCERPT_JUMP_EVENT, () => emitted++);
    for (const extra of [{ button: 1 }, { defaultPrevented: true }, { metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }]) assert.equal(request(target, click(extra)), false);
    assert.equal(browser.sessionStorage.getItem(EXCERPT_JUMP_STORAGE_KEY), 'untouched');
    assert.equal(emitted, 0);
  });
});

test('mount consumption is one-shot and refuses other article or old text while clearing stale hints', () => {
  withWindow(memory(encodeExcerptJump(target)), (browser) => {
    const { consume } = useExcerptJump();
    assert.deepEqual(consume(path), target);
    assert.equal(consume(path), null);
    assert.equal(browser.sessionStorage.getItem(EXCERPT_JUMP_STORAGE_KEY), null);
    browser.sessionStorage.setItem(EXCERPT_JUMP_STORAGE_KEY, encodeExcerptJump(target));
    assert.equal(consume('/article/other'), null);
    assert.equal(browser.sessionStorage.getItem(EXCERPT_JUMP_STORAGE_KEY), null);
    browser.sessionStorage.setItem(EXCERPT_JUMP_STORAGE_KEY, target.text);
    assert.equal(consume(path), null);
    assert.equal(browser.sessionStorage.getItem(EXCERPT_JUMP_STORAGE_KEY), null);
  });
});

test('same-page listener consumes each valid request immediately and cleanup stops later callbacks', () => {
  withWindow(memory(), (browser) => {
    const { request, listen } = useExcerptJump();
    const received = [];
    const stop = listen(() => path, (entry) => received.push(entry));
    assert.equal(request(target, click()), true);
    assert.deepEqual(received, [target]);
    assert.equal(browser.sessionStorage.getItem(EXCERPT_JUMP_STORAGE_KEY), null);
    assert.equal(request(target, click()), true);
    assert.deepEqual(received, [target, target]);
    stop();
    assert.equal(request(target, click()), true);
    assert.equal(received.length, 2);
    assert.deepEqual(decodeExcerptJump(browser.sessionStorage.getItem(EXCERPT_JUMP_STORAGE_KEY)), target);
  });
});

test('other-article events leave the native navigation hint pending and listener validates event detail', () => {
  withWindow(memory(), (browser) => {
    const { request, listen } = useExcerptJump();
    const received = [];
    const stop = listen(() => '/article/other', (entry) => received.push(entry));
    request(target, click());
    assert.deepEqual(received, []);
    assert.deepEqual(decodeExcerptJump(browser.sessionStorage.getItem(EXCERPT_JUMP_STORAGE_KEY)), target);
    browser.dispatchEvent(new CustomEvent(EXCERPT_JUMP_EVENT, { detail: target.text }));
    browser.dispatchEvent(new CustomEvent(EXCERPT_JUMP_EVENT, { detail: { slug: 'other', text: 'x'.repeat(401) } }));
    assert.deepEqual(received, []);
    stop();
  });
});

test('unavailable storage still permits same-page event activation without inventing a cross-page save', () => {
  for (const storage of [
    () => { throw new Error('denied'); },
    { ...memory(), setItem() { throw new Error('quota'); } },
    { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('denied'); } },
  ]) withWindow(storage, () => {
    const { request, consume, listen } = useExcerptJump();
    const received = [];
    const stop = listen(() => path, (entry) => received.push(entry));
    assert.equal(request(target, click()), true);
    assert.deepEqual(received, [target]);
    assert.equal(consume(path), null);
    stop();
  });
});

test('invalid requests preserve the previous native navigation hint and server calls are harmless', () => {
  withWindow(memory('untouched'), (browser) => {
    assert.equal(useExcerptJump().request({ text: target.text }, click()), false);
    assert.equal(browser.sessionStorage.getItem(EXCERPT_JUMP_STORAGE_KEY), 'untouched');
  });
  const { request, consume, listen } = useExcerptJump();
  assert.equal(request(target, click()), false);
  assert.equal(consume(path), null);
  assert.doesNotThrow(() => listen(() => path, () => assert.fail('server listener'))());
});
