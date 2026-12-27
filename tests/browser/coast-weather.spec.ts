import { devices, expect, test, type Page } from '@playwright/test';

const coast = '.home-hero__bg-layer--2 .home-hero__bg-frame';
const preview = '.home-hero__bg-layer--2 .coast-horizon';
const ready = (page: Page) => expect(page.getByRole('button', { name: '换一则短记' })).toBeEnabled();
const choose = (page: Page, name: string) => page.getByRole('button', { name: '风景：' + name });

for (const mode of ['light', 'dark'] as const) {
  const url = mode === 'light' ? '/home_bg.webp' : '/dark_mode.webp';
  test('the ' + mode + ' crossing is drawn before the artwork arrives and resolves in place', async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode });
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    await page.route('**' + url, async (route) => { await pending; await route.continue(); });
    try {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await ready(page);
      const horizon = page.locator(preview);
      await expect(horizon).toBeVisible();
      await expect(horizon).toHaveCSS('background-image', /linear-gradient/);
      const title = page.getByRole('heading', { name: '生活倒影' });
      await page.evaluate(() => document.fonts.ready);
      const before = await title.boundingBox();
      release();
      await expect(horizon).toHaveCount(0);
      await expect(page.locator(coast)).toHaveCSS('background-image', new RegExp(url));
      expect(await title.boundingBox()).toEqual(before);
    } finally { release(); }
  });

  test('a broken ' + mode + ' illustration keeps the crossing until retry or reconnection', async ({ page }) => {
    await page.emulateMedia({ colorScheme: mode });
    const fail = new RegExp(url + '(?:[?].*)?$');
    await page.route(fail, (route) => mode === 'dark' ? route.abort() : route.fulfill({ contentType: 'image/webp', body: 'invalid' }));
    await page.goto('/');
    const retry = page.getByRole('button', { name: /海边站台加载失败/ });
    await expect(retry).toBeVisible();
    await expect(page.locator(preview)).toBeVisible();
    await page.unroute(fail);
    const response = page.waitForResponse((reply) => new URL(reply.url()).pathname === url && reply.ok());
    if (mode === 'dark') await page.evaluate(() => window.dispatchEvent(new Event('online')));
    else await retry.tap();
    await response;
    await expect(page.locator(preview)).toHaveCount(0);
    await expect(retry).toHaveCount(0);
    await expect(page.locator(coast)).toHaveCSS('background-image', /retry=1/);
    await expect(choose(page, '海边站台')).toHaveAttribute('aria-pressed', 'true');
  });
}

for (const [width, height] of [[568, 320], [844, 390]] as const) {
  test('a broken coast at ' + width + 'px in landscape has an unobstructed retry control', async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.route('**/home_bg.webp', route => route.abort());
    await page.goto('/');
    await ready(page);
    const retry = page.getByRole('button', { name: /海边站台加载失败/ });
    await expect(retry).toBeInViewport({ ratio: 1 });
    expect(await retry.evaluate((button) => {
      const { top, left, width, height } = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(left + width / 2, top + height / 2))
        && document.documentElement.scrollWidth <= innerWidth && scrollY === 0;
    })).toBe(true);
    await retry.tap();
    await expect(page.locator(preview)).toHaveCount(0);
    await expect(page.locator(coast)).toHaveCSS('background-image', /retry=1/);
    await expect(choose(page, '海边站台')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
}

test('switching back to an unavailable first image keeps the decoded sky intact', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.route(/\/home_bg\.webp/, (route) => route.abort());
  await page.goto('/');
  const retry = page.getByRole('button', { name: /海边站台加载失败/ });
  await expect(retry).toBeVisible();
  await expect(page.locator(preview)).toBeVisible();
  await page.emulateMedia({ colorScheme: 'dark' });
  const other = page.locator(coast + ' img');
  await expect(other).toHaveCSS('opacity', '1');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(retry).toBeVisible();
  await expect(other).toHaveCSS('opacity', '1');
  await page.unroute(/\/home_bg\.webp/);
  await retry.tap();
  await expect(other).toHaveCSS('opacity', '0');
  await expect(page.locator(preview)).toHaveCount(0);
});

test('the crossing remains visible with scripting disabled and an unavailable image', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    await page.route('**/home_bg.webp', (route) => route.abort());
    await page.goto('/');
    await expect(page.locator(preview)).toBeVisible();
    await expect(page.locator('.home-hero__scroll')).toBeVisible();
  } finally { await page.close(); }
});

test('horizontal gestures change weather while short taps, vertical scrolling and controls stay independent', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  const client = await page.context().newCDPSession(page);
  const stroke = async (from: number, y: number, dx: number, dy: number) => {
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from, y }] });
    for (let i = 1; i <= 6; i++) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from + dx * i / 6, y: y + dy * i / 6 }] });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const selected = (name: string) => expect(choose(page, name)).toHaveAttribute('aria-pressed', 'true');
  await stroke(270, 690, -170, 4);
  await selected('飞雪');
  await expect(page.locator('.home-hero__bg-layer--3')).toHaveCSS('opacity', '1');
  await stroke(105, 690, 168, 2);
  await selected('海边站台');
  await stroke(105, 690, 18, 2);
  await selected('海边站台');
  const note = await page.locator('.home-hero__note').boundingBox();
  await stroke(note!.x + 40, note!.y + 12, 166, 4);
  await selected('海边站台');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await stroke(105, 690, 170, 5);
  await selected('远行');
  await expect(page.locator('.home-hero__bg-layer--1')).toHaveCSS('transform', 'none');
  await stroke(165, 690, -34, -180);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await selected('远行');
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
      await expect(root).toHaveAttribute('data-theme-mode', 'system');
      await button.click();
      await expect(root).toHaveAttribute('data-theme-mode', opposite);
      await expect(page.locator(coast + ' img')).toHaveCSS('opacity', '1');
      expect(await page.evaluate(() => localStorage.getItem('blackstar-theme'))).toBe(opposite);
      await button.click();
      await button.click();
      await button.click();
      await expect(root).toHaveAttribute('data-theme-mode', os);
      await expect(page.locator(coast + ' img')).toHaveCSS('opacity', '0');
      await expect(root).not.toHaveClass(/theme-switching/);
      await page.getByRole('button', { name: '主题与设置', exact: true }).first().click();
      const settings = page.getByRole('dialog', { name: '设置' });
      await settings.getByRole('radio', { name: '跟随' }).click();
      await expect(root).toHaveAttribute('data-theme-mode', 'system');
      await expect(root).not.toHaveClass(/theme-switching/);
      await page.emulateMedia({ colorScheme: opposite });
      await expect(page.locator(coast + ' img')).toHaveCSS('opacity', '1');
    });
  }
});
