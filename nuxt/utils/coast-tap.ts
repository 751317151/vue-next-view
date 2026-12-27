// Local artwork for the two parts of the coast. The parent owns the clock,
// canvas and all visibility/motion gates. There are no independent timers.
export const createCoastTap = (
  ctx: CanvasRenderingContext2D,
  spark: (x: number, y: number, size: number, color: string) => void,
) => {
  const body = new Path2D('M-13 0Q0-14 18 0Q7 11-13 0Z');
  const fin = new Path2D('M7 1Q1-1-10-14Q-11-1 1 4Z');
  const tail = new Path2D('M-11 0Q-15-1-23-7L-20 0L-23 7Q-17 4-11 0Z');
  // Sketch the folds of the paper plane as a constellation.
  const stars = [[0, 0], [66, -53], [22, 30], [0, 0], [-42, -15], [66, -53], [-9, -7], [-12, 21], [6, 9]] as const;
  const drops = Array.from({ length: 12 }, (_, i) => ({
    vx: ((i * 7) % 13 - 6) * 11, vy: 32 + (i * 19) % 87,
  }));
  let active: { x: number; y: number; age: number; size: number; direction: number; sea: boolean } | undefined;

  const start = (x: number, y: number, width: number, height: number, sea: boolean) => {
    const size = Math.min(1.2, width / 525, height / 430);
    const direction = sea ? (x > width / 2 ? -1 : 1) : (x + 80 * size > width ? -1 : 1);
    // Keep the wings and the rising nose in frame. The initial burst and
    // ripples still originate at the exact pointer coordinates.
    if (!sea) {
      x = Math.max(size * 51, Math.min(width - size * 51, x));
      y = Math.max(size * 77, y);
    }
    active = { x, y, age: 0, size, direction, sea };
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
  const drawSplash = (x: number, age: number) => {
    if (age < 0 || age > .63) return;
    for (const { vx, vy } of drops) {
      const y = age * (200 * age - vy);
      if (y > 0) continue;
      ctx.globalAlpha = 1 - age / .63;
      spark(x + age * vx, y, 1.2 + vy / 90, '#ddffff');
    }
    ctx.globalAlpha = .9 * (1 - age / .63);
    ctx.strokeStyle = '#d9ffff';
    ctx.lineWidth = 1.6;
    const r = 5 + 41 * Math.sqrt(age);
    ctx.beginPath();
    ctx.moveTo(x - r, 0);
    ctx.bezierCurveTo(x - r, 8, x + r, 8, x + r, 0);
    ctx.stroke();
  };
  const drawFish = (age: number) => {
    const u = (age - .08) / .94;
    const distance = 138, lift = 62;
    drawSplash(0, age);
    drawSplash(distance, age - 1.02);
    if (u < 0 || u > 1) return;
    const rise = 4 * lift * u * (1 - u);
    const x = u * distance;
    // Clip the fish against the waterline at take-off and re-entry.
    ctx.beginPath();
    ctx.rect(-36, -150, distance + 72, 150);
    ctx.clip();
    ctx.translate(x, 10 - rise);
    ctx.rotate(Math.atan2(4 * lift * (2 * u - 1), distance));
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#17435c';
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'round';
    ctx.save();
    ctx.translate(-11, 0);
    ctx.rotate(.44 * Math.sin(26 * u));
    ctx.translate(11, 0);
    ctx.fillStyle = '#ffbd70'; ctx.fill(tail); ctx.stroke(tail);
    ctx.restore();
    ctx.fillStyle = '#fff7d9'; ctx.fill(body); ctx.stroke(body);
    ctx.fillStyle = '#69cada';
    ctx.beginPath(); ctx.moveTo(-12, 0); ctx.quadraticCurveTo(0, -12, 16, -.6); ctx.fill();
    ctx.fillStyle = '#163e50';
    ctx.beginPath(); ctx.arc(10, -1.5, 1.65, 0, Math.PI * 2); ctx.fill();
    ctx.scale(1, .85 + .26 * Math.sin(u * 18));
    ctx.fillStyle = '#a1e9f0'; ctx.fill(fin); ctx.stroke(fin);
  };
  const reset = () => { active = undefined; };
  const draw = (dt: number) => {
    if (!active) return;
    active.age += dt;
    const { age, x, y, direction, size, sea } = active;
    if (age >= (sea ? 1.65 : 2.1)) return reset();
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(direction * size, size);
    if (sea) drawFish(age);
    else drawPlane(age);
    ctx.restore();
  };
  return { start, draw, reset };
};
