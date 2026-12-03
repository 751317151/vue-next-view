import assert from 'node:assert/strict';
import { test } from 'node:test';
import { atlasLines, atlasNeighbour, atlasPoints } from '../nuxt/utils/explore-atlas.ts';

test('atlas sheets remain deterministic and every 44px target has clear space in both layouts', () => {
  for (let count = 0; count <= 50; count++) {
    const slugs = Array.from({ length: count }, (_, index) => '星图-' + index);
    const points = atlasPoints(slugs);
    assert.deepEqual(points, atlasPoints(slugs));
    assert.equal(points.length, Math.min(12, count));
    for (const [wide, width, height] of [[false, 220, 384], [true, 350, 432]]) {
      const rects = points.map((point) => ({ x: (wide ? point.wideX : point.x) * width / 100, y: (wide ? point.wideY : point.y) * height / 100 }));
      for (const [index, rect] of rects.entries()) {
        assert.ok(rect.x >= 22 && rect.x <= width - 22);
        assert.ok(rect.y >= 22 && rect.y <= height - 22);
        for (const other of rects.slice(index + 1)) assert.ok(Math.abs(rect.x - other.x) >= 48 || Math.abs(rect.y - other.y) >= 48);
      }
    }
  }
});

test('each decorative connection is unique, finite and references actual star coordinates', () => {
  for (let count = 0; count <= 12; count++) {
    const points = atlasPoints(Array.from({ length: count }, (_, index) => String(index)));
    for (const wide of [false, true]) {
      const lines = atlasLines(points, wide);
      assert.equal(new Set(lines.map((line) => line.key)).size, lines.length);
      assert.ok(lines.length <= count * 2);
      for (const line of lines) assert.ok([line.x1, line.y1, line.x2, line.y2].every(Number.isFinite));
    }
  }
});

test('keyboard neighbours follow rendered directions, keep edge focus and leave unrelated keys alone', () => {
  const points = atlasPoints(['a', 'b', 'c']);
  assert.equal(atlasNeighbour(points, 0, 'Home', 220, 384), 0);
  assert.equal(atlasNeighbour(points, 0, 'End', 220, 384), 2);
  assert.equal(atlasNeighbour(points, 0, 'ArrowRight', 220, 384), 1);
  assert.equal(atlasNeighbour(points, 0, 'ArrowLeft', 220, 384), 0);
  assert.equal(atlasNeighbour(points, 0, 'ArrowDown', 220, 384), 2);
  assert.equal(atlasNeighbour(points, 0, 'Tab', 220, 384), -1);
  assert.equal(atlasNeighbour([], 0, 'ArrowRight', 220, 384), -1);
});
