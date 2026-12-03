import { expect, test, type Page, type Route } from '@playwright/test';
import type { PublicArticleListItem } from '../../src/types/article';
import type { ExploreMood, ExploreOptions, PublicExplorePage } from '../../src/types/explore';

interface ExploreCollection {
  '@type': 'CollectionPage';
  url: string;
  mainEntity: {
    numberOfItems: number;
    itemListElement: Array<{ position: number; name: string; url: string }>;
  };
}

const records: PublicArticleListItem[] = Array.from({ length: 47 }, (_, index) => ({
  id: index + 301,
  slug: 'atlas-story-' + String(index + 1).padStart(2, '0'),
  articleTitle: index === 0 ? '把很长很长的一页星光，折成可以带走的故事；窗边的小猫说，每一个普通的日子都值得认真收藏' : '星图故事 ' + (index + 1),
  articleCover: '',
  createTime: index < 30 ? '2026-11-20' : '2025-10-15',
  updateTime: index < 30 ? '2026-11-20' : '2025-10-15',
  category: index < 36 ? '前端手记' : '生活手记',
  tags: index < 36 ? ['Nuxt', '创意'] : ['日常'],
  summary: '这一页有星光，也有回家的路。翻到后面，故事还在。',
  excerpt: '只在浏览器内出现的公开线索，不是服务器文章。',
  wordCount: 200,
  readingMinutes: 1,
}));
const moods: ExploreMood[] = ['all', 'quiet', 'curious', 'brave'];
const moodLabels = { all: '随缘看看', quiet: '想安静一点', curious: '想学点东西', brave: '想被点亮' };
const matchesMood = (item: PublicArticleListItem, mood: ExploreMood) => mood === 'all' || mood === 'brave'
  || (mood === 'quiet' ? item.category === '生活手记' : item.category === '前端手记');
const parseOptions = (url: string): ExploreOptions => {
  const params = new URL(url).searchParams;
  return {
    mood: moods.includes(params.get('mood') as ExploreMood) ? params.get('mood') as ExploreMood : 'all',
    category: params.get('category') || '', year: params.get('year') || '', page: Number(params.get('page')) || 1,
  };
};
const matching = (options: ExploreOptions) => records.filter((item) => matchesMood(item, options.mood)
  && (!options.category || item.category === options.category) && (!options.year || item.createTime.startsWith(options.year)));
/** Independent browser fixtures start after real SSR and never replace server content. */
const fixture = (url: string): PublicExplorePage => {
  const options = parseOptions(url);
  const filtered = matching(options);
  const requestedStar = new URL(url).searchParams.get('star') || '';
  const starIndex = filtered.findIndex((item) => item.slug === requestedStar);
  const totalPages = Math.ceil(filtered.length / 12);
  const page = starIndex >= 0 ? Math.floor(starIndex / 12) + 1 : Math.max(1, Math.min(options.page, totalPages || 1));
  return {
    items: filtered.slice((page - 1) * 12, page * 12), total: filtered.length, totalAll: records.length,
    page, pageSize: 12, totalPages, options: { ...options, page }, selectedStar: starIndex >= 0 ? requestedStar : '',
    facets: {
      moods: moods.map((mood) => ({ mood, count: matching({ ...options, mood }).length })),
      categories: ['前端手记', '生活手记'].map((name) => ({ name, count: matching({ ...options, category: name }).length })),
      years: ['2026', '2025'].map((year) => ({ year, count: matching({ ...options, year }).length })),
    },
  };
};
const apiPattern = /\/api\/explore(?:\?|$)/;
const drawPattern = /\/api\/explore\/draw(?:\?|$)/;
const resultItems = (page: Page) => page.locator('.explore__result');
const starButtons = (page: Page) => page.locator('.explore__star');
const moodLink = (page: Page, mood: ExploreMood) => page.locator('.atlas__moods a').filter({ hasText: moodLabels[mood] });
const yearLink = (page: Page, year: string) => page.getByRole('navigation', { name: '按年份筛选', exact: true }).getByRole('link').filter({ hasText: year || '所有年份' }).first();
const categoryLink = (page: Page, name: string) => page.getByRole('navigation', { name: '按分类筛选', exact: true }).getByRole('link').filter({ hasText: name || '全部分类' }).first();
const next = (page: Page) => page.locator('.explore-pager a[rel="next"]');
const status = (page: Page) => page.locator('#explore-status');
const draw = (page: Page) => page.locator('.atlas__draw');
const retry = (page: Page) => page.locator('.atlas__error button[type="submit"]');
const errors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const messages: string[] = [];
  errors.set(page, messages);
  page.on('pageerror', (error) => messages.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) messages.push(message.text()); });
});
test.afterEach(async ({ page }) => { expect(errors.get(page) || []).toEqual([]); });

