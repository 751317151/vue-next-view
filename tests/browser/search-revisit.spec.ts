import { expect, test, type Page, type Route } from '@playwright/test';
import type { PublicSearchPage, PublicSearchResult } from '../../src/types/search';

// Local Pages Worker hydration and route chunks may arrive after the HTML.
test.setTimeout(90_000);
const browserErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = [];
  browserErrors.set(page, errors);
  page.on('pageerror', (error) => errors.push(error.message));
});
test.afterEach(({ page }) => { expect(browserErrors.get(page)).toEqual([]); });
const storageKey = 'blackstar-search-history';
const input = (page: Page) => page.getByRole('searchbox', { name: '写下一点点线索', exact: true });
const tray = (page: Page) => page.getByRole('region', { name: '最近线索', exact: true });
const clear = (page: Page) => page.getByRole('button', { name: '清空回访线索', exact: true });
const records: PublicSearchResult[] = Array.from({ length: 25 }, (_, index) => ({
  id: index + 1, slug: 'revisit-' + (index + 1), articleTitle: '回访线索 ' + (index + 1),
  articleContent: '这是一张用来验证寻星回访的公开线索。', summary: '回访线索',
  createTime: '2026-12-01', kind: index < 23 ? 'article' : 'glint',
  url: (index < 23 ? '/article/' : '/glints/') + 'revisit-' + (index + 1), matchField: 'title',
}));
const respond = (route: Route) => {
  const params = new URL(route.request().url()).searchParams;
  const kind = params.get('kind') || 'all';
  const matches = records.filter((item) => kind === 'all' || item.kind === kind);
  const totalPages = Math.ceil(matches.length / 12);
  const page = Math.max(1, Math.min(Number(params.get('page')) || 1, totalPages));
  const body: PublicSearchPage = {
    items: matches.slice((page - 1) * 12, page * 12), total: matches.length, page, pageSize: 12, totalPages,
    counts: { all: records.length, article: 23, glint: 2 },
  };
  return route.fulfill({ json: body });
};
const hydrated = (page: Page) => page.waitForFunction(() => {
  const root = document.getElementById('__nuxt') as HTMLElement & { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating: boolean } } } } };
  return root?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false;
}, undefined, { timeout: 60_000 });
const setup = async (page: Page) => {
  await page.addInitScript(() => { sessionStorage.setItem('mochi-companion-hidden', '1'); });
  await page.route('**/api/search/page?**', respond);
  await page.goto('/search', { waitUntil: 'domcontentloaded' });
  await hydrated(page);
};
const submit = async (page: Page, term: string) => {
  await input(page).fill(term);
  await page.getByRole('button', { name: '出发寻星', exact: true }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get('q') === term.trim().replace(/\s+/g, ' '));
  await expect(page.locator('.search-status__count')).toContainText('25');
};
const linkedTerms = (page: Page) => tray(page).getByRole('link').evaluateAll((links) => links.map((link) => new URL((link as HTMLAnchorElement).href).searchParams.get('q')));
const storedTerms = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]') as string[], storageKey);

test('explicit searches normalize and deduplicate the latest five clues while an unsubmitted draft stays private', async ({ page }) => {
  await setup(page);
  await input(page).fill('没有提交的私人草稿');
  expect(await storedTerms(page)).toEqual([]);
  await expect(tray(page)).toBeHidden();
  for (const term of ['一', '二', '三', '四', '五', '六', '  三   颗星  ', '三 颗星']) {
    await submit(page, term);
    await expect.poll(async () => (await storedTerms(page))[0]).toBe(term.trim().replace(/\s+/g, ' '));
  }
  const expected = ['三 颗星', '六', '五', '四', '三'];
  await expect.poll(() => storedTerms(page)).toEqual(expected);
  expect(await linkedTerms(page)).toEqual(expected);
  await input(page).fill('仍然没有提交的词');
  await expect.poll(() => storedTerms(page)).toEqual(expected);
});

