import { expect, test, type Page } from '@playwright/test';
import type { ReadingTrailItem } from '../../nuxt/composables/useReadingTrail';

test.setTimeout(60_000);
const key = 'blackstar-reading-trail';
const stamp = Date.parse('2026-12-12T08:00:00Z');
const initial: ReadingTrailItem[] = [
  { slug: 'nuxt4-seo-checklist', title: '把一页星光留在窗边', category: '窗边日常', emoji: '🌙', progress: .994, at: stamp, headingText: '慢慢读到这里' },
  { slug: 'css-art', title: '纸上有一只小猫', category: '创意实验', emoji: '🐈', progress: .995, at: stamp - 1000 },
  { slug: 'vue3-composition-patterns', title: '给明天留一盏灯', category: '窗边日常', emoji: '🕯️', progress: .4, at: stamp - 2000 },
];
const sky = (page: Page) => page.getByRole('region', { name: '阅读星座', exact: true });
const radios = (page: Page) => sky(page).getByRole('radio');
const note = (page: Page) => sky(page).locator('.constellation__note');
const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const found: string[] = []; errors.set(page, found);
  page.on('pageerror', (error) => found.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) found.push(message.text()); });
});
test.afterEach(({ page }) => { expect(errors.get(page) || []).toEqual([]); });

