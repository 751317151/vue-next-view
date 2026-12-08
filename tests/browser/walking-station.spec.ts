import { expect, test, type Page } from '@playwright/test';

const station = (page: Page) => page.getByRole('navigation', { name: '页脚导航', exact: true });
const map = (page: Page) => station(page).locator('details');
const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const messages: string[] = []; errors.set(page, messages);
  page.on('pageerror', (error) => messages.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) messages.push(message.text()); });
  await page.addInitScript(() => sessionStorage.setItem('mochi-companion-hidden', '1'));
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));
const open = async (page: Page, path = '/friend') => {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await page.locator('.site-shell--tools-ready').waitFor({ state: 'attached' });
};

test('the walking map keeps every destination visible and labels the real current stop', async ({ page }) => {
  await open(page);
  await expect(station(page)).toContainText('散步车站');
  await expect(station(page)).toContainText('此刻停靠 · 友人帐');
  await expect(map(page)).toHaveAttribute('open', '');
  const links = station(page).getByRole('link');
  await expect(links).toHaveCount(13);
  expect(new Set(await links.evaluateAll((items) => items.map((item) => item.getAttribute('href')))).size).toBe(13);
  await expect(station(page).getByRole('link', { name: '友人帐', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(station(page).getByRole('link', { name: '社区小约定', exact: true })).toBeVisible();
  await expect(station(page).getByRole('link', { name: '订阅 · 星光投递所', exact: true })).toBeVisible();
});

test('native keyboard folding keeps focus and does not persist a visitor preference', async ({ page }) => {
  await open(page);
  const before = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
  const summary = map(page).locator('summary');
  const foldLabel = summary.locator('.station__fold-label');
  await expect(foldLabel).toHaveText('三条纸路已展开');
  await summary.focus(); await page.keyboard.press('Enter');
  await expect(map(page)).not.toHaveAttribute('open');
  await expect(foldLabel).toHaveText('三条纸路已收好');
  await expect(summary).toBeFocused();
  await expect(station(page).getByRole('link', { name: '友人帐', exact: true })).toBeHidden();
  await page.keyboard.press('Space');
  await expect(map(page)).toHaveAttribute('open', '');
  await expect(foldLabel).toHaveText('三条纸路已展开');
  await page.keyboard.press('Tab');
  await expect(station(page).getByRole('link', { name: '灵感星图', exact: true })).toBeFocused();
  expect(await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))).toEqual(before);
});

test('route changes update the stop and carry focus into the destination page', async ({ page }) => {
  await open(page);
  await station(page).getByRole('link', { name: '订阅 · 星光投递所', exact: true }).click();
  await expect(page).toHaveURL(/\/subscribe\/?$/);
  await expect(page.getByRole('heading', { name: '星光投递所', level: 1, exact: true })).toBeVisible();
  await expect(page.locator('#main-content')).toBeFocused();
  await expect(station(page)).toContainText('此刻停靠 · 订阅 · 星光投递所');
  await expect(station(page).locator('[aria-current="page"]')).toHaveAttribute('href', '/subscribe');
  await expect(map(page)).toHaveAttribute('open', '');
  await station(page).getByRole('link', { name: '友人帐', exact: true }).click();
  await expect(page).toHaveURL(/[/]friend[/]?$/);
  await expect(page.getByRole('heading', { name: '友人帐', level: 1, exact: true })).toBeVisible();
  await expect(station(page)).toContainText('此刻停靠 · 友人帐');
  await expect(station(page).locator('[aria-current="page"]')).toHaveAttribute('href', '/friend');
  await expect(page.locator('#main-content')).toBeFocused();
});

test('nested content identifies its area without claiming the index is the current page', async ({ page }) => {
  await open(page, '/tags/vue3');
  await expect(station(page).getByRole('link', { name: '标签', exact: true })).toHaveAttribute('aria-current', 'location');
  await expect(station(page).locator('[aria-current="page"]')).toHaveCount(0);
  await open(page, '/article/nuxt4-seo-checklist');
  await expect(station(page)).toContainText('此刻停靠 · 故事书页');
  await expect(station(page).locator('[aria-current]')).toHaveCount(0);
});

test('a folded map stays folded through client navigation while its stop changes', async ({ page }) => {
  await open(page);
  await map(page).locator('summary').click();
  await page.keyboard.press('Control+k');
  const compass = page.getByRole('dialog', { name: '星海罗盘', exact: true });
  await compass.getByRole('combobox').fill('订阅');
  await compass.getByRole('option', { name: /订阅 · 星光投递所/ }).click();
  await expect(page).toHaveURL(/[/]subscribe[/]?$/);
  await expect(page.getByRole('heading', { level: 1, name: '星光投递所', exact: true })).toBeVisible();
  await expect(map(page)).not.toHaveAttribute('open');
  await expect(station(page)).toContainText('此刻停靠 · 订阅 · 星光投递所');
  await map(page).locator('summary').click();
  await expect(station(page).getByRole('link', { name: '订阅 · 星光投递所', exact: true })).toHaveAttribute('aria-current', 'page');
});

test('the drawer and compass discover RSS and describe the official resource street honestly', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: '打开菜单', exact: true }).click();
  const drawer = page.getByRole('navigation', { name: '移动端导航' });
  await expect(drawer.getByRole('link', { name: /友人帐/ })).toContainText('官方工具与文档');
  await drawer.getByRole('link', { name: /订阅 · 星光投递所/ }).click();
  await expect(page).toHaveURL(/\/subscribe\/?$/);
  await expect(page.locator('#main-content')).toBeFocused();
  await page.keyboard.press('Control+k');
  const compass = page.getByRole('dialog', { name: '星海罗盘', exact: true });
  const input = compass.getByRole('combobox');
  await expect(input).toBeFocused();
  await input.fill('RSS');
  await expect(compass.getByRole('option', { name: /订阅 · 星光投递所/ })).toBeVisible();
  await input.fill('友人');
  await expect(compass.getByRole('option', { name: /友人帐/ })).toContainText('官方工具与文档');
});

