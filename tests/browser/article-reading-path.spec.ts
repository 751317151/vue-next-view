import { expect, test } from '@playwright/test';

test('article endings expose dated neighbour context and concrete next actions', async ({ page }) => {
  const response = await page.goto('/article/nuxt4-seo-checklist');
  expect(response?.status()).toBe(200);
  const step = page.getByRole('navigation', { name: '相邻文章', exact: true });
  const links = step.locator('a');
  await expect(links).toHaveCount(2);
  await expect(links.first()).toContainText('读上一篇');
  await expect(links.first().locator('.reading__step-meta')).toContainText(/\d{4} 年/);
  await expect(links.last()).toContainText('读下一篇');
  await expect(links.last().locator('.reading__step-meta')).toContainText(/\d{4} 年/);

  const finale = page.locator('.reading__finale');
  await expect(finale).toContainText('收藏、摘抄或留下评论');
  await expect(finale.getByRole('link', { name: '订阅新文章和短记' })).toHaveAttribute('href', '/subscribe');
});
