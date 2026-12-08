import assert from 'node:assert/strict';
import { test } from 'node:test';
import { relatedReadingAffinity } from '../src/utils/related-reading.ts';

test('missing reading context has no affinity', () => {
  assert.deepEqual(relatedReadingAffinity({}, {}), { sharedTags: [], sameCategory: false, score: 0 });
});

for (const [name, tags] of [['missing', undefined], ['empty', []], ['whitespace', ['', ' ', '\t\n', '\u3000']]]) {
  test(name + ' current tags cannot match empty or whitespace candidate tags', () => {
    for (const candidateTags of [undefined, [], ['', '  ', '\t\n', '\u3000']]) {
      assert.deepEqual(relatedReadingAffinity({ tags }, { tags: candidateTags }), { sharedTags: [], sameCategory: false, score: 0 });
    }
  });
}

test('shared tags follow the current article order and retain its first trimmed spelling', () => {
  assert.deepEqual(relatedReadingAffinity(
    { category: '前端', tags: [' Nuxt ', ' SEO', 'nuxt', 'Vue', '  SEO  ', ' 黑星 ', ''] },
    { category: '前端', tags: ['黑星', ' seo ', 'NUXT', ' ', 'nuxt'] },
  ), { sharedTags: ['Nuxt', 'SEO', '黑星'], sameCategory: true, score: 14 });
});

test('repeated tags in either article never increase the affinity score', () => {
  const current = { tags: [' Nuxt', 'nuxt ', 'NUXT', ' SEO ', 'seo'] };
  const candidate = { tags: [' SEO', 'seo ', 'nuxt', 'NUXT', ' nuxt '] };
  assert.deepEqual(relatedReadingAffinity(current, candidate), { sharedTags: ['Nuxt', 'SEO'], sameCategory: false, score: 8 });
});

test('matching uses zh-CN lowercase without changing the displayed current labels', () => {
  assert.deepEqual(relatedReadingAffinity(
    { tags: [' NuXt ', 'İSTANBUL', ' 小星星 '] },
    { tags: ['NUXT', 'i\u0307stanbul', '小星星'] },
  ), { sharedTags: ['NuXt', 'İSTANBUL', '小星星'], sameCategory: false, score: 12 });
});

for (const [currentCategory, candidateCategory, sameCategory] of [
  [undefined, undefined, false],
  ['', '', false],
  [undefined, '', false],
  ['', undefined, false],
  ['前端', undefined, false],
  ['前端', '前端', true],
  [' 前端 ', '前端', false],
  ['前端', ' 前端 ', false],
  ['Frontend', 'frontend', false],
  [' ', ' ', true],
]) {
  test('category affinity retains exact truthy equality for ' + JSON.stringify([currentCategory, candidateCategory]), () => {
    assert.deepEqual(relatedReadingAffinity({ category: currentCategory }, { category: candidateCategory }), {
      sharedTags: [], sameCategory, score: sameCategory ? 2 : 0,
    });
  });
}

for (const count of [0, 1, 2, 3]) {
  for (const sameCategory of [false, true]) {
    test(count + ' shared tags and category=' + sameCategory + ' produce the documented additive score', () => {
      const tags = ['Nuxt', 'SEO', 'Vue'];
      const result = relatedReadingAffinity({ category: '前端', tags }, { category: sameCategory ? '前端' : '生活', tags: tags.slice(0, count) });
      assert.equal(result.score, count * 4 + (sameCategory ? 2 : 0));
      assert.equal(result.sameCategory, sameCategory);
      assert.deepEqual(result.sharedTags, tags.slice(0, count));
    });
  }
}

test('affinity never mutates frozen contexts or shares a mutable tag result between calls', () => {
  const current = Object.freeze({ category: '前端', tags: Object.freeze([' Nuxt ', 'SEO', 'nuxt', ' ']) });
  const candidate = Object.freeze({ category: '前端', tags: Object.freeze(['seo', 'NUXT', '']) });
  const before = JSON.stringify({ current, candidate });
  const first = relatedReadingAffinity(current, candidate);
  first.sharedTags.reverse();
  first.sharedTags.push('external change');
  assert.deepEqual(relatedReadingAffinity(current, candidate), { sharedTags: ['Nuxt', 'SEO'], sameCategory: true, score: 10 });
  assert.equal(JSON.stringify({ current, candidate }), before);
});
