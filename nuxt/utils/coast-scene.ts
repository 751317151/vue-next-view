import { createCoastTap } from './coast-tap';

// All distances are in CSS pixels, all velocities in pixels per second.
const tau = Math.PI * 2;
const random = (low: number, high: number) => low + Math.random() * (high - low);
const wrap = (value: number, limit: number) => ((value % limit) + limit) % limit;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const colors = ['#fff9e4', '#ffce71', '#b3f6ff'];
type Drift = 'star' | 'leaf' | 'ice';

// Cache the broad, feathered edge of a nearby speck. No per-frame gradients or blur filters.
const lightSprite = (color: string) => {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 48;
  const context = sprite.getContext('2d');
  if (context) {
    const halo = context.createRadialGradient(24, 24, 0, 24, 24, 24);
    halo.addColorStop(0, color);
    halo.addColorStop(.15, color + 'ce');
    halo.addColorStop(.46, color + '44');
    halo.addColorStop(1, color + '00');
    context.fillStyle = halo;
    context.fillRect(0, 0, 48, 48);
  }
  return sprite;
};

export const createCoastScene = (ctx: CanvasRenderingContext2D) => {
  const sprites = colors.map(lightSprite);
  const leaf = new Path2D('M-10 1Q-5-7 2-5L10-3Q5 7-3 5Z');
  const fold = new Path2D('M-10 1Q-1 1 10-3Q5 7-3 5Z');
  const vein = new Path2D('M-13 2Q-2 1 6-2M-2 0l2-3M2-1l2 2');
  const crystal = new Path2D();
  for (let i = 0; i < 6; i++) {
    const angle = i * tau / 6, x = Math.cos(angle), y = Math.sin(angle);
    crystal.moveTo(0, 0);
    crystal.lineTo(x * 10, y * 10);
    crystal.moveTo(x * 8 - 2.5 * y, y * 8 + 2.5 * x);
    crystal.lineTo(x * 5, y * 5);
    crystal.lineTo(x * 8 + 2.5 * y, y * 8 - 2.5 * x);
  }
  // Reuse the same shapes as the stationary SVG. Canvas banks the whole craft
  // along its tangent while the dotted trail falls away behind it.
  const folds = ([
    ['M2 30 81 3 49 64 34 42Z', '#fffcee'],
    ['M34 42 81 3 28 36 26 58 39 49', '#85bdd4'],
    ['M34 42 26 58 39 49', '#306481'],
    ['M49 64 54 55 41 44 37 48Z', '#f9ae65'],
  ] as const).map(([path, color]) => ({ path: new Path2D(path), color }));
  const wind = Array.from({ length: 98 }, () => ({
    x: Math.random(), y: Math.random(), depth: Math.random(), phase: random(0, tau),
  }));
  const sea = Array.from({ length: 124 }, () => ({
    x: Math.random(), y: Math.random(), phase: random(0, tau), speed: random(1.6, 4.2),
  }));
  const gulls = Array.from({ length: 7 }, (_, i) => ({
    x: [0, 27, 54, 84, 113, 140, 196][i]!, y: random(-23, 23), size: random(6, 13), phase: random(0, tau),
  }));
  const spray: { x: number; y: number; vx: number; vy: number; life: number; age: number; size: number; kind: Drift }[] = [];
  const ripples: { x: number; y: number; age: number }[] = [];
  let width = 0;
  let height = 0;
  let t = 0;
  let duskTime = 0;
  let shift = 0;
  let weather = 0;
  let mouseX = -500;
  let mouseY = -500;
  let lastWisp = 0;
  let wispX = -500;
  let wispY = -500;
  let flight: { x: number; y: number; start: number; size: number } | undefined;
  let frameHeight = 0;
  let horizon = 0;
  const setSize = (w: number, h: number) => {
    if (width === w && height === h) return;
    width = w; height = h;
    // Project the illustrated 16:9 shoreline into the background-size: cover crop.
    frameHeight = Math.max(height, (width + 2 * Math.min(72, Math.max(32, width * .05))) * 9 / 16) * 1.02;
    horizon = height * .54 + frameHeight * .24;
    tap.reset();
  };
  const setScene = (value: number) => {
    shift = value;
    if (Math.abs(shift) > .5) tap.reset();
  };
  const drift = (): Drift => shift < -.5 ? 'leaf' : shift > .5 ? 'ice' : 'star';
  const point = (x: number, y: number) => {
    // Measure from the previous emitted spark. High-frequency pointer events
    // often move only one CSS pixel at a time, even during a long stroke.
    if (x < 0 || y < 0 || mouseX < 0 || mouseY < 0) {
      wispX = x; wispY = y;
    } else if (t - lastWisp >= .035 && Math.hypot(x - wispX, y - wispY) > 3 && spray.length < 72) {
      spray.push({ x, y, vx: random(-25, 25), vy: random(-64, -18), life: random(.32, .74), age: 0, size: random(2, 6), kind: drift() });
      lastWisp = t;
      wispX = x; wispY = y;
    }
    mouseX = x; mouseY = y;
  };
  const spark = (x: number, y: number, size: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - size * 1.35);
    ctx.quadraticCurveTo(x + size * .1, y - size * .1, x + size, y);
    ctx.quadraticCurveTo(x + size * .1, y + size * .1, x, y + size * 1.35);
    ctx.quadraticCurveTo(x - size * .1, y + size * .1, x - size, y);
    ctx.quadraticCurveTo(x - size * .1, y - size * .1, x, y - size * 1.35);
    ctx.fill();
  };
  const tap = createCoastTap(ctx, spark);
  const burst = (x: number, y: number, count: number) => {
    const kind = drift();
    if (kind === 'star') {
      if (ripples.length === 4) ripples.shift();
      ripples.push({ x, y, age: 0 });
    }
    for (let i = 0; i < count; i++) {
      const angle = random(0, tau);
      const speed = random(42, 165);
      if (spray.length === 72) spray.shift();
      spray.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 45, life: random(.6, 1.35), age: 0, size: random(3, 8), kind });
    }
  };
  const splash = (x: number, y: number) => {
    burst(x, y, 16);
    if (drift() !== 'star') return;
    const sea = y >= horizon - frameHeight * .025 && y <= horizon + frameHeight * .095;
    if (sea || y < height * .68) tap.start(x, y, width, height, sea);
  };
  const launch = (x: number, y: number, size: number) => {
    flight = { x, y, size, start: t };
    burst(x, y, 24);
  };
  const drawWater = (light: number, sunset: boolean) => {
    if (horizon >= height) return;
    const glow = sunset ? '#ffdb98' : '#d9ffff';
    for (const line of sea) {
      const y = horizon + (.009 + line.y * .067) * frameHeight;
      const x = width * line.x + 8 * Math.sin(t * .54 + line.phase);
      const d = Math.abs(line.x - (sunset ? .76 : .16));
      const pulse = Math.max(0, Math.sin(t * line.speed + line.phase));
      if (!pulse || Math.abs(x - (width * .5 - frameHeight * .03)) < frameHeight * .052) continue;
      const size = (1 + 10 * line.y) * (1 + 1.3 * pulse);
      ctx.globalAlpha = light * pulse * (.2 + .68 * Math.exp(-d * 6));
      ctx.fillStyle = glow;
      ctx.fillRect(x, y, size, .6 + 1.1 * line.y);
      if (pulse > .91 && line.y > .45) spark(x + size * .37, y, (pulse - .91) * 50, glow);
    }
  };
  const drawFlock = (light: number) => {
    const scale = Math.min(1.3, width / 1180 + .27);
    const center = wrap(.66 * width + 260 * scale - t * (width / 34 + 7), width + 340 * scale) - 260 * scale;
    for (const gull of gulls) {
      const x = center + gull.x * scale;
      const y = height * (width < 640 ? .19 : .245) + (gull.y + Math.sin(t * .54 + gull.phase) * 8 + Math.sin(t * .24) * 32) * scale;
      const beat = Math.sin(t * 5.6 + gull.phase) * Math.max(0, Math.cos(t * 1.2 + gull.phase));
      const tip = -5 + 11 * beat;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(.09 + .2 * Math.sin(t * .75 + gull.phase));
      ctx.scale(gull.size * scale / 11, gull.size * scale / 11);
      ctx.globalAlpha = light * .94;
      ctx.fillStyle = '#fffbe9';
      ctx.strokeStyle = '#163e5a5c';
      ctx.lineWidth = .6;
      ctx.beginPath();
      ctx.moveTo(-14, tip);
      ctx.quadraticCurveTo(-6, tip * .52 - 3, 0, 0);
      ctx.quadraticCurveTo(4, tip * .85 - 4, 13, tip - 3);
      ctx.quadraticCurveTo(5, tip * .6, 1, 3);
      ctx.lineTo(-1, 3);
      ctx.quadraticCurveTo(-7, tip * .45, -14, tip);
      ctx.fill(); ctx.stroke(); ctx.restore();
    }
  };
  const drawLeaf = (x: number, y: number, scale: number, angle: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + .35 * Math.sin(angle * 1.3));
    ctx.scale(scale, scale * Math.cos(angle * 1.7));
    ctx.fillStyle = '#ffe79a'; ctx.fill(leaf);
    ctx.fillStyle = '#eb8e40'; ctx.fill(fold);
    ctx.lineWidth = .85; ctx.strokeStyle = '#fff4bb'; ctx.stroke(vein);
    ctx.restore();
  };
  const drawCrystal = (x: number, y: number, scale: number, angle: number) => {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);
    ctx.lineCap = 'round'; ctx.lineWidth = 1.55; ctx.strokeStyle = '#e5fbff';
    ctx.stroke(crystal); ctx.restore();
  };
  const drawMeteor = (light: number) => {
    // A short pair of streaks with long stretches of quiet sky in between.
    for (let i = 0; i < 2; i++) {
      const u = wrap(duskTime - .7 - i * .42, 13.5) / 1.65;
      if (u > 1) continue;
      const x = width * (.87 - u * .41 - i * .095);
      const y = height * (.04 + u * .24 + i * .012);
      const tail = Math.min(u, .22) * (1 - i * .35);
      const dx = width * .41 * tail, dy = height * .24 * tail;
      ctx.globalAlpha = light * Math.sin(Math.PI * u) * (1 - i * .3);
      ctx.fillStyle = '#fff5cf';
      ctx.beginPath(); ctx.moveTo(x, y - 1); ctx.lineTo(x + dx, y - dy); ctx.lineTo(x, y + 1); ctx.fill();
      ctx.drawImage(sprites[1]!, x - 18, y - 18, 36, 36);
      spark(x, y, 4 - i, '#fff9ed');
      ctx.globalAlpha *= .55;
      for (let j = 1; j < 9; j++) {
        const k = j / 9;
        ctx.fillRect(x + k * dx, y - k * dy + 4 * Math.sin(j * 5 + u * 9), 2 - k, 2 - k);
      }
    }
  };
  const drawWind = (dt: number, sunset: boolean) => {
    const snow = Math.max(0, weather), autumn = Math.max(0, -weather);
    const count = Math.min(wind.length, Math.round(30 + width * height / 18000 + snow * 26));
    const gust = .5 + .5 * Math.sin(t * 1.5);
    for (let i = 0; i < count; i++) {
      const p = wind[i]!;
      const z = p.depth * p.depth;
      const phase = t * (.58 + z) + p.phase;
      const vx = 9 + 37 * z + 12 * Math.cos(phase) + snow * (24 * Math.sin(phase) - 21) + autumn * (35 + gust * 85) * (.38 + z);
      const vy = snow * (39 + 70 * z) + autumn * (22 + z * 31 + 28 * Math.cos(phase)) - 5 - z * 14 + 10 * Math.sin(phase);
      p.x = wrap(p.x + dt * vx / (width + 50), 1);
      p.y = wrap(p.y + dt * vy / (height + 50), 1);
      let x = p.x * (width + 50) - 25;
      let y = p.y * (height + 50) - 25;
      const dx = x - mouseX, dy = y - mouseY;
      const field = Math.max(0, 1 - (dx * dx + dy * dy) / 19000);
      x += field * (dx - dy) * .55;
      y += field * (dx + dy) * .55;
      const shimmer = .5 + .5 * Math.cos(phase * 1.6);
      const size = 2 + z * 8 + field * 5;
      const tone = snow > .5 ? 2 : autumn > .5 || sunset || i % 3 === 0 ? 1 : i % 3 === 1 ? 0 : 2;
      ctx.globalAlpha = .21 + shimmer * .68;
      ctx.drawImage(sprites[tone]!, x - size, y - size, size * 2, size * 2);
      if (snow > .35 && i % 7 === 0) {
        ctx.globalAlpha = snow * (.5 + shimmer * .45);
        drawCrystal(x, y, .54 + z * .88 + field * .42, phase * .61);
      } else if (autumn > .35 && i % 3 === 0) {
        ctx.globalAlpha = autumn * (.58 + shimmer * .36);
        drawLeaf(x, y, .58 + z * .93 + field * .5, phase * 1.6);
      } else if (i % 5 === 0 && snow < .45) {
        spark(x, y, size * (.42 + shimmer * .56), colors[tone]!);
      } else if (i % 6 === 1 && snow < .45) {
        // A tumbling petal alternately shows its edge and the sunlit face.
        ctx.save(); ctx.translate(x, y); ctx.rotate(phase * 1.35);
        ctx.scale(.4 + z, Math.cos(phase * 1.2) * (.55 + z));
        ctx.fillStyle = i % 4 === 1 ? '#ffe6cb' : '#fffdf4';
        ctx.beginPath(); ctx.moveTo(-7, 1); ctx.quadraticCurveTo(-3, -4, 7, 0); ctx.quadraticCurveTo(0, 5, -7, 1); ctx.fill(); ctx.restore();
      } else {
        ctx.fillStyle = colors[tone]!;
        ctx.beginPath(); ctx.arc(x, y, .55 + z * (1.5 + snow * 1.7), 0, tau); ctx.fill();
      }
    }
  };
  const drawFlight = () => {
    if (!flight) return;
    const { x, y, start, size } = flight;
    const progress = clamp((t - start) / 3.8);
    // Two cubic arcs with a shared tangent. Begin in the direction the plane
    // points, bank over the horizon, and lift off towards the left edge.
    const path = (v: number) => {
      const outward = v <= .44;
      const u = outward ? v / .44 : (v - .44) / .56;
      const curve = (a: number, b: number, c: number, d: number) =>
        (1 - u) ** 3 * a + 3 * (1 - u) ** 2 * u * b + 3 * (1 - u) * u ** 2 * c + u ** 3 * d;
      const turn = Math.min(height * .23, width * .17);
      return outward
        ? { x: curve(x, x + turn, width * .97, width * .65), y: curve(y, y - turn * .8, height * .51, height * .56) }
        : { x: curve(width * .65, width * .24, width * .41, -65), y: curve(height * .56, height * .625, height * .2, height * .19) };
    };
    const p = path(progress), next = path(progress + .002);
    ctx.save();
    ctx.globalAlpha = .9 * clamp((1 - progress) * 7);
    ctx.setLineDash([5, 9]); ctx.strokeStyle = '#fffce0'; ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 48; i >= 0; i--) { const s = path(Math.max(0, progress - i * .0055)); ctx.lineTo(s.x, s.y); }
    ctx.stroke(); ctx.setLineDash([]);
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(next.y - p.y, next.x - p.x));
    const scale = size / 86 * (1 + Math.sin(progress * tau - .5) * .28 - progress * .42);
    const bank = Math.cos(Math.PI * clamp((progress - .14) * 6));
    ctx.scale(scale, scale * bank);
    ctx.rotate(.64); ctx.translate(-43, -34);
    ctx.globalAlpha = 1; ctx.lineJoin = 'round'; ctx.strokeStyle = '#214570'; ctx.lineWidth = 1.4;
    for (const [i, fold] of folds.entries()) {
      ctx.fillStyle = fold.color;
      ctx.fill(fold.path);
      if (i < 2) ctx.stroke(fold.path);
    }
    ctx.restore();
    if (progress >= 1) flight = undefined;
  };
  const drawSpray = (dt: number) => {
    for (let i = spray.length - 1; i >= 0; i--) {
      const p = spray[i]!;
      p.age += dt;
      if (p.age >= p.life) { spray.splice(i, 1); continue; }
      p.vy += dt * (p.kind === 'ice' ? 95 : 180);
      if (p.kind === 'leaf') p.vx += dt * 135;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const remaining = 1 - p.age / p.life;
      ctx.globalAlpha = remaining;
      const size = p.size * Math.sqrt(remaining);
      if (p.kind === 'ice') drawCrystal(p.x, p.y, size * .14, p.age * 2 + p.size);
      else if (p.kind === 'leaf') drawLeaf(p.x, p.y, size * .16, p.age * 5 + p.size);
      else spark(p.x, p.y, size, colors[i % 3]!);
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      const ring = ripples[i]!;
      ring.age += dt;
      if (ring.age > 1.15) { ripples.splice(i, 1); continue; }
      const radius = 82 * (1 - Math.exp(-ring.age * 3));
      ctx.strokeStyle = '#fffde4';
      ctx.globalAlpha = .85 * (1 - ring.age / 1.15);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const r of [radius, radius * .74]) {
        ctx.moveTo(ring.x + r, ring.y);
        ctx.ellipse(ring.x, ring.y, r, r * (ring.y > height * .68 ? .24 : .88), 0, 0, tau);
      }
      ctx.stroke();
    }
  };
  const draw = (dt: number, sunset: boolean) => {
    t += dt;
    ctx.clearRect(0, 0, width, height);
    weather += (shift - weather) * (1 - Math.exp(-dt * 9));
    const light = 1 - Math.abs(weather);
    // Start a pair when dusk reaches the coast, including a return from a side scene.
    duskTime = sunset && light > .5 ? duskTime + dt : 0;
    if (light > .01) {
      drawWater(light, sunset); drawFlock(light);
      if (sunset) drawMeteor(light);
    }
    drawWind(dt, sunset);
    drawFlight(); drawSpray(dt); tap.draw(dt);
    ctx.globalAlpha = 1;
    return Boolean(flight);
  };
  const reset = () => {
    ctx.clearRect(0, 0, width, height);
    tap.reset();
    ripples.length = spray.length = 0;
    flight = undefined;
    weather = shift;
    point(-500, -500);
  };
  return { setSize, setScene, point, launch, splash, draw, reset };
};
