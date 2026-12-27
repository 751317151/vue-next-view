import { devices, expect, test, type Page } from '@playwright/test';
import type { PublicCategory, PublicTag } from '../../nuxt/types/public';

test.use({
  userAgent: devices['Desktop Chrome'].userAgent,
  isMobile: false, hasTouch: false, deviceScaleFactor: 1,
  viewport: { width: 1280, height: 1000 },
});

type Kind = 'categories' | 'tags';
const kinds: Kind[] = ['categories', 'tags'];
const label = (kind: Kind) => kind === 'categories' ? '分类' : '标签';
const index = (page: Page) => page.locator('.topic-index');
const cards = (page: Page) => index(page).locator('.catalog__link');
const search = (page: Page, kind: Kind) => index(page).getByRole('searchbox', { name: '查找' + label(kind), exact: true });
const count = (page: Page) => index(page).getByRole('status');
const sort = (page: Page, name: '按数量' | '按名称') => index(page).getByRole('button', { name, exact: true });
const hrefs = (page: Page) => cards(page).evaluateAll((links) => links.map((link) => link.getAttribute('href')));
const destination = (kind: Kind, slug: string) => '/' + kind + '/' + encodeURIComponent(slug);

const longName = '这是一枚很长很长的中文主题与UnbrokenCreativeFrontendExperiments'.repeat(3);
const categories: PublicCategory[] = [
  { id: 501, slug: 'alpha', categoryName: 'Alpha', articleCount: 2, description: 'Nuxt 布局与组件' },
  { id: 502, slug: 'beta', categoryName: 'Ｂｅｔａ 前端', articleCount: 5, description: 'Vue3 组合式函数' },
  { id: 503, slug: 'gamma', categoryName: 'Gamma', articleCount: 5, description: 'Nuxt 交互与动画' },
  { id: 504, slug: 'edge/中文 #', categoryName: longName, articleCount: 1, description: 'CSS 与艺术的相遇。'.repeat(12) },
];
const tags: PublicTag[] = [
  { id: 601, slug: 'nuxt', tagName: 'Nuxt', articleCount: 7 },
  { id: 602, slug: 'css', tagName: 'CSS', articleCount: 2 },
  { id: 603, slug: 'vue3', tagName: 'Ｖｕｅ３', articleCount: 4 },
  { id: 604, slug: 'edge/中文 #', tagName: longName, articleCount: 1 },
];
const fixtures = { categories, tags };

interface CollectionSchema {
  '@type': string;
  url: string;
  mainEntity: {
    numberOfItems: number;
    itemListElement: { position: number; name: string; url: string }[];
  };
}
const schema = async (page: Page) => {
  const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
  const collection = scripts.map((script) => JSON.parse(script) as CollectionSchema).find((item) => item['@type'] === 'CollectionPage');
  expect(collection, 'the complete index has CollectionPage structured data').toBeDefined();
  return collection!;
};

const settlePage = (page: Page) => expect.poll(() => page.locator('.migration-page').evaluate((element) => {
  const transform = getComputedStyle(element).transform;
  return transform === 'none' || new DOMMatrixReadOnly(transform).isIdentity;
})).toBe(true);

// Enter through a cold client navigation so prerendered payloads and shared
// useAsyncData caches cannot replace the API response being exercised.
const openFixture = async (page: Page, kind: Kind, entries: PublicCategory[] | PublicTag[] | 'unavailable' = fixtures[kind]) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.route('**/api/' + kind, (route) => entries === 'unavailable'
    ? route.fulfill({ status: 503, json: { statusCode: 503, statusMessage: 'private_upstream_failure', message: 'private_upstream_failure' } })
    : route.fulfill({ json: entries }));
  await page.route('**/_payload.json*', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/friend');
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('link', { name: label(kind), exact: true }).click();
  await expect(page).toHaveURL(new RegExp('/' + kind + '$'));
  await expect(index(page)).toBeVisible();
  if (entries !== 'unavailable' && entries.length) await expect(search(page, kind)).toBeEnabled();
  else await expect(index(page).getByRole('heading', { level: 3 })).toBeVisible();
  await settlePage(page);
};

const hydrationErrors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  hydrationErrors.set(page, errors);
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) errors.push(message.text()); });
  page.on('pageerror', (error) => { if (/hydration/i.test(error.message)) errors.push(error.message); });
  await page.addInitScript(() => localStorage.setItem('blackstar-theme', 'system'));
});
test.afterEach(async ({ page }) => { expect(hydrationErrors.get(page) || []).toEqual([]); });

