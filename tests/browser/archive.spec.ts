import { expect, test, type Page, type Route } from '@playwright/test';
import type { ArchiveEntry, ArchiveKind, PublicArchivePage } from '../../src/types/archive';

interface ArchiveCollection {
  '@type': 'CollectionPage';
  url: string;
  mainEntity: {
    '@type': 'ItemList';
    numberOfItems: number;
    itemListElement: Array<{ position: number; name: string; url: string }>;
  };
}

const records: ArchiveEntry[] = Array.from({ length: 47 }, (_, index) => {
  const kind = index < 45 ? 'article' : 'glint';
  const slug = 'archive-paper-' + String(index + 1).padStart(2, '0');
  return {
    key: kind + ':' + slug, kind, id: index + 1, slug,
    title: index === 0 ? '把很长很长的一页星光，折成可以带走的时间胶囊；窗边的小猫说，每一个普通的日子都值得被认真收藏' : '时间纸页 ' + (index + 1),
    date: index < 30 ? '2026-11-20' : '2025-12-21',
    summary: '这一页有星光，也有回家的路。翻到后面，故事还在。',
    path: (kind === 'article' ? '/article/' : '/glints/') + slug,
    category: kind === 'article' ? '日常与创意实验' : '', minutes: kind === 'article' ? 3 : 0, emoji: kind === 'article' ? '📖' : '✨',
  };
});

/** Synthetic browser responses start only after the real SSR page hydrates. */
const fixture = (url: string): PublicArchivePage => {
  const params = new URL(url).searchParams;
  const rawKind = params.get('kind');
  const kind: ArchiveKind = rawKind === 'article' || rawKind === 'glint' ? rawKind : 'all';
  const year = params.get('year') || '';
  const inYear = records.filter((item) => !year || item.date.startsWith(year));
  const inKind = records.filter((item) => kind === 'all' || item.kind === kind);
  const filtered = inYear.filter((item) => kind === 'all' || item.kind === kind);
  const totalPages = Math.ceil(filtered.length / 18);
  const current = Math.min(Number(params.get('page')) || 1, totalPages || 1);
  return {
    items: filtered.slice((current - 1) * 18, current * 18),
    counts: { all: inYear.length, article: inYear.filter((item) => item.kind === 'article').length, glint: inYear.filter((item) => item.kind === 'glint').length },
    years: ['2026', '2025'].map((year) => ({ year, count: inKind.filter((item) => item.date.startsWith(year)).length })).filter((item) => item.count),
    total: filtered.length, page: current, pageSize: 18, totalPages, options: { kind, year, page: current },
  };
};
const respond = (route: Route) => route.fulfill({ json: fixture(route.request().url()) });
const typeLink = (page: Page, kind: ArchiveKind) => page.locator('.timeline__filters a' + (kind === 'all' ? ':not([href*="kind="])' : '[href*="kind=' + kind + '"]'));
const yearLink = (page: Page, year: string) => page.locator('.timeline__years a' + (year ? '[href*="year=' + year + '"]' : ':not([href*="year="])'));
const next = (page: Page) => page.locator('.archive-pager a[rel="next"]');
const receipt = (page: Page) => page.locator('#archive-status');
const items = (page: Page) => page.locator('.timeline__item');
const viewRadio = (page: Page, view: 'timeline' | 'index') => page.getByRole('radio', { name: view === 'index' ? '纸页索引' : '时间线', exact: true });
const viewLabel = (page: Page, view: 'timeline' | 'index') => page.locator(`label[for="archive-view-${view}"]`);
const sheetHeading = (page: Page) => page.locator('.archive-sheet__header');
const retry = (page: Page) => page.locator('.archive-error button[type="submit"]');
const hydrationErrors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  hydrationErrors.set(page, errors);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) errors.push(message.text()); });
});
test.afterEach(async ({ page }) => { expect(hydrationErrors.get(page) || []).toEqual([]); });

