import { devices, expect, test, type Page } from '@playwright/test';
import { swipeHero } from './hero-swipe';

const coast = '.home-hero__bg-layer--2 .home-hero__bg-frame';
const ready = (page: Page) => expect(page.getByRole('button', { name: '换一句一言' })).toBeEnabled();
const selected = (page: Page, shift: number) => expect(page.locator('.home-hero__bg')).toHaveCSS('--hero-shift', String(shift));

for (const mode of ['light', 'dark'] as const) {
  test('the ' + mode + ' cover stays readable while the central illustration decodes', async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode });
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    await page.route('**/bg1.webp', async route => { await pending; await route.continue(); });
    try {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await ready(page);
      await expect(page.locator('.home-hero')).toHaveCSS('background-image', /linear-gradient/);
      const title = page.getByRole('heading', { name: '生活倒影' });
      await page.evaluate(() => document.fonts.ready);
      await expect(title).toBeInViewport();
      await expect(page.locator('.home-hero__hitokoto-text')).toContainText('小王子');
      const before = await title.boundingBox();
      release();
      await expect(page.locator('.home-hero__bg-layer--2')).toHaveClass(/is-loaded/);
      await expect(page.locator(coast)).toHaveCSS('background-image', /bg1\.webp/);
      expect(await title.boundingBox()).toEqual(before);
    } finally { release(); }
  });

  test('a broken ' + mode + ' illustration retries on reconnection without moving the reader', async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode });
    await page.route('**/bg1.webp', route => mode === 'dark' ? route.abort() : route.fulfill({ contentType: 'image/webp', body: 'invalid' }));
    await page.goto('/');
    const status = page.locator('.home-hero').getByRole('status');
    await expect(status).toContainText('背景图加载失败');
    await expect(page.locator('.home-hero__scroll')).toBeInViewport();
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(page.locator('.home-hero__bg-layer--2')).toHaveClass(/is-loaded/);
    await expect(page.locator(coast)).toHaveCSS('background-image', /bg1\.webp\?retry=1/);
    await expect(status).toHaveCount(0);
    await selected(page, 0);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
}

for (const [width, height] of [[568, 320], [844, 390]] as const) {
  test('a missing picture at ' + width + 'px in landscape leaves the reading cue usable', async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.route('**/bg1.webp', route => route.abort());
    await page.goto('/');
    await ready(page);
    await expect(page.locator('.home-hero').getByRole('status')).toContainText('背景图加载失败');
    const cue = page.locator('.home-hero__scroll');
    await expect(cue).toBeInViewport({ ratio: 1 });
    expect(await cue.evaluate(node => {
      const box = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
        && document.documentElement.scrollWidth <= innerWidth && scrollY === 0;
    })).toBe(true);
    await cue.tap();
    await expect(page.locator('#latest-articles-title')).toBeInViewport();
  });
}

test('an unavailable side illustration does not displace a decoded picture', async ({ page }) => {
  await page.route('**/bg2.webp', route => route.abort());
  await page.goto('/');
  await ready(page);
  await swipeHero(page, -130);
  await selected(page, 1);
  await swipeHero(page, -130);
  await expect(page.locator('.home-hero').getByRole('status')).toContainText('背景图加载失败');
  await selected(page, 1);
  await expect(page.locator('.home-hero__bg-layer--3')).toHaveCSS('opacity', '1');
  await swipeHero(page, -130);
  await selected(page, -1);
});

test('the title and reading cue are available without scripting or background art', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    await page.route('**/bg1.webp', route => route.abort());
    await page.goto('/');
    await expect(page.locator('.home-hero')).toHaveCSS('background-image', /linear-gradient/);
    await expect(page.getByRole('heading', { name: '生活倒影' })).toBeVisible();
    await expect(page.locator('.home-hero__scroll')).toBeVisible();
  } finally { await page.close(); }
});

test('only deliberate horizontal swipes change pictures, also with reduced motion', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.touchscreen.tap(105, 185);
  await selected(page, 0);
  await swipeHero(page, -140);
  await selected(page, 1);
  await swipeHero(page, 140);
  await selected(page, 0);
  await swipeHero(page, 18);
  await selected(page, 0);
  const link = (await page.locator('.sky-portal a').first().boundingBox())!;
  await swipeHero(page, 140, 4, link.x + link.width / 2, link.y + link.height / 2);
  await selected(page, 0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await swipeHero(page, 140);
  await selected(page, -1);
  await expect(page.locator('.home-hero__bg-layer--1')).toHaveCSS('transform', 'none');
  await swipeHero(page, -34, -180, 165, 480);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await selected(page, -1);
});

test.describe('the theme shortcut', () => {
  test.use({ userAgent: devices['Desktop Chrome'].userAgent, isMobile: false, hasTouch: false,
    viewport: { width: 1272, height: 716 }, deviceScaleFactor: 1 });
  for (const os of ['light', 'dark'] as const) {
    test('changes the visible ' + os + ' system choice on the first click and can return to OS control', async ({ page }) => {
      await page.emulateMedia({ colorScheme: os });
      await page.goto('/');
      await ready(page);
      const button = page.getByRole('button', { name: /^切换主题/ });
      const opposite = os === 'light' ? 'dark' : 'light';
      const root = page.locator('html');
      const checkTheme = async (theme: string) => {
        await expect.poll(() => root.evaluate(node => node.classList.contains('bs-dark'))).toBe(theme === 'dark');
        await expect(page.locator(coast)).toHaveCSS('background-image', /bg1\.webp/);
      };
      await expect(root).toHaveAttribute('data-theme-mode', 'system');
      await button.click();
      await expect(root).toHaveAttribute('data-theme-mode', opposite);
      await checkTheme(opposite);
      expect(await page.evaluate(() => localStorage.getItem('blackstar-theme'))).toBe(opposite);
      await button.click();
      await button.click();
      await button.click();
      await expect(root).toHaveAttribute('data-theme-mode', os);
      await checkTheme(os);
      await expect(root).not.toHaveClass(/theme-switching/);
      await page.getByRole('button', { name: '主题与设置', exact: true }).first().click();
      const settings = page.getByRole('dialog', { name: '设置' });
      await settings.getByRole('radio', { name: '跟随' }).click();
      await expect(root).toHaveAttribute('data-theme-mode', 'system');
      await expect(root).not.toHaveClass(/theme-switching/);
      await page.emulateMedia({ colorScheme: opposite });
      await checkTheme(opposite);
    });
  }
});
