import { devices, expect, test, type Page } from '@playwright/test';

const recordHeroImages = (page: Page) => {
  const paths = new Set<string>();
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/(?:bg[123]\.webp|home_bg\.webp)$/.test(path)) paths.add(path);
  });
  return paths;
};

const expectRestingArtwork = async (page: Page, paths: Set<string>) => {
  await expect(page.locator('.mochi-companion__orb')).toBeVisible();
  await expect(page.locator('.home-hero__bg-layer--2 .home-hero__bg-frame')).toHaveCSS('background-image', /home_bg\.webp/);
  await expect(page.locator('.home-hero__bg-layer--1 .home-hero__bg-frame')).toHaveCSS('background-image', 'none');
  await expect(page.locator('.home-hero__bg-layer--3 .home-hero__bg-frame')).toHaveCSS('background-image', 'none');
  expect([...paths].sort()).toEqual(['/home_bg.webp']);
};

test('touch visits download only the resting hero illustration', async ({ page }) => {
  const paths = recordHeroImages(page);
  await page.goto('/');
  await expectRestingArtwork(page, paths);
  await page.mouse.move(100, 180);
  await page.mouse.move(350, 180);
  await expect(page.locator('.home-hero__bg')).not.toHaveClass(/is-tracking/);
  expect([...paths].sort()).toEqual(['/home_bg.webp']);
});

test.describe('desktop hero artwork', () => {
  test.use({
    userAgent: devices['Desktop Chrome'].userAgent,
    isMobile: false,
    hasTouch: false,
    deviceScaleFactor: 1,
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'no-preference',
  });

  test('system reduced motion skips the pointer-only illustrations', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const paths = recordHeroImages(page);
    await page.goto('/');
    await expectRestingArtwork(page, paths);
  });

  test('a saved gentle setting skips side illustrations before hydration', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'reduced'));
    const paths = recordHeroImages(page);
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/bs-reduced-motion/);
    await expectRestingArtwork(page, paths);
  });

  test('mouse reveal keeps both sides and responds to live motion settings', async ({ page }) => {
    const paths = recordHeroImages(page);
    await page.goto('/');
    await expect(page.locator('.mochi-companion__orb')).toBeVisible();
    await expect(page.locator('.home-hero__bg-layer--1 .home-hero__bg-frame')).toHaveCSS('background-image', /bg2\.webp/);
    await expect(page.locator('.home-hero__bg-layer--3 .home-hero__bg-frame')).toHaveCSS('background-image', /bg3\.webp/);
    expect([...paths].sort()).toEqual(['/bg2.webp', '/bg3.webp', '/home_bg.webp']);

    const background = page.locator('.home-hero__bg');
    await page.mouse.move(720, 180);
    await expect(background).toHaveCSS('--hero-shift', '0');
    await page.mouse.move(1320, 180);
    await expect(background).toHaveCSS('--hero-shift', '1');
    await expect(page.locator('.home-hero__bg-layer--3')).toHaveCSS('opacity', '1');
    await page.mouse.move(120, 180);
    await expect(background).toHaveCSS('--hero-shift', '-1');
    await expect(page.locator('.home-hero__bg-layer--1')).toHaveCSS('opacity', '1');

    await page.getByRole('button', { name: '主题与设置', exact: true }).first().click();
    const settings = page.getByRole('dialog', { name: '设置' });
    await settings.getByRole('radio', { name: '柔和' }).click();
    await expect(background).toHaveCSS('--hero-shift', '0');
    await expect(page.locator('.home-hero__bg-layer--1 .home-hero__bg-frame')).toHaveCSS('background-image', 'none');
    await expect(page.locator('.home-hero__bg-layer--3 .home-hero__bg-frame')).toHaveCSS('background-image', 'none');
    await settings.getByRole('radio', { name: '完整' }).click();
    await settings.getByRole('button', { name: '关闭设置' }).click();
    await page.mouse.move(720, 180);
    await page.mouse.move(1320, 180);
    await expect(background).toHaveCSS('--hero-shift', '1');
    await expect(page.locator('.home-hero__bg-layer--3 .home-hero__bg-frame')).toHaveCSS('background-image', /bg3\.webp/);
  });
});
