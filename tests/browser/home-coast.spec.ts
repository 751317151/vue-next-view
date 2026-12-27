import { devices, expect, test, type Page } from '@playwright/test';

// Observe browser drawing calls, without adding test state to the shipped scene.
const observeCanvas = async (page: Page) => {
  await page.addInitScript(() => {
    const canvas = CanvasRenderingContext2D.prototype;
    const clear = canvas.clearRect, ellipse = canvas.ellipse, trace = canvas.setLineDash;
    const owned = (ctx: CanvasRenderingContext2D) => ctx.canvas.classList.contains('home-hero__air');
    const calls = { frames: 0, rings: 0, x: 0, y: 0, trail: 0, leaves: 0, snow: 0, meteors: 0, fish: 0, constellation: 0 };
    // Count paths clustered at the tap within ONE frame. A drifting background
    // particle must not be mistaken for a burst, even on a high-DPI screen.
    let tap: { x: number; y: number } | undefined;
    let leaves = 0, snow = 0, meteors = 0;
    document.addEventListener('click', (event) => {
      const target = event.target as Element;
      const hero = target.closest('.home-hero');
      if (!hero || target.closest('button,a')) return;
      const rect = hero.getBoundingClientRect();
      tap = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }, true);
    const stroke = canvas.stroke, fill = canvas.fill;
    canvas.stroke = function (path?: Path2D) {
      if (owned(this) && this.strokeStyle === '#ffefb2' && this.globalAlpha > .5) calls.constellation++;
      if (tap && path instanceof Path2D && owned(this) && (this.strokeStyle === '#fff4bb' || this.strokeStyle === '#e5fbff')) {
        const matrix = this.getTransform();
        const ratio = this.canvas.width / this.canvas.clientWidth;
        if (Math.hypot(matrix.e / ratio - tap.x, matrix.f / ratio - tap.y) < 20) {
          if (this.strokeStyle === '#fff4bb') calls.leaves = Math.max(calls.leaves, ++leaves);
          else calls.snow = Math.max(calls.snow, ++snow);
        }
      }
      Reflect.apply(stroke, this, arguments);
    };
    canvas.fill = function (path?: Path2D) {
      if (owned(this) && path instanceof Path2D && this.fillStyle === '#a1e9f0') calls.fish++;
      if (owned(this) && this.fillStyle === '#fff5cf' && this.globalAlpha > .05) calls.meteors = Math.max(calls.meteors, ++meteors);
      Reflect.apply(fill, this, arguments);
    };
    Object.assign(window, { coastCalls: calls });
    canvas.clearRect = function (...args) {
      if (owned(this)) { calls.frames++; leaves = snow = meteors = 0; }
      clear.apply(this, args);
    };
    canvas.ellipse = function (...args) {
      if (owned(this)) { calls.rings++; calls.x = args[0]; calls.y = args[1]; }
      ellipse.apply(this, args);
    };
    canvas.setLineDash = function (segments: number[]) {
      if (owned(this) && segments.length) calls.trail++;
      trace.call(this, segments);
    };
  });
};
const calls = (page: Page) => page.evaluate(() => (window as typeof window & {
  coastCalls: { frames: number; rings: number; x: number; y: number; trail: number; leaves: number; snow: number; meteors: number; fish: number; constellation: number };
}).coastCalls);
const still = async (page: Page) => {
  const before = await calls(page);
  await page.evaluate(async () => { for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame); });
  expect(await calls(page)).toEqual(before);
};
const plane = (page: Page) => page.getByRole('button', { name: '放飞纸飞机' });
const train = (page: Page) => page.locator('.coast-rail__train');
const scene = (page: Page) => page.locator('.home-hero');

test('a touch makes ripples at the tap and a real flight follows the paper plane', async ({ page }) => {
  await observeCanvas(page);
  await page.goto('/');
  await expect(plane(page)).toBeVisible();
  await expect.poll(async () => (await calls(page)).frames).toBeGreaterThan(2);
  expect((await calls(page)).rings).toBe(0);
  await page.getByRole('button', { name: '换一则短记' }).tap();
  expect((await calls(page)).rings).toBe(0);
  await page.touchscreen.tap(93, 688);
  await expect.poll(async () => (await calls(page)).rings).toBeGreaterThan(1);
  expect(await calls(page)).toMatchObject({ x: 93, y: 688 });
  await expect.poll(async () => (await calls(page)).fish).toBeGreaterThan(1);
  expect((await calls(page)).constellation).toBe(0);
  await plane(page).tap();
  await expect(plane(page)).toHaveAttribute('aria-busy', 'true');
  await expect.poll(async () => (await calls(page)).trail).toBeGreaterThan(1);
  await expect(plane(page)).toHaveCSS('opacity', '0');
  await expect(plane(page)).not.toHaveAttribute('aria-busy', 'true', { timeout: 12_000 });
  await expect(plane(page)).toHaveCSS('opacity', '1');
  await plane(page).press('Enter');
  await expect(plane(page)).toHaveAttribute('aria-busy', 'true');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(plane(page)).toHaveCount(0);
  await still(page);
  await expect(train(page)).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(plane(page)).toBeVisible();
  await expect(plane(page)).not.toHaveAttribute('aria-busy', 'true');
});

