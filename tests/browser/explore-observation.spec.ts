import { devices, expect, test, type APIRequestContext, type Page } from '@playwright/test';
import type { PublicExplorePage } from '../../src/types/explore';

test.use({ userAgent: devices['Desktop Chrome'].userAgent, isMobile: false, hasTouch: false, deviceScaleFactor: 1, viewport: { width: 1280, height: 1000 } });

const atlas = (page: Page) => page.locator('.explore__atlas');
const canvas = (page: Page) => atlas(page).getByRole('group', { name: '故事星图' });
const stars = (page: Page) => canvas(page).locator('.explore__star');
const steps = (page: Page) => page.getByRole('navigation', { name: '逐颗观测本页故事' });
const previous = (page: Page) => steps(page).getByRole('link', { name: '上一颗故事', exact: true });
const next = (page: Page) => steps(page).getByRole('link', { name: '下一颗故事', exact: true });
const postcard = (page: Page) => page.locator('.atlas__postcard h3');
const realSheet = async (request: APIRequestContext, path = '/explore') => {
  const response = await request.get(path.replace(/^\/explore/, '/api/explore'));
  expect(response.status()).toBe(200);
  const sheet = await response.json() as PublicExplorePage;
  expect(sheet.items.length).toBeGreaterThanOrEqual(3);
  return sheet;
};
const openAtlas = async (page: Page, path = '/explore') => {
  const response = await page.goto(path);
  expect(response?.status()).toBe(200);
  await expect(stars(page).first()).toBeEnabled();
  await canvas(page).scrollIntoViewIfNeeded();
  for (const target of [page.locator('.migration-page'), canvas(page)]) {
    await expect.poll(() => target.evaluate((node) => new DOMMatrixReadOnly(getComputedStyle(node).transform).isIdentity)).toBe(true);
  }
};
const focusByKeyboard = async (page: Page, index: number) => {
  // Establish keyboard modality before programmatic focus, matching a Tab user.
  await page.keyboard.press('Tab');
  await stars(page).nth(index).focus();
  await expect(stars(page).nth(index)).toBeFocused();
  expect(await stars(page).nth(index).evaluate((node) => node.matches(':focus-visible'))).toBe(true);
};
const expectScopeAt = async (page: Page, index: number) => {
  await expect.poll(async () => {
    return canvas(page).evaluate((node, targetIndex) => {
      const target = node.querySelectorAll('.explore__star')[targetIndex]!.getBoundingClientRect();
      const scope = node.querySelector('.explore__sight')!.getBoundingClientRect();
      return Math.max(Math.abs(scope.left - target.left - target.width / 2), Math.abs(scope.top - target.top - target.height / 2));
    }, index);
  }).toBeLessThanOrEqual(2);
};
const transitionsDisabled = (page: Page) => atlas(page).locator('.explore__sight,.explore__sight-brackets,.explore__lines line,.explore__star-core,.explore__star-label').evaluateAll((nodes) => nodes.every((node) => getComputedStyle(node).transitionDuration.split(',').every((duration) => parseFloat(duration) <= .00001)));
const expectStill = async (page: Page) => {
  await expect(atlas(page)).toHaveClass(/is-still/);
  await expect.poll(() => transitionsDisabled(page)).toBe(true);
};
const expectLive = async (page: Page) => {
  await expect(atlas(page)).not.toHaveClass(/is-still/);
  expect(await atlas(page).locator('.explore__sight').evaluate((node) => parseFloat(getComputedStyle(node).transitionDuration))).toBeGreaterThan(0);
};
const filteredSheet = async (request: APIRequestContext) => {
  const all = await realSheet(request);
  const year = all.facets.years.find((entry) => entry.count >= 3)?.year;
  expect(year).toBeTruthy();
  const path = '/explore?year=' + encodeURIComponent(year!);
  return { path, year: year!, sheet: await realSheet(request, path) };
};