const collection = async (page: Page): Promise<ArchiveCollection | undefined> => {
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
  const response = await page.goto(options.path || '/archive');
  expect(response?.status()).toBe(200);
  await hydrated(page);
  await expect(receipt(page)).toHaveAttribute('role', 'status');
  await expect(receipt(page)).toHaveAttribute('tabindex', '-1');
  return response!;
};
const openFixture = async (page: Page, options: { dark?: boolean; fullMotion?: boolean } = {}) => {
  await setup(page, options);
  await page.route('**/api/archive?**', respond);
  await typeLink(page, 'article').click();
  await expect(items(page)).toHaveCount(18);
  await expect(items(page).first()).toContainText(records[0].title);
};
const expectPage = async (page: Page, current: number, kind: ArchiveKind = 'article', year = '') => {
  const expected = fixture('https://example.test/api/archive?kind=' + kind + '&year=' + year + '&page=' + current);
  await expect(items(page)).toHaveCount(expected.items.length);
  await expect(items(page).locator('strong')).toHaveText(expected.items.map((item) => item.title));
  await expect.poll(async () => (await collection(page))?.mainEntity.itemListElement.map((item) => ({ position: item.position, name: item.name, path: new URL(item.url).pathname }))).toEqual(expected.items.map((item, index) => ({ position: (expected.page - 1) * 18 + index + 1, name: item.title, path: item.path })));
  expect((await collection(page))?.mainEntity.numberOfItems).toBe(expected.items.length);
};

test('real SSR filters, canonical and visible ItemList survive reload', async ({ page, request }) => {
  const api = await request.get('/api/archive?kind=glint');
  expect(api.status()).toBe(200);
  expect(api.headers()['cache-control']).toContain('no-store');
  const expected = await api.json() as PublicArchivePage;
  const response = await setup(page, { path: '/archive?kind=glint' });
  const html = await response.text();
  const initial = await page.evaluate((html) => {
    const document = new DOMParser().parseFromString(html, 'text/html');
    return {
      links: [...document.querySelectorAll('.timeline__item')].map((node) => node.getAttribute('href')),
      filters: [...document.querySelectorAll('.timeline__filters a[aria-current="page"]')].map((node) => node.getAttribute('href')),
    };
  }, html);
  expect(initial.links).toEqual(expected.items.map((item) => item.path));
  expect(initial.filters).toEqual(['/archive?kind=glint']);
  await expect(items(page)).toHaveCount(expected.items.length);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /^https?:\/\/[^/]+\/archive\?kind=glint$/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex.*follow/);
  expect((await collection(page))?.mainEntity.itemListElement.map((item) => new URL(item.url).pathname)).toEqual(initial.links);
  await page.reload();
  await hydrated(page);
  await expect(typeLink(page, 'glint')).toHaveAttribute('aria-current', 'page');
  await expect(items(page)).toHaveCount(expected.items.length);
  await expect(items(page).locator('strong')).toHaveText(expected.items.map((item) => item.title));
});

test('native reading choices preserve the same links, schema and URL without another content request', async ({ page }) => {
  await openFixture(page);
  await expectPage(page, 1);
  const original = await items(page).first().elementHandle();
  const originalSchema = await collection(page);
  const originalUrl = page.url();
  const requests: string[] = [];
  page.on('request', (request) => { if (new URL(request.url()).pathname === '/api/archive') requests.push(request.url()); });
  await viewRadio(page, 'timeline').focus();
  await page.keyboard.press('ArrowRight');
  await expect(viewRadio(page, 'index')).toBeChecked();
  await expect(viewRadio(page, 'index')).toBeFocused();
  await expect(sheetHeading(page)).toBeVisible();
  await expect(items(page)).toHaveCount(18);
  expect(await original!.evaluate((node) => node === document.querySelector('.timeline__item'))).toBe(true);
  expect(await collection(page)).toEqual(originalSchema);
  expect(page.url()).toBe(originalUrl);
  await page.keyboard.press('ArrowLeft');
  await expect(viewRadio(page, 'timeline')).toBeChecked();
  await expect(viewRadio(page, 'timeline')).toBeFocused();
  await expect(sheetHeading(page)).toBeHidden();
  expect(await original!.evaluate((node) => node === document.querySelector('.timeline__item'))).toBe(true);
  expect(requests).toEqual([]);
  await viewLabel(page, 'index').click();
  await page.reload();
  await hydrated(page);
  await expect(viewRadio(page, 'index')).toBeChecked();
  await expect(sheetHeading(page)).toBeVisible();
  await expect(items(page).first()).toBeVisible();
  await viewLabel(page, 'timeline').click();
  await expect(page.locator('.timeline__chapter')).toBeVisible();
  await expect(sheetHeading(page)).toBeHidden();
  await expect(viewRadio(page, 'timeline')).toBeChecked();
  await expect(page.evaluate(() => localStorage.getItem('blackstar-archive-view'))).resolves.toBe('timeline');
});