const collection = async (page: Page): Promise<ExploreCollection | undefined> => {
  const nodes = (await page.locator('script[type="application/ld+json"]').allTextContents()).flatMap((text) => {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : parsed['@graph'] || [parsed];
  });
  return nodes.find((node) => node['@type'] === 'CollectionPage');
};
const hydrated = (page: Page) => page.waitForFunction(() => {
  const root = document.getElementById('__nuxt') as HTMLElement & { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating: boolean } } } } };
  return root?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false;
});
const setup = async (page: Page, options: { path?: string; dark?: boolean; fullMotion?: boolean } = {}) => {
  await page.emulateMedia({ colorScheme: options.dark ? 'dark' : 'light', reducedMotion: options.fullMotion ? 'no-preference' : 'reduce' });
  await page.addInitScript(({ dark, fullMotion }) => {
    localStorage.setItem('blackstar-theme', dark ? 'dark' : 'light');
    localStorage.setItem('blackstar-motion', fullMotion ? 'full' : 'reduced');
    sessionStorage.setItem('mochi-companion-hidden', '1');
  }, options);
  const response = await page.goto(options.path || '/explore');
  expect(response?.status()).toBe(200);
  await hydrated(page);
  await expect(status(page)).toHaveAttribute('role', 'status');
  await expect(status(page)).toHaveAttribute('tabindex', '-1');
  return response!;
};
const installDrawBeat = async (page: Page) => page.addInitScript(() => {
  const schedule = window.setTimeout.bind(window);
  const cancel = window.clearTimeout.bind(window);
  const held = new Map<number, () => void>();
  window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) => {
    if (typeof handler !== 'function' || delay !== 260) return schedule(handler, delay, ...args);
    let id = 0;
    const run = () => { held.delete(id); handler(...args); };
    id = schedule(run, 60_000);
    held.set(id, run);
    return id;
  }) as typeof window.setTimeout;
  window.clearTimeout = (id) => { if (id) held.delete(id); cancel(id); };
  (window as unknown as Window & { __atlasBeat: { count: () => number; release: () => void } }).__atlasBeat = {
    count: () => held.size,
    release: () => { for (const [id, run] of [...held]) { cancel(id); run(); } },
  };
});
const heldBeats = (page: Page) => page.evaluate(() => (window as unknown as Window & { __atlasBeat: { count: () => number } }).__atlasBeat.count());
const releaseBeats = (page: Page) => page.evaluate(() => (window as unknown as Window & { __atlasBeat: { release: () => void } }).__atlasBeat.release());
const openFixture = async (page: Page, options: { dark?: boolean; fullMotion?: boolean } = {}) => {
  await setup(page, options);
  await page.route(apiPattern, (route) => route.fulfill({ json: fixture(route.request().url()) }));
  await page.route(drawPattern, (route) => {
    const options = { ...parseOptions(route.request().url()), page: 1 };
    const pool = matching(options);
    return route.fulfill({ json: { item: pool.at(-1) || null, total: pool.length, options } });
  });
  await moodLink(page, 'curious').click();
  await expect(resultItems(page)).toHaveCount(12);
  await moodLink(page, 'all').click();
  await expect(resultItems(page)).toHaveCount(12);
  await expect(status(page)).toContainText('47');
};
const expectPage = async (page: Page, pageNumber: number) => {
  await expect(page).toHaveURL((url) => (Number(url.searchParams.get('page')) || 1) === pageNumber);
  const expected = fixture(page.url());
  expect(expected.page).toBe(pageNumber);
  await expect(resultItems(page)).toHaveCount(expected.items.length);
  await expect(resultItems(page).locator('strong')).toHaveText(expected.items.map((item) => item.articleTitle));
  await expect(starButtons(page)).toHaveCount(expected.items.length);
  await expect.poll(async () => (await collection(page))?.mainEntity.itemListElement.map((item) => ({ position: item.position, name: item.name, path: new URL(item.url).pathname }))).toEqual(expected.items.map((item, index) => ({ position: (expected.page - 1) * 12 + index + 1, name: item.articleTitle, path: '/article/' + item.slug })));
};

