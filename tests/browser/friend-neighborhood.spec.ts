import { devices, expect, test, type Page, type Route } from '@playwright/test';

const street = (page: Page) => page.getByRole('region', { name: '常去的小街', exact: true });
const windowChoice = (page: Page, name: string) => street(page).getByRole('radio', { name, exact: true });
const visibleDoor = (page: Page) => street(page).locator('.neighborhood__door:visible');
const errors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const messages: string[] = []; errors.set(page, messages);
  page.on('pageerror', (error) => messages.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) messages.push(message.text()); });
  await page.addInitScript(() => sessionStorage.setItem('mochi-companion-hidden', '1'));
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));
const open = async (page: Page) => {
  await page.goto('/friend', { waitUntil: 'domcontentloaded' });
  await street(page).locator('[data-neighborhood-ready="true"]').waitFor({ state: 'attached' });
};

test('window choices preview real resources without leaving, persisting or contacting another site', async ({ page }) => {
  const outbound: string[] = [];
  await page.route((url) => ['vuejs.org', 'nuxt.com', 'www.typescriptlang.org', 'developer.mozilla.org'].includes(url.hostname), (route) => { outbound.push(route.request().url()); return route.abort(); });
  await open(page);
  await expect(street(page)).toContainText('官方工具与文档');
  await expect(street(page)).toContainText('不是已交换的个人友链');
  const before = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
  for (const name of ['TypeScript', 'MDN Web Docs', 'Nuxt', 'Vue.js 官方']) {
    await windowChoice(page, name).check();
    await expect(visibleDoor(page).getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(street(page).locator('.neighborhood__door:visible')).toHaveCount(1);
    await expect(page).toHaveURL((url) => ['/friend', '/friend/'].includes(url.pathname));
  }
  expect(outbound).toEqual([]);
  expect(page.context().pages()).toHaveLength(1);
  expect(await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))).toEqual(before);
});

test('native arrow keys change a window while focus stays on the real radio', async ({ page }) => {
  await open(page);
  await windowChoice(page, 'Vue.js 官方').focus();
  await page.keyboard.press('ArrowRight');
  await expect(windowChoice(page, 'TypeScript')).toBeChecked();
  await expect(windowChoice(page, 'TypeScript')).toBeFocused();
  await expect(visibleDoor(page)).toContainText('TypeScript');
  await page.keyboard.press('ArrowLeft');
  await expect(windowChoice(page, 'Vue.js 官方')).toBeFocused();
  await expect(visibleDoor(page).getByRole('heading')).toHaveText('Vue.js 官方');
  for (const name of ['Vue.js 官方', 'TypeScript', 'MDN Web Docs', 'Nuxt']) {
    await windowChoice(page, name).check(); await windowChoice(page, name).focus();
    await page.keyboard.press('Tab');
    await expect(visibleDoor(page).getByRole('link')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(windowChoice(page, name)).toBeFocused();
  }
});

test('an explicit visit opens the selected destination in a separate page', async ({ page, context }) => {
  await context.route('https://nuxt.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>Local destination fixture</title><p>Nuxt destination</p>' }));
  await open(page); await windowChoice(page, 'Nuxt').check();
  const [destination] = await Promise.all([context.waitForEvent('page'), visibleDoor(page).getByRole('link').click()]);
  await destination.waitForLoadState('domcontentloaded');
  await expect(destination).toHaveURL('https://nuxt.com/');
  expect(await destination.evaluate(() => window.opener === null)).toBe(true);
  await expect(page).toHaveURL((url) => ['/friend', '/friend/'].includes(url.pathname));
  await expect(windowChoice(page, 'Nuxt')).toBeChecked();
  await destination.close();
});

test('the complete address book uses real external links and a native disclosure', async ({ page }) => {
  await open(page);
  const directory = street(page).locator('details');
  await directory.locator('summary').focus(); await page.keyboard.press('Enter');
  const links = directory.getByRole('link');
  await expect(links).toHaveCount(4);
  expect(await links.evaluateAll((items) => items.map((item) => ({ url: (item as HTMLAnchorElement).href, target: item.getAttribute('target'), rel: item.getAttribute('rel') })))).toEqual([
    { url: 'https://vuejs.org/', target: '_blank', rel: 'noopener noreferrer' },
    { url: 'https://www.typescriptlang.org/', target: '_blank', rel: 'noopener noreferrer' },
    { url: 'https://developer.mozilla.org/', target: '_blank', rel: 'noopener noreferrer' },
    { url: 'https://nuxt.com/', target: '_blank', rel: 'noopener noreferrer' },
  ]);
  await directory.locator('summary').press('Space');
  await expect(links.first()).not.toBeVisible();
  await expect(directory.locator('summary')).toBeFocused();
});

test('the JSON card downloads the same public identity as the visible plain text', async ({ page }) => {
  await open(page);
  const details = page.locator('.friends__card-details');
  await details.locator('summary').click();
  await expect(details.getByRole('group', { name: '本站完整友链资料', exact: true })).toBeVisible();
  const plain = await details.locator('pre').textContent();
  const [download] = await Promise.all([page.waitForEvent('download'), details.getByRole('link', { name: /下载 JSON 名片/ }).click()]);
  expect(download.suggestedFilename()).toBe('blackstar-friend.json');
  const stream = await download.createReadStream(); if (!stream) throw new Error('Missing card download');
  const chunks: Buffer[] = []; for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  expect(Object.keys(data).sort()).toEqual(['avatar', 'descr', 'link', 'name', 'rss']);
  expect(data.name).toBe('生活倒影');
  expect(plain).toContain('链接：' + data.link);
  expect(plain).toContain('订阅：' + data.rss);
  expect(data.avatar).toBe(new URL('/luffy.jpg', data.link).href);
});