async function open(page: Page, items = initial, fullMotion = false, dark = false) {
  await page.emulateMedia({ reducedMotion: fullMotion ? 'no-preference' : 'reduce', colorScheme: dark ? 'dark' : 'light' });
  await page.addInitScript(({ items, fullMotion, dark, key }) => {
    if (window.top !== window) return;
    localStorage.setItem(key, JSON.stringify(items));
    localStorage.setItem('blackstar-theme', dark ? 'dark' : 'light');
    localStorage.setItem('blackstar-motion', fullMotion ? 'full' : 'reduced');
    sessionStorage.setItem('mochi-companion-hidden', '1');
  }, { items, fullMotion, dark, key });
  const response = await page.goto('/desk', { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/, { timeout: 20_000 });
  if (items.length) await expect(radios(page)).toHaveCount(items.length);
  return response!;
}

test('touch selection previews the actual bookmark and only the article link leaves the desk', async ({ page }) => {
  const response = await open(page);
  expect(await response.text()).not.toContain(initial[0]!.title);
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  await expect(note(page)).toHaveAttribute('data-slug', initial[0]!.slug);
  await expect(note(page)).toContainText('读到 99%');
  await expect(note(page)).not.toContainText('100%');
  await sky(page).getByRole('radio', { name: '观测《纸上有一只小猫》，创意实验，已读完', exact: true }).tap();
  await expect(note(page)).toHaveAttribute('data-slug', 'css-art');
  await expect(note(page)).toContainText('已读完');
  await expect(page).toHaveURL((url) => url.pathname === '/desk');
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(before);
  await expect(sky(page).getByRole('link', { name: '回到这篇文章', exact: true })).toHaveAttribute('href', '/article/css-art');
  await sky(page).getByRole('link', { name: '回到这篇文章', exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === '/article/css-art');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('native radio arrows and looping controls retain their own focus and never rewrite the trail', async ({ page }) => {
  await open(page);
  const saved = await page.evaluate((key) => localStorage.getItem(key), key);
  const first = radios(page).nth(0);
  const second = radios(page).nth(1);
  await first.check();
  await first.focus();
  await page.keyboard.press('ArrowRight');
  await expect(second).toBeChecked();
  await expect(second).toBeFocused();
  await expect(note(page)).toHaveAttribute('data-slug', (await second.getAttribute('value'))!);
  await expect(sky(page).getByRole('status')).toContainText('已选中');
  const next = sky(page).getByRole('button', { name: '下一颗', exact: true });
  await next.click();
  await expect(radios(page).nth(2)).toBeChecked();
  await next.click();
  await expect(first).toBeChecked();
  await expect(next).toBeFocused();
  await sky(page).getByRole('button', { name: '上一颗', exact: true }).click();
  await expect(radios(page).nth(2)).toBeChecked();
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(saved);
});

test('external updates preserve the chosen star, replace removed selections and recover only lost focus', async ({ page, context }) => {
  await open(page);
  await sky(page).getByRole('radio', { name: /观测《纸上有一只小猫》/ }).check();
  const other = await context.newPage();
  await other.goto('/about');
  const publish = async (items: ReadingTrailItem[]) => other.evaluate(({ key, items }) => localStorage.setItem(key, JSON.stringify(items)), { key, items });
  await publish(initial.map((item) => item.slug === 'css-art' ? { ...item, title: '被重新命名的小猫' } : item));
  await expect(note(page)).toContainText('被重新命名的小猫');
  await expect(note(page)).toHaveAttribute('data-slug', 'css-art');
  await sky(page).getByRole('radio', { name: /观测《被重新命名的小猫》/ }).focus();
  await publish(initial.filter((item) => item.slug !== 'css-art'));
  await expect(radios(page)).toHaveCount(2);
  await expect(note(page)).toHaveAttribute('data-slug', initial[0]!.slug);
  await expect(page.getByRole('tab', { name: /阅读足迹/ })).toBeFocused();
  const next = sky(page).getByRole('button', { name: '下一颗', exact: true });
  await next.focus();
  await publish([initial[0]!]);
  await expect(radios(page)).toHaveCount(1);
  await expect(next).toBeDisabled();
  await expect(page.getByRole('tab', { name: /阅读足迹/ })).toBeFocused();
  await publish([]);
  await expect(sky(page)).toHaveCount(0);
  await expect(page.getByRole('tab', { name: /阅读足迹/ })).toBeFocused();
  await other.close();
});

for (const dark of [false, true]) {
  test(`${dark ? 'dark' : 'light'} full sky keeps all 24 touch targets separate at 320, 390, 641 and 1280px`, async ({ page }) => {
    const items = Array.from({ length: 24 }, (_, index) => ({
      ...initial[index % 3]!, slug: `星星-${index}`, title: '把一个很长很长的故事留在夜空里 VeryLongUnbrokenReadingBookmark'.repeat(3),
      category: '很长的星座名字 / ALongCategoryWithoutSpaces'.repeat(2),
      headingText: '慢慢读到这里'.repeat(12), at: stamp - index * 1000,
    }));
    await open(page, items, false, dark);
    for (const width of [320, 390, 641, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      const geometry = await sky(page).evaluate((root) => {
        const field = root.querySelector('.constellation__sky')!.getBoundingClientRect();
        const boxes = [...root.querySelectorAll<HTMLInputElement>('input[type=radio]')].map((node) => node.getBoundingClientRect());
        return {
          viewport: document.documentElement.clientWidth, width: document.documentElement.scrollWidth,
          narrowLines: getComputedStyle(root.querySelector('.constellation__lines--narrow')!).display !== 'none',
          wideLines: getComputedStyle(root.querySelector('.constellation__lines--wide')!).display !== 'none',
          tiny: boxes.filter((box) => box.width < 44 || box.height < 44).length,
          outside: boxes.filter((box) => box.left < field.left || box.right > field.right || box.top < field.top || box.bottom > field.bottom).length,
          overlaps: boxes.reduce((count, box, index) => count + boxes.slice(index + 1).filter((other) => box.left < other.right && other.left < box.right && box.top < other.bottom && other.top < box.bottom).length, 0),
        };
      });
      expect(geometry).toMatchObject({ tiny: 0, outside: 0, overlaps: 0 });
      expect(geometry.narrowLines).toBe(width <= 640);
      expect(geometry.wideLines).toBe(width > 640);
      expect(geometry.width).toBeLessThanOrEqual(geometry.viewport + 1);
      for (const radio of await radios(page).all()) {
        await radio.check();
        await expect(note(page)).toHaveAttribute('data-slug', (await radio.getAttribute('value'))!);
      }
      for (const control of await sky(page).locator('button, a').all()) expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  });
}

test('system, site and ambient controls stop decoration without disabling star selection', async ({ page }) => {
  await open(page, initial, true);
  await radios(page).first().scrollIntoViewIfNeeded();
  await expect(sky(page)).not.toHaveClass(/is-still/);
  const dust = sky(page).locator('.constellation__dust');
  await expect(dust).toHaveCSS('animation-play-state', 'running');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(dust).toHaveCSS('animation-name', 'none');
  await radios(page).last().check();
  await expect(radios(page).last()).toBeChecked();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => document.documentElement.classList.add('bs-reduced-motion'));
  await expect(dust).toHaveCSS('animation-name', 'none');
  await expect(sky(page).locator('.constellation__sight')).toHaveCSS('transition-duration', '0s');
  await page.evaluate(() => document.documentElement.classList.remove('bs-reduced-motion'));
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.getByRole('button', { name: '打开菜单', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: /生活倒影/ });
  const pause = drawer.getByRole('button', { name: '暂停环境动效', exact: true });
  await pause.click();
  await expect(dust).toHaveCSS('animation-play-state', 'paused');
  await page.keyboard.press('Escape');
  await radios(page).first().check();
  await expect(radios(page).first()).toBeChecked();
  await expect(sky(page).locator('.constellation__receipt')).toHaveCSS('animation-name', 'none');
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.getByRole('button', { name: '打开菜单', exact: true }).click();
  await pause.click();
  await page.keyboard.press('Escape');
  await radios(page).first().scrollIntoViewIfNeeded();
  await expect(dust).toHaveCSS('animation-play-state', 'running');
});