test('real SSR filters, bounded stars and current-page schema survive hydration and reload', async ({ page, request }) => {
  const api = await request.get('/api/explore?mood=curious');
  expect(api.status()).toBe(200);
  expect(api.headers()['cache-control']).toContain('no-store');
  const expected = await api.json() as PublicExplorePage;
  const response = await setup(page, { path: '/explore?mood=curious' });
  const initial = await page.evaluate((html) => {
    const document = new DOMParser().parseFromString(html, 'text/html');
    return { links: [...document.querySelectorAll('.explore__result')].map((node) => node.getAttribute('href')), stars: document.querySelectorAll('.explore__star').length };
  }, await response.text());
  expect(initial.links).toEqual(expected.items.map((item) => '/article/' + encodeURIComponent(item.slug)));
  expect(initial.stars).toBe(expected.items.length);
  expect(initial.stars).toBeLessThanOrEqual(12);
  await expect(resultItems(page)).toHaveCount(expected.items.length);
  await expect(moodLink(page, 'curious')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /^https?:\/\/[^/]+\/explore\?mood=curious$/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex.*follow/);
  expect((await collection(page))?.mainEntity.itemListElement.map((item) => new URL(item.url).pathname)).toEqual(initial.links);
  await page.reload();
  await hydrated(page);
  await expect(resultItems(page).locator('strong')).toHaveText(expected.items.map((item) => item.articleTitle));
});

test('atlas turns use global positions, shareable facets and browser history', async ({ page }) => {
  await openFixture(page);
  await expect(next(page)).toHaveAttribute('href', '/explore?page=2');
  await next(page).focus();
  await page.keyboard.press('Enter');
  await expectPage(page, 2);
  await expect(status(page)).toBeFocused();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /^https?:\/\/[^/]+\/explore\?page=2$/);
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  await yearLink(page, '2025').click();
  await expect(page).toHaveURL((url) => url.searchParams.get('year') === '2025' && !url.searchParams.has('page'));
  await categoryLink(page, '前端手记').click();
  await moodLink(page, 'curious').click();
  await expect(page).toHaveURL((url) => url.searchParams.get('mood') === 'curious' && url.searchParams.get('category') === '前端手记' && url.searchParams.get('year') === '2025' && !url.searchParams.has('page'));
  await expect(resultItems(page)).toHaveCount(6);
  await expect(starButtons(page)).toHaveCount(6);
  await expect(starButtons(page)).toHaveCount(6);
  await page.goBack();
  await expect(moodLink(page, 'all')).toHaveAttribute('aria-current', 'page');
  await expect(categoryLink(page, '前端手记')).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expectPage(page, 1);
  await page.goBack();
  await expectPage(page, 2);
});

test('an unavailable turn removes stale stars and schema and a native retry restores owned focus', async ({ page }) => {
  await openFixture(page);
  let failed = false;
  await page.route(apiPattern, (route) => {
    if (new URL(route.request().url()).searchParams.get('page') === '2' && !failed) {
      failed = true;
      return route.fulfill({ status: 503, json: { statusCode: 503, message: '__private_atlas_reason__' } });
    }
    return route.fulfill({ json: fixture(route.request().url()) });
  });
  await next(page).focus();
  await page.keyboard.press('Enter');
  await expect(retry(page)).toBeVisible();
  await expect(retry(page)).toBeFocused();
  await expect(resultItems(page)).toHaveCount(0);
  await expect(starButtons(page)).toHaveCount(0);
  await expect.poll(() => collection(page)).toBe(undefined);
  await expect(page.locator('body')).not.toContainText('__private_atlas_reason__');
  await expect(page.locator('.atlas__error form')).toHaveAttribute('method', 'get');
  await expect(page.locator('.atlas__error input[name="page"]')).toHaveValue('2');
  await retry(page).click();
  await expectPage(page, 2);
  await expect(status(page)).toBeFocused();
});

