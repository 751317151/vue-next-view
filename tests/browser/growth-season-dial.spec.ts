import { devices, expect, test, type Page } from '@playwright/test';
import type { GrowthArticle, GrowthGlint, PublicGrowthSnapshot } from '../../src/types/growth';

test.use({
  userAgent: devices['Desktop Chrome'].userAgent,
  isMobile: false, hasTouch: false, deviceScaleFactor: 1,
  viewport: { width: 1280, height: 1000 },
});

interface GrowthProfile {
  '@type': string;
  subjectOf?: {
    '@type': string; dateModified: string;
    variableMeasured: Array<{ name: string; value: number }>;
  };
}
const dial = (page: Page) => page.locator('.growth-dial');
const yearChoice = (page: Page) => dial(page).getByRole('combobox', { name: '年份', exact: true });
const months = (page: Page) => dial(page).locator('.growth-dial__months button');
const monthChoice = (page: Page, month: number) => months(page).nth(month - 1);
const retry = (page: Page) => page.locator('.growth-receipt__retry');
const receipt = (page: Page) => dial(page).locator('.growth-dial__receipt');
const preview = (page: Page) => dial(page).locator('.growth-dial__entries a');
const errorsByPage = new WeakMap<Page, string[]>();

const article = (id: number, date: string, title: string, extra: Partial<GrowthArticle> = {}): GrowthArticle => ({
  id, createTime: date, articleTitle: title, slug: 'season-article-' + id, category: '创意实验', wordCount: 1234, ...extra,
});
const glint = (id: number, date: string, title: string, extra: Partial<GrowthGlint> = {}): GrowthGlint => ({
  id, date, title, slug: 'season-glint-' + id, emoji: '✦', path: '/glints/season-glint-' + id, ...extra,
});
const fixture: PublicGrowthSnapshot = {
  capturedAt: '2026-11-28T10:20:30.000Z',
  articles: [
    article(9501, '2026-11-26', '把这一页星光折成纸船', { slug: '纸船 / # 中文' }),
    article(9502, '2026-11-09', '预览之外，故事仍然完整'),
    article(9503, '2025-12-10', '上一年的最后一封信'),
    article(9504, '2024-02-14', '很早以前种下的一颗种子'),
  ],
  glints: [
    glint(9505, '2026-11-27', '窗边最新的一束光', { slug: '别用这个 / # slug', path: '/glints/canonical-season-light' }),
    glint(9506, '2026-11-26', '同一天，留下一点微光', { slug: '微光 / # 中文', path: '' }),
    glint(9507, '2026-08-12', '八月的一阵风'),
    glint(9508, '2025-05-01', '去年五月的小事'),
  ],
};
const empty: PublicGrowthSnapshot = { capturedAt: '2026-11-28T11:20:30.000Z', articles: [], glints: [] };
const sameYears: PublicGrowthSnapshot = {
  ...fixture, capturedAt: '2026-12-02T12:20:30.000Z',
  articles: [...fixture.articles, article(9509, '2026-12-01', '新月份已经到来'), article(9510, '2025-01-05', '旧年添回的一封信')],
};
const latestOnly: PublicGrowthSnapshot = {
  capturedAt: '2026-12-02T13:20:30.000Z',
  articles: sameYears.articles.filter((entry) => entry.createTime.startsWith('2026-')),
  glints: sameYears.glints.filter((entry) => entry.date.startsWith('2026-')),
};
const recordsFor = (snapshot: PublicGrowthSnapshot, year: number, month: number) => {
  const prefix = `${year}-${String(month).padStart(2, '0')}-`;
  return [
    ...snapshot.articles.filter((entry) => entry.createTime.startsWith(prefix)).map((entry) => ({
      title: entry.articleTitle, date: entry.createTime, href: '/article/' + encodeURIComponent(entry.slug), kind: '长文',
    })),
    ...snapshot.glints.filter((entry) => entry.date.startsWith(prefix)).map((entry) => ({
      title: entry.title, date: entry.date, href: entry.path || '/glints/' + encodeURIComponent(entry.slug), kind: '微光',
    })),
  ].sort((left, right) => right.date.localeCompare(left.date));
};
const newest = (snapshot: PublicGrowthSnapshot) => {
  const period = [...snapshot.articles.map((entry) => entry.createTime), ...snapshot.glints.map((entry) => entry.date)].sort().at(-1)!;
  return { year: Number(period.slice(0, 4)), month: Number(period.slice(5, 7)) };
};
const profile = async (page: Page): Promise<GrowthProfile | undefined> => {
  const nodes = (await page.locator('script[type="application/ld+json"]').allTextContents()).flatMap((text) => {
    const value = JSON.parse(text);
    return Array.isArray(value) ? value : value['@graph'] || [value];
  });
  return nodes.find((node) => node['@type'] === 'ProfilePage');
};

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  errorsByPage.set(page, errors);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) errors.push(message.text()); });
});
test.afterEach(async ({ page }) => { expect(errorsByPage.get(page) || []).toEqual([]); });

