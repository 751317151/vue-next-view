import assert from 'node:assert/strict';
import { test } from 'node:test';
import { positionExcerptToolbar } from '../nuxt/utils/excerpt-position.ts';

const bounds = { left: 12, top: 84, right: 308, bottom: 556 };
const size = { width: 240, height: 56 };
const rect = (left = 32, top = 200, right = 288, bottom = 226) => ({ left, top, right, bottom });

test('places the measured toolbar above a selection with room', () => {
  assert.deepEqual(positionExcerptToolbar([rect()], size, bounds), { left: 40, top: 134, side: 'above' });
});

test('moves below a selection near the reserved header instead of covering either', () => {
  assert.deepEqual(positionExcerptToolbar([rect(32, 88, 288, 140)], size, bounds), { left: 40, top: 150, side: 'below' });
});

test('clamps to both horizontal edges using the actual width', () => {
  assert.equal(positionExcerptToolbar([rect(1, 200, 25, 226)], size, bounds).left, 12);
  assert.equal(positionExcerptToolbar([rect(295, 200, 350, 226)], size, bounds).left, 68);
});

test('stays above a selection near the viewport bottom', () => {
  assert.deepEqual(positionExcerptToolbar([rect(32, 522, 288, 552)], size, bounds), { left: 40, top: 456, side: 'above' });
});

test('uses outer visible lines, ignoring offscreen rectangles and DOM order', () => {
  const lines = [rect(32, 300, 180, 326), rect(20, -60, 240, -30), rect(32, 200, 288, 226), rect(32, 800, 288, 826)];
  assert.deepEqual(positionExcerptToolbar(lines, size, bounds), { left: 40, top: 134, side: 'above' });
  assert.deepEqual(positionExcerptToolbar([rect(32, 88, 288, 114), rect(32, 116, 180, 142)], size, bounds),
    { left: 12, top: 152, side: 'below' });
});

test('supports offset visual viewports and safe-area bounds', () => {
  const inset = { left: 110, top: 186, right: 400, bottom: 450 };
  assert.deepEqual(positionExcerptToolbar([rect(120, 200, 380, 228)], size, inset), { left: 130, top: 238, side: 'below' });
});

test('does not cover a selection that fills the available space', () => {
  assert.equal(positionExcerptToolbar([rect(32, 86, 288, 550)], size, bounds), null);
  assert.equal(positionExcerptToolbar([rect()], { width: 300, height: 56 }, bounds), null);
  assert.equal(positionExcerptToolbar([rect()], { width: 240, height: 500 }, bounds), null);
});

test('rejects empty, invisible, invalid and zero-size measurements', () => {
  for (const rects of [[], [rect(0, -30, 200, -5)], [rect(320, 200, 500, 226)], [rect(20, 200, 20, 226)], [rect(NaN)]]) {
    assert.equal(positionExcerptToolbar(rects, size, bounds), null);
  }
  assert.equal(positionExcerptToolbar([rect()], { width: 0, height: 56 }, bounds), null);
  assert.equal(positionExcerptToolbar([rect()], size, { ...bounds, top: Infinity }), null);
});
