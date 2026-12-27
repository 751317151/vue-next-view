import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window { __codeCopy: { writes: string[]; pending: Array<() => void>; mode: string }; }
}
const body = (page: Page) => page.locator('.reading__body');
const copy = (page: Page) => body(page).getByRole('button', { name: '复制代码', exact: true }).first();
const receipt = (page: Page) => body(page).locator('.code-receipt').first();
const setup = async (page: Page, mode: 'success' | 'rejected' | 'pending' = 'success') => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((mode) => {
    localStorage.setItem('blackstar-motion', 'reduced');
    sessionStorage.setItem('mochi-companion-hidden', '1');
    window.__codeCopy = { writes: [], pending: [], mode };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: (value: string) => {
        window.__codeCopy.writes.push(value);
        if (window.__codeCopy.mode === 'rejected') return Promise.reject(new Error('Denied'));
        if (window.__codeCopy.mode === 'pending') return new Promise<void>((done) => window.__codeCopy.pending.push(done));
        return Promise.resolve();
      },
    } });
  }, mode);
  await page.route('**/api/articles/*/comments**', (route) => route.fulfill({ json: { comments: [], shared: true, nextCursor: null } }));
  await page.goto('/article/nuxt4-seo-checklist');
  await expect(copy(page)).toBeEnabled();
};

test('copy takes only the code and gives a confirmed receipt', async ({ page }) => {
  await setup(page);
  const code = await body(page).locator('pre code').first().innerText();
  await copy(page).click();
  await expect(receipt(page)).toContainText('代码已复制');
  expect(await page.evaluate(() => window.__codeCopy.writes)).toEqual([code]);
});

test('denial selects the complete code with a manual recovery path', async ({ page }) => {
  await setup(page, 'rejected');
  const code = await body(page).locator('pre code').first().innerText();
  await copy(page).click();
  await expect(receipt(page)).toContainText('未能自动复制');
  await expect(copy(page)).toBeEnabled();
  // Native selection omits a terminal preformatted newline on Chromium.
  expect((await page.evaluate(() => window.getSelection()?.toString()))?.trimEnd()).toBe(code.trimEnd());
  await expect(body(page).locator('pre').first()).toBeFocused();
  await expect(receipt(page)).not.toContainText('代码已复制');
});

test('keyboard code copy preserves focus and ignores repeated activation while pending', async ({ page }) => {
  await setup(page, 'pending');
  await copy(page).focus();
  await page.keyboard.press('Enter');
  await expect(copy(page)).toBeDisabled();
  await expect(copy(page)).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => window.__codeCopy.writes.length)).toBe(1);
  await page.evaluate(() => window.__codeCopy.pending.shift()?.());
  await expect(receipt(page)).toContainText('代码已复制');
  await expect(copy(page)).toBeFocused();
});

test('a completed code copy does not steal focus after keyboard navigation', async ({ page }) => {
  await setup(page, 'pending');
  await copy(page).focus();
  await page.keyboard.press('Enter');
  await expect(copy(page)).toBeDisabled();
  await page.keyboard.press('Tab');
  const next = await page.evaluateHandle(() => document.activeElement);
  expect(await next.evaluate((node) => node?.tagName)).not.toBe('BODY');
  await expect(copy(page)).not.toBeFocused();
  await page.evaluate(() => window.__codeCopy.pending.shift()?.());
  await expect(receipt(page)).toContainText('代码已复制');
  expect(await next.evaluate((node) => node === document.activeElement)).toBe(true);
});

test('a timed out code copy can retry without an old result changing its receipt', async ({ page }) => {
  await setup(page, 'pending');
  await copy(page).click();
  await expect(copy(page)).toBeDisabled();
  await expect(receipt(page)).toContainText('未能自动复制');
  await copy(page).click();
  await page.evaluate(() => window.__codeCopy.pending.shift()?.());
  await expect(copy(page)).toBeDisabled();
  await expect(receipt(page)).toBeEmpty();
  await page.evaluate(() => window.__codeCopy.pending.shift()?.());
  await expect(receipt(page)).toContainText('代码已复制');
});

test('pending code copy cannot show a receipt after client navigation', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await setup(page, 'pending');
  await copy(page).click();
  await page.locator('.reading__finale').getByRole('link', { name: '订阅新文章和短记' }).click();
  await expect(page).toHaveURL(/[/]subscribe[/]?$/);
  await page.evaluate(() => window.__codeCopy.pending.shift()?.());
  await expect(page.locator('.reading__body, .code-receipt')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a chapter permalink is a real keyboard link and does not copy code', async ({ page }) => {
  await setup(page);
  const link = body(page).getByRole('link', { name: '链接到小节：搜索页不要预渲染' });
  await link.focus();
  await page.keyboard.press('Enter');
  const target = body(page).locator('h2').filter({ hasText: '搜索页不要预渲染' });
  const id = await target.getAttribute('id');
  expect(decodeURIComponent(new URL(page.url()).hash.slice(1))).toBe(id);
  expect(await target.evaluate((node) => node.getBoundingClientRect().top)).toBeGreaterThanOrEqual(60);
  expect(await page.evaluate(() => window.__codeCopy.writes)).toEqual([]);
});
