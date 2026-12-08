import { expect, test } from '@playwright/test';

test.use({ javaScriptEnabled: false });

test('the article exposes its layout and page styles before any client module can discover them', async ({ page }) => {
  const response = await page.goto('/article/nuxt4-seo-checklist', { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);
  const styles = await page.locator('head link[rel="stylesheet"], head link[rel="preload"][as="style"]').evaluateAll((links) =>
    links.map((link) => link.getAttribute('href') || ''),
  );
  // Match stable source chunk names, never a particular build's content hash.
  expect(styles, 'the shared layout CSS must be discoverable in the initial HTML').toContainEqual(expect.stringMatching(/\/default\.[\w-]+\.css$/));
  expect(styles, 'the article CSS must be discoverable in the initial HTML').toContainEqual(expect.stringMatching(/\/_slug_\.[\w-]+\.css$/));
  await expect(page.locator('.reading__body')).toContainText('初始 HTML 必须自证');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('the home keeps its initial style hints scoped and deduplicated', async ({ page }) => {
  const response = await page.goto('/', { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);
  const styles = await page.locator('head link[rel="stylesheet"], head link[rel="preload"][as="style"]').evaluateAll((links) =>
    links.map((link) => link.getAttribute('href') || ''),
  );
  expect(styles).toContainEqual(expect.stringMatching(/\/pages\.[\w-]+\.css$/));
  expect(styles.some((href) => /\/(?:_slug_|search)\.[\w-]+\.css$/.test(href))).toBe(false);
  expect(new Set(styles).size).toBe(styles.length);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