test('unavailable preference storage leaves both native layouts usable', async ({ page }) => {
  await page.addInitScript(() => {
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    Storage.prototype.getItem = function (key) { if (key === 'blackstar-archive-view') throw new DOMException('blocked', 'SecurityError'); return get.call(this, key); };
    Storage.prototype.setItem = function (key, value) { if (key === 'blackstar-archive-view') throw new DOMException('blocked', 'SecurityError'); set.call(this, key, value); };
  });
  await openFixture(page);
  await viewLabel(page, 'index').click();
  await expect(viewRadio(page, 'index')).toBeChecked();
  await expect(sheetHeading(page)).toBeVisible();
  await viewLabel(page, 'timeline').click();
  await expect(viewRadio(page, 'timeline')).toBeChecked();
  await expect(sheetHeading(page)).toBeHidden();
  await expectPage(page, 1);
});

for (const { saved, choices } of [
  { saved: 'index', choices: ['index', 'timeline'] },
  { saved: 'timeline', choices: ['index'] },
] as const) {
  test(`early native ${choices.join(' → ')} wins over saved ${saved} and releases its hydration bridge`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((saved) => {
      localStorage.setItem('blackstar-archive-view', saved);
      localStorage.setItem('blackstar-motion', 'reduced');
      sessionStorage.setItem('mochi-companion-hidden', '1');
    }, saved);
    let release!: () => void; const gate = new Promise<void>((resolve) => { release = resolve; });
    await page.route('**/_nuxt/**', async (route) => { if (route.request().resourceType() === 'script') await gate; await route.continue(); });
    try {
      const response = await page.goto('/archive', { waitUntil: 'commit' });
      expect(response?.status()).toBe(200);
      await expect.poll(() => page.evaluate(() => typeof (window as Window & { __bsArchiveViewStop?: () => void }).__bsArchiveViewStop)).toBe('function');
      const original = await items(page).first().elementHandle();
      for (const choice of choices) {
        await viewLabel(page, choice).click();
        await expect(viewRadio(page, choice)).toBeChecked();
        if (choice === 'index') await expect(sheetHeading(page)).toBeVisible();
        else await expect(sheetHeading(page)).toBeHidden();
      }
      const selected = choices.at(-1)!;
      release();
      await hydrated(page);
      await expect(viewRadio(page, selected)).toBeChecked();
      if (selected === 'index') await expect(sheetHeading(page)).toBeVisible();
      else await expect(sheetHeading(page)).toBeHidden();
      expect(await original!.evaluate((node) => node === document.querySelector('.timeline__item'))).toBe(true);
      expect(await page.evaluate(() => localStorage.getItem('blackstar-archive-view'))).toBe(selected);
      expect(await page.evaluate(() => ({
        stop: typeof (window as Window & { __bsArchiveViewStop?: () => void }).__bsArchiveViewStop,
        chosen: document.documentElement.getAttribute('data-archive-view-chosen'),
      }))).toEqual({ stop: 'undefined', chosen: null });
    } finally { release(); }
  });
}

test('paper turns use global positions and history, and independent facets keep shareable addresses', async ({ page }) => {
  await openFixture(page);
  await expect(next(page)).toHaveAttribute('href', '/archive?kind=article&page=2');
  await next(page).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL((url) => url.searchParams.get('page') === '2');
  await expectPage(page, 2);
  await expect(receipt(page)).toBeFocused();
  await expect(receipt(page)).toBeInViewport();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /^https?:\/\/[^/]+\/archive\?kind=article&page=2$/);
  await yearLink(page, '2025').click();
  await expect(page).toHaveURL((url) => url.searchParams.get('kind') === 'article' && url.searchParams.get('year') === '2025' && !url.searchParams.has('page'));
  await expectPage(page, 1, 'article', '2025');
  await typeLink(page, 'glint').click();
  await expect(page).toHaveURL((url) => url.searchParams.get('kind') === 'glint' && url.searchParams.get('year') === '2025' && !url.searchParams.has('page'));
  await expectPage(page, 1, 'glint', '2025');
  await page.goBack();
  await expectPage(page, 1, 'article', '2025');
  await page.goBack();
  await expect(page).toHaveURL((url) => url.searchParams.get('page') === '2');
  await expectPage(page, 2);
  await typeLink(page, 'all').click();
  await expect(page).toHaveURL((url) => url.pathname === '/archive' && url.search === '');
  await expectPage(page, 1, 'all');
  await next(page).click();
  await expectPage(page, 2, 'all');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /^https?:\/\/[^/]+\/archive\?page=2$/);
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
});

