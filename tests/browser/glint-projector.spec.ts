import { devices, expect, test, type Page } from '@playwright/test';
import type { PublicGlint } from '../../nuxt/types/public';

test.use({
  userAgent: devices['Desktop Chrome'].userAgent,
  isMobile: false, hasTouch: false, deviceScaleFactor: 1,
  viewport: { width: 1280, height: 1000 },
});

const projector = (page: Page) => page.locator('.glint-projector');
const choices = (page: Page) => projector(page).locator('input.glint-projector__choice');
const thumbs = (page: Page) => projector(page).locator('label.glint-projector__thumb');
const frames = (page: Page) => projector(page).locator('.glint-projector__frame');
const shown = (page: Page) => frames(page).filter({ visible: true });
const destination = (glint: PublicGlint) => glint.path || '/glints/' + encodeURIComponent(glint.slug);
const recent = (entries: PublicGlint[]) => entries.map((entry, index) => ({ entry, index }))
  .sort((a, b) => b.entry.date.localeCompare(a.entry.date) || a.index - b.index)
  .slice(0, 5).map(({ entry }) => entry);

const makeGlint = (id: number, date: string, title: string, extra: Partial<PublicGlint> = {}): PublicGlint => ({
  id, date, title, slug: 'test-film-' + id, emoji: '✦',
  summary: '有些日子，记住一束光就够了。',
  text: '这束微光记下了一件真实的小事，慢慢读就好。',
  body: '这束微光记下了一件真实的小事，慢慢读就好。',
  html: '<p>这束微光记下了一件真实的小事，慢慢读就好。</p>',
  ...extra,
});
const fixture: PublicGlint[] = [
  makeGlint(9301, '2025-12-01', '上一卷的光'),
  makeGlint(9302, '2026-11-06', '同一天先写下的光'),
  makeGlint(9303, '2026-11-08', '最近的一格'),
  makeGlint(9304, '2026-11-06', '同一天后来写下的光'),
  makeGlint(9305, '2026-11-07', '窗边的一格', { slug: '胶片 / # 中文', path: '/glints/canonical-film-destination' }),
  makeGlint(9306, '2026-11-05', '这是一格很长很长的中文标题与UnbrokenCreativeDaylight'.repeat(4), {
    summary: '', text: '没有摘要时，完整的文字线索也应该留下。UnbrokenLightAndMemories'.repeat(10),
  }),
  makeGlint(9307, '2026-11-04', '胶片外也没有遗漏的光'),
];

interface CollectionSchema {
  '@type': string;
  url: string;
  mainEntity: { numberOfItems: number; itemListElement: { position: number; name: string; url: string }[] };
}
const schema = async (page: Page) => {
  const nodes = (await page.locator('script[type="application/ld+json"]').allTextContents())
    .flatMap((text) => { const node = JSON.parse(text); return Array.isArray(node) ? node : node['@graph'] || [node]; });
  const collection = nodes.find((node) => node['@type'] === 'CollectionPage') as CollectionSchema | undefined;
  expect(collection, 'the collection remains complete even though the projector is bounded').toBeDefined();
  return collection!;
};
const settled = async (page: Page) => {
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  await expect(projector(page)).toBeVisible();
};
const expectRecord = async (page: Page, record: PublicGlint) => {
  await expect(shown(page)).toHaveCount(1);
  await expect(shown(page)).toContainText(record.title);
  await expect(shown(page)).toContainText(record.summary || record.text);
  await expect(shown(page).locator('time')).toHaveAttribute('datetime', record.date);
  await expect(shown(page).getByRole('link', { name: '打开这条短记', exact: true })).toHaveAttribute('href', destination(record));
};
const openFixture = async (page: Page, entries: PublicGlint[] | 'unavailable' = fixture) => {
  // A cold client route lets the fixture exercise the real page without an old
  // prerender payload or the shared public-glints cache supplying different data.
  await page.route('**/api/glints', (route) => entries === 'unavailable'
    ? route.fulfill({ status: 503, json: { statusCode: 503, message: 'private_projector_upstream_failure' } })
    : route.fulfill({ json: entries }));
  await page.route('**/_payload.json*', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/friend');
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('link', { name: '微光', exact: true }).click();
  await expect(page).toHaveURL(/[/]glints[/]?$/);
  if (entries === 'unavailable') await expect(page.locator('.glints-page__unavailable')).toBeVisible();
  else if (!entries.length) await expect(page.locator('.glints-page__empty')).toBeVisible();
  else await settled(page);
};

const hydrationErrors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  hydrationErrors.set(page, errors);
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) errors.push(message.text()); });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    if (window.top !== window) return;
    sessionStorage.setItem('mochi-companion-hidden', '1');
    localStorage.setItem('blackstar-theme', 'system');
    localStorage.setItem('blackstar-motion', 'full');
    localStorage.setItem('blackstar-ambient-motion', 'on');
  });
});
test.afterEach(async ({ page }) => { expect(hydrationErrors.get(page) || []).toEqual([]); });

