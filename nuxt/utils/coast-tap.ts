// The hero owns the clock and visibility gates for the constellation.
export const createCoastTap = (
  ctx: CanvasRenderingContext2D,
  spark: (x: number, y: number, size: number, color: string) => void,
) => {
  // Sketch the folds of the paper plane as a constellation.
  const stars = [[0, 0], [66, -53], [22, 30], [0, 0], [-42, -15], [66, -53], [-9, -7], [-12, 21], [6, 9]] as const;
  let active: { x: number; y: number; age: number; size: number; direction: number } | undefined;
  const start = (x: number, y: number, width: number, height: number) => {
    const size = Math.min(1.2, width / 525, height / 430);
    const direction = x + 80 * size > width ? -1 : 1;
    // Keep the wings and the rising nose in frame, even near an edge.
    x = Math.max(size * 51, Math.min(width - size * 51, x));
    y = Math.max(size * 77, Math.min(height - size * 32, y));
    active = { x, y, age: 0, size, direction };
  };
  const drawPlane = (age: number) => {
    const progress = Math.max(0, (age - .09) * 10);
    const fade = Math.min(1, (2.1 - age) * 1.8);
    ctx.translate(0, -age * 7);
    ctx.strokeStyle = '#ffefb2';
    ctx.lineWidth = 1.35;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let i = 1; i < stars.length; i++) {
      const [x, y] = stars[i - 1]!;
      const [nx, ny] = stars[i]!;
      const u = Math.min(1, progress - i + 1);
      if (u <= 0) break;
      ctx.lineTo(x + u * (nx - x), y + u * (ny - y));
    }
    ctx.globalAlpha = fade * .83;
    ctx.stroke();
    for (let i = 0; i < stars.length && i <= progress; i++) {
      if (i === 3 || i === 5) continue;
      const [x, y] = stars[i]!;
      const pulse = Math.max(0, 1 - (progress - i) * .55);
      ctx.globalAlpha = fade;
      spark(x, y, (i < 2 ? 5.6 : 3.7) + pulse * 4, i < 2 ? '#ffe291' : '#fcfff4');
    }
  };
  const reset = () => { active = undefined; };
  const draw = (dt: number) => {
    if (!active) return;
    active.age += dt;
    const { age, x, y, direction, size } = active;
    if (age >= 2.1) return reset();
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(direction * size, size);
    drawPlane(age);
    ctx.restore();
  };
  return { start, draw, reset };
};