test('a failed page hides stale entries and schema, preserves the GET address, and keyboard retry restores that page', async ({ page }) => {
  await openFixture(page);
  let failed = false;
  let calls = 0;
  await page.route('**/api/archive?**', async (route) => {
    if (new URL(route.request().url()).searchParams.get('page') === '2') {
      calls += 1;
      if (!failed) {
        failed = true;
        return route.fulfill({ status: 503, json: { statusCode: 503, message: '__private_archive_reason__' } });
      }
    }
    return respond(route);
  });
  await next(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.archive-error')).toBeVisible();
  await expect(page).toHaveURL((url) => url.searchParams.get('page') === '2');
  await expect(items(page)).toHaveCount(0);
  await expect.poll(() => collection(page)).toBe(undefined);
  await expect(page.locator('.timeline__summary')).not.toContainText('45');
  await expect(page.locator('body')).not.toContainText('__private_archive_reason__');
  await expect(retry(page)).toBeFocused();
  const form = page.locator('.archive-error form');
  await expect(form).toHaveAttribute('method', /get/i);
  await expect(form).toHaveAttribute('action', /^\/archive(?:#archive-status)?$/);
  await expect(form.locator('input[name="kind"]')).toHaveValue('article');
  await expect(form.locator('input[name="page"]')).toHaveValue('2');
  expect(calls).toBe(1);
  await page.keyboard.press('Enter');
  await expectPage(page, 2);
  await expect(receipt(page)).toBeFocused();
  await expect(page.locator('.archive-error')).toHaveCount(0);
  expect(calls).toBe(2);
});

test('a failed year stamp returns focus to retry only while the reader still owns that turn', async ({ page }) => {
  await openFixture(page);
  const yearRequests: Route[] = [];
  let failYears = true;
  await page.route('**/api/archive?**', (route) => {
    if (failYears && new URL(route.request().url()).searchParams.get('year') === '2025') {
      yearRequests.push(route);
      return;
    }
    return respond(route);
  });

  await yearLink(page, '2025').focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => yearRequests.length).toBe(1);
  await yearRequests[0].fulfill({ status: 503, json: { statusCode: 503, message: 'archive temporarily unavailable' } });
  await expect(page.locator('.archive-error')).toBeVisible();
  await expect(yearLink(page, '2025')).toHaveCount(0);
  await expect(retry(page)).toBeFocused();
  await expect(page).toHaveURL((url) => url.searchParams.get('kind') === 'article' && url.searchParams.get('year') === '2025' && !url.searchParams.has('page'));
  const form = page.locator('.archive-error form');
  await expect(form.locator('input[name="kind"]')).toHaveValue('article');
  await expect(form.locator('input[name="year"]')).toHaveValue('2025');

  failYears = false;
  await page.keyboard.press('Enter');
  await expectPage(page, 1, 'article', '2025');
  await expect(receipt(page)).toBeFocused();
  await yearLink(page, '').click();
  await expectPage(page, 1);

  failYears = true;
  await yearLink(page, '2025').focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => yearRequests.length).toBe(2);
  const chosen = typeLink(page, 'glint');
  await chosen.focus();
  await yearRequests[1].fulfill({ status: 503, json: { statusCode: 503, message: 'archive temporarily unavailable' } });
  await expect(page.locator('.archive-error')).toBeVisible();
  await expect(yearLink(page, '2025')).toHaveCount(0);
  await expect(retry(page)).toBeVisible();
  await expect(chosen).toBeFocused();
  await expect(page).toHaveURL((url) => url.searchParams.get('kind') === 'article' && url.searchParams.get('year') === '2025');
});

const holdSecondPage = async (page: Page) => {
  let release!: () => void;
  let arrived!: () => void;
  let completed!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const seen = new Promise<void>((resolve) => { arrived = resolve; });
  const done = new Promise<void>((resolve) => { completed = resolve; });
  await page.route('**/api/archive?**', async (route) => {
    if (new URL(route.request().url()).searchParams.get('page') !== '2') return respond(route);
    arrived();
    await gate;
    try { await respond(route); } finally { completed(); }
  });
  return { seen, release: async () => { release(); await done; } };
};

test('a slow superseded turn cannot leak old entries into the newer type or its metadata', async ({ page }) => {
  await openFixture(page);
  const held = await holdSecondPage(page);
  await next(page).click();
  await held.seen;
  await expect(items(page)).toHaveCount(0);
  await expect.poll(() => collection(page)).toBe(undefined);
  await typeLink(page, 'glint').click();
  await expectPage(page, 1, 'glint');
  await held.release();
  await expectPage(page, 1, 'glint');
  await expect(page).toHaveURL((url) => url.searchParams.get('kind') === 'glint' && !url.searchParams.has('page'));
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /^https?:\/\/[^/]+\/archive\?kind=glint$/);
});