test('real records, default film, native SSR destinations and complete collection metadata agree', async ({ page, request }) => {
  const api = await request.get('/api/glints');
  expect(api.ok()).toBe(true);
  const entries = await api.json() as PublicGlint[];
  expect(entries.length).toBeGreaterThan(1);
  const response = await page.goto('/glints');
  expect(response?.status()).toBe(200);
  const html = await response!.text();
  await settled(page);
  const films = recent(entries);
  await expect(choices(page)).toHaveCount(films.length);
  await expect(choices(page).first()).toBeChecked();
  await expectRecord(page, films[0]!);
  for (let index = 0; index < films.length; index++) {
    const entry = films[index]!;
    await expect(choices(page).nth(index)).toHaveAccessibleName(`第 ${index + 1} 格：${entry.date} · ${entry.title}`);
    expect(html).toContain('href="' + destination(entry) + '"');
    await thumbs(page).nth(index).click();
    await expectRecord(page, entry);
  }
  const collection = await schema(page);
  expect(new URL(collection.url).pathname).toBe('/glints');
  expect(collection.mainEntity.numberOfItems).toBe(entries.length);
  expect(collection.mainEntity.itemListElement).toEqual(entries.map((entry, index) => ({
    '@type': 'ListItem', position: index + 1, name: entry.title, url: new URL(destination(entry), collection.url).href,
  })));
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /[/]glints$/);
});

test('five recent films are stable on equal dates without reordering the complete calendar or JSON-LD', async ({ page }) => {
  await openFixture(page);
  const expected = recent(fixture);
  await expect(choices(page)).toHaveCount(5);
  expect(await frames(page).locator('.glint-projector__open').evaluateAll((links) => links.map((link) => link.getAttribute('href'))))
    .toEqual(expected.map(destination));
  const collection = await schema(page);
  expect(collection.mainEntity.numberOfItems).toBe(fixture.length);
  expect(collection.mainEntity.itemListElement.map((item) => item.name)).toEqual(fixture.map((item) => item.title));
  for (const entry of fixture) {
    await expect(page.locator('.calendar-slip').filter({ has: page.locator('strong', { hasText: entry.title }) })).toHaveAttribute('href', destination(entry));
  }
  await thumbs(page).nth(4).click();
  await expectRecord(page, expected[4]!);
  await thumbs(page).nth(1).click();
  await expectRecord(page, expected[1]!);
});

test('native arrow keys and rapid choices keep one frame, focus and local state without content requests', async ({ page }) => {
  await openFixture(page);
  const expected = recent(fixture);
  const originalUrl = page.url();
  const originalSchema = await schema(page);
  const stored = await page.evaluate(() => ({ ...localStorage }));
  const requests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^[/]api[/](?:glints|articles)(?:[/]|$)|[/]_payload[.]json$/.test(path)) requests.push(path);
  });
  await choices(page).first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(choices(page).nth(1)).toBeFocused();
  await expect(choices(page).nth(1)).toBeChecked();
  await expectRecord(page, expected[1]!);
  for (let index = 0; index < 9; index++) await page.keyboard.press('ArrowRight');
  await expect(choices(page).first()).toBeFocused();
  await expect(choices(page).first()).toBeChecked();
  await page.keyboard.press('ArrowLeft');
  await expect(choices(page).last()).toBeFocused();
  await expect(choices(page).last()).toBeChecked();
  await expectRecord(page, expected.at(-1)!);
  await expect(shown(page).locator('.glint-projector__open')).toHaveCSS('transform', 'none');
  expect(page.url()).toBe(originalUrl);
  expect(await schema(page)).toEqual(originalSchema);
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual(stored);
  expect(requests).toEqual([]);
});

