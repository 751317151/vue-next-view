import assert from 'node:assert/strict';
import test from 'node:test';
import { readingConstellation } from '../nuxt/utils/reading-constellation.ts';

const entries = (count) => Array.from({ length: count }, (_, index) => ({
  slug: `star-${index}`, title: `故事 ${index}`, emoji: '✦', category: `星座 ${index % 5}`,
  progress: (index + 1) / count, at: count - index,
}));

test('empty and partial skies contain only real bookmarks and stable categories', () => {
  const empty = readingConstellation([]);
  assert.deepEqual(empty.stars, []);
  assert.deepEqual(empty.clusters, []);
  const items = entries(9);
  items[0].category = '  ';
  const original = structuredClone(items);
  const sky = readingConstellation(items);
  assert.equal(sky.stars.length, items.length);
  assert.equal(new Set(sky.stars.map((star) => star.slug)).size, items.length);
  assert.deepEqual(new Set(sky.stars.map((star) => star.slug)), new Set(items.map((item) => item.slug)));
  assert.equal(sky.stars.find((star) => star.slug === 'star-0').category, '随笔');
  assert.deepEqual(readingConstellation([...items].reverse()), sky);
  assert.deepEqual(items, original);
});

test('every supported collection size reserves nonoverlapping 44px cells in narrow and wide skies', () => {
  for (let count = 1; count <= 24; count++) {
    const sky = readingConstellation(entries(count));
    for (const [width, height, x, y] of [[220, sky.height, 'x', 'y'], [540, sky.wideHeight, 'wideX', 'wideY']]) {
      const boxes = sky.stars.map((star) => ({ left: star[x] / 100 * width - 22, top: star[y] / 100 * height - 22 }));
      for (let index = 0; index < boxes.length; index++) {
        const box = boxes[index];
        assert.ok(box.left >= 0 && box.left + 44 <= width, `outside horizontal boundary at ${count}/${width}`);
        assert.ok(box.top >= 0 && box.top + 44 <= height, `outside vertical boundary at ${count}/${width}`);
        for (const other of boxes.slice(index + 1)) {
          assert.ok(Math.abs(box.left - other.left) >= 44 || Math.abs(box.top - other.top) >= 44, `overlap at ${count}/${width}`);
        }
      }
    }
  }
});

test('cluster paths use their actual star coordinates and share the site completion boundary', () => {
  const items = entries(4);
  items[0].progress = .994;
  items[1].progress = .995;
  const sky = readingConstellation(items);
  assert.equal(sky.stars.find((star) => star.slug === 'star-0').percent, 99);
  assert.equal(sky.stars.find((star) => star.slug === 'star-0').finished, false);
  assert.equal(sky.stars.find((star) => star.slug === 'star-1').percent, 100);
  assert.equal(sky.stars.find((star) => star.slug === 'star-1').finished, true);
  for (const cluster of sky.clusters) {
    assert.equal(cluster.path, cluster.stars.map((star, index) => `${index ? 'L' : 'M'}${star.x} ${star.y}`).join(' '));
    assert.equal(cluster.widePath, cluster.stars.map((star, index) => `${index ? 'L' : 'M'}${star.wideX} ${star.wideY}`).join(' '));
  }
  const color = sky.stars[0].color;
  const category = sky.stars[0].category;
  assert.equal(readingConstellation([...items, ...entries(3).map((item) => ({ ...item, slug: item.slug + '-new', category: '另一个星座' }))]).stars.find((star) => star.category === category).color, color);
});