test('tapping the sky traces a plane of stars and changing scenes clears it', async ({ page }) => {
  await observeCanvas(page);
  await page.goto('/');
  await expect(plane(page)).toBeVisible();
  await page.touchscreen.tap(104, 132);
  await expect.poll(async () => (await calls(page)).constellation).toBeGreaterThan(2);
  expect((await calls(page)).fish).toBe(0);
  const snow = page.getByRole('button', { name: '风景：飞雪' });
  await snow.tap();
  await expect(snow).toHaveAttribute('aria-pressed', 'true');
  const before = await calls(page);
  await page.touchscreen.tap(93, 688);
  await expect.poll(async () => (await calls(page)).frames).toBeGreaterThan(before.frames + 6);
  expect(await calls(page)).toMatchObject({ constellation: before.constellation, fish: 0 });
});

for (const [sceneName, material] of [['远行', 'leaves'], ['飞雪', 'snow']] as const) {
  test(sceneName + ' scatters a cluster of ' + material + ' at the finger instead of a water ripple', async ({ page }) => {
    await observeCanvas(page);
    await page.goto('/');
    await expect(plane(page)).toBeVisible();
    const choice = page.getByRole('button', { name: '风景：' + sceneName });
    await choice.tap();
    await expect(choice).toHaveAttribute('aria-pressed', 'true');
    await page.touchscreen.tap(93, 688);
    await expect.poll(async () => (await calls(page))[material]).toBeGreaterThanOrEqual(16);
    expect((await calls(page)).rings).toBe(0);
    expect((await calls(page))[material === 'leaves' ? 'snow' : 'leaves']).toBe(0);
    await page.getByRole('button', { name: '风景：海边站台' }).tap();
    await page.touchscreen.tap(123, 703);
    await expect.poll(async () => (await calls(page)).rings).toBeGreaterThan(1);
    expect(await calls(page)).toMatchObject({ x: 123, y: 703 });
  });
}

test('a pair of shooting stars appears shortly after the daylight coast turns to dusk', async ({ page }) => {
  await observeCanvas(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect.poll(async () => (await calls(page)).frames).toBeGreaterThan(3);
  expect((await calls(page)).meteors).toBe(0);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(async () => (await calls(page)).meteors).toBe(2);
});

for (const saved of ['light', 'dark'] as const) {
  test('the saved ' + saved + ' scene downloads only the chosen coast even with the opposite OS theme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: saved === 'dark' ? 'light' : 'dark' });
    await page.addInitScript((mode) => localStorage.setItem('blackstar-theme', mode), saved);
    const images: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (/^\/(?:home_bg|dark_mode|bg[23])\.webp$/.test(url.pathname)) images.push(url.pathname);
    });
    await page.goto('/');
    await expect(plane(page)).toBeVisible();
    const expected = saved === 'dark' ? '/dark_mode.webp' : '/home_bg.webp';
    expect(images).toEqual([expected]);
    await expect(page.locator('.home-hero__bg-layer--2 .home-hero__bg-frame')).toHaveCSS('background-image', new RegExp(expected));
  });
}

test('a slow sunset keeps daylight until the new illustration decodes, then fades in and out', async ({ page }) => {
  await observeCanvas(page);
  await page.emulateMedia({ colorScheme: 'light' });
  const base = page.locator('.home-hero__bg-layer--2 .home-hero__bg-frame');
  const overlay = base.locator('img');
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/dark_mode.webp', async (route) => {
    await blocked;
    await route.continue();
  });
  try {
    await page.goto('/');
    await expect(plane(page)).toBeVisible();
    await expect(overlay).toHaveCount(0);
    const request = page.waitForRequest('**/dark_mode.webp');
    await page.emulateMedia({ colorScheme: 'dark' });
    await request;
    await expect(base).toHaveCSS('background-image', /home_bg[.]webp/);
    await expect(overlay).toHaveCSS('opacity', '0');
    await expect(overlay).toHaveCSS('transition-property', 'opacity');
    // Wait beyond the first meteor pair's start while daylight is still painted.
    const blockedAt = (await calls(page)).frames;
    await expect.poll(async () => (await calls(page)).frames).toBeGreaterThan(blockedAt + 42);
    expect((await calls(page)).meteors).toBe(0);
    release();
    await expect(overlay).toHaveCSS('opacity', '1');
    await expect.poll(async () => (await calls(page)).meteors).toBe(2);
    expect(await overlay.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(overlay).toHaveCSS('opacity', '0');
    await expect(base).toHaveCSS('background-image', /home_bg[.]webp/);
  } finally { release(); }
});