test('without JavaScript native film choices, keyboard and detail links remain usable', async ({ browser, baseURL, request }) => {
  const context = await browser.newContext({ ...devices['Desktop Chrome'], baseURL, javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    const entries = await (await request.get('/api/glints')).json() as PublicGlint[];
    const expected = recent(entries);
    const response = await page.goto('/glints');
    expect(response?.status()).toBe(200);
    const html = await response!.text();
    expect(html).toContain('class="glint-projector__choice"');
    expect(html).toContain('选择一条短记');
    await expectRecord(page, expected[0]!);
    await thumbs(page).last().click();
    await expectRecord(page, expected.at(-1)!);
    await choices(page).last().focus();
    await page.keyboard.press('ArrowRight');
    await expect(choices(page).first()).toBeChecked();
    await expect(choices(page).first()).toBeFocused();
    await expectRecord(page, expected[0]!);
    expect((await schema(page)).mainEntity.numberOfItems).toBe(entries.length);
    const target = destination(expected[0]!);
  await shown(page).getByRole('link', { name: '打开这条短记', exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === target);
    await expect(page.locator('.glint-detail h1')).toHaveText(expected[0]!.title);
  } finally { await context.close(); }
});

test('hydration preserves a native film selected while entry scripts are still loading', async ({ page, request }) => {
  const entries = await (await request.get('/api/glints')).json() as PublicGlint[];
  const expected = recent(entries);
  expect(expected.length).toBeGreaterThan(1);
  let releaseEntry!: () => void;
  const entry = new Promise<void>((resolve) => { releaseEntry = resolve; });
  await page.route('**/_nuxt/**', async (route) => {
    if (route.request().resourceType() === 'script') await entry;
    await route.continue();
  });
  try {
    await page.goto('/glints', { waitUntil: 'commit' });
    await thumbs(page).last().click();
    await expect(choices(page).last()).toBeChecked();
    await expectRecord(page, expected.at(-1)!);
    releaseEntry();
    await settled(page);
    await expect(choices(page).last()).toBeChecked();
    await expectRecord(page, expected.at(-1)!);
    await page.getByRole('button', { name: '纸带清单', exact: true }).click();
    await expect(page.locator('.glint-strip')).toBeVisible();
    await expect(choices(page).last()).toBeChecked();
    await expectRecord(page, expected.at(-1)!);
  } finally { releaseEntry(); }
});

test('a failed client read has a safe unavailable state and a native healthy document reopen', async ({ page }) => {
  await openFixture(page, 'unavailable');
  const unavailable = page.locator('.glints-page__unavailable');
  await expect(unavailable).toContainText('短记暂时无法加载');
  await expect(page.locator('.glints-page')).not.toContainText('private_projector_upstream_failure');
  await expect(projector(page)).toHaveCount(0);
  await expect(page.locator('.glints-page__empty, .glints-page__count')).toHaveCount(0);
  const reopen = unavailable.getByRole('link', { name: '重新看看', exact: true });
  await expect(reopen).toHaveAttribute('href', '/glints');
  await page.unroute('**/api/glints');
  await page.unroute('**/_payload.json*');
  // Pages redirects prerendered routes to the directory URL before serving HTML.
  const navigation = page.waitForResponse((response) => response.request().isNavigationRequest()
    && /^\/glints\/?$/.test(new URL(response.url()).pathname) && response.status() !== 308);
  await reopen.click();
  expect((await navigation).status()).toBe(200);
  await settled(page);
  await expect(unavailable).toHaveCount(0);
  await expect(choices(page).first()).toBeChecked();
});

test('an actually empty collection retains its original empty state instead of a pretend film', async ({ page }) => {
  await openFixture(page, []);
  await expect(page.locator('.glints-page__empty')).toHaveText('还没有公开短记。');
  await expect(page.locator('.glints-page__unavailable')).toHaveCount(0);
  await expect(projector(page)).toHaveCount(0);
  await expect(page.locator('.glints-page__count')).toHaveText('0 条短记');
  expect((await schema(page)).mainEntity.numberOfItems).toBe(0);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(colorScheme + ' long Chinese and Latin films fit 320/390/1280px with usable native controls', async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await openFixture(page);
    if (colorScheme === 'dark') await expect(page.locator('html')).toHaveClass(/bs-dark/);
    else await expect(page.locator('html')).not.toHaveClass(/bs-dark/);
    await thumbs(page).last().click();
    await expectRecord(page, recent(fixture).at(-1)!);
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 1000 });
      expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth)).toBeLessThanOrEqual(1);
      for (const target of [...await thumbs(page).all(), shown(page).locator('.glint-projector__open')]) {
        const box = await target.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.height).toBeGreaterThanOrEqual(44);
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
      }
      expect(await shown(page).evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
    }
  });
}