test('keyboard focus, then pointer observation, then selection own the scope without opening a postcard', async ({ page, request }) => {
  const sheet = await realSheet(request);
  await openAtlas(page, '/explore?star=' + encodeURIComponent(sheet.items[0]!.slug));
  const originalUrl = page.url();
  await stars(page).nth(1).hover();
  await expect(atlas(page)).toHaveAttribute('data-observed', sheet.items[1]!.slug);
  await focusByKeyboard(page, 2);
  await stars(page).nth(1).hover();
  await expect(atlas(page)).toHaveAttribute('data-observed', sheet.items[2]!.slug);
  await expectScopeAt(page, 2);
  await next(page).focus();
  await expect(atlas(page)).toHaveAttribute('data-observed', sheet.items[1]!.slug);
  const bounds = (await canvas(page).boundingBox())!;
  await page.mouse.move(bounds.x + 8, bounds.y + 36);
  await expect(atlas(page)).toHaveAttribute('data-observed', sheet.items[1]!.slug);
  await page.mouse.move(0, 0);
  await expect(atlas(page)).toHaveAttribute('data-observed', sheet.items[0]!.slug);
  await expect(postcard(page)).toHaveText(sheet.items[0]!.articleTitle);
  await expect(stars(page).nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(stars(page).nth(1)).toHaveAttribute('aria-pressed', 'false');
  expect(page.url()).toBe(originalUrl);
});

test('the sight and connected ink follow real star coordinates while mouse focus never locks later hovering', async ({ page, request }) => {
  const sheet = await realSheet(request);
  await openAtlas(page);
  const before = await stars(page).evaluateAll((nodes) => nodes.map((node) => {
    const box = node.getBoundingClientRect();
    return { x: box.x, y: box.y, width: box.width, height: box.height };
  }));
  await stars(page).nth(2).hover();
  await expect(atlas(page)).toHaveAttribute('data-observed', sheet.items[2]!.slug);
  await expectScopeAt(page, 2);
  const ink = await canvas(page).evaluate((node) => {
    const target = node.querySelectorAll<HTMLElement>('.explore__star')[2]!;
    const wide = window.matchMedia('(min-width: 641px)').matches;
    const x = parseFloat(target.style.getPropertyValue(wide ? '--star-wide-x' : '--star-x'));
    const y = parseFloat(target.style.getPropertyValue(wide ? '--star-wide-y' : '--star-y'));
    const svg = node.querySelector(wide ? '.explore__lines.is-wide' : '.explore__lines.is-narrow')!;
    return [...svg.querySelectorAll('line')].map((line) => ({
      connected: (Number(line.getAttribute('x1')) === x && Number(line.getAttribute('y1')) === y) || (Number(line.getAttribute('x2')) === x && Number(line.getAttribute('y2')) === y),
      observed: line.classList.contains('is-observed'),
    }));
  });
  expect(ink.filter((line) => line.observed).length).toBeGreaterThanOrEqual(2);
  expect(ink.some((line) => !line.observed)).toBe(true);
  for (const line of ink) expect(line.observed).toBe(line.connected);
  const after = await stars(page).evaluateAll((nodes) => nodes.map((node) => {
    const box = node.getBoundingClientRect();
    return { x: box.x, y: box.y, width: box.width, height: box.height };
  }));
  expect(after).toEqual(before);
  await stars(page).first().click();
  await expect(postcard(page)).toHaveText(sheet.items[0]!.articleTitle);
  await stars(page).nth(1).hover();
  await expect(atlas(page)).toHaveAttribute('data-observed', sheet.items[1]!.slug);
  await expect(postcard(page)).toHaveText(sheet.items[0]!.articleTitle);
  await focusByKeyboard(page, 2);
  await expect(atlas(page)).toHaveAttribute('data-observed', sheet.items[2]!.slug);
  await stars(page).nth(2).click();
  await expect(stars(page).nth(2)).toBeFocused();
  await expect(postcard(page)).toHaveText(sheet.items[2]!.articleTitle);
  const mouseSelectionUrl = page.url();
  await stars(page).nth(1).hover();
  await expect(atlas(page)).toHaveAttribute('data-observed', sheet.items[1]!.slug);
  await expectScopeAt(page, 1);
  await expect(stars(page).nth(2)).toHaveAttribute('aria-pressed', 'true');
  await expect(postcard(page)).toHaveText(sheet.items[2]!.articleTitle);
  expect(page.url()).toBe(mouseSelectionUrl);
});

test('sequential observation keeps facets, current-page order, boundaries and browser history without fetching another sheet', async ({ page, request }) => {
  const { path, year, sheet } = await filteredSheet(request);
  let requests = 0;
  page.on('request', (request) => { if (new URL(request.url()).pathname === '/api/explore') requests += 1; });
  await openAtlas(page, path);
  const initialRequests = requests;
  await expect(previous(page)).toHaveCount(0);
  await expect(steps(page).locator('[aria-disabled="true"]')).toHaveCount(1);
  await expect(next(page)).toHaveAttribute('href', path + '&star=' + encodeURIComponent(sheet.items[0]!.slug));
  for (const [index, item] of sheet.items.entries()) {
    if (index === sheet.items.length - 1) {
      await next(page).focus();
      await page.keyboard.press('Enter');
    } else await next(page).click();
    await expect(page).toHaveURL((url) => url.searchParams.get('year') === year && url.searchParams.get('star') === item.slug);
    await expect(postcard(page)).toHaveText(item.articleTitle);
    await expect(stars(page).nth(index)).toHaveAttribute('aria-pressed', 'true');
    if (index === 0) await expect(previous(page)).toHaveCount(0);
    else await expect(previous(page)).toHaveAttribute('href', path + '&star=' + encodeURIComponent(sheet.items[index - 1]!.slug));
  }
  await expect(next(page)).toHaveCount(0);
  await expect(previous(page)).toBeFocused();
  await expect(steps(page).locator('[aria-disabled="true"]')).toHaveCount(1);
  await previous(page).click();
  await expect(postcard(page)).toHaveText(sheet.items.at(-2)!.articleTitle);
  await page.goBack();
  await expect(postcard(page)).toHaveText(sheet.items.at(-1)!.articleTitle);
  await expect(next(page)).toHaveCount(0);
  for (let index = sheet.items.length - 2; index >= 0; index -= 1) {
    await previous(page).focus();
    await page.keyboard.press('Enter');
    await expect(postcard(page)).toHaveText(sheet.items[index]!.articleTitle);
  }
  await expect(previous(page)).toHaveCount(0);
  await expect(next(page)).toBeFocused();
  expect(requests).toBe(initialRequests);
});

test('modified sequential links retain their native coordinate and leave the source selection unchanged', async ({ page, request }) => {
  const { path, sheet } = await filteredSheet(request);
  await openAtlas(page, path);
  const sourceUrl = page.url();
  const href = (await next(page).getAttribute('href'))!;
  await expect(canvas(page).locator('.explore__coordinate').first()).toHaveAttribute('href', href);
  const coordinate = await (await request.get(href.replace(/^\/explore/, '/api/explore'))).json() as PublicExplorePage;
  expect(coordinate.selectedStar).toBe(sheet.items[0]!.slug);
  expect(coordinate.items.some((item) => item.slug === coordinate.selectedStar)).toBe(true);
  const opened = page.context().waitForEvent('page');
  await next(page).click({ modifiers: ['Control'] });
  const popup = await opened;
  try {
    await popup.waitForURL((url) => url.searchParams.get('star') === sheet.items[0]!.slug);
    await expect(postcard(popup)).toHaveText(sheet.items[0]!.articleTitle);
    expect(page.url()).toBe(sourceUrl);
    await expect(page.locator('.atlas__postcard')).not.toHaveClass(/has-story/);
  } finally { await popup.close(); }
});

test('a single-story category hands keyboard focus to its star when both sequence links reach their edge', async ({ page, request }) => {
  const all = await realSheet(request);
  const category = all.facets.categories.find((entry) => entry.count === 1)?.name;
  expect(category).toBeTruthy();
  const path = '/explore?category=' + encodeURIComponent(category!);
  const response = await request.get(path.replace(/^\/explore/, '/api/explore'));
  expect(response.status()).toBe(200);
  const sheet = await response.json() as PublicExplorePage;
  expect(sheet.items).toHaveLength(1);
  const item = sheet.items[0]!;
  await openAtlas(page, path);
  await expect(stars(page)).toHaveCount(1);
  await expect(previous(page)).toHaveCount(0);
  await next(page).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL((url) => url.searchParams.get('category') === category && url.searchParams.get('star') === item.slug);
  await expect(postcard(page)).toHaveText(item.articleTitle);
  await expect(stars(page).first()).toHaveAttribute('aria-pressed', 'true');
  await expect(stars(page).first()).toBeFocused();
  await expect(previous(page)).toHaveCount(0);
  await expect(next(page)).toHaveCount(0);
  await expect(steps(page).locator('[aria-disabled="true"]')).toHaveCount(2);
});

test('both themes keep independent 44px star and sequence targets at 320, 390 and 1280px', async ({ page, request }) => {
  const sheet = await realSheet(request);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openAtlas(page, '/explore?star=' + encodeURIComponent(sheet.items[0]!.slug));
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/bs-dark/);
    else await expect(page.locator('html')).not.toHaveClass(/bs-dark/);
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await canvas(page).scrollIntoViewIfNeeded();
      await expectScopeAt(page, 0);
      expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth), theme + ' ' + width).toBeLessThanOrEqual(0);
      const geometry = await stars(page).evaluateAll((nodes) => nodes.map((node) => {
        const box = node.getBoundingClientRect();
        const map = node.closest('.explore__canvas-wrap')!.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height, inside: box.left >= map.left && box.top >= map.top && box.right <= map.right && box.bottom <= map.bottom, reachable: hit?.closest('.explore__star') === node };
      }));
      for (const [index, box] of geometry.entries()) {
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.inside).toBe(true);
        expect(box.reachable).toBe(true);
        for (const other of geometry.slice(index + 1)) expect(box.right <= other.left || other.right <= box.left || box.bottom <= other.top || other.bottom <= box.top).toBe(true);
      }
      for (const target of await steps(page).locator('a,.atlas__step-edge').all()) expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await stars(page).first().click();
      await expect(postcard(page)).toHaveText(sheet.items[0]!.articleTitle);
    }
  }
});