for (const kind of kinds) {
  test(kind + ' keeps real API counts, native SSR links and complete collection metadata', async ({ page, request }) => {
    const response = await request.get('/api/' + kind);
    expect(response.ok()).toBe(true);
    const entries = await response.json() as PublicCategory[] | PublicTag[];
    expect(entries.length).toBeGreaterThan(0);
    const navigation = await page.goto('/' + kind);
    expect(navigation!.status()).toBe(200);
    const html = await navigation!.text();
    await expect(search(page, kind)).toBeEnabled();
    await expect(cards(page)).toHaveCount(entries.length);
    for (const entry of entries) {
      const path = destination(kind, entry.slug);
      expect(html).toContain('href="' + path + '"');
      const link = cards(page).filter({ has: page.locator('.catalog__name', { hasText: 'categoryName' in entry ? entry.categoryName : entry.tagName }) });
      await expect(link).toHaveAttribute('href', path);
      await expect(link.locator('.catalog__card-foot')).toContainText((entry.articleCount || 0) + ' 篇文章');
    }
    const total = entries.reduce((sum, entry) => sum + (entry.articleCount || 0), 0);
    await expect(index(page).locator('.catalog__ledger-total')).toHaveText(kind === 'categories' ? '共 ' + total + ' 篇文章' : '共 ' + total + ' 次文章关联');
    const collection = await schema(page);
    expect(new URL(collection.url).pathname).toBe('/' + kind);
    expect(collection.mainEntity.numberOfItems).toBe(entries.length);
    expect(collection.mainEntity.itemListElement).toEqual(entries.map((entry, position) => ({
      '@type': 'ListItem', position: position + 1,
      name: 'categoryName' in entry ? entry.categoryName : '#' + entry.tagName,
      url: new URL(destination(kind, entry.slug), collection.url).href,
    })));
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(new URL(canonical!).pathname).toBe('/' + kind);
  });
}

test('category lookup normalizes names, combines description terms and restores keyboard focus without fetching', async ({ page }) => {
  await openFixture(page, 'categories');
  const requests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (['/api/categories', '/api/tags', '/api/articles'].includes(path)) requests.push(path);
  });
  const fullSchema = await schema(page);
  const url = page.url();
  await expect(count(page)).toHaveText('全部 4 个分类');
  expect(await hrefs(page)).toEqual(['beta', 'gamma', 'alpha', 'edge/中文 #'].map((slug) => destination('categories', slug)));
  await search(page, 'categories').fill('  beta   VUE3  ');
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toHaveAttribute('href', '/categories/beta');
  await search(page, 'categories').fill('ＡＬＰＨＡ nuxt');
  await expect(cards(page)).toHaveAttribute('href', '/categories/alpha');
  await search(page, 'categories').fill('alpha Vue3');
  await expect(cards(page)).toHaveCount(0);
  await expect(count(page)).toHaveText('找到 0 / 4 个分类');
  await expect(index(page).getByRole('heading', { name: '没有找到这条线索', exact: true })).toBeVisible();
  await index(page).getByRole('button', { name: '清空并查看全部分类', exact: true }).click();
  await expect(search(page, 'categories')).toBeFocused();
  await expect(search(page, 'categories')).toHaveValue('');
  await expect(cards(page)).toHaveCount(4);
  await sort(page, '按名称').focus();
  await page.keyboard.press('Space');
  await expect(sort(page, '按名称')).toBeFocused();
  await expect(sort(page, '按名称')).toHaveAttribute('aria-pressed', 'true');
  await expect(sort(page, '按数量')).toHaveAttribute('aria-pressed', 'false');
  expect((await hrefs(page)).filter((path) => path !== destination('categories', 'edge/中文 #'))).toEqual(['/categories/alpha', '/categories/beta', '/categories/gamma']);
  await sort(page, '按数量').focus();
  await page.keyboard.press('Enter');
  await expect(sort(page, '按数量')).toHaveAttribute('aria-pressed', 'true');
  expect((await hrefs(page)).slice(0, 2)).toEqual(['/categories/beta', '/categories/gamma']);
  await search(page, 'categories').fill('nuxt');
  await page.keyboard.press('Escape');
  await expect(search(page, 'categories')).toBeFocused();
  await expect(cards(page)).toHaveCount(4);
  expect(page.url()).toBe(url);
  expect(await schema(page)).toEqual(fullSchema);
  expect(requests).toEqual([]);
});