test('a late turn does not take keyboard focus from a control the reader chose meanwhile', async ({ page }) => {
  await openFixture(page);
  const held = await holdSecondPage(page);
  await next(page).focus();
  await page.keyboard.press('Enter');
  await held.seen;
  const chosen = typeLink(page, 'glint');
  await chosen.focus();
  await held.release();
  await expectPage(page, 2);
  await expect(chosen).toBeFocused();
});

test('a genuinely empty archive remains a successful empty collection instead of an unavailable notice', async ({ page }) => {
  await setup(page);
  await page.route('**/api/archive?**', (route) => route.fulfill({ json: {
    items: [], counts: { all: 0, article: 0, glint: 0 }, years: [], total: 0, page: 1, pageSize: 18, totalPages: 0,
    options: { kind: 'article', year: '', page: 1 },
  } satisfies PublicArchivePage }));
  await typeLink(page, 'article').click();
  await expect(items(page)).toHaveCount(0);
  await expect(page.locator('.archive-error')).toHaveCount(0);
  await expect(page.locator('.archive-pager')).toHaveCount(0);
  await expect.poll(async () => (await collection(page))?.mainEntity).toMatchObject({ '@type': 'ItemList', numberOfItems: 0, itemListElement: [] });
  await expect(receipt(page)).not.toHaveAttribute('aria-busy', 'true');
});

test('a saved native paper sheet keeps its reading hint below the choices after a narrow resize', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.addInitScript(() => localStorage.setItem('blackstar-archive-view', 'index'));
  await setup(page);
  await expect(sheetHeading(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.timeline__reading-tools').evaluate((node) => node.getBoundingClientRect());
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const bounds = await page.locator('#archive-view-help').evaluate((node) => {
      const help = node.getBoundingClientRect();
      const choices = document.querySelector('.timeline__view-switch')!.getBoundingClientRect();
      const panel = node.parentElement!.getBoundingClientRect();
      return { below: help.top >= choices.bottom - 1, inside: help.left >= panel.left && help.right <= panel.right && help.bottom <= panel.bottom };
    });
    expect(bounds).toEqual({ below: true, inside: true });
  }
});