for (const theme of ['light', 'dark']) {
  test('320px ' + theme + ' map has readable links and no clipped touch targets', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.addInitScript((value) => { localStorage.setItem('blackstar-theme', value); }, theme);
    await open(page);
    if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/bs-dark/);
    else await expect(page.locator('html')).not.toHaveClass(/bs-dark/);
    for (const [name, count] of [['随心翻一翻', 6], ['坐下来做个客', 4], ['留一条回来的路', 3]] as const) {
      const lane = station(page).getByRole('region', { name, exact: true });
      await expect(lane).toBeVisible();
      await expect(lane.getByRole('link')).toHaveCount(count);
    }
    await station(page).scrollIntoViewIfNeeded();
    const metrics = await station(page).getByRole('link').evaluateAll((items) => items.map((item) => {
      const box = item.getBoundingClientRect();
      return { width: box.width, height: box.height, left: box.left, right: box.right };
    }));
    for (const item of metrics) { expect(item.width).toBeGreaterThanOrEqual(44); expect(item.height).toBeGreaterThanOrEqual(44); expect(item.left).toBeGreaterThanOrEqual(0); expect(item.right).toBeLessThanOrEqual(320); }
    expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth))).toBe(320);
  });
}

test('all motion preferences stop the decorative map animation immediately', async ({ page }) => {
  await open(page);
  const routes = station(page).locator('.station__routes');
  const hand = station(page).locator('.station__hand');
  const summary = map(page).locator('summary');
  const toggle = async () => { await summary.click(); await summary.click(); };
  await toggle();
  expect(await routes.evaluate((element) => getComputedStyle(element).animationName)).not.toBe('none');
  expect(await routes.evaluate((element) => getComputedStyle(element).animationIterationCount)).toBe('1');
  expect(await hand.evaluate((element) => getComputedStyle(element).animationIterationCount)).toBe('1');
  for (const className of ['bs-reduced-motion', 'bs-motion-paused']) {
    await page.evaluate((value) => document.documentElement.classList.add(value), className);
    await toggle();
    expect(await routes.evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
    expect(await hand.evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
    await page.evaluate((value) => document.documentElement.classList.remove(value), className);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' }); await toggle();
  expect(await routes.evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
  expect(await hand.evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
});

test('folding before hydration survives the first client render', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/_nuxt/**', async (route) => {
    if (route.request().resourceType() === 'script') await gate;
    await route.continue();
  });
  try {
    await page.goto('/friend', { waitUntil: 'commit' });
    await map(page).locator('summary').click();
    await expect(map(page)).not.toHaveAttribute('open'); release();
    await page.locator('.site-shell--tools-ready').waitFor({ state: 'attached' });
    await expect(map(page)).not.toHaveAttribute('open');
    await expect(map(page).locator('.station__fold-label')).toHaveText('三条纸路已收好');
    await map(page).locator('summary').click();
    await expect(station(page).getByRole('link', { name: '友人帐', exact: true })).toBeVisible();
    await expect(map(page).locator('.station__fold-label')).toHaveText('三条纸路已展开');
  } finally { release(); }
});

test.describe('native map without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('all three routes work, fold, and lead to real server-rendered pages', async ({ page }) => {
    await page.goto('/friend');
    await expect(station(page).getByRole('link')).toHaveCount(13);
    await map(page).locator('summary').click();
    await expect(map(page)).not.toHaveAttribute('open');
    await map(page).locator('summary').click();
    for (const [name, path] of [['订阅 · 星光投递所', '/subscribe'], ['社区小约定', '/community-guidelines'], ['友人帐', '/friend']]) {
      await station(page).getByRole('link', { name, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(path + '/?$'));
      await expect(page.locator('#main-content h1')).toBeVisible();
      await expect(station(page).getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page');
    }
  });
});
