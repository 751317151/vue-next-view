import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canResumeReading, isReadingFinished, readingPercent } from '../src/utils/reading-progress.ts';

test('every return entrance uses the same unfinished reading interval', () => {
  for (const progress of [.03, .04, .05, .97, .98, .99, .99499]) {
    assert.equal(canResumeReading(progress), true, String(progress));
    assert.equal(isReadingFinished(progress), false, String(progress));
  }
  for (const progress of [0, .02999, .995, 1]) assert.equal(canResumeReading(progress), false);
  assert.equal(isReadingFinished(.995), true);
  assert.equal(isReadingFinished(1), true);
});

test('invalid stored progress never offers a return or a completed badge', () => {
  for (const progress of [NaN, Infinity, -Infinity, -1, 1.1, undefined, null, '0.5']) {
    assert.equal(canResumeReading(progress), false);
    assert.equal(isReadingFinished(progress), false);
  }
});

test('percent labels reserve 100 for completed stories and stay bounded', () => {
  assert.equal(readingPercent(.99499), 99);
  assert.equal(readingPercent(.995), 100);
  assert.equal(readingPercent(.04), 4);
  assert.equal(readingPercent(0), 0);
  assert.equal(readingPercent(2), 100);
  assert.equal(readingPercent(-2), 0);
  assert.equal(readingPercent(NaN), 0);
  assert.equal(readingPercent(Infinity), 0);
});