for (const { width, dark } of [{ width: 320, dark: true }, { width: 390, dark: false }, { width: 1280, dark: false }]) {
  test(width + 'px ' + (dark ? 'dark' : 'light') + ' paper pages keep long titles and touch controls inside the viewport', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openFixture(page, { dark });
    await page.evaluate(() => document.fonts.ready);
    const bounds = await page.locator('.timeline').evaluate((root) => ({
      viewport: document.documentElement.clientWidth, width: document.documentElement.scrollWidth,
      outside: [...root.querySelectorAll('a,label,section,#archive-view-help')].filter((node) => { const box = node.getBoundingClientRect(); return box.width && (box.left < -1 || box.right > document.documentElement.clientWidth + 1); }).map((node) => node.id || node.className),
      controls: [...root.querySelectorAll('.timeline__filters a,.timeline__years a,.archive-pager a,.timeline__view-switch label')].map((node) => ({ height: node.getBoundingClientRect().height, width: node.getBoundingClientRect().width })),
    }));
    expect(bounds.width).toBeLessThanOrEqual(bounds.viewport + 1);
    expect(bounds.outside).toEqual([]);
    expect(bounds.controls.length).toBeGreaterThan(3);
    for (const control of bounds.controls) { expect(control.height).toBeGreaterThanOrEqual(44); expect(control.width).toBeGreaterThanOrEqual(44); }
    await expect(items(page).first()).toContainText(records[0].title);
    await expect(page.locator('html')).toHaveClass(dark ? /bs-dark/ : /^(?!.*bs-dark)/);
    await next(page).scrollIntoViewIfNeeded();
    await page.screenshot({ path: test.info().outputPath('archive-' + width + '-' + (dark ? 'dark' : 'light') + '.png') });
    await viewLabel(page, 'index').click();
    await expect(sheetHeading(page)).toBeVisible();
    await expect(items(page)).toHaveCount(18);
    // Reflow an already-open desktop sheet into the target viewport as well.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('.timeline__reading-tools').evaluate((node) => node.getBoundingClientRect());
    await page.setViewportSize({ width, height: 900 });
    const indexBounds = await page.locator('.timeline__chapter').evaluate((root) => {
      const cards = [...root.querySelectorAll('a')].map((node) => node.getBoundingClientRect());
      const help = document.getElementById('archive-view-help')!.getBoundingClientRect();
      const choices = document.querySelector('.timeline__view-switch')!.getBoundingClientRect();
      return {
        viewport: document.documentElement.clientWidth,
        width: document.documentElement.scrollWidth,
        outside: [...root.querySelectorAll('a')].filter((node) => { const box = node.getBoundingClientRect(); return box.width && (box.left < -1 || box.right > document.documentElement.clientWidth + 1); }).length,
        columns: getComputedStyle(root.querySelector('.timeline__list')!).gridTemplateColumns.split(' ').length,
        helpBelowChoices: help.top >= choices.bottom - 1 && help.left >= 0 && help.right <= document.documentElement.clientWidth,
        overlaps: cards.flatMap((card, index) => cards.slice(index + 1).filter((other) =>
          Math.min(card.right, other.right) - Math.max(card.left, other.left) > 1 &&
          Math.min(card.bottom, other.bottom) - Math.max(card.top, other.top) > 1,
        )).length,
      };
    });
    expect(indexBounds.width).toBeLessThanOrEqual(indexBounds.viewport + 1);
    expect(indexBounds.outside).toBe(0);
    expect(indexBounds.helpBelowChoices).toBe(true);
    expect(indexBounds.overlaps).toBe(0);
    expect(indexBounds.columns).toBe(width <= 360 ? 1 : width <= 640 ? 2 : 3);
  });
}

test('paper unfolding, postmarks and index cards are finite and obey live motion choices', async ({ page }) => {
  await openFixture(page, { fullMotion: true });
  const chapter = page.locator('.timeline__chapter').first();
  const postmark = page.locator('.timeline__postmark').first();
  await expect(chapter).toHaveCSS('animation-name', /archive-unfold/);
  await expect(postmark).toHaveCSS('animation-name', /archive-stamp/);
  for (const node of [chapter, postmark]) {
    expect(await node.evaluate((node) => getComputedStyle(node).animationIterationCount)).not.toContain('infinite');
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const node of [chapter, postmark]) await expect(node).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => document.documentElement.classList.add('bs-reduced-motion'));
  for (const node of [chapter, postmark]) await expect(node).toHaveCSS('animation-name', 'none');
  await page.evaluate(() => document.documentElement.classList.remove('bs-reduced-motion'));
  await viewLabel(page, 'index').click();
  const card = page.locator('.timeline__row').first();
  await expect(card).toHaveCSS('animation-name', /archive-card-in/);
  const motion = await card.evaluate((node) => { const style = getComputedStyle(node); return { duration: parseFloat(style.animationDuration), iterations: style.animationIterationCount }; });
  expect(motion.iterations).toBe('1');
  expect(motion.duration).toBeGreaterThan(0);
  expect(motion.duration).toBeLessThanOrEqual(.65);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(card).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => document.documentElement.classList.add('bs-reduced-motion'));
  await expect(card).toHaveCSS('animation-name', 'none');
  await page.evaluate(() => { document.documentElement.classList.remove('bs-reduced-motion'); document.documentElement.classList.add('bs-motion-paused'); });
  await expect(card).toHaveCSS('animation-name', 'none');
  await viewLabel(page, 'timeline').click();
  await expect(viewRadio(page, 'timeline')).toBeChecked();
  await viewLabel(page, 'index').click();
  await expect(sheetHeading(page)).toBeVisible();
  await expect(card).toHaveCSS('animation-name', 'none');
  await page.evaluate(() => document.documentElement.classList.remove('bs-motion-paused'));
  await expect(card).toHaveCSS('animation-name', /archive-card-in/);
});