test('opening or refreshing a shared search never records it and clearing does not resurrect it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch/i.test(message.text())) errors.push(message.text()); });
  await setup(page);
  await page.goto('/search?q=Nuxt', { waitUntil: 'domcontentloaded' });
  await hydrated(page);
  expect(await storedTerms(page)).toEqual([]);
  await expect(tray(page)).toBeHidden();
  await input(page).press('Enter');
  await expect(tray(page)).toContainText('Nuxt');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await hydrated(page);
  await expect(tray(page)).toContainText('Nuxt');
  await clear(page).focus();
  await page.keyboard.press('Enter');
  await expect(input(page)).toBeFocused();
  await expect(tray(page)).toBeHidden();
  expect(await page.evaluate((key) => localStorage.getItem(key), storageKey)).toBeNull();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await hydrated(page);
  await expect(tray(page)).toBeHidden();
  expect(await storedTerms(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('a recalled clue is a native complete-search link and only a plain activation promotes it', async ({ page }) => {
  await setup(page);
  await submit(page, '猫');
  await submit(page, '星光');
  await page.getByRole('navigation', { name: '搜索内容类型' }).getByRole('link', { name: /长文/ }).click();
  await page.getByRole('link', { name: '最近写下', exact: true }).click();
  await page.getByRole('link', { name: '下一叠线索', exact: true }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get('kind') === 'article' && url.searchParams.get('sort') === 'recent' && url.searchParams.get('page') === '2');
  const link = tray(page).getByRole('link').filter({ hasText: '猫' });
  const destination = new URL((await link.getAttribute('href'))!, page.url());
  expect(destination.pathname).toBe('/search');
  expect([...destination.searchParams.entries()]).toEqual([['q', '猫']]);
  await link.evaluate((element) => element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 1, ctrlKey: true })));
  await link.evaluate((element) => {
    const handled = new MouseEvent('click', { bubbles: true, cancelable: true });
    handled.preventDefault();
    element.dispatchEvent(handled);
  });
  expect(await storedTerms(page)).toEqual(['星光', '猫']);
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL((url) => url.searchParams.get('q') === '猫' && !url.searchParams.has('kind') && !url.searchParams.has('sort') && !url.searchParams.has('page'));
  await expect.poll(() => storedTerms(page)).toEqual(['猫', '星光']);
  await expect(input(page)).toHaveValue('猫');
});

test('Escape clears only the draft and respects composition, modifiers and an already handled key', async ({ page }) => {
  await setup(page);
  await submit(page, '星光');
  await input(page).fill('正在输入的中文');
  await input(page).evaluate((element) => {
    const composing = new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, cancelable: true });
    element.dispatchEvent(composing);
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 229, bubbles: true, cancelable: true }));
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', ctrlKey: true, bubbles: true, cancelable: true }));
    const handled = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    handled.preventDefault();
    element.dispatchEvent(handled);
  });
  await expect(input(page)).toHaveValue('正在输入的中文');
  await input(page).press('Escape');
  await expect(input(page)).toHaveValue('');
  await expect(input(page)).toBeFocused();
  await expect(page).toHaveURL(/q=/);
  expect(await storedTerms(page)).toEqual(['星光']);
});

test('the search office keeps the existing global compass shortcuts', async ({ page }) => {
  await setup(page);
  await input(page).fill('草稿不丢');
  await page.keyboard.press('Control+k');
  const compass = page.getByRole('dialog', { name: '星海罗盘', exact: true });
  await expect(compass).toBeVisible();
  await page.getByRole('button', { name: '关闭星海罗盘', exact: true }).click();
  await expect(input(page)).toHaveValue('草稿不丢');
  await input(page).evaluate((element) => (element as HTMLInputElement).blur());
  await page.keyboard.press('/');
  await expect(compass).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(compass).toBeHidden();
  expect(await storedTerms(page)).toEqual([]);
});

test('unavailable history storage leaves a usable session and a truthful temporary-storage note', async ({ page }) => {
  await page.addInitScript((key) => {
    const originalGet = Storage.prototype.getItem;
    const originalSet = Storage.prototype.setItem;
    const originalRemove = Storage.prototype.removeItem;
    Storage.prototype.getItem = function (name) { if (name === key) throw new DOMException('blocked', 'SecurityError'); return originalGet.call(this, name); };
    Storage.prototype.setItem = function (name, value) { if (name === key) throw new DOMException('blocked', 'SecurityError'); originalSet.call(this, name, value); };
    Storage.prototype.removeItem = function (name) { if (name === key) throw new DOMException('blocked', 'SecurityError'); originalRemove.call(this, name); };
  }, storageKey);
  await setup(page);
  await submit(page, '星光');
  await expect(tray(page)).toContainText('星光');
  await expect(page.locator('main')).toContainText(/本次|当前页面/);
  expect(await linkedTerms(page)).toEqual(['星光']);
  await clear(page).click();
  await expect(input(page)).toBeFocused();
  await expect(page.locator('main')).not.toContainText(/已清空.*浏览器|已删除.*浏览器/);
});

test('quota failures keep consecutive session clues until the persisted collection changes', async ({ page }) => {
  await setup(page);
  await page.evaluate((key) => {
    localStorage.setItem(key, JSON.stringify(['旧线索']));
    const originalSet = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) { if (name === key) throw new DOMException('quota', 'QuotaExceededError'); originalSet.call(this, name, value); };
  }, storageKey);
  await submit(page, '星光');
  await submit(page, '月亮');
  await expect.poll(() => linkedTerms(page)).toEqual(['月亮', '星光', '旧线索']);
  expect(await storedTerms(page)).toEqual(['旧线索']);
  await page.evaluate((key) => localStorage.removeItem(key), storageKey);
  await submit(page, '新线索');
  await expect.poll(() => linkedTerms(page)).toEqual(['新线索']);
  expect(await storedTerms(page)).toEqual([]);
});

