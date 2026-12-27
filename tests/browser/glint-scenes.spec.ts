import { expect, test, type Page } from '@playwright/test';

const frames = (page: Page) => page.locator('.glint-projector__frame');
const thumbs = (page: Page) => page.locator('.glint-projector__thumb');
const current = (page: Page) => page.locator('.glint-projector__frame:visible');
const ready = async (page: Page) => {
  await page.goto('/glints');
  await expect(page.locator('.site-shell--tools-ready')).toBeAttached({ timeout: 30_000 });
};
const drawingMotions = (page: Page) => page.locator('.glint-drawing').evaluateAll((art) => art.flatMap((item) =>
  item.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running').map(() => item.getAttribute('data-scene')),
));

test('a homepage print opens its own story even at the edge over the fold', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.site-shell--tools-ready')).toBeAttached({ timeout: 30_000 });
  await expect(page.locator('.glint-drawing')).toHaveCount(0);
  const print = page.locator('.home-note__print').first();
  for (const width of [980, 390, 320]) {
    await page.setViewportSize({ width, height: 720 });
    await print.scrollIntoViewIfNeeded();
    await expect.poll(() => print.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return element.querySelector('img')!.naturalWidth > 0 && [rect.top + 8, rect.bottom - 12].every((y) =>
        element.closest('a')!.contains(document.elementFromPoint(rect.left + rect.width / 2, y)));
    })).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  const path = await print.evaluate(element => element.closest('a')!.pathname);
  const bounds = (await print.boundingBox())!;
  await page.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + bounds.height - 12);
  await expect(page).toHaveURL(url => url.pathname === path);
  await expect(page.locator('.glint-drawing')).toHaveAttribute('data-scene', 'fridge');
});

test('the projector pauses a playing film and animates only the visible drawing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await ready(page);
  const film = frames(page).first().locator('video');
  await current(page).getByRole('button', { name: /播放无声短片/ }).click();
  await expect.poll(() => film.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0);
  for (const [index, scene] of ['fridge', 'window', 'library', 'cat'].entries()) {
    await thumbs(page).nth(index + 1).click();
    await expect(film).toHaveJSProperty('paused', true);
    await expect(current(page).locator('svg.glint-drawing')).toHaveAttribute('data-scene', scene);
    await expect.poll(async () => Array.from(new Set(await drawingMotions(page)))).toEqual([scene]);
  }
  await thumbs(page).first().click();
  await expect(film).toBeVisible();
  await expect(film).toHaveJSProperty('paused', true);
  expect(await film.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0);
  await expect.poll(() => drawingMotions(page)).toEqual([]);
});

test('the illustrated page follows system and site settings, even when the scene is below the fold', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 740 });
  await ready(page);
  await thumbs(page).last().click();
  await expect.poll(() => drawingMotions(page)).toContain('cat');
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await expect.poll(() => drawingMotions(page)).toEqual([]);
  await current(page).scrollIntoViewIfNeeded();
  await expect.poll(() => drawingMotions(page)).toContain('cat');
  for (const preference of ['bs-motion-paused', 'bs-reduced-motion']) {
    await page.evaluate((key) => document.documentElement.classList.add(key), preference);
    await expect.poll(() => drawingMotions(page)).toEqual([]);
    await page.evaluate((key) => document.documentElement.classList.remove(key), preference);
    await expect.poll(() => drawingMotions(page)).toContain('cat');
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => drawingMotions(page)).toEqual([]);
  await current(page).locator('.glint-projector__open').click();
  await expect(page.locator('.glint-projector')).toHaveCount(0);
  await expect(page.locator('.glint-drawing')).toHaveAttribute('data-scene', 'cat');
  await expect(page.locator('h1')).toHaveText('晒太阳的猫');
  await expect.poll(() => drawingMotions(page)).toEqual([]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(() => drawingMotions(page)).toContain('cat');
});

test('all five stills, the native player and the detail artwork work before JavaScript', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 680 } });
  try {
    await page.goto('/glints');
    await expect(current(page).locator('video')).toHaveJSProperty('controls', true);
    await expect(thumbs(page).locator('img')).toHaveCount(5);
    for (let index = 1; index < 5; index++) {
      const thumb = thumbs(page).nth(index);
      await thumb.click();
      const kind = await current(page).locator('.glint-drawing').getAttribute('data-scene');
      await expect(thumb.locator('img')).toHaveAttribute('src', '/glints-media/' + kind + '.webp');
      expect(await thumb.locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThanOrEqual(320);
    }
    await current(page).locator('.glint-projector__open').click();
    await expect(page.locator('svg.glint-drawing')).toHaveAccessibleName(/橘猫/);
  } finally { await page.close(); }
});
