import { expect, test } from '@playwright/test';

test('the now page explains current work and links the latest public entries', async ({ page, request }) => {
  const [articleResponse, glintResponse] = await Promise.all([
    request.get('/api/articles'),
    request.get('/api/glints'),
  ]);
  expect(articleResponse.status()).toBe(200);
  expect(glintResponse.status()).toBe(200);
  const articles = await articleResponse.json() as Array<{ slug: string; createTime: string }>;
  const glints = await glintResponse.json() as Array<{ slug: string; date: string; path?: string }>;
  const expected = [
    ...articles.map((article) => ({ date: article.createTime, href: `/article/${article.slug}` })),
    ...glints.map((glint) => ({ date: glint.date, href: glint.path || `/glints/${encodeURIComponent(glint.slug)}` })),
  ].sort((left, right) => right.date.localeCompare(left.date)).slice(0, 5).map((entry) => entry.href);
  const response = await page.goto('/now');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: '最近在做', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: '把功能的真实状态写清楚。', level: 2 })).toBeVisible();
  await expect(page.getByRole('heading', { name: '这阵子在忙这些', level: 2 })).toBeVisible();
  await expect(page.locator('.now-work__item')).toHaveCount(3);
  await expect(page.getByRole('heading', { name: '把搬家变成看得见的进度', level: 2 })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Nuxt 4 迁移总体进度' })).toHaveAttribute('aria-valuenow', '82');
  await expect(page.getByRole('progressbar')).toHaveCount(5);
  await expect(page.locator('.migration-board__track')).toHaveCount(4);
  await expect(page.locator('.now-note__link')).toHaveAttribute('href', '/colophon');
  await expect(page.getByRole('link', { name: '打开完整归档' })).toHaveAttribute('href', '/archive');
  const recent = page.locator('.now-recent__list a');
  await expect(recent).toHaveCount(expected.length);
  expect(await recent.evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).getAttribute('href')))).toEqual(expected);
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
    await expect(page.locator('.migration-board__track')).toHaveCount(4);
    await expect(page.getByRole('progressbar', { name: '阅读体验进度' })).toHaveAttribute('aria-valuenow', '82');
    await expect(page.locator('.now-recent__list')).toBeVisible();
  } finally {
    await context.close();
  }
});

test('the colophon pauses its ambient twinkle without disabling the paper controls', async ({ page }) => {
  await page.goto('/colophon');
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  const star = page.locator('.colophon__doodle-star');
  const spark = page.locator('.colophon__doodle-spark');
  await expect(star).toHaveCSS('animation-name', /colophon-twinkle/);
  await page.evaluate(() => document.documentElement.classList.add('bs-motion-paused'));
  await expect(star).toHaveCSS('animation-play-state', 'paused');
  await expect(spark).toHaveCSS('animation-play-state', 'paused');
  const sample = page.getByRole('group', { name: '选择纸样' }).getByRole('button', { name: /窗边夜色/ });
  await sample.click();
  await expect(page.locator('.colophon__sample-preview')).toContainText('窗边夜色');
});