test('a failed sunrise keeps the night view and can be retried with motion reduced', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.route('**/home_bg.webp', (route) => route.abort());
  const base = page.locator('.home-hero__bg-layer--2 .home-hero__bg-frame');
  await page.goto('/');
  await expect(page.getByRole('button', { name: '换一则短记' })).toBeEnabled();
  const failed = page.waitForEvent('requestfailed', (request) => request.url().endsWith('/home_bg.webp'));
  await page.emulateMedia({ colorScheme: 'light' });
  await failed;
  await expect(base).toHaveCSS('background-image', /dark_mode[.]webp/);
  await expect(base.locator('img')).toHaveCSS('opacity', '0');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(base.locator('img')).toHaveCount(0);
  await page.unroute('**/home_bg.webp');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(base.locator('img')).toHaveCSS('opacity', '1');
  // The shared reduced-motion rule retains a sub-frame transition duration.
  const duration = await base.locator('img').evaluate((image) => parseFloat(getComputedStyle(image).transitionDuration));
  expect(duration).toBeLessThan(.001);
});

test('the shortest landscape screens keep their reading controls and illustration within the viewport', async ({ page }) => {
  await page.goto('/');
  await expect(scene(page)).toHaveClass(/is-running/);
  for (const [width, height] of [[520, 320], [568, 320], [620, 360], [667, 375], [740, 360], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    const bounds = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      return { top: box('.home-hero__author').top, nav: box('.site-shell__header').bottom,
        note: box('.home-hero__hitokoto').bottom, letter: box('.latest-letter').top,
        bottom: box('.latest-letter').bottom, foot: box('.home-hero__foot').top,
        cue: box('.home-hero__scroll').bottom, overflow: document.documentElement.scrollWidth - innerWidth };
    });
    expect(bounds.top).toBeGreaterThanOrEqual(bounds.nav);
    expect(bounds.letter).toBeGreaterThan(bounds.note);
    expect(bounds.bottom).toBeLessThan(bounds.foot);
    expect(bounds.cue).toBeLessThanOrEqual(height);
    expect(bounds.overflow).toBeLessThanOrEqual(0);
  }
});

test.describe('desktop illustration lifecycle', () => {
  test.use({ userAgent: devices['Desktop Chrome'].userAgent, viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 2 });

  test('the canvas stops when hidden, paused or offscreen and the train runs only at the footer', async ({ page }) => {
    await observeCanvas(page);
    await page.goto('/');
    await expect(plane(page)).toBeVisible();
    const size = await page.locator('.home-hero__air').evaluate((c: HTMLCanvasElement) => c.width * c.height);
    expect(size).toBeGreaterThan(1440 * 900);
    expect(size).toBeLessThan(2_105_000);
    await expect(train(page)).toHaveCSS('animation-play-state', 'paused');
    await plane(page).press('Space');
    await expect.poll(async () => (await calls(page)).trail).toBeGreaterThan(0);
    const pause = page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('button', { name: '暂停环境动效' });
    await pause.click();
    await expect(plane(page)).toHaveCount(0);
    await still(page);
    await pause.click();
    await expect(plane(page)).toBeVisible();
    await expect(plane(page)).not.toHaveAttribute('aria-busy', 'true');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(scene(page)).not.toHaveClass(/is-running/);
    await still(page);
    await page.evaluate(() => {
      Reflect.deleteProperty(document, 'hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      window.scrollTo({ top: 200, behavior: 'instant' });
    });
    await expect.poll(() => scene(page).evaluate((element) => parseFloat(element.style.getPropertyValue('--coast-depth')))).toBeCloseTo(44, 0);
    await page.locator('.site-shell__footer').scrollIntoViewIfNeeded();
    await expect(scene(page)).not.toHaveClass(/is-running/);
    await expect(train(page)).toHaveCSS('animation-play-state', 'running');
    await still(page);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(plane(page)).toBeVisible();
    await expect(train(page)).toHaveCSS('animation-play-state', 'paused');
    const before = await calls(page);
    await expect.poll(async () => (await calls(page)).frames).toBeGreaterThan(before.frames);
    await page.locator('.sky-portal a').first().click();
    await expect(page.locator('.home-hero')).toHaveCount(0);
    await still(page);
  });
});