const setup = async (page: Page, dark = false, fullMotion = false) => {
  await page.emulateMedia({ colorScheme: dark ? 'dark' : 'light', reducedMotion: fullMotion ? 'no-preference' : 'reduce' });
  await page.addInitScript(({ dark, fullMotion }) => {
    if (window.top !== window) return;
    localStorage.setItem('blackstar-theme', dark ? 'dark' : 'light');
    localStorage.setItem('blackstar-motion', fullMotion ? 'full' : 'reduced');
    localStorage.setItem('blackstar-ambient-motion', 'on');
    sessionStorage.setItem('mochi-companion-hidden', '1');
  }, { dark, fullMotion });
  const response = await page.goto('/about', { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  await expect(retry(page)).toBeEnabled();
  return response!;
};

/** Keep the initial SSR response real; replace data only through the public refresh control. */
const installRefresh = async (page: Page, value: PublicGrowthSnapshot | 'unavailable') => {
  await page.unroute('**/api/growth');
  await page.route('**/api/growth', (route) => value === 'unavailable'
    ? route.fulfill({ status: 503, json: { statusCode: 503, message: '__private_season_reason__' } })
    : route.fulfill({ json: value }));
};
const refreshTo = async (page: Page, value: PublicGrowthSnapshot) => {
  await installRefresh(page, value);
  await retry(page).click();
  await expect(page.locator('#growth-status time')).toHaveAttribute('datetime', value.capturedAt);
  await expect(retry(page)).toBeEnabled();
};
const expectPeriod = async (page: Page, snapshot: PublicGrowthSnapshot, year: number, month: number) => {
  const entries = recordsFor(snapshot, year, month);
  await expect(yearChoice(page)).toHaveValue(String(year));
  await expect(receipt(page)).toHaveText(`${year} 年 ${month} 月 · ${entries.length} 次更新`);
  await expect(months(page)).toHaveCount(12);
  await expect(dial(page).locator('.growth-dial__months button[aria-pressed=true]')).toHaveCount(1);
  await expect(monthChoice(page, month)).toHaveAttribute('aria-pressed', 'true');
  await expect(preview(page)).toHaveCount(Math.min(3, entries.length));
  for (const [index, entry] of entries.slice(0, 3).entries()) {
    await expect(preview(page).nth(index)).toHaveAttribute('href', entry.href);
    await expect(preview(page).nth(index).locator('strong')).toHaveText(entry.title);
    await expect(preview(page).nth(index).locator('small')).toContainText(entry.kind);
    await expect(preview(page).nth(index).locator('time')).toHaveAttribute('datetime', entry.date);
  }
};
const expectComplete = async (page: Page, snapshot: PublicGrowthSnapshot) => {
  await expect(page.locator('.growth__entries a')).toHaveCount(snapshot.articles.length + snapshot.glints.length);
  await expect.poll(async () => (await profile(page))?.subjectOf).toMatchObject({
    '@type': 'Dataset', dateModified: snapshot.capturedAt,
    variableMeasured: [
      { name: '文章数', value: snapshot.articles.length },
      { name: '微光数', value: snapshot.glints.length },
      { name: '正文字数', value: snapshot.articles.reduce((sum, entry) => sum + entry.wordCount, 0) },
    ],
  });
};

test('real SSR includes the newest period, disabled native controls, complete timeline and matching Dataset', async ({ page, request }) => {
  const snapshot = await (await request.get('/api/growth')).json() as PublicGrowthSnapshot;
  expect(snapshot.articles.length + snapshot.glints.length).toBeGreaterThan(0);
  const { year, month } = newest(snapshot);
  const response = await setup(page);
  const initial = await page.evaluate((html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const root = doc.querySelector('.growth-dial')!;
    const nodes = [...doc.querySelectorAll('script[type="application/ld+json"]')].flatMap((node) => {
      const value = JSON.parse(node.textContent || 'null');
      return Array.isArray(value) ? value : value?.['@graph'] || [value];
    });
    return {
      year: (root.querySelector('select') as HTMLSelectElement).value,
      receipt: root.querySelector('.growth-dial__receipt')?.textContent,
      disabled: [...root.querySelectorAll('button,select')].map((node) => (node as HTMLButtonElement).disabled),
      chosen: root.querySelector('.growth-dial__months button[aria-pressed=true]')?.getAttribute('aria-label'),
      tracks: root.querySelectorAll('.growth-dial__track').length,
      preview: [...root.querySelectorAll('.growth-dial__entries a')].map((node) => node.getAttribute('href')),
      complete: doc.querySelectorAll('.growth__entries a').length,
      dataset: nodes.find((node) => node?.['@type'] === 'ProfilePage')?.subjectOf,
      capturedAt: doc.querySelector('#growth-status time')?.getAttribute('datetime'),
      decorative: root.querySelector('.growth-dial__instrument')?.getAttribute('aria-hidden'),
    };
  }, await response.text());
  const entries = recordsFor(snapshot, year, month);
  expect(initial.year).toBe(String(year));
  expect(initial.receipt).toBe(`${year} 年 ${month} 月 · ${entries.length} 次更新`);
  expect(initial.disabled).toEqual(Array(13).fill(true));
  expect(initial.chosen).toBe(`${month} 月，${entries.length} 次更新`);
  expect(initial.tracks).toBe(12);
  expect(initial.preview).toEqual(entries.slice(0, 3).map((entry) => entry.href));
  expect(initial.complete).toBe(snapshot.articles.length + snapshot.glints.length);
  expect(initial.decorative).toBe('true');
  expect(initial.dataset.dateModified).toBe(initial.capturedAt);
  expect(initial.dataset.variableMeasured.map((metric: { value: number }) => metric.value)).toEqual([
    snapshot.articles.length, snapshot.glints.length, snapshot.articles.reduce((sum, entry) => sum + entry.wordCount, 0),
  ]);
  expect((await profile(page))?.subjectOf).toEqual(initial.dataset);
  await expect(yearChoice(page)).toBeEnabled();
  await expectPeriod(page, snapshot, year, month);
});

test('cross-year choices mix the latest three records stably and preserve canonical and encoded destinations', async ({ page }) => {
  await setup(page);
  await refreshTo(page, fixture);
  await expectPeriod(page, fixture, 2026, 11);
  expect(await preview(page).evaluateAll((links) => links.map((link) => link.getAttribute('href')))).toEqual([
    '/glints/canonical-season-light', '/article/' + encodeURIComponent('纸船 / # 中文'), '/glints/' + encodeURIComponent('微光 / # 中文'),
  ]);
  await expect(dial(page).locator('.growth-dial__jump')).toContainText('还有 1 则，展开这个月');
  await expect(dial(page).locator('.growth-dial__jump')).toHaveAttribute('href', '#growth-month-2026-11');
  await expect(page.locator('#growth-month-2026-11 .growth__entries a')).toHaveCount(4);
  await expect(dial(page).locator('.growth-dial__track')).toHaveCount(12);
  await expect(dial(page).locator('.growth-dial__bar')).toHaveCount(2);
  const counts = Array.from({ length: 12 }, (_, index) => recordsFor(fixture, 2026, index + 1).length);
  for (const [index, count] of counts.entries()) await expect(months(page).nth(index)).toHaveAccessibleName(`${index + 1} 月，${count} 次更新`);
  await yearChoice(page).focus();
  await yearChoice(page).selectOption('2025');
  await expectPeriod(page, fixture, 2025, 12);
  await expect(yearChoice(page)).toBeFocused();
  await yearChoice(page).selectOption('2024');
  await expectPeriod(page, fixture, 2024, 2);
  await expectComplete(page, fixture);
});

test('refresh preserves a deliberate quiet month while its year exists and falls back when that year disappears', async ({ page }) => {
  await setup(page);
  await refreshTo(page, fixture);
  await yearChoice(page).selectOption('2025');
  await monthChoice(page, 2).click();
  await expectPeriod(page, fixture, 2025, 2);
  await expect(dial(page).locator('.growth-dial__quiet')).toContainText('这个月没有公开记录');
  await expect(dial(page).locator('.growth-dial__quiet a')).toHaveAttribute('href', '#growth-timeline');
  await expect(dial(page).locator('.growth-dial__jump')).toHaveCount(0);
  await refreshTo(page, sameYears);
  await expectPeriod(page, sameYears, 2025, 2);
  await expect(dial(page).locator('.growth-dial__quiet')).toBeVisible();
  await refreshTo(page, latestOnly);
  await expectPeriod(page, latestOnly, 2026, 12);
  await expect(yearChoice(page).locator('option')).toHaveCount(1);
  await expect(dial(page).locator('.growth-dial__quiet')).toHaveCount(0);
  await expectComplete(page, latestOnly);
});

test('native keyboard choices retain focus without content requests, URL changes or storage writes', async ({ page }) => {
  await setup(page);
  await refreshTo(page, fixture);
  const originalUrl = page.url();
  const originalProfile = await profile(page);
  const storage = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
  const requests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^[/]api[/](?:growth|articles|glints)(?:[/]|$)|[/]_payload[.]json$/.test(path)) requests.push(path);
  });
  await yearChoice(page).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expectPeriod(page, fixture, 2025, 12);
  await expect(yearChoice(page)).toBeFocused();
  await monthChoice(page, 2).focus();
  await page.keyboard.press('Space');
  await expectPeriod(page, fixture, 2025, 2);
  await expect(monthChoice(page, 2)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(monthChoice(page, 3)).toBeFocused();
  await page.keyboard.press('Enter');
  await expectPeriod(page, fixture, 2025, 3);
  await expect(monthChoice(page, 3)).toBeFocused();
  await yearChoice(page).focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expectPeriod(page, fixture, 2026, 11);
  expect(page.url()).toBe(originalUrl);
  expect(await profile(page)).toEqual(originalProfile);
  expect(await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))).toEqual(storage);
  expect(requests).toEqual([]);
});

