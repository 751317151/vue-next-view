import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import type { PublicGlint } from '../../nuxt/types/public';

declare global {
  interface Window { __glintShareWrites: string[]; __glintShareDocument: string }
}

const shareAction = (page: Page) => page.locator('.glint-detail__actions');
const copyButton = (page: Page) => shareAction(page).getByRole('button', { name: '收藏这条链接 ↗', exact: true });

test.setTimeout(60_000);

const openLatestGlint = async (page: Page, request: APIRequestContext) => {
  const response = await request.get('/api/glints');
  expect(response.ok()).toBe(true);
  const entries = await response.json() as PublicGlint[];
  expect(entries.length).toBeGreaterThan(0);
  const glint = entries[0]!;
  await page.goto(glint.path || '/glints/' + encodeURIComponent(glint.slug));
  await expect(page.locator('.glint-detail h1')).toHaveText(glint.title);
  await expect(copyButton(page)).toBeEnabled({ timeout: 30_000 });
  const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
  expect(canonical).toBeTruthy();
  return canonical!;
};

const setupPage = async (page: Page, rejectClipboard = false) => {
  await page.addInitScript((rejectClipboard) => {
    sessionStorage.setItem('mochi-companion-hidden', '1');
    localStorage.setItem('blackstar-motion', 'reduced');
    window.__glintShareWrites = [];
    window.__glintShareDocument = Math.random().toString(36);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (value: string) => {
        window.__glintShareWrites.push(value);
        return rejectClipboard ? Promise.reject(new DOMException('Denied', 'NotAllowedError')) : Promise.resolve();
      } },
    });
  }, rejectClipboard);
};

test('copies the exact canonical glint URL', async ({ page, request }) => {
  await setupPage(page);
  const canonical = await openLatestGlint(page, request);
  await copyButton(page).click();
  await expect(shareAction(page).getByRole('status')).toHaveText('链接收好啦 ✦');
  await expect.poll(() => new URL(page.url()).pathname).toBe(new URL(canonical).pathname);
  expect(await page.evaluate(() => window.__glintShareWrites)).toEqual([canonical]);
});

test('keeps a selected manual link when clipboard access is denied', async ({ page, request }) => {
  await setupPage(page, true);
  const canonical = await openLatestGlint(page, request);
  const currentPath = new URL(page.url()).pathname;
  const documentId = await page.evaluate(() => window.__glintShareDocument);
  await copyButton(page).click();
  const status = shareAction(page).getByRole('status');
  const manual = shareAction(page).getByLabel('手动复制这条微光链接', { exact: true });
  await expect(status).toContainText('未能自动复制');
  await expect(manual).toHaveValue(canonical);
  await expect(manual).toBeFocused();
  expect(await manual.evaluate((area: HTMLTextAreaElement) => [area.selectionStart, area.selectionEnd])).toEqual([0, canonical.length]);
  await expect.poll(() => new URL(page.url()).pathname).toBe(currentPath);
  expect(await page.evaluate(() => window.__glintShareDocument)).toBe(documentId);
});