test('superseded requests cannot paint old stars or steal a readers later focus', async ({ page }) => {
  await openFixture(page);
  let held: Route | undefined;
  await page.route(apiPattern, (route) => {
    if (new URL(route.request().url()).searchParams.get('page') === '2') { held = route; return; }
    return route.fulfill({ json: fixture(route.request().url()) });
  });
  await next(page).click();
  await expect.poll(() => Boolean(held)).toBe(true);
  await moodLink(page, 'quiet').click();
  await expect(resultItems(page)).toHaveCount(11);
  await expect(moodLink(page, 'quiet')).toBeFocused();
  await held!.fulfill({ json: fixture(held!.request().url()) }).catch(() => {});
  await expect(resultItems(page).locator('strong')).toHaveText(records.slice(36).map((item) => item.articleTitle));
  await expect(moodLink(page, 'quiet')).toBeFocused();
  expect((await collection(page))?.mainEntity.numberOfItems).toBe(11);
});

test('a completed turn respects focus the reader moved elsewhere while waiting', async ({ page }) => {
  await openFixture(page);
  let held: Route | undefined;
  await page.route(apiPattern, (route) => {
    if (new URL(route.request().url()).searchParams.get('page') === '2') { held = route; return; }
    return route.fulfill({ json: fixture(route.request().url()) });
  });
  await next(page).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => Boolean(held)).toBe(true);
  await moodLink(page, 'quiet').focus();
  await held!.fulfill({ json: fixture(held!.request().url()) });
  await expectPage(page, 2);
  await expect(moodLink(page, 'quiet')).toBeFocused();
});

test('a surprise reads the complete matching publication and starts its request before the reveal beat', async ({ page }) => {
  await installDrawBeat(page);
  await openFixture(page, { fullMotion: true });
  let requestUrl = '';
  await page.route(drawPattern, (route) => {
    requestUrl = route.request().url();
    const options = { ...parseOptions(requestUrl), page: 1 };
    return route.fulfill({ json: { item: records.at(-1), total: records.length, options } });
  });
  await draw(page).click();
  await expect.poll(() => Boolean(requestUrl)).toBe(true);
  await expect.poll(() => heldBeats(page)).toBe(1);
  await expect(page.locator('.atlas__letter')).toHaveCount(0);
  await releaseBeats(page);
  await expect(page.locator('.atlas__letter h2')).toHaveText(records.at(-1)!.articleTitle);
  await expect(page.locator('.atlas__letter a').first()).toHaveAttribute('href', '/article/' + records.at(-1)!.slug);
  expect(await resultItems(page).locator('strong').allTextContents()).not.toContain(records.at(-1)!.articleTitle);
  await expect(draw(page)).toHaveAttribute('aria-busy', 'false');
});

test('changing filters cancels both pending draw responses and the old reveal beat', async ({ page }) => {
  await installDrawBeat(page);
  await openFixture(page, { fullMotion: true });
  let held: Route | undefined;
  await page.route(drawPattern, (route) => { held = route; });
  await draw(page).click();
  await expect.poll(() => Boolean(held)).toBe(true);
  await expect.poll(() => heldBeats(page)).toBe(1);
  await moodLink(page, 'quiet').click();
  await expect(resultItems(page)).toHaveCount(11);
  await expect.poll(() => heldBeats(page)).toBe(0);
  await held!.fulfill({ json: { item: records[0], total: 47, options: { mood: 'all', category: '', year: '', page: 1 } } }).catch(() => {});
  await releaseBeats(page);
  await expect(page.locator('.atlas__letter')).toHaveCount(0);
  await expect(draw(page)).toBeEnabled();
});

