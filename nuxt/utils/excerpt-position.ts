export interface ExcerptRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface ExcerptPosition {
  left: number;
  top: number;
  side: 'above' | 'below';
}

/** Place the measured paper outside the visible selection, within usable viewport bounds. */
export const positionExcerptToolbar = (
  rects: readonly ExcerptRect[],
  size: { width: number; height: number },
  bounds: ExcerptRect,
  gap = 10,
): ExcerptPosition | null => {
  if (![size.width, size.height, ...Object.values(bounds), gap].every(Number.isFinite)
    || size.width <= 0 || size.height <= 0 || gap < 0
    || size.width > bounds.right - bounds.left || size.height > bounds.bottom - bounds.top) return null;

  const visible = rects.filter((rect) => Object.values(rect).every(Number.isFinite)
    && rect.right > rect.left && rect.bottom > rect.top
    && rect.bottom > bounds.top && rect.top < bounds.bottom
    && rect.right > bounds.left && rect.left < bounds.right);
  if (!visible.length) return null;
  const first = visible.reduce((a, b) => a.top <= b.top ? a : b);
  const last = visible.reduce((a, b) => a.bottom >= b.bottom ? a : b);
  const above = first.top - gap - size.height;
  const below = last.bottom + gap;
  const side = above >= bounds.top ? 'above' : below + size.height <= bounds.bottom ? 'below' : null;
  // If the selection fills the usable viewport, keep native selection controls
  // available rather than covering the words the reader just selected.
  if (!side) return null;
  const anchor = side === 'above' ? first : last;
  const center = (Math.max(bounds.left, anchor.left) + Math.min(bounds.right, anchor.right)) / 2;
  return {
    left: Math.max(bounds.left, Math.min(bounds.right - size.width, center - size.width / 2)),
    top: side === 'above' ? above : below,
    side,
  };
};
