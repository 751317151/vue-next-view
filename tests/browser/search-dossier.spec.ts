import { expect, test, type Page, type Route } from '@playwright/test';
import type { PublicSearchPage, PublicSearchResult } from '../../src/types/search';

const records: PublicSearchResult[] = Array.from({ length: 47 }, (_, index) => ({
  id: index + 1, slug: 'clue-' + (index + 1), articleTitle: '星光线索 ' + (index + 1),
  articleContent: '这一张纸上留下了星光，翻到后面，也没有少掉任何故事。', summary: '星光',
  createTime: '2026-11-20', kind: index < 45 ? 'article' : 'glint',
  url: (index < 45 ? '/article/' : '/glints/') + 'clue-' + (index + 1), matchField: 'title',
}));

const fixture = (url: string): PublicSearchPage => {
  const params = new URL(url).searchParams;
  const selected = params.get('kind') || 'all';
  const query = params.get('q') || '';
  const matches = query === '猫' ? records.slice(-1) : query === '星光 未命中' || query === '未命中' ? [] : records;
  const items = matches.filter((item) => selected === 'all' || item.kind === selected);
  if (params.get('sort') === 'recent') items.reverse();
  const totalPages = Math.ceil(items.length / 12);
  const page = Math.max(1, Math.min(Number(params.get('page')) || 1, totalPages));
  return {
    items: items.slice((page - 1) * 12, page * 12), total: items.length, page, pageSize: 12, totalPages,
    counts: { all: matches.length, article: matches.filter((item) => item.kind === 'article').length, glint: matches.filter((item) => item.kind === 'glint').length },
  };
};
const respond = (route: Route) => route.fulfill({ json: fixture(route.request().url()) });
const hydrated = (page: Page) => page.waitForFunction(() => {
  const root = document.getElementById('__nuxt') as HTMLElement & { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating: boolean } } } } };
  return root?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false;
});
const submit = async (page: Page, query = '星光') => {
  await page.getByRole('searchbox', { name: '写下一点点线索' }).fill(query);
  await page.getByRole('button', { name: '出发寻星', exact: true }).click();
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { sessionStorage.setItem('mochi-companion-hidden', '1'); });
  await page.route('**/api/search/page?**', respond);
  await page.goto('/search');
  await hydrated(page);
});

test('the paper dossier gives real counts, global numbering and keyboard page/history navigation', async ({ page }) => {
  await submit(page);
  await expect(page.locator('.search-status__count')).toContainText('47');
  await expect(page.locator('.search-slip')).toHaveCount(12);
  await expect(page.getByRole('link', { name: '微光 2', exact: true })).toBeVisible();
  const next = page.getByRole('link', { name: '下一叠线索' });
  await expect(next).toHaveAttribute('href', /page=2/);
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator('.search-slip__number').first()).toHaveText('13');
  await expect(page.locator('.search-status')).toBeFocused();
  await expect(page.locator('.search-status')).toBeInViewport();
  await expect.poll(async () => {
    const [status, header] = await Promise.all([page.locator('.search-status').boundingBox(), page.getByRole('banner').boundingBox()]);
    return Boolean(status && header && status.y >= header.y + header.height + 4);
  }).toBe(true);
  await expect(page.locator('.search-dossier')).toContainText('第 13—24 条 · 共 47 条');
  await page.getByRole('link', { name: '微光 2', exact: true }).click();
  await expect(page.locator('.search-slip')).toHaveCount(2);
  await expect(page).not.toHaveURL(/page=/);
  await expect(page.locator('.search-status__count')).toContainText('2 束微光');
  await page.goBack();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator('.search-slip__number').first()).toHaveText('13');
});

test('recent sort comes from the full matching set and changing it resets the page', async ({ page }) => {
  await submit(page);
  await page.getByRole('link', { name: '下一叠线索' }).click();
  await expect(page.locator('.search-slip__number').first()).toHaveText('13');
  await page.getByRole('link', { name: '最近写下', exact: true }).click();
  await expect(page).toHaveURL(/sort=recent/);
  await expect(page).not.toHaveURL(/page=/);
  await expect(page.locator('.search-slip h2').first()).toHaveText('星光线索 47');
  await expect(page.getByRole('link', { name: '下一叠线索' })).toHaveAttribute('href', /sort=recent.*page=2/);
});

test('a multi-word miss can be loosened into one-clue searches that recover stories', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.addInitScript(() => { localStorage.setItem('blackstar-theme', 'dark'); localStorage.setItem('blackstar-motion', 'full'); });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await hydrated(page);
  await submit(page, '星光 未命中');
  await expect(page.locator('html')).toHaveClass(/bs-dark/);
  await expect(page.locator('.search-empty')).toBeVisible();
  const loosen = page.locator('.search-empty__loosen');
  await expect(loosen).toContainText('把线索拆开，单独找找');
  const starClue = loosen.getByRole('link', { name: '只搜「星光」', exact: true });
  await expect(loosen.getByRole('link')).toHaveCount(2);
  const boxes = await loosen.getByRole('link').evaluateAll((nodes) => nodes.map((node) => {
    const box = node.getBoundingClientRect();
    return { left: box.left, right: box.right, height: box.height, viewport: document.documentElement.clientWidth };
  }));
  expect(boxes.every((box) => box.left >= 0 && box.right <= box.viewport && box.height >= 44)).toBe(true);
  await expect(loosen).toHaveCSS('animation-name', /search-clues-in/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(loosen).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => document.documentElement.classList.add('bs-motion-paused'));
  await expect(loosen).toHaveCSS('animation-name', 'none');
  await page.evaluate(() => document.documentElement.classList.remove('bs-motion-paused'));
  const href = await starClue.getAttribute('href');
  expect(new URL(href!, 'http://localhost').searchParams.get('q')).toBe('星光');
  await starClue.click();
  await expect(page).toHaveURL((url) => url.searchParams.get('q') === '星光');
  await expect(page.locator('.search-slip')).toHaveCount(12);
});

