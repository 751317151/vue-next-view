import { devices, expect, test } from '@playwright/test';
import { swipeHero } from './hero-swipe';

test('the first quote is local, then a refresh preserves keyboard focus even offline', async ({ page }) => {
  let requests = 0;
  await page.route('https://v1.hitokoto.cn/**', route => {
    if (++requests === 1) return route.fulfill({ json: { hitokoto: '海上有一封信。', from: '测试来信' } });
    return route.abort();
  });
  await page.goto('/');
  const refresh = page.getByRole('button', { name: '换一句一言' });
  const quote = page.locator('.home-hero__hitokoto-text');
  await expect(refresh).toBeEnabled();
  await expect(quote).toContainText('星星发亮');
  await expect(quote).toContainText('小王子');
  expect(requests).toBe(0);
  await refresh.press('Space');
  await expect(quote).toContainText('海上有一封信。');
  await expect(quote).toContainText('测试来信');
  await expect(quote).toHaveAttribute('aria-busy', 'false');
  await expect(refresh).toBeFocused();
  await refresh.press('Enter');
  await expect(quote).toContainText('慢慢来，比较快。');
  await expect(quote).toHaveAttribute('aria-busy', 'false');
  await expect(refresh).toBeFocused();
  expect(requests).toBe(2);
});

test('the reading cue hands keyboard focus to the article section', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  const cue = page.getByRole('link', { name: '向下滚动，开始阅读' });
  await cue.press('Enter');
  await expect(page.locator('#home-body')).toBeFocused();
  await expect(page.locator('#latest-articles-title')).toBeInViewport();
  await page.keyboard.press('Tab');
  await expect(page.locator('.home__latest a[href="/archive"]')).toBeFocused();
});

test('the cover links and skip to reading work without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    await page.goto('/');
    const portal = page.getByRole('navigation', { name: '首页快捷入口' });
    await expect(portal.getByRole('link', { name: /最近文章/ })).toHaveAttribute('href', '/archive');
    await expect(portal.getByRole('link', { name: /短记/ })).toHaveAttribute('href', '/glints');
    await expect(portal.getByRole('link', { name: /书桌/ })).toHaveAttribute('href', '/desk');
    await expect(page.locator('.home-hero__hitokoto-text')).toContainText('小王子');
    await expect(page.locator('.home-hero__hitokoto-refresh')).toBeHidden();
    const cue = page.getByRole('link', { name: '向下滚动，开始阅读' });
    await expect(cue).toHaveAttribute('href', '#home-body');
    await cue.click();
    await expect(page.locator('#latest-articles-title')).toBeInViewport();
    await portal.getByRole('link', { name: /书桌/ }).click();
    await expect(page).toHaveURL(/\/desk\/?$/);
  } finally { await context.close(); }
});

test('touch visitors can choose a scene and download side artwork only on demand', async ({ page }) => {
  const paths = new Set<string>();
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/(?:bg[123]\.webp|home_bg\.webp)$/.test(path)) paths.add(path);
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: '换一句一言' })).toBeEnabled();
  expect([...paths]).toEqual(['/bg1.webp']);
  await swipeHero(page, -140);
  await expect(page.locator('.home-hero__bg-layer--3')).toHaveCSS('opacity', '1');
  await expect(page.locator('.home-hero__bg-layer--3 .home-hero__bg-frame')).toHaveCSS('background-image', /bg3\.webp/);
  expect(paths.has('/bg2.webp')).toBe(false);
  await swipeHero(page, 140);
  await expect(page.locator('.home-hero__bg-layer--3')).toHaveCSS('opacity', '0');
  // The previous scene stays painted while fading, instead of disappearing
  // as soon as a touch visitor chooses the next scene.
  await expect(page.locator('.home-hero__bg-layer--3 .home-hero__bg-frame')).toHaveCSS('background-image', /bg3\.webp/);
});

