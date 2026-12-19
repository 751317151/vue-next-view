import { expect, test } from '@playwright/test';

test('the now page explains current work and links recent public entries', async ({ page }) => {
  await page.route('**/api/articles**', (route) => route.fulfill({ json: [{
    id: 1, slug: 'now-article', articleTitle: '给组件留一点呼吸', articleCover: '',
    createTime: '2026-12-18', updateTime: '2026-12-18', category: '前端手记', tags: ['Vue'],
    summary: '整理组件边界时记下的几件事。', excerpt: '组件边界', wordCount: 20, readingMinutes: 1,
  }] }));
  await page.route('**/api/glints**', (route) => route.fulfill({ json: [{
    id: 2, slug: 'now-glint', title: '下班路上的橘色云', body: '一小段日常。',
    summary: '回家时看见云边被夕阳照亮。', text: '回家时看见云边被夕阳照亮。',
    html: '<p>回家时看见云边被夕阳照亮。</p>', date: '2026-12-19', emoji: '🍊', path: '/glints/now-glint',
  }] }));
  const response = await page.goto('/now');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: '最近在做', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: '把功能的真实状态写清楚。', level: 2 })).toBeVisible();
  await expect(page.getByRole('heading', { name: '这阵子在忙这些', level: 2 })).toBeVisible();
  await expect(page.locator('.now-work__item')).toHaveCount(3);
  await expect(page.locator('.now-note__link')).toHaveAttribute('href', '/colophon');
  await expect(page.getByRole('link', { name: '打开完整归档' })).toHaveAttribute('href', '/archive');
  const recent = page.locator('.now-recent__list a');
  await expect(recent).toHaveCount(2);
  await expect(recent.first()).toHaveAttribute('href', '/glints/now-glint');
  await expect(recent.first()).toContainText('下班路上的橘色云');
  await expect(recent.nth(1)).toHaveAttribute('href', '/article/now-article');
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width}px layout`).toBe(true);
  }
  const details = page.locator('.now-details');
  const summary = details.locator('summary');
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(details).toHaveAttribute('open', '');
  await expect(summary).toBeFocused();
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