test('an explicit refresh keeps the selected period and does not take focus from the year selector', async ({ page }) => {
  await setup(page);
  await refreshTo(page, fixture);
  await yearChoice(page).selectOption('2025');
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  let calls = 0;
  await page.unroute('**/api/growth');
  await page.route('**/api/growth', async (route) => { calls += 1; await gate; await route.fulfill({ json: sameYears }); });
  await retry(page).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => calls).toBe(1);
  await expect(retry(page)).toBeDisabled();
  await expectPeriod(page, fixture, 2025, 12);
  await yearChoice(page).focus();
  release();
  await expect(page.locator('#growth-status time')).toHaveAttribute('datetime', sameYears.capturedAt);
  await expectPeriod(page, sameYears, 2025, 12);
  await expect(yearChoice(page)).toBeFocused();
  expect(calls).toBe(1);
  await expectComplete(page, sameYears);
});

test('empty and unavailable snapshots do not invent a dial, while glint-only records still have real months', async ({ page }) => {
  await setup(page);
  await refreshTo(page, fixture);
  await refreshTo(page, empty);
  await expect(dial(page)).toHaveCount(0);
  await expect(page.locator('.growth__entries a')).toHaveCount(0);
  await expect(page.locator('#growth-title')).toHaveText('第一圈年轮，留给下一次灵感');
  await expectComplete(page, empty);
  await installRefresh(page, 'unavailable');
  await retry(page).click();
  await expect(page.locator('#growth-title')).toHaveText('小树的年轮暂时合上了');
  await expect(dial(page)).toHaveCount(0);
  await expect(page.locator('.growth__entries a, #growth-status time')).toHaveCount(0);
  await expect.poll(async () => (await profile(page))?.subjectOf ?? null).toBe(null);
  await expect(page.locator('body')).not.toContainText('__private_season_reason__');
  const glintsOnly = { ...fixture, capturedAt: '2026-11-28T14:20:30.000Z', articles: [] };
  await refreshTo(page, glintsOnly);
  await expectPeriod(page, glintsOnly, 2026, 11);
  await expect(dial(page).locator('.growth-dial__bar')).toHaveCount(2);
  await expectComplete(page, glintsOnly);
});