test('turning the atlas or leaving the route cancels an unfinished draw', async ({ page }) => {
  await installDrawBeat(page);
  await openFixture(page, { fullMotion: true });
  const pending: Route[] = [];
  await page.route(drawPattern, (route) => { pending.push(route); });
  const oldReply = { item: records[0], total: 47, options: { mood: 'all', category: '', year: '', page: 1 } };
  await draw(page).click();
  await expect.poll(() => pending.length).toBe(1);
  await expect.poll(() => heldBeats(page)).toBe(1);
  await next(page).click();
  await expectPage(page, 2);
  await expect.poll(() => heldBeats(page)).toBe(0);
  await pending[0].fulfill({ json: oldReply }).catch(() => {});
  await releaseBeats(page);
  await expect(page.locator('.atlas__letter')).toHaveCount(0);
  await draw(page).click();
  await expect.poll(() => pending.length).toBe(2);
  await expect.poll(() => heldBeats(page)).toBe(1);
  await page.getByRole('button', { name: '打开菜单' }).click();
  await page.getByRole('navigation', { name: '移动端导航' }).getByRole('link', { name: /归档/ }).click();
  await expect(page).toHaveURL((url) => url.pathname === '/archive');
  await expect(status(page)).toHaveCount(0);
  await expect.poll(() => heldBeats(page)).toBe(0);
  await pending[1].fulfill({ json: oldReply }).catch(() => {});
  await releaseBeats(page);
  await expect(page.locator('.atlas__letter')).toHaveCount(0);
});

test('a failed draw keeps the atlas and allows a truthful retry', async ({ page }) => {
  await openFixture(page);
  let fail = true;
  await page.route(drawPattern, (route) => {
    if (fail) { fail = false; return route.fulfill({ status: 503, json: { message: '__private_draw_reason__' } }); }
    return route.fulfill({ json: { item: records.at(-1), total: 47, options: { mood: 'all', category: '', year: '', page: 1 } } });
  });
  await draw(page).click();
  await expect(page.locator('.atlas__draw-error')).toBeVisible();
  await expect(page.locator('.atlas__draw-error')).not.toContainText('__private_draw_reason__');
  await expect(page.locator('.atlas__letter')).toHaveCount(0);
  await expect(resultItems(page)).toHaveCount(12);
  await expect(draw(page)).toBeEnabled();
  await draw(page).click();
  await expect(page.locator('.atlas__letter h2')).toHaveText(records.at(-1)!.articleTitle);
});

test('keyboard observation moves to real stars and selection has a shareable coordinate', async ({ page }) => {
  await openFixture(page);
  await starButtons(page).first().focus();
  await page.keyboard.press('End');
  await expect(starButtons(page).last()).toBeFocused();
  await page.keyboard.press('Home');
  await expect(starButtons(page).first()).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(starButtons(page).first()).not.toBeFocused();
  const selectedLabel = (await page.locator('.explore__star:focus').getAttribute('aria-label')) || '';
  await page.keyboard.press('Enter');
  await expect(page.locator('.explore__star[aria-pressed="true"]')).toBeFocused();
  const selectedTitle = await page.locator('.explore__star[aria-pressed="true"]').getAttribute('aria-label');
  const title = (selectedTitle || '').replace(/^查看《|》$/g, '');
  await expect(page.locator('.atlas__postcard h3')).toHaveText(title);
  expect(selectedLabel).toContain(title);
  const coordinate = page.locator('.atlas__postcard a[href*="star="]');
  await expect(coordinate).toBeVisible();
  await coordinate.click();
  await expect(page).toHaveURL((url) => Boolean(url.searchParams.get('star')));
  await expect(page.locator('.atlas__postcard h3')).toHaveText(title);
});

for (const [width, dark] of [[320, true], [390, false], [1280, false]] as const) {
  test(width + 'px ' + (dark ? 'dark' : 'light') + ' atlas keeps 12 independent 44px targets and long labels inside its paper', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openFixture(page, { dark });
    await starButtons(page).first().click();
    await expect(page.locator('.atlas__postcard h3')).toHaveText(records[0].articleTitle);
    const geometry = await starButtons(page).evaluateAll((nodes) => nodes.map((node) => {
      const box = node.getBoundingClientRect();
      const canvas = node.closest('.explore__canvas-wrap')!.getBoundingClientRect();
      return { x: box.left, y: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height, inCanvas: box.left >= canvas.left - 1 && box.top >= canvas.top - 1 && box.right <= canvas.right + 1 && box.bottom <= canvas.bottom + 1 };
    }));
    for (const [index, box] of geometry.entries()) {
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.inCanvas).toBe(true);
      for (const other of geometry.slice(index + 1)) expect(box.right <= other.x + 1 || other.right <= box.x + 1 || box.bottom <= other.y + 1 || other.bottom <= box.y + 1).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    for (const control of await page.locator('.atlas__moods a,.atlas__chips a,.atlas__draw,.explore-pager a').all()) {
      const box = await control.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
  });
}