test('a one-word miss does not offer a misleading split-search control', async ({ page }) => {
  await submit(page, '未命中');
  await expect(page.locator('.search-empty')).toBeVisible();
  await expect(page.locator('.search-empty__loosen')).toHaveCount(0);
});

test('a failed turn keeps the requested address and gives keyboard retry the right page', async ({ page }) => {
  let failed = false;
  await page.route('**/api/search/page?**', async (route) => {
    if (new URL(route.request().url()).searchParams.get('page') === '2' && !failed) {
      failed = true;
      await route.fulfill({ status: 503, json: { statusMessage: 'unavailable' } });
    } else await respond(route);
  });
  await submit(page);
  await expect(page.locator('.search-slip')).toHaveCount(12);
  await page.getByRole('link', { name: '下一叠线索' }).click();
  const retry = page.getByRole('button', { name: '再试一次', exact: true });
  await expect(retry).toBeVisible();
  await expect(page).toHaveURL(/page=2/);
  await expect(retry).toBeFocused();
  await retry.press('Enter');
  await expect(page.locator('.search-slip__number').first()).toHaveText('13');
  await expect(page.locator('.search-status')).toBeFocused();
});

test('a superseded page cannot replace a newer type filter', async ({ page }) => {
  let release: () => void = () => {};
  let arrived: () => void = () => {};
  let completed: () => void = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  const seen = new Promise<void>((resolve) => { arrived = resolve; });
  const done = new Promise<void>((resolve) => { completed = resolve; });
  await page.route('**/api/search/page?**', async (route) => {
    if (new URL(route.request().url()).searchParams.get('page') === '2') {
      arrived(); await held;
      try { await respond(route); } finally { completed(); }
    } else await respond(route);
  });
  await submit(page);
  await page.getByRole('link', { name: '下一叠线索' }).click();
  await seen;
  await page.locator('.search-filters a').filter({ hasText: '微光' }).click();
  await expect(page.locator('.search-slip')).toHaveCount(2);
  release(); await done;
  await expect(page.locator('.search-slip')).toHaveCount(2);
  await expect(page.locator('.search-slip--glint')).toHaveCount(2);
  await expect(page).toHaveURL(/kind=glint/);
});

test('a late page receipt preserves a new draft and its input focus', async ({ page }) => {
  let release: () => void = () => {};
  let arrived: () => void = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  const seen = new Promise<void>((resolve) => { arrived = resolve; });
  await page.route('**/api/search/page?**', async (route) => {
    if (new URL(route.request().url()).searchParams.get('page') === '2') { arrived(); await held; }
    await respond(route);
  });
  await submit(page);
  await page.getByRole('link', { name: '下一叠线索' }).click();
  await seen;
  const input = page.getByRole('searchbox', { name: '写下一点点线索' });
  await input.fill('猫');
  release();
  await expect(page.locator('.search-slip__number').first()).toHaveText('13');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('猫');
  await page.getByRole('button', { name: '出发寻星', exact: true }).click();
  await expect(page.locator('.search-slip')).toHaveCount(1);
  await expect(page).not.toHaveURL(/page=/);
});

test('a light desktop dossier follows live system motion preferences', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('blackstar-theme', 'light'); localStorage.setItem('blackstar-motion', 'full'); });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload(); await hydrated(page); await submit(page);
  const seal = page.locator('.search-dossier__seal');
  await expect(seal).toHaveCSS('animation-name', /dossier-stamp/);
  await page.getByRole('link', { name: '下一叠线索' }).scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: test.info().outputPath('dossier-light-desktop.png') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(seal).toHaveCSS('animation-name', 'none');
});

for (const width of [320, 390]) {
  test('dark gentle dossier fits ' + width + 'px and stops decorative motion', async ({ page }) => {
    await page.addInitScript(() => { localStorage.setItem('blackstar-theme', 'dark'); localStorage.setItem('blackstar-motion', 'reduced'); });
    await page.setViewportSize({ width, height: 844 });
    await page.reload(); await hydrated(page); await submit(page);
    await expect(page.locator('.search-slip')).toHaveCount(12);
    await expect(page.locator('html')).toHaveClass(/bs-dark/);
    await expect(page.locator('.search-dossier__seal')).toHaveCSS('animation-name', 'none');
    const next = page.getByRole('link', { name: '下一叠线索' });
    await next.scrollIntoViewIfNeeded();
    const bounds = await next.boundingBox();
    expect(bounds!.height).toBeGreaterThanOrEqual(44);
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath('dossier-dark-' + width + '.png') });
  });
}