test('tag lookup treats full-width letters as names and keeps association totals truthful', async ({ page }) => {
  await openFixture(page, 'tags');
  await expect(index(page).locator('.catalog__ledger-total')).toHaveText('共 14 次文章关联');
  expect(await hrefs(page)).toEqual(['nuxt', 'vue3', 'css', 'edge/中文 #'].map((slug) => destination('tags', slug)));
  await search(page, 'tags').fill('vUe3');
  await expect(cards(page)).toHaveAttribute('href', '/tags/vue3');
  await expect(count(page)).toHaveText('找到 1 / 4 个标签');
  await index(page).getByRole('button', { name: '清空查找', exact: true }).click();
  await expect(search(page, 'tags')).toBeFocused();
  await expect(cards(page)).toHaveCount(4);
  await sort(page, '按名称').click();
  await expect(sort(page, '按名称')).toHaveAttribute('aria-pressed', 'true');
  expect((await hrefs(page)).filter((path) => path !== destination('tags', 'edge/中文 #'))).toEqual(['/tags/css', '/tags/nuxt', '/tags/vue3']);
  await expect(index(page).locator('.catalog__ledger-total')).toHaveText('共 14 次文章关联');
  expect((await schema(page)).mainEntity.numberOfItems).toBe(4);
});

test('taxonomy API outages show safe unavailability and a native reopen reaches a healthy document', async ({ page }) => {
  for (const kind of kinds) {
    await openFixture(page, kind, 'unavailable');
    await expect(count(page)).toContainText('目录暂时不可用');
    await expect(index(page)).not.toContainText('private_upstream_failure');
    await expect(index(page).locator('.catalog__ledger-number')).toHaveCount(0);
    await expect(cards(page)).toHaveCount(0);
    await expect(search(page, kind)).toHaveCount(0);
    const retry = index(page).getByRole('link', { name: '重新打开' + label(kind), exact: true });
    await expect(retry).toHaveAttribute('href', '/' + kind);
    // Restore the transport before reopening, including hydration's payload.
    await page.unroute('**/api/' + kind);
    await page.unroute('**/_payload.json*');
    const navigation = page.waitForResponse((response) => response.request().isNavigationRequest()
      && new URL(response.url()).pathname.replace(/\/$/, '') === '/' + kind && response.status() !== 308);
    await retry.click();
    expect((await navigation).status()).toBe(200);
    await expect(search(page, kind)).toBeEnabled();
    expect(await cards(page).count()).toBeGreaterThan(0);
    await expect(index(page).getByRole('heading', { name: '索引暂时没有打开', exact: true })).toHaveCount(0);
  }
});

test('an actually empty public taxonomy is distinct from a failed request or an unmatched search', async ({ page }) => {
  for (const kind of kinds) {
    await openFixture(page, kind, []);
    await expect(index(page).getByRole('heading', { name: kind === 'categories' ? '还没有公开分类。' : '还没有公开标签。', exact: true })).toBeVisible();
    await expect(index(page)).not.toContainText('目录暂时不可用');
    await expect(index(page)).not.toContainText('没有找到这条线索');
    await expect(cards(page)).toHaveCount(0);
    await expect(index(page).getByRole('link', { name: '按方向找文章', exact: true })).toHaveAttribute('href', '/explore');
    expect((await schema(page)).mainEntity.numberOfItems).toBe(0);
  }
});

test('without JavaScript both full indexes retain working native links and honest disabled controls', async ({ browser, baseURL, request }) => {
  const context = await browser.newContext({ ...devices['Desktop Chrome'], baseURL, javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    for (const kind of kinds) {
      const entries = await (await request.get('/api/' + kind)).json() as PublicCategory[] | PublicTag[];
      expect((await page.goto('/' + kind))!.status()).toBe(200);
      await expect(cards(page)).toHaveCount(entries.length);
      expect(await index(page).locator('.catalog__notice').textContent()).toContain('下方完整清单可以直接打开');
      await expect(index(page).locator('.catalog__notice')).toBeVisible();
      await expect(search(page, kind)).toBeDisabled();
      await expect(sort(page, '按数量')).toBeDisabled();
      await expect(sort(page, '按名称')).toBeDisabled();
      expect((await schema(page)).mainEntity.numberOfItems).toBe(entries.length);
      const path = await cards(page).first().getAttribute('href');
      const navigation = page.waitForResponse((response) => response.request().isNavigationRequest() && new URL(response.url()).pathname === path);
      await cards(page).first().click();
      expect((await navigation).status()).toBe(200);
      expect(new URL(page.url()).pathname).toBe(path);
    }
  } finally { await context.close(); }
});

test('long Chinese and unbroken Latin names fit both themes with usable touch targets', async ({ page }) => {
  for (const kind of kinds) {
    await openFixture(page, kind);
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      if (colorScheme === 'dark') await expect(page.locator('html')).toHaveClass(/bs-dark/);
      else await expect(page.locator('html')).not.toHaveClass(/bs-dark/);
      for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 1000 });
        await settlePage(page);
        const overflow = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);
        expect(overflow, kind + ' ' + colorScheme + ' ' + width + 'px').toBeLessThanOrEqual(0);
        for (const target of await index(page).locator('a, button, input').all()) {
          const box = await target.boundingBox();
          expect(box, kind + ' has a rendered control').not.toBeNull();
          expect(box!.height, kind + ' ' + width + 'px target height').toBeGreaterThanOrEqual(44);
          expect(box!.width, kind + ' ' + width + 'px target width').toBeGreaterThanOrEqual(44);
        }
        const lastName = index(page).locator('.catalog__name').last();
        expect(await lastName.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      }
    }
    await search(page, kind).fill('UnbrokenCreativeFrontendExperiments');
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toHaveAttribute('href', destination(kind, 'edge/中文 #'));
  }
});