test.describe('archive without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('both native layouts reuse the SSR links and collection without JavaScript', async ({ page, request }) => {
    const expected = await (await request.get('/api/archive')).json() as PublicArchivePage;
    const response = await page.goto('/archive');
    expect(response?.status()).toBe(200);
    const html = await response!.text();
    await expect(items(page)).toHaveCount(expected.items.length);
    expect(expected.items.length).toBeGreaterThan(0);
    const original = await items(page).first().elementHandle();
    const originalSchema = await collection(page);
    const initialLinks = await page.evaluate((html) => [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('.timeline__item')].map((node) => node.getAttribute('href')), html);
    expect(initialLinks).toEqual(expected.items.map((item) => item.path));
    await viewLabel(page, 'index').click();
    await expect(viewRadio(page, 'index')).toBeChecked();
    await expect(sheetHeading(page)).toBeVisible();
    await viewRadio(page, 'index').focus();
    await page.keyboard.press('ArrowLeft');
    await expect(viewRadio(page, 'timeline')).toBeChecked();
    await expect(viewRadio(page, 'timeline')).toBeFocused();
    await expect(sheetHeading(page)).toBeHidden();
    expect(await original!.evaluate((node) => node === document.querySelector('.timeline__item'))).toBe(true);
    expect(await collection(page)).toEqual(originalSchema);
    expect(originalSchema?.mainEntity.itemListElement.map((item) => new URL(item.url).pathname)).toEqual(initialLinks);
    await expect(items(page)).toHaveCount(expected.items.length);
    await expect(page).toHaveURL((url) => url.pathname === '/archive' && url.search === '');
  });

  test('native type and year links keep their independent filters and SSR content', async ({ page, request }) => {
    const response = await page.goto('/archive?kind=glint');
    expect(response?.status()).toBe(200);
    const expected = await (await request.get('/api/archive?kind=glint')).json() as PublicArchivePage;
    await expect(items(page)).toHaveCount(expected.items.length);
    const selectedYear = expected.years[0].year;
    await yearLink(page, selectedYear).click();
    await expect(page).toHaveURL((url) => url.searchParams.get('kind') === 'glint' && url.searchParams.get('year') === selectedYear);
    await expect(items(page)).toHaveCount(expected.items.filter((item) => item.date.startsWith(selectedYear)).length);
    await expect(typeLink(page, 'glint')).toHaveAttribute('aria-current', 'page');
    await typeLink(page, 'all').click();
    await expect(page).toHaveURL((url) => !url.searchParams.has('kind') && url.searchParams.get('year') === selectedYear);
    await yearLink(page, '').click();
    await expect(page).toHaveURL((url) => url.pathname === '/archive' && url.search === '');
    expect((await collection(page))?.mainEntity.itemListElement.length).toBe(await items(page).count());
  });

  test('unknown years are genuine empty pages and out-of-range addresses canonicalize to their effective page', async ({ page }) => {
    const empty = await page.goto('/archive?kind=glint&year=2099');
    expect(empty?.status()).toBe(200);
    await expect(items(page)).toHaveCount(0);
    await expect(page.locator('.archive-error')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /^https?:\/\/[^/]+\/archive\?kind=glint&year=2099$/);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex.*follow/);
    expect((await collection(page))?.mainEntity.itemListElement).toEqual([]);
    const response = await page.goto('/archive?kind=glint&page=999');
    expect(response?.status()).toBe(200);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /^https?:\/\/[^/]+\/archive\?kind=glint$/);
    await expect(items(page).first()).toBeVisible();
  });
});