for (const dark of [false, true]) {
  test(`${dark ? 'dark' : 'light'} long bilingual records fit 320, 390 and 1280px with 44px targets`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await setup(page, dark);
    const long: PublicGrowthSnapshot = {
      ...fixture, capturedAt: '2026-11-28T15:20:30.000Z',
      articles: fixture.articles.map((entry) => ({ ...entry, articleTitle: entry.articleTitle + '把很长很长的中文故事留在这里UnbrokenCreativeSeasonNotebook'.repeat(5) })),
      glints: fixture.glints.map((entry) => ({ ...entry, title: entry.title + '一点点微光也可以照亮很远很远的路UnbrokenLightAndMemories'.repeat(5) })),
    };
    await refreshTo(page, long);
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const month of [11, 2]) {
        await monthChoice(page, month).click();
        await expectPeriod(page, long, 2026, month);
        const bounds = await dial(page).evaluate((root) => {
          const viewport = document.documentElement.clientWidth;
          const targets = [...root.querySelectorAll('button,select,a')].map((node) => {
            const box = node.getBoundingClientRect();
            return { name: node.getAttribute('aria-label') || node.textContent, width: box.width, height: box.height, left: box.left, right: box.right };
          });
          const card = root.getBoundingClientRect();
          const overflow = [...document.querySelectorAll('main *')].flatMap((node) => {
            const box = node.getBoundingClientRect();
            return box.right > viewport + 1 ? [{ class: node.className, right: box.right }] : [];
          }).slice(0, 12);
          return { viewport, pageWidth: document.documentElement.scrollWidth, card: { left: card.left, right: card.right }, targets, overflow };
        });
        expect(bounds.pageWidth, JSON.stringify(bounds.overflow)).toBeLessThanOrEqual(bounds.viewport + 1);
        expect(bounds.card.left).toBeGreaterThanOrEqual(0);
        expect(bounds.card.right).toBeLessThanOrEqual(bounds.viewport + 1);
        for (const target of bounds.targets) {
          expect(target.width, target.name || '').toBeGreaterThanOrEqual(44);
          expect(target.height, target.name || '').toBeGreaterThanOrEqual(44);
          expect(target.left, target.name || '').toBeGreaterThanOrEqual(0);
          expect(target.right, target.name || '').toBeLessThanOrEqual(bounds.viewport + 1);
        }
      }
    }
  });
}