test('the finite ink feedback follows system motion and ambient pause without moving tickets', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await setup(page);
  await submit(page, '星光');
  const ink = tray(page).locator('h2 > span');
  expect(await ink.evaluate((element) => getComputedStyle(element).animationIterationCount)).toBe('1');
  expect(await ink.evaluate((element) => getComputedStyle(element).animationDuration)).toBe('0.32s');
  for (const state of ['system', 'pause']) {
    if (state === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
    else {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.getByRole('button', { name: '暂停环境动效', exact: true }).click();
    }
    await expect.poll(() => ink.evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
    expect(await tray(page).getByRole('link').first().evaluate((element) => getComputedStyle(element).transform)).toBe('none');
  }
});

test('a failed persistent clear reports failure and does not pretend the saved terms were removed', async ({ page }) => {
  await setup(page);
  await submit(page, '星光');
  await page.evaluate((key) => {
    const originalRemove = Storage.prototype.removeItem;
    const originalSet = Storage.prototype.setItem;
    Storage.prototype.removeItem = function (name) { if (name === key) throw new DOMException('blocked', 'SecurityError'); originalRemove.call(this, name); };
    Storage.prototype.setItem = function (name, value) { if (name === key) throw new DOMException('blocked', 'QuotaExceededError'); originalSet.call(this, name, value); };
  }, storageKey);
  await clear(page).click();
  expect(await storedTerms(page)).toEqual(['星光']);
  await expect(page.locator('main')).toContainText(/未能|失败|无法/);
  await expect(page.locator('main')).not.toContainText(/已清空.*浏览器|已删除.*浏览器/);
});

test('other tabs receive storage changes and a stale paper cannot revive already cleared clues', async ({ page, context }) => {
  await setup(page);
  const second = await context.newPage();
  await setup(second);
  try {
    await submit(page, '旧线索');
    await expect(tray(second)).toContainText('旧线索');
    await clear(page).click();
    await expect(tray(second)).toBeHidden();
    await submit(second, '新线索');
    await expect(tray(page)).toContainText('新线索');
    expect(await storedTerms(page)).toEqual(['新线索']);
    // A disk mutation in this document emits no storage event here. The next
    // explicit search must read disk again rather than merging the stale UI.
    await second.evaluate((key) => localStorage.removeItem(key), storageKey);
    await submit(second, '下一束光');
    await expect.poll(() => storedTerms(second)).toEqual(['下一束光']);
    await expect(tray(page)).toContainText('下一束光');
    expect(await linkedTerms(second)).toEqual(['下一束光']);
  } finally { await second.close(); }
});

for (const theme of ['light', 'dark'] as const) {
  test('a 320px ' + theme + ' revisit tray keeps literal long terms inside the paper and stops motion', async ({ page }) => {
    await page.addInitScript(({ key, theme }) => {
      localStorage.setItem('blackstar-theme', theme);
      localStorage.setItem('blackstar-motion', 'reduced');
      localStorage.setItem(key, JSON.stringify(['🌙'.repeat(130), '<img src=x onerror=alert(1)>', 'UnbrokenCreativeSearchTerm'.repeat(7), 'CSS 动画', '猫']));
    }, { key: storageKey, theme });
    await page.setViewportSize({ width: 320, height: 844 });
    await setup(page);
    await expect(tray(page)).toBeVisible();
    await expect(tray(page).getByRole('link')).toHaveCount(5);
    await expect(tray(page)).toContainText('<img src=x onerror=alert(1)>');
    await expect(tray(page).locator('img')).toHaveCount(0);
    expect((await linkedTerms(page))[0]).toBe('🌙'.repeat(120));
    const bounds = await tray(page).evaluate((root) => ({
      viewport: document.documentElement.clientWidth, width: document.documentElement.scrollWidth,
      outside: [...root.querySelectorAll('a,button')].filter((element) => { const rect = element.getBoundingClientRect(); return rect.width && (rect.left < 0 || rect.right > document.documentElement.clientWidth + 1 || rect.height < 44); }).map((element) => element.tagName),
      animations: [root, ...root.querySelectorAll('*')].filter((element) => [getComputedStyle(element), getComputedStyle(element, '::before'), getComputedStyle(element, '::after')].some((style) => style.animationName !== 'none')).map((element) => element.className),
    }));
    expect(bounds.width).toBeLessThanOrEqual(bounds.viewport + 1);
    expect(bounds.outside).toEqual([]);
    expect(bounds.animations).toEqual([]);
    if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/bs-dark/);
  });
}