test('live system and site reduced motion move the scope immediately and preserve real selection', async ({ page, request }) => {
  const sheet = await realSheet(request);
  await openAtlas(page);
  await expectLive(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expectStill(page);
  await focusByKeyboard(page, 2);
  await expect(atlas(page)).toHaveAttribute('data-observed', sheet.items[2]!.slug);
  await expectScopeAt(page, 2);
  await page.keyboard.press('Enter');
  await expect(postcard(page)).toHaveText(sheet.items[2]!.articleTitle);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expectLive(page);
  await page.evaluate(() => document.documentElement.classList.add('bs-reduced-motion'));
  await expectStill(page);
  await stars(page).last().press('Home');
  await expect(atlas(page)).toHaveAttribute('data-observed', sheet.items[0]!.slug);
  await expectScopeAt(page, 0);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL((url) => url.searchParams.get('star') === sheet.items[0]!.slug);
  await expect(postcard(page)).toHaveText(sheet.items[0]!.articleTitle);
  await page.evaluate(() => document.documentElement.classList.remove('bs-reduced-motion'));
  await expectLive(page);
});

test('ambient pause, a background document and leaving the viewport disable scope transitions until resumed', async ({ page, request }) => {
  const sheet = await realSheet(request);
  await openAtlas(page);
  await expectLive(page);
  const toggle = page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('button', { name: '暂停环境动效', exact: true });
  await page.mouse.wheel(0, -60);
  await expect(page.locator('.site-shell__header')).not.toHaveClass(/is-tucked/);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await canvas(page).scrollIntoViewIfNeeded();
  await expectStill(page);
  await stars(page).nth(1).click();
  await expect(postcard(page)).toHaveText(sheet.items[1]!.articleTitle);
  await expectScopeAt(page, 1);
  await page.mouse.wheel(0, -60);
  await expect(page.locator('.site-shell__header')).not.toHaveClass(/is-tucked/);
  await toggle.click();
  await canvas(page).scrollIntoViewIfNeeded();
  await expectLive(page);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await expectStill(page);
  await focusByKeyboard(page, 0);
  await expect(atlas(page)).toHaveAttribute('data-observed', sheet.items[0]!.slug);
  await expectScopeAt(page, 0);
  await page.evaluate(() => { delete (document as unknown as { hidden?: boolean }).hidden; document.dispatchEvent(new Event('visibilitychange')); });
  await expectLive(page);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expectStill(page);
  await canvas(page).scrollIntoViewIfNeeded();
  await expectLive(page);
});

test.describe('native sequential observation', () => {
  test.use({ javaScriptEnabled: false });

  test('GET links traverse only this sheet and preserve the selected postcard and facets without JavaScript', async ({ page, request }) => {
    const { path, year, sheet } = await filteredSheet(request);
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(stars(page).first()).toBeDisabled();
    await expect(previous(page)).toHaveCount(0);
    for (const [index, item] of sheet.items.entries()) {
      const href = (await next(page).getAttribute('href'))!;
      await expect(canvas(page).locator('.explore__coordinate').nth(index)).toHaveAttribute('href', href);
      await next(page).click();
      await expect(page).toHaveURL((url) => url.searchParams.get('year') === year && url.searchParams.get('star') === item.slug);
      await expect(postcard(page)).toHaveText(item.articleTitle);
      if (index === 0) await expect(previous(page)).toHaveCount(0);
    }
    await expect(next(page)).toHaveCount(0);
    await previous(page).click();
    await expect(postcard(page)).toHaveText(sheet.items.at(-2)!.articleTitle);
    await expect(page.getByRole('navigation', { name: '按年份筛选' }).locator('[aria-current="page"]')).toContainText(year);
  });
});