for (const dark of [false, true]) {
  test('320px ' + (dark ? 'dark' : 'light') + ' street keeps four distinct touch targets and a readable door', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.addInitScript((dark) => { localStorage.setItem('blackstar-theme', dark ? 'dark' : 'light'); localStorage.setItem('blackstar-motion', 'reduced'); }, dark);
    await open(page);
    const radios = street(page).getByRole('radio');
    for (const radio of await radios.all()) {
      await radio.check();
      await expect(visibleDoor(page)).toBeVisible();
      // One layout snapshot avoids comparing viewport coordinates from different scroll positions.
      const boxes = await radios.evaluateAll((items) => items.map((item) => {
        const { x, y, width, height } = item.getBoundingClientRect(); return { x, y, width, height };
      }));
      expect(boxes).toHaveLength(4);
      for (const box of boxes) { expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44); }
      for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) {
        expect(boxes[a].x + boxes[a].width <= boxes[b].x || boxes[b].x + boxes[b].width <= boxes[a].x || boxes[a].y + boxes[a].height <= boxes[b].y || boxes[b].y + boxes[b].height <= boxes[a].y).toBe(true);
      }
    }
    expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) <= innerWidth)).toBe(true);
  });
}

test('a native choice made before scripts arrive survives hydration', async ({ page }) => {
  let released = false; const scripts: Route[] = [];
  await page.route('**/*', (route) => {
    if (!released && route.request().resourceType() === 'script') { scripts.push(route); return; }
    return route.fallback();
  });
  const navigation = page.goto('/friend', { waitUntil: 'domcontentloaded' });
  await windowChoice(page, 'Nuxt').check(); await expect(visibleDoor(page).getByRole('heading')).toHaveText('Nuxt');
  expect(scripts.length).toBeGreaterThan(0); released = true;
  await Promise.all(scripts.map((route) => route.continue())); await navigation;
  await street(page).locator('[data-neighborhood-ready="true"]').waitFor({ state: 'attached' });
  await expect(windowChoice(page, 'Nuxt')).toBeChecked();
  await expect(visibleDoor(page).getByRole('heading')).toHaveText('Nuxt');
});

test.describe('street without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('CSS windows, full address book and native card download remain usable', async ({ page }) => {
    await page.goto('/friend');
    await windowChoice(page, 'MDN Web Docs').check();
    await expect(visibleDoor(page).getByRole('heading')).toHaveText('MDN Web Docs');
    await street(page).locator('summary').click();
    await expect(street(page).locator('details a')).toHaveCount(4);
    await page.locator('.friends__card-details summary').click();
    await expect(page.locator('.friends__card-details pre')).toContainText('名称：生活倒影');
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /下载 JSON 名片/ }).click()]);
    expect(download.suggestedFilename()).toBe('blackstar-friend.json');
    const stream = await download.createReadStream(); if (!stream) throw new Error('Missing native card download');
    const chunks: Buffer[] = []; for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    const card = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    expect(Object.keys(card).sort()).toEqual(['avatar', 'descr', 'link', 'name', 'rss']);
    expect(card.name).toBe('生活倒影');
    await expect(page.locator('.friends__card-details pre')).toContainText('链接：' + card.link);
    await expect(page.getByRole('button', { name: '复制我的友链名片 ↗', exact: true })).toBeDisabled();
  });
});

test.describe('street motion', () => {
  test.use({ userAgent: devices['Desktop Chrome'].userAgent, isMobile: false, hasTouch: false, deviceScaleFactor: 1, viewport: { width: 1280, height: 900 } });
  test('only finite decorative ink moves and all three motion controls stop it live', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'full'));
    await open(page); await windowChoice(page, 'Nuxt').check();
    const leaf = street(page).locator('.neighborhood__ink');
    await expect(leaf).not.toHaveCSS('animation-name', 'none');
    await expect(leaf).toHaveCSS('animation-iteration-count', '1');
    expect(parseFloat(await leaf.evaluate((element) => getComputedStyle(element).animationDuration))).toBeLessThanOrEqual(.65);
    await page.emulateMedia({ reducedMotion: 'reduce' }); await expect(leaf).toHaveCSS('animation-name', 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.getByRole('button', { name: '主题与设置', exact: true }).first().click();
    const settings = page.getByRole('dialog', { name: '设置', exact: true });
    await settings.getByRole('radio', { name: '柔和', exact: true }).click(); await expect(leaf).toHaveCSS('animation-name', 'none');
    await settings.getByRole('radio', { name: '完整', exact: true }).click();
    await settings.getByRole('button', { name: '关闭设置', exact: true }).click();
    await page.getByRole('button', { name: /暂停环境动效/ }).click();
    await windowChoice(page, 'TypeScript').check(); await expect(leaf).toHaveCSS('animation-name', 'none');
    await expect(visibleDoor(page).getByRole('heading')).toHaveText('TypeScript');
  });
});