test('finite scene feedback stops immediately for live system, site and ambient motion preferences', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openFixture(page);
  const scene = () => shown(page).locator('.glint-projector__scene');
  const expectScene = async () => {
    await expect(scene()).toHaveCSS('animation-name', /glint-develop/);
    const bounds = await scene().evaluate((element) => { const css = getComputedStyle(element); return { duration: parseFloat(css.animationDuration), repeats: css.animationIterationCount }; });
    expect(bounds.duration).toBeGreaterThan(0);
    expect(bounds.duration).toBeLessThanOrEqual(1);
    expect(bounds.repeats).toBe('1');
  };
  const expectStill = async () => {
    await expect(scene()).toHaveCSS('animation-name', 'none');
    await expect(shown(page).locator('.glint-projector__open > span')).toHaveCSS('transition-property', 'none');
    expect(await projector(page).evaluate((element) => element.getAnimations({ subtree: true })
      .filter((animation) => animation.playState === 'running')
      .map((animation) => ({
        animationName: animation instanceof CSSAnimation ? animation.animationName : null,
        transitionProperty: animation instanceof CSSTransition ? animation.transitionProperty : null,
        targetClassName: (animation.effect as KeyframeEffect | null)?.target instanceof Element
          ? ((animation.effect as KeyframeEffect).target as Element).getAttribute('class') : null,
      })))).toEqual([]);
  };
  await expectScene();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expectStill();
  await thumbs(page).nth(1).click();
  await expectStill();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await thumbs(page).nth(2).click();
  await expectScene();
  const setSiteMotion = async (name: '柔和' | '完整') => {
    const trigger = page.getByRole('button', { name: '主题与设置', exact: true }).first();
    await trigger.focus();
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: '设置' });
    await dialog.getByRole('radiogroup', { name: '动效', exact: true }).getByRole('radio', { name }).click();
    await dialog.getByRole('button', { name: '关闭设置', exact: true }).click();
  };
  await setSiteMotion('柔和');
  await expect(page.locator('html')).toHaveClass(/bs-reduced-motion/);
  await expectStill();
  await thumbs(page).nth(3).click();
  await expectStill();
  await setSiteMotion('完整');
  await thumbs(page).nth(4).click();
  await expectScene();
  const pause = page.getByRole('button', { name: '暂停环境动效', exact: true }).first();
  await pause.focus();
  await pause.click();
  await expect(page.locator('html')).toHaveClass(/bs-motion-paused/);
  await expectStill();
  await thumbs(page).first().click();
  await expectStill();
  await expect(choices(page).first()).toBeChecked();
});

test('calendar/list choices and legacy hash arrivals retain the native projector and old paper behavior', async ({ page, request }) => {
  const entries = await (await request.get('/api/glints')).json() as PublicGlint[];
  const expected = recent(entries);
  await page.goto('/glints');
  await settled(page);
  await thumbs(page).last().click();
  await page.getByRole('button', { name: '纸带清单', exact: true }).click();
  await expect(page.locator('.glint-strip')).toBeVisible();
  await expect(choices(page).last()).toBeChecked();
  await expectRecord(page, expected.at(-1)!);
  await page.getByRole('button', { name: '拾光年历', exact: true }).click();
  await expect(page.locator('.glint-calendar')).toBeVisible();
  await expect(choices(page).last()).toBeChecked();
  const linked = entries.at(-1)!;
  await page.goto('/friend');
  await page.goto('/glints#' + encodeURIComponent(linked.slug));
  await settled(page);
  await expect(page.getByRole('button', { name: '纸带清单', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const paper = page.locator('.glint').filter({ has: page.locator('.glint__permalink[href="' + destination(linked) + '"]') });
  await expect(paper).toHaveClass(/is-open/);
  await expect(paper.locator('.glint__body')).toBeVisible();
  await expect(choices(page).first()).toBeChecked();
  await expectRecord(page, expected[0]!);
});
