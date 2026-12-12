import type { ReadingTrailItem } from '../composables/useReadingTrail';
import { isReadingFinished, readingPercent } from '../../src/utils/reading-progress.ts';

const PALETTE = ['#ffd98a', '#ffa8c5', '#b9a7ff', '#9ee6d0', '#ffbd8a', '#a8c8ff'];
const fingerprint = (value: string) => {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

const layout = (count: number, columns: number) => {
  const rows = Math.max(2, Math.ceil(count / columns));
  const height = rows * 60 + 88;
  return { height, point: (index: number, slug: string) => {
    const row = Math.floor(index / columns);
    const column = row % 2 ? columns - 1 - index % columns : index % columns;
    const seed = fingerprint(slug);
    return {
      x: Number(((column + .5) / columns * 100 + (seed % 5 - 2) * .6).toFixed(3)),
      y: Number(((58 + row * 60 + (seed % 7 - 3)) / height * 100).toFixed(3)),
    };
  } };
};

/** Reserve a cell for each bookmark, keeping the 44px controls apart. */
export const readingConstellation = (items: readonly ReadingTrailItem[]) => {
  const buckets = new Map<string, ReadingTrailItem[]>();
  for (const item of items) {
    const category = typeof item.category === 'string' && item.category.trim() ? item.category.trim() : '随笔';
    const bucket = buckets.get(category) || [];
    bucket.push(item);
    buckets.set(category, bucket);
  }
  const groups = [...buckets.entries()].sort((left, right) => right[1].length - left[1].length || left[0].localeCompare(right[0], 'zh-CN'));
  const narrow = layout(items.length, 3);
  const wide = layout(items.length, 6);
  let index = 0;
  const clusters = groups.map(([category, entries]) => {
    const color = PALETTE[fingerprint(category) % PALETTE.length]!;
    const stars = [...entries].sort((left, right) => left.at - right.at || left.slug.localeCompare(right.slug)).map((item) => {
      const slot = index++;
      const point = narrow.point(slot, item.slug);
      const widePoint = wide.point(slot, item.slug);
      return { ...item, category, color, percent: readingPercent(item.progress), finished: isReadingFinished(item.progress),
        number: slot + 1, x: point.x, y: point.y, wideX: widePoint.x, wideY: widePoint.y };
    });
    const path = (wide: boolean) => stars.map((star, index) => `${index ? 'L' : 'M'}${wide ? star.wideX : star.x} ${wide ? star.wideY : star.y}`).join(' ');
    return { category, color, stars, path: path(false), widePath: path(true) };
  });
  return { clusters, stars: clusters.flatMap((cluster) => cluster.stars), height: narrow.height, wideHeight: wide.height };
};