test('paper feedback keeps its native hit area steady and cancels on live motion changes', async ({ page }) => {
  await openFixture(page, 'categories');
  const link = cards(page).first();
  const paper = link.locator('.catalog__paper');
  const initial = await link.boundingBox();
  await link.hover();
  await expect.poll(() => paper.evaluate((element) => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(element).transform);
    return matrix.m42 <= -3;
  })).toBe(true);
  expect(await link.boundingBox()).toEqual(initial);
  await page.mouse.move(5, 5);
  await sort(page, '按名称').focus();
  await page.keyboard.press('Tab');
  await expect(link).toBeFocused();
  await expect.poll(() => paper.evaluate((element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).m42 < -2)).toBe(true);
  expect(await link.boundingBox()).toEqual(initial);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(paper).toHaveCSS('transform', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await link.hover();
  await expect.poll(() => paper.evaluate((element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).m42 < -2)).toBe(true);
  await page.getByRole('button', { name: '暂停环境动效', exact: true }).first().click();
  await expect(paper).toHaveCSS('transform', 'none');
  await link.focus();
  await expect(paper).toHaveCSS('transform', 'none');
  await page.getByRole('button', { name: '暂停环境动效', exact: true }).first().click();
  await sort(page, '按名称').focus();
  await page.keyboard.press('Tab');
  await expect.poll(() => paper.evaluate((element) => new DOMMatrixReadOnly(getComputedStyle(element).transform).m42 < -2)).toBe(true);
  expect(await link.boundingBox()).toEqual(initial);
});

for (const preference of ['system', 'site', 'paused'] as const) {
  test(preference + ' motion preference keeps catalogue paper and controls still and usable', async ({ page }) => {
    if (preference === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
    else await page.addInitScript((key) => localStorage.setItem(key, key === 'blackstar-motion' ? 'reduced' : 'paused'), preference === 'site' ? 'blackstar-motion' : 'blackstar-ambient-motion');
    await openFixture(page, 'categories');
    if (preference !== 'system') await expect(page.locator('html')).toHaveClass(preference === 'site' ? /bs-reduced-motion/ : /bs-motion-paused/);
    const link = cards(page).first();
    await link.hover();
    await link.focus();
    await expect(link).toBeFocused();
    const decorations = link.locator('.catalog__paper, .catalog__mark, .catalog__open b');
    for (const decoration of await decorations.all()) {
      await expect(decoration).toHaveCSS('transform', 'none');
      const durations = await decoration.evaluate((element) => getComputedStyle(element).transitionDuration.split(',').map(Number.parseFloat));
      expect(durations.every((seconds) => seconds <= .00002)).toBe(true);
    }
    expect(await link.locator('.catalog__paper').evaluate((element) => getComputedStyle(element, '::before').transform)).toBe('none');
    expect(await index(page).evaluate((element) => element.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running' && animation.effect?.getTiming().iterations === Infinity).length)).toBe(0);
    await search(page, 'categories').fill('nuxt');
    await expect(count(page)).toHaveText('找到 2 / 4 个分类');
    await sort(page, '按名称').focus();
    await page.keyboard.press('Space');
    await expect(sort(page, '按名称')).toHaveAttribute('aria-pressed', 'true');
    expect(await hrefs(page)).toEqual(['/categories/alpha', '/categories/gamma']);
    await index(page).getByRole('button', { name: '清空查找', exact: true }).click();
    await expect(search(page, 'categories')).toBeFocused();
    await expect(cards(page)).toHaveCount(4);
  });
}
