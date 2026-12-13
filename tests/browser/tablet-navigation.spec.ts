import { expect, test } from '@playwright/test';

test('the compact header keeps its navigation usable across tablet widths', async ({ page }) => {
  await page.setViewportSize({ width: 861, height: 900 });
  await page.goto('/');
  // The SSR header paints before its menu handlers have hydrated. Use the
  // layout's readiness state rather than racing that first paint.
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);

  const header = page.locator('.site-shell__header');
  const desktopNav = header.getByRole('navigation', { name: '主导航' });
  const menuButton = header.getByRole('button', { name: '打开菜单' });

  for (const width of [861, 900, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(desktopNav, `${width}px should use the compact navigation`).toBeHidden();
    await expect(menuButton, `${width}px should expose the mobile drawer`).toBeVisible();

    const compactControls = await header.locator('.site-shell__icon-btn:visible').all();
    for (const control of compactControls) {
      const label = await control.getAttribute('aria-label') || 'header control';
      const bounds = await control.boundingBox();
      expect(bounds, `${label} should have a layout box at ${width}px`).not.toBeNull();
      expect(bounds!.width, `${label} width at ${width}px`).toBeGreaterThanOrEqual(44);
      expect(bounds!.height, `${label} height at ${width}px`).toBeGreaterThanOrEqual(44);
    }

    const headerBounds = await header.boundingBox();
    expect(headerBounds, `${width}px header should have a layout box`).not.toBeNull();
    expect(headerBounds!.height, `${width}px header should stay a single compact row`).toBeLessThanOrEqual(64);
    expect(headerBounds!.width, `${width}px header should fit the viewport`).toBeLessThanOrEqual(width);

    await menuButton.click();
    const drawer = page.getByRole('dialog', { name: /生活倒影/ });
    await expect(drawer, `${width}px drawer should open`).toBeVisible();
    await expect(drawer.getByRole('navigation', { name: '移动端导航' }).getByRole('link', { name: /漫游/ })).toBeVisible();
    await expect(drawer.getByRole('button', { name: /星海罗盘/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    await expect(menuButton).toBeFocused();
  }

  // Cross the exact boundary without a reload. Focus should follow the
  // responsive navigation control instead of disappearing with display:none.
  await menuButton.focus();
  await menuButton.evaluate((button) => button.blur());
  await expect(page.locator('body')).toBeFocused();
  await page.setViewportSize({ width: 1025, height: 900 });
  await expect(page.locator('body')).toBeFocused();

  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(menuButton).toBeVisible();
  await menuButton.focus();
  await page.setViewportSize({ width: 1025, height: 900 });
  await expect(desktopNav).toBeVisible();
  await expect(menuButton).toBeHidden();
  await expect(desktopNav.getByRole('link', { name: '漫游' })).toBeFocused();

  await desktopNav.getByRole('link', { name: '关于' }).focus();
  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(menuButton).toBeVisible();
  await expect(menuButton).toBeFocused();

  // A drawer remains usable if the viewport crosses into desktop while it is
  // open; closing it must return focus to a visible header destination.
  await menuButton.click();
  const drawer = page.getByRole('dialog', { name: /生活倒影/ });
  await expect(drawer).toBeVisible();
  await page.setViewportSize({ width: 1025, height: 900 });
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(desktopNav.getByRole('link', { name: '漫游' })).toBeFocused();
  await expect.poll(() => page.locator('body').evaluate((element) => (element as HTMLElement).style.overflow)).toBe('');

  // Desktop links remain a single row above the compact-navigation boundary.
  const navBounds = await desktopNav.boundingBox();
  expect(navBounds).not.toBeNull();
  const links = await desktopNav.locator('a').all();
  for (const link of links) {
    const bounds = await link.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.y).toBeGreaterThanOrEqual(navBounds!.y);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(navBounds!.y + navBounds!.height);
  }
  expect(navBounds!.height).toBeLessThanOrEqual(44);

  await page.setViewportSize({ width: 900, height: 900 });
  await expect(menuButton).toBeVisible();
  await menuButton.focus();
  await menuButton.press('Enter');
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: /星海罗盘/ }).click();
  const compass = page.getByRole('dialog', { name: '星海罗盘' });
  await expect(compass).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.keyboard.press('Escape');
  await expect(compass).toHaveCount(0);
  await expect(desktopNav.getByRole('link', { name: '漫游' })).toBeFocused();

  await page.setViewportSize({ width: 900, height: 900 });
  await menuButton.focus();
  await menuButton.press('Enter');
  await expect(drawer).toBeVisible();
  await drawer.getByRole('navigation', { name: '移动端导航' }).getByRole('link', { name: /我的书桌/ }).click();
  await expect(page).toHaveURL(/\/desk\/?$/);
  await expect(drawer).toHaveCount(0);
  await expect(page.locator('#main-content')).toBeFocused();
});