test('atlas ink and stars animate finitely and obey both live motion preferences', async ({ page }) => {
  await openFixture(page, { fullMotion: true });
  const animationState = () => page.locator('.explore__canvas-wrap,.explore__canvas-wrap *').evaluateAll((nodes) => nodes.map((node) => {
    const style = getComputedStyle(node);
    return { name: style.animationName, iterations: style.animationIterationCount };
  }));
  const animated = (await animationState()).filter((entry) => entry.name !== 'none');
  expect(animated.length).toBeGreaterThan(0);
  for (const entry of animated) for (const iteration of entry.iterations.split(',')) expect(Number(iteration)).toBeLessThanOrEqual(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect((await animationState()).every((entry) => entry.name === 'none')).toBe(true);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => document.documentElement.classList.add('bs-reduced-motion'));
  expect((await animationState()).every((entry) => entry.name === 'none')).toBe(true);
});

test('a real star coordinate selects the same postcard in server HTML and after reload', async ({ page, request }) => {
  const api = await request.get('/api/explore');
  const expected = await api.json() as PublicExplorePage;
  expect(expected.items.length).toBeGreaterThan(0);
  const item = expected.items[0];
  const response = await setup(page, { path: '/explore?star=' + encodeURIComponent(item.slug) });
  const initialTitle = await page.evaluate((html) => new DOMParser().parseFromString(html, 'text/html').querySelector('.atlas__postcard h3')?.textContent, await response.text());
  expect(initialTitle).toBe(item.articleTitle);
  await expect(page.locator('.atlas__postcard h3')).toHaveText(item.articleTitle);
  await page.reload();
  await hydrated(page);
  await expect(page.locator('.atlas__postcard h3')).toHaveText(item.articleTitle);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /^https?:\/\/[^/]+\/explore$/);
});

test.describe('atlas without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('native independent facets and article destinations remain usable', async ({ page, request }) => {
    const response = await page.goto('/explore?mood=curious');
    expect(response?.status()).toBe(200);
    const expected = await (await request.get('/api/explore?mood=curious')).json() as PublicExplorePage;
    await expect(resultItems(page)).toHaveCount(expected.items.length);
    const year = expected.facets.years.find((entry) => entry.count > 0)!.year;
    await yearLink(page, year).click();
    await expect(page).toHaveURL((url) => url.searchParams.get('mood') === 'curious' && url.searchParams.get('year') === year);
    await expect(moodLink(page, 'curious')).toHaveAttribute('aria-current', 'page');
    const category = expected.items[0].category || '随笔';
    await categoryLink(page, category).click();
    await expect(page).toHaveURL((url) => url.searchParams.get('mood') === 'curious' && url.searchParams.get('category') === category && url.searchParams.get('year') === year);
    await expect(starButtons(page).first()).toBeDisabled();
    await expect(draw(page)).toBeDisabled();
    const href = await resultItems(page).first().getAttribute('href');
    expect(href).toMatch(/^\/article\//);
    await resultItems(page).first().click();
    await expect(page).toHaveURL((url) => url.pathname === href);
    await expect(page.locator('.reading h1')).toBeVisible();
  });

  test('unknown years stay truly empty and oversized pages canonicalize to the effective page', async ({ page }) => {
    const empty = await page.goto('/explore?year=2099');
    expect(empty?.status()).toBe(200);
    await expect(resultItems(page)).toHaveCount(0);
    await expect(starButtons(page)).toHaveCount(0);
    await expect(page.locator('.atlas__error')).toHaveCount(0);
    expect((await collection(page))?.mainEntity.itemListElement).toEqual([]);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex.*follow/);
    const oversized = await page.goto('/explore?page=999');
    expect(oversized?.status()).toBe(200);
    await expect(resultItems(page).first()).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).not.toHaveAttribute('href', /page=999/);
  });
});
