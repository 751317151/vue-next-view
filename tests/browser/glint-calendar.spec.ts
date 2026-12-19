import { devices, expect, test, type Page } from '@playwright/test';
import type { PublicGlint } from '../../nuxt/types/public';

test.setTimeout(60_000);
test.use({ ...devices['Desktop Chrome'], viewport: { width: 1280, height: 1000 } });

const makeGlint = (id: number, date: string, title: string, extra: Partial<PublicGlint> = {}): PublicGlint => ({
  id, date, title, slug: 'calendar-light-' + id, emoji: '✦',
  body: '一小页普通日常。', html: '<p>一小页普通日常。</p>',
  summary: '把这一天慢慢收好。', text: '这是一段没有摘要时仍然可以读到的日常。', ...extra,
});
const fixture = [
  makeGlint(9701, '2026-11-06', '同一天的第一束光'),
  makeGlint(9702, '2026-11-08', '只有一束光的日子'),
  makeGlint(9703, '2026-11-06', '把这一天长长地写下来与UnbrokenDaylight'.repeat(5), { summary: '' }),
  makeGlint(9704, '2026-11-06', '同一天的另一束光', { slug: '中文 / # 日常', path: '/glints/calendar-canonical-destination' }),
  makeGlint(9705, '2026-10-31', '上一页日常'),
];
const destination = (glint: PublicGlint) => glint.path || '/glints/' + encodeURIComponent(glint.slug);
const stacked = (page: Page) => page.locator('.calendar-day--stacked');
const bundle = (page: Page) => page.locator('[id="glint-day:2026-11-06"]');
const errors = new WeakMap<Page, string[]>();
const openFixture = async (page: Page) => {
  await page.route('**/api/glints', (route) => route.fulfill({ json: fixture }));
  await page.route('**/_payload.json*', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/friend');
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/, { timeout: 30_000 });
  await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('link', { name: '微光', exact: true }).click();
  await expect(page.locator('.glint-calendar')).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  const messages: string[] = [];
  errors.set(page, messages);
  page.on('pageerror', (error) => messages.push(error.message));
  page.on('console', (message) => {
    if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) messages.push(message.text().split('\n')[0]!);
  });
  await page.addInitScript(() => {
    sessionStorage.setItem('mochi-companion-hidden', '1');
    localStorage.setItem('blackstar-theme', 'system');
    localStorage.setItem('blackstar-motion', 'full');
  });
});
test.afterEach(({ page }) => { expect(errors.get(page) || []).toEqual([]); });

test('a stacked date preserves every daily destination and a singleton still opens directly', async ({ page }) => {
  await openFixture(page);
  await expect(page.locator('.calendar-month__count')).toHaveText(['4 条短记', '1 条短记']);
  await expect(stacked(page)).toHaveAccessibleName('11 月 6 日 · 3 条短记，翻看这一天');
  await expect(stacked(page)).toHaveAttribute('href', '#glint-day:2026-11-06');
  await expect(bundle(page).getByRole('link')).toHaveText([
    /同一天的第一束光/, /把这一天长长地写下来/, /同一天的另一束光/,
  ]);
  for (const [index, record] of [fixture[0]!, fixture[2]!, fixture[3]!].entries()) {
    await expect(bundle(page).getByRole('link').nth(index)).toHaveAttribute('href', destination(record));
  }
  await expect(bundle(page)).toContainText(fixture[2]!.text);
  await expect(page.locator('.calendar-month__slips .calendar-slip')).toHaveCount(fixture.length);
  await expect(page.getByRole('link', { name: '11 月 8 日 · 只有一束光的日子', exact: true })).toHaveAttribute('href', destination(fixture[1]!));
});

test('keyboard arrival focuses the bundle and modified activation keeps the native date link', async ({ page }) => {
  await openFixture(page);
  await stacked(page).focus();
  await stacked(page).evaluate((link) => link.addEventListener('click', (event) => event.preventDefault(), { once: true }));
  await stacked(page).dispatchEvent('click', { ctrlKey: true, button: 0 });
  await expect(stacked(page)).toBeFocused();
  expect(new URL(page.url()).hash).toBe('');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#glint-day:2026-11-06$/);
  await expect(bundle(page)).toBeFocused();
  await expect(bundle(page)).toBeInViewport();
  await page.keyboard.press('Tab');
  await expect(bundle(page).getByRole('link').first()).toBeFocused();
  await expect(stacked(page)).toHaveClass(/is-active/);
  await page.keyboard.press('Tab');
  await expect(bundle(page).getByRole('link').nth(1)).toBeFocused();
});

test('a populated calendar keeps its daily route when page scripts stop executing', async ({ page }) => {
  await openFixture(page);
  await stacked(page).scrollIntoViewIfNeeded();
  // Disable page code after populating this fixture: native fragment navigation
  // must still work without the focus helper or any client state update.
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setScriptExecutionDisabled', { value: true });
  try {
    await stacked(page).click();
    await expect(page).toHaveURL(/#glint-day:2026-11-06$/);
    await expect(bundle(page)).toBeInViewport();
    await expect(bundle(page).getByRole('link')).toHaveCount(3);
  } finally {
    await session.send('Emulation.setScriptExecutionDisabled', { value: false });
    await session.detach();
  }
});

test('daily paper feedback is finite and live motion preferences stop it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openFixture(page);
  await stacked(page).click();
  const note = bundle(page).locator('.calendar-notes__bundle > li').first();
  await expect(note).toHaveCSS('animation-name', /^calendar-note-arrive/);
  await expect(note).toHaveCSS('animation-iteration-count', '1');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(note).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const preference of ['bs-reduced-motion', 'bs-motion-paused']) {
    await page.evaluate((name) => document.documentElement.classList.add(name), preference);
    await expect(note).toHaveCSS('animation-name', 'none');
    await page.evaluate((name) => document.documentElement.classList.remove(name), preference);
  }
});

test('320px daily bundles retain complete links and fit both paper themes', async ({ page }) => {
  await openFixture(page);
  await page.setViewportSize({ width: 320, height: 900 });
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await stacked(page).click();
    await expect(bundle(page)).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    for (const link of await bundle(page).getByRole('link').all()) {
      const rect = await link.boundingBox();
      expect(rect!.height).toBeGreaterThanOrEqual(44);
      expect(rect!.x).toBeGreaterThanOrEqual(0);
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(320);
    }
  }
});

test('a daily permalink survives direct hydration and still reaches its calendar page', async ({ page, request }) => {
  const records = await (await request.get('/api/glints')).json() as PublicGlint[];
  const date = records.at(-1)!.date;
  await page.goto('/glints#glint-day:' + date);
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/, { timeout: 30_000 });
  const day = page.locator('[id="glint-day:' + date + '"]');
  await expect(day).toBeInViewport();
  await expect(page.getByRole('button', { name: '拾光年历', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const top = await day.evaluate((element) => element.getBoundingClientRect().top);
  expect(top).toBeGreaterThan(60);
  expect(top).toBeLessThan(600);
});

test.describe('server-rendered calendar without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('all published notes and their civil dates arrive as native links', async ({ page, request }) => {
    const records = await (await request.get('/api/glints')).json() as PublicGlint[];
    const response = await page.goto('/glints');
    expect(response?.status()).toBe(200);
    await expect(page.locator('.calendar-month__slips .calendar-slip')).toHaveCount(records.length);
    for (const record of records) {
      const day = page.locator('[id="glint-day:' + record.date + '"]');
      await expect(day.locator('time')).toHaveAttribute('datetime', record.date);
      await expect(day.locator('a[href="' + destination(record) + '"]')).toContainText(record.title);
    }
  });
});