const linkBoxes = (page: Page) => preview(page).evaluateAll((links) => links.map((link) => {
  const box = link.getBoundingClientRect();
  return { href: link.getAttribute('href'), x: box.x + scrollX, y: box.y + scrollY, width: box.width, height: box.height };
}));
const holdInk = async (page: Page, month: number) => {
  await monthChoice(page, month).click();
  const active = await dial(page).locator('.growth-dial__ink').evaluate((node) => {
    const animation = node.getAnimations().find((item) => item.playState === 'running');
    if (!animation?.effect) return false;
    // Keep the genuine CSS animation alive so natural expiry cannot conceal a failed live cancellation.
    animation.effect.updateTiming({ duration: 60_000 });
    return animation.playState === 'running';
  });
  expect(active).toBe(true);
};
const expectStopped = async (page: Page, before: Awaited<ReturnType<typeof linkBoxes>>) => {
  // Read immediately: no polling or delay that could let the animation finish by itself.
  const state = await dial(page).evaluate((root) => ({
    running: root.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running').map((animation) => animation.id),
    ink: getComputedStyle(root.querySelector('.growth-dial__ink')!).animationName,
    arrows: [...root.querySelectorAll('.growth-dial__entry-arrow')].map((node) => ({ transition: getComputedStyle(node).transitionDuration, transform: getComputedStyle(node).transform })),
  }));
  expect(state.running).toEqual([]);
  expect(state.ink).toBe('none');
  for (const arrow of state.arrows) {
    expect(arrow.transition.split(',').every((duration) => parseFloat(duration) <= 0.00001)).toBe(true);
    expect(arrow.transform).toBe('none');
  }
  const after = await linkBoxes(page);
  expect(after.map((link) => link.href)).toEqual(before.map((link) => link.href));
  for (const [index, link] of after.entries()) {
    for (const key of ['x', 'y', 'width', 'height'] as const) expect(link[key]).toBeCloseTo(before[index]![key], 1);
  }
};

