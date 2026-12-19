import { expect, test } from '@playwright/test';

test('the now page explains current work and links recent public entries', async ({ page }) => {
  const response = await page.goto('/now');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: '最近在做', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: '把功能的真实状态写清楚。', level: 2 })).toBeVisible();
  await expect(page.getByRole('heading', { name: '这阵子在忙这些', level: 2 })).toBeVisible();
  await expect(page.locator('.now-work__item')).toHaveCount(3);
  await expect(page.getByRole('link', { name: '制作说明' })).toHaveAttribute('href', '/colophon');
  await expect(page.getByRole('link', { name: '打开完整归档' })).toHaveAttribute('href', '/archive');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/now$/);
});

test('the now page remains readable without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    const response = await page.goto('/now');
    expect(response?.status()).toBe(200);
    await expect(page.locator('#main-content h1')).toHaveText('最近在做');
    await expect(page.locator('.now-work__item')).toHaveCount(3);
    await expect(page.locator('.now-recent__list')).toBeVisible();
  } finally {
    await context.close();
  }
});
