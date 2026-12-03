/** Twelve roomy coordinates per sheet; a growing publication adds sheets, not overlap. */
export interface AtlasPoint {
  slug: string;
  x: number;
  y: number;
  wideX: number;
  wideY: number;
  tone: number;
  size: number;
}

const hash = (value: string) => {
  let seed = 2166136261;
  for (const character of value) seed = Math.imul(seed ^ character.charCodeAt(0), 16777619);
  return seed >>> 0;
};
const small = [[50, 48], [26, 44], [73, 56], [23, 31], [69, 21], [53, 72]] as const;
const order = [3, 0, 7, 10, 2, 8, 5, 9, 1, 6, 11, 4];

export const atlasPoints = (slugs: readonly string[]): AtlasPoint[] => slugs.slice(0, 12).map((slug, index, list) => {
  const seed = hash(slug);
  const slot = order[index]!;
  const jitterX = ((seed % 101) / 100 - .5) * 3;
  const jitterY = (((seed >>> 9) % 101) / 100 - .5) * 3;
  const anchor = list.length < 4 ? small[(list.length === 1 ? 0 : list.length === 2 ? 1 : 3) + index]! : undefined;
  return {
    slug,
    x: anchor ? anchor[0] : 18 + (slot % 3) * 32 + jitterX,
    y: anchor ? anchor[1] : 15 + Math.floor(slot / 3) * 23 + jitterY,
    wideX: anchor ? anchor[0] : 14 + (slot % 4) * 24 + jitterX,
    wideY: anchor ? anchor[1] : 23 + Math.floor(slot / 4) * 27 + jitterY,
    tone: seed % 5,
    size: 1.2 + ((seed >>> 16) % 100) / 170,
  };
});

export const atlasLines = (points: readonly AtlasPoint[], wide = false) => {
  const lines = new Map<string, { key: string; x1: number; y1: number; x2: number; y2: number }>();
  const xy = (point: AtlasPoint) => wide ? [point.wideX, point.wideY] : [point.x, point.y];
  points.forEach((point, index) => {
    const [x, y] = xy(point) as [number, number];
    points.map((other, next) => {
      const [nextX, nextY] = xy(other) as [number, number];
      return { next, distance: Math.hypot(x - nextX, y - nextY) };
    }).filter((candidate) => candidate.next !== index).sort((left, right) => left.distance - right.distance || left.next - right.next)
      .slice(0, 2).forEach(({ next }) => {
        const key = Math.min(index, next) + '-' + Math.max(index, next);
        const [x2, y2] = xy(points[next]!) as [number, number];
        if (!lines.has(key)) lines.set(key, { key, x1: x, y1: y, x2, y2 });
      });
  });
  return [...lines.values()];
};

/** Direction follows rendered pixel geometry; no off-screen wrap or fabricated grid roles. */
export const atlasNeighbour = (
  points: readonly AtlasPoint[], index: number, key: string, width: number, height: number, wide = false,
): number => {
  if (!points[index]) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return points.length - 1;
  const directions: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const direction = directions[key];
  if (!direction) return -1;
  const current = points[index]!;
  const x = (point: AtlasPoint) => (wide ? point.wideX : point.x) * width / 100;
  const y = (point: AtlasPoint) => (wide ? point.wideY : point.y) * height / 100;
  let best = index;
  let score = Infinity;
  points.forEach((point, candidate) => {
    const dx = x(point) - x(current);
    const dy = y(point) - y(current);
    const along = dx * direction[0] + dy * direction[1];
    if (along <= 0) return;
    const across = Math.abs(dx * direction[1] - dy * direction[0]);
    const distance = Math.hypot(dx, dy) + across * 1.5;
    if (distance < score) { best = candidate; score = distance; }
  });
  return best;
};
