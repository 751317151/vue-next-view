import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onReducedMotionChange, prefersReducedMotion } from '../src/utils/motion.ts';

const mockBrowser = (t) => {
  const originals = new Map(['window', 'document', 'MutationObserver'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const listeners = new Set();
  const observers = new Set();
  let siteReduced = false;
  const media = {
    matches: false,
    addEventListener(type, callback) { assert.equal(type, 'change'); listeners.add(callback); },
    removeEventListener(type, callback) { assert.equal(type, 'change'); listeners.delete(callback); },
  };
  const root = { classList: { contains: (name) => name === 'bs-reduced-motion' && siteReduced } };
  globalThis.window = { matchMedia(query) { assert.equal(query, '(prefers-reduced-motion: reduce)'); return media; } };
  globalThis.document = { documentElement: root };
  globalThis.MutationObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(target, options) {
      assert.equal(target, root);
      assert.deepEqual(options, { attributes: true, attributeFilter: ['class'] });
      observers.add(this);
    }
    disconnect() { observers.delete(this); }
  };
  t.after(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  return {
    listeners, observers,
    site(value) { siteReduced = value; for (const observer of observers) observer.callback(); },
    os(value) { media.matches = value; for (const listener of listeners) listener(); },
  };
};

test('can read and subscribe during SSR without browser globals', () => {
  assert.equal(prefersReducedMotion(), false);
  const dispose = onReducedMotionChange(() => assert.fail('SSR must not emit'));
  assert.doesNotThrow(dispose);
});

test('either the system or the site can request reduced motion', (t) => {
  const browser = mockBrowser(t);
  for (const os of [false, true]) {
    for (const site of [false, true]) {
      browser.os(os);
      browser.site(site);
      assert.equal(prefersReducedMotion(), os || site, `OS=${os}, site=${site}`);
    }
  }
});

test('only emits effective preference changes, including live class changes', (t) => {
  const browser = mockBrowser(t);
  const seen = [];
  const dispose = onReducedMotionChange((reduced) => seen.push(reduced));
  assert.deepEqual(seen, [], 'subscription has no implicit first emission');
  browser.site(false); // An unrelated root-class change must not emit.
  browser.site(true);
  browser.os(true); // Still reduced: no duplicate callback.
  browser.site(false); // OS still asks for reduced motion.
  browser.os(false);
  browser.os(false);
  browser.os(true);
  browser.site(true);
  browser.os(false);
  browser.site(false);
  assert.deepEqual(seen, [true, false, true, false]);
  dispose();
});

test('disposal removes both native listeners and the root observer', (t) => {
  const browser = mockBrowser(t);
  const seen = [];
  const dispose = onReducedMotionChange((reduced) => seen.push(reduced));
  assert.equal(browser.listeners.size, 1);
  assert.equal(browser.observers.size, 1);
  browser.site(true);
  dispose();
  dispose();
  assert.equal(browser.listeners.size, 0);
  assert.equal(browser.observers.size, 0);
  browser.site(false);
  browser.os(true);
  assert.deepEqual(seen, [true]);
});