test('narrow and short scenes preserve all content and large control targets', async ({ page }) => {
  await page.goto('/');
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 667, height: 375 }, { width: 844, height: 390 }, { width: 768, height: 600 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    const dimensions = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().toJSON();
      return {
        letter: box('.latest-letter'), quote: box('.home-hero__hitokoto'),
        portal: box('.sky-portal'), cue: box('.home-hero__scroll'),
        controls: [...document.querySelectorAll('.home-hero__hitokoto-refresh, .sky-portal a')].map((node) => node.getBoundingClientRect().toJSON()),
        width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth,
      };
    });
    expect(dimensions.letter.top).toBeGreaterThan(dimensions.quote.bottom);
    expect(dimensions.letter.bottom).toBeLessThan(dimensions.cue.top);
    expect(dimensions.portal.bottom).toBeLessThan(dimensions.cue.top);
    expect(dimensions.cue.bottom).toBeLessThanOrEqual(viewport.height);
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.width);
    expect(dimensions.controls).toHaveLength(4);
    for (const button of dimensions.controls) {
      expect(button.height).toBeGreaterThanOrEqual(44);
      expect(button.width).toBeGreaterThanOrEqual(44);
    }
  }
});

test.describe('desktop cover scenes', () => {
  test.use({ userAgent: devices['Desktop Chrome'].userAgent, isMobile: false, hasTouch: false, deviceScaleFactor: 1, viewport: { width: 1440, height: 900 } });

  test('a partial mouse reveal stops at the pointer and centres on departure', async ({ page }) => {
    await page.goto('/');
    const bg = page.locator('.home-hero__bg');
    await expect(page.locator('.home-hero')).toHaveClass(/is-running/);
    await page.mouse.move(720, 180);
    await page.mouse.move(510, 180);
    await expect(bg).toHaveCSS('--hero-shift', '-0.5');
    await expect(page.locator('.home-hero__bg-layer--1')).toHaveCSS('opacity', '0.5');
    await page.mouse.move(510, 920);
    await expect(bg).toHaveCSS('--hero-shift', '0');
  });

  test('the camera rests offscreen and follows the live ambient preference', async ({ page }) => {
    await page.goto('/');
    const camera = page.locator('.home-hero__bg-layer--2 .home-hero__bg-frame');
    await expect(camera).toHaveCSS('animation-play-state', 'running');
    await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('button', { name: '暂停环境动效', exact: true }).click();
    await expect(camera).toHaveCSS('animation-play-state', 'paused');
    await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('button', { name: '暂停环境动效', exact: true }).click();
    await expect(camera).toHaveCSS('animation-play-state', 'running');
    await page.locator('.home__paths').scrollIntoViewIfNeeded();
    await expect(camera).toHaveCSS('animation-play-state', 'paused');
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(camera).toHaveCSS('animation-play-state', 'running');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await expect(camera).toHaveCSS('animation-play-state', 'paused');
    await page.evaluate(() => { delete (document as unknown as { hidden?: boolean }).hidden; document.dispatchEvent(new Event('visibilitychange')); });
    await expect(camera).toHaveCSS('animation-play-state', 'running');
  });

  for (const preference of ['system', 'saved'] as const) {
    test(`${preference} gentle motion disables pointer effects and keeps navigation usable`, async ({ page }) => {
      if (preference === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
      else await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'reduced'));
      await page.goto('/');
      await expect(page.getByRole('button', { name: '换一句一言' })).toBeEnabled();
      await page.mouse.move(720, 180);
      await page.mouse.move(1320, 180);
      await expect(page.locator('.home-hero__bg')).toHaveCSS('--hero-shift', '0');
      await expect(page.locator('.home-hero__bg-layer--3')).toHaveCSS('transform', 'none');
      await expect(page.locator('.home-hero__bg-layer--2 .home-hero__bg-frame')).toHaveCSS('animation-name', 'none');
      const link = page.getByRole('navigation', { name: '首页快捷入口' }).getByRole('link', { name: /最近文章/ });
      await page.keyboard.press('Tab');
      await link.focus();
      await expect(link).toBeFocused();
      await expect(link).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/archive$/);
    });
  }
});
