import { devices, expect, test } from '@playwright/test';
import type { PublicGlint } from '../../nuxt/types/public';

test('the hero rotates recent notes without moving focus and opens the chosen permalink', async ({ page, request }) => {
  const notes = (await (await request.get('/api/glints')).json() as PublicGlint[]).slice(0, 5);
  expect(notes.length).toBeGreaterThan(1);
  await page.goto('/');
  const refresh = page.getByRole('button', { name: '换一则短记' });
  const note = page.locator('.home-hero__note');
  await expect(refresh).toBeEnabled();
  await refresh.focus();
  for (const item of notes) {
    await expect(note).toHaveAttribute('href', item.path!);
    await expect(note).toContainText(item.summary || item.text);
    await expect(note).toContainText(item.title);
    await page.keyboard.press('Space');
    await expect(refresh).toBeFocused();
  }
  await expect(note).toHaveAttribute('href', notes[0]!.path!);
  await refresh.click();
  await note.click();
  await expect(page).toHaveURL((url) => decodeURIComponent(url.pathname) === '/glints/' + notes[1]!.slug);
  await expect(page.locator('.glint-detail h1')).toHaveText(notes[1]!.title);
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
    await expect(page.locator('.home-hero__scene').last()).toBeHidden();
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
  const snow = page.getByRole('button', { name: '风景：飞雪' });
  await expect(snow).toBeEnabled();
  expect([...paths]).toEqual(['/home_bg.webp']);
  await snow.click();
  await expect(snow).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.home-hero__bg-layer--3')).toHaveCSS('opacity', '1');
  await expect(page.locator('.home-hero__bg-layer--3 .home-hero__bg-frame')).toHaveCSS('background-image', /bg3\.webp/);
  expect(paths.has('/bg2.webp')).toBe(false);
  await page.getByRole('button', { name: '风景：海边站台' }).click();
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
        scenes: [...document.querySelectorAll('.home-hero__scene')].map((node) => node.getBoundingClientRect().toJSON()),
        width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth,
      };
    });
    expect(dimensions.letter.top).toBeGreaterThan(dimensions.quote.bottom);
    expect(dimensions.letter.bottom).toBeLessThan(dimensions.cue.top);
    expect(dimensions.portal.bottom).toBeLessThan(dimensions.cue.top);
    expect(dimensions.cue.bottom).toBeLessThanOrEqual(viewport.height);
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.width);
    for (const button of dimensions.scenes) {
      expect(button.height).toBeGreaterThanOrEqual(44);
      expect(button.width).toBeGreaterThanOrEqual(44);
    }
  }
});

test.describe('desktop cover scenes', () => {
  test.use({ userAgent: devices['Desktop Chrome'].userAgent, isMobile: false, hasTouch: false, deviceScaleFactor: 1, viewport: { width: 1440, height: 900 } });

  test('keyboard scene choice stays locked until pointer exploration is explicitly resumed', async ({ page }) => {
    await page.goto('/');
    const away = page.getByRole('button', { name: '风景：远行' });
    await expect(away).toBeEnabled();
    await away.focus();
    await page.keyboard.press('Enter');
    await page.mouse.move(720, 180);
    await page.mouse.move(1320, 180);
    await expect(away).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.home-hero__bg-layer--1')).toHaveCSS('opacity', '1');
    await page.getByRole('button', { name: '恢复鼠标漫游' }).click();
    await page.mouse.move(720, 180);
    await page.mouse.move(1320, 180);
    await expect(page.locator('.home-hero__bg-layer--3')).toHaveCSS('opacity', '1');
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
    test(`${preference} gentle motion keeps manual scenes and static navigation usable`, async ({ page }) => {
      if (preference === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
      else await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'reduced'));
      await page.goto('/');
      const snow = page.getByRole('button', { name: '风景：飞雪' });
      await expect(snow).toBeEnabled();
      await snow.click();
      await expect(page.locator('.home-hero__bg-layer--3')).toHaveCSS('opacity', '1');
      await expect(page.locator('.home-hero__bg-layer--3')).toHaveCSS('transform', 'none');
      await expect(page.locator('.home-hero__bg-layer--2 .home-hero__bg-frame')).toHaveCSS('animation-name', 'none');
      const link = page.getByRole('navigation', { name: '首页快捷入口' }).getByRole('link', { name: /最近文章/ });
      // A scene was clicked with the mouse. Switch back to real keyboard
      // modality before checking the browser's :focus-visible treatment.
      await page.keyboard.press('Tab');
      await link.focus();
      await expect(link).toBeFocused();
      await expect(link).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/archive$/);
    });
  }
});
