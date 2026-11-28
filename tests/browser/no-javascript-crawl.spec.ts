import { expect, test } from '@playwright/test';

test.use({ javaScriptEnabled: false });

test('home, search and article content are present without JavaScript', async ({ page }) => {
  const homeResponse = await page.goto('/');
  expect(homeResponse?.status()).toBe(200);
  await expect(page.locator('#main-content h1')).toBeVisible();
  await expect(page.locator('#main-content')).toContainText('最近写下的故事');

  const searchResponse = await page.goto('/search?q=Nuxt');
  expect(searchResponse?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  const result = page.locator('.search-slip').filter({ hasText: 'Nuxt 4 上线前' }).first();
  await expect(result).toBeVisible();

  await result.getByRole('link', { name: /Nuxt 4 上线前/ }).click();
  await expect(page).toHaveURL(/\/article\/nuxt4-seo-checklist\/?$/);
  await expect(page.locator('.reading h1')).toContainText('Nuxt 4 上线前');
  await expect(page.locator('.reading__body')).toContainText('初始 HTML 必须自证');
  await expect(page.locator('.reading__revisions')).toContainText('补充 AI 搜索抓取');
  const revisionHref = await page.locator('.reading__revision-jump').getAttribute('href');
  expect(revisionHref).toMatch(/^#revision-\d{4}-\d{2}-\d{2}$/);
  await expect(page.locator(revisionHref!)).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/article\/nuxt4-seo-checklist$/);
  const structuredData = await page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
    scripts.flatMap((script) => {
      try {
        const parsed = JSON.parse(script.textContent || '');
        const entries = Array.isArray(parsed) ? parsed : parsed['@graph'] || [parsed];
        return entries.map((entry: { '@type'?: string }) => entry['@type']);
      } catch {
        return [];
      }
    }),
  );
  expect(structuredData).toContain('BlogPosting');
});