test('system reduction, site gentle mode and ambient pause cancel active ink immediately without moving links', async ({ page }) => {
  await setup(page, false, true);
  await refreshTo(page, fixture);
  await holdInk(page, 8);
  const systemBoxes = await linkBoxes(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expectStopped(page, systemBoxes);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await holdInk(page, 11);
  await page.getByRole('button', { name: '主题与设置', exact: true }).click();
  const settings = page.getByRole('dialog', { name: '设置' });
  await expect(settings).toBeVisible();
  const gentleBoxes = await linkBoxes(page);
  await settings.getByRole('radio', { name: '柔和', exact: true }).click();
  await expectStopped(page, gentleBoxes);
  await settings.getByRole('radio', { name: '完整', exact: true }).click();
  await settings.getByRole('button', { name: '关闭设置' }).click();
  await holdInk(page, 8);
  const pause = page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('button', { name: '暂停环境动效', exact: true });
  await pause.scrollIntoViewIfNeeded();
  const pausedBoxes = await linkBoxes(page);
  await pause.click();
  await expectStopped(page, pausedBoxes);
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
});

test.describe('season dial without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('default reading and complete history stay usable through native anchors and detail links', async ({ page, request }) => {
    const snapshot = await (await request.get('/api/growth')).json() as PublicGrowthSnapshot;
    const { year, month } = newest(snapshot);
    const response = await page.goto('/about');
    expect(response?.status()).toBe(200);
    await expectPeriod(page, snapshot, year, month);
    await expect(yearChoice(page)).toBeDisabled();
    for (const button of await months(page).all()) await expect(button).toBeDisabled();
    expect(await dial(page).locator('noscript').textContent()).toContain('完整创作记录可在下方年轮中直接浏览');
    await expect(page.locator('.growth__entries a')).toHaveCount(snapshot.articles.length + snapshot.glints.length);
    expect((await profile(page))?.subjectOf?.variableMeasured.slice(0, 2).map((metric) => metric.value)).toEqual([snapshot.articles.length, snapshot.glints.length]);
    const jump = dial(page).locator('.growth-dial__jump');
    const target = `#growth-month-${year}-${String(month).padStart(2, '0')}`;
    await expect(jump).toHaveAttribute('href', target);
    await jump.click();
    await expect(page).toHaveURL((url) => url.hash === target);
    await expect(page.locator(target)).toBeInViewport();
    await expect(page.locator(target)).toBeFocused();
    expect(await page.locator(target).evaluate((node) => node.getBoundingClientRect().top)).toBeGreaterThanOrEqual(90);
    const detail = preview(page).first();
    const href = (await detail.getAttribute('href'))!;
    await detail.click();
    await expect(page).toHaveURL((url) => url.pathname === new URL(href, url.origin).pathname);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});
