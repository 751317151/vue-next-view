import { expect, test, type Page } from '@playwright/test';
import type { PublicGrowthSnapshot } from '../../src/types/growth';

interface GrowthDataset {
  '@type': string;
  dateModified: string;
  description: string;
  variableMeasured: Array<{ name: string; value: number }>;
}
interface GrowthProfile {
  '@type': string;
  mainEntity: { '@type': string; name: string };
  subjectOf?: GrowthDataset;
}

const area = (page: Page) => page.locator('.about__growth');
const retry = (page: Page) => area(page).locator('.growth-receipt__retry');
const receipt = (page: Page) => page.locator('#growth-status');
const errorsByPage = new WeakMap<Page, string[]>();
const mixed: PublicGrowthSnapshot = {
  capturedAt: '2026-11-26T13:24:35.000Z',
  articles: [{ id: 821, slug: '星光-札记', articleTitle: '把很长很长的一页星光，折成可以带走的小纸船', createTime: '2026-11-20', category: '创意实验', wordCount: 1234 }],
  glints: [{ id: 822, slug: '窗边的小灯', title: '窗边的小灯', date: '2026-11-21', emoji: '🕯️', path: '/glints/' + encodeURIComponent('窗边的小灯') }],
};
const glintsOnly: PublicGrowthSnapshot = { ...mixed, capturedAt: '2026-11-26T14:25:36.000Z', articles: [] };
const empty: PublicGrowthSnapshot = { capturedAt: '2026-11-26T15:26:37.000Z', articles: [], glints: [] };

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
    sessionStorage.setItem('mochi-companion-hidden', '1');
  }, { dark, fullMotion });
  const response = await page.goto('/about');
  expect(response?.status()).toBe(200);
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  await expect(retry(page)).toBeEnabled();
  return response!;
};
const profile = async (page: Page): Promise<GrowthProfile | undefined> => {
  const nodes = (await page.locator('script[type="application/ld+json"]').allTextContents()).flatMap((text) => {
    const value = JSON.parse(text);
    return Array.isArray(value) ? value : value['@graph'] || [value];
  });
  return nodes.find((node) => node['@type'] === 'ProfilePage');
};
const expectSnapshot = async (page: Page, value: PublicGrowthSnapshot) => {
  const words = value.articles.reduce((sum, article) => sum + article.wordCount, 0);
  const total = value.articles.length + value.glints.length;
  await expect(receipt(page).locator('time')).toHaveAttribute('datetime', value.capturedAt);
  await expect(receipt(page)).toContainText(value.capturedAt.slice(0, 16).replace('T', ' '));
  await expect(receipt(page)).toContainText('UTC');
  await expect.poll(async () => (await profile(page))?.subjectOf).toMatchObject({
    '@type': 'Dataset', dateModified: value.capturedAt,
    variableMeasured: [
      { name: '文章数', value: value.articles.length },
      { name: '微光数', value: value.glints.length },
      { name: '正文字数', value: words },
    ],
  });
  expect((await profile(page))?.subjectOf?.description).toContain('公开 ' + value.articles.length + ' 篇文章、' + value.glints.length + ' 条短记');
  if (total) {
    await expect(page.locator('.about__grown b')).toHaveText(String(total));
    await expect(area(page).locator('.growth__figures dd')).toHaveText([
      String(value.articles.length), String(value.glints.length), (words / 1000).toFixed(1) + 'k 字',
      String(new Set(value.articles.map((article) => article.category).filter(Boolean)).size),
    ]);
  } else {
    await expect(page.locator('.about__grown')).toHaveCount(0);
    await expect(area(page).locator('.growth')).toHaveCount(0);
    await expect(page.locator('#growth-title')).toHaveText('还没有公开的文章或短记');
  }
};

/** Initial HTML/payload stays real; intercept only an explicit refresh. */
const installRefresh = async (page: Page, value: PublicGrowthSnapshot | 'unavailable') => {
  await page.unroute('**/api/growth');
  await page.route('**/api/growth', (route) => value === 'unavailable'
    ? route.fulfill({ status: 503, json: { statusCode: 503, message: '__private_growth_reason__' } })
    : route.fulfill({ json: value }));
};
const refreshTo = async (page: Page, value: PublicGrowthSnapshot) => {
  await installRefresh(page, value);
  await retry(page).click();
  await expectSnapshot(page, value);
};
const expectUnavailable = async (page: Page) => {
  await expect(page.locator('#growth-title')).toHaveText('公开统计暂时不可用');
  await expect(receipt(page)).toContainText('统计加载失败，可以重试');
  await expect(retry(page)).toHaveAccessibleName('重试统计');
  await expect(page.locator('.growth-rest__archive')).toHaveAttribute('href', '/archive');
  expect((await page.locator('.growth-rest__archive').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(page.locator('.about__grown, .growth__figures, .growth__rings')).toHaveCount(0);
  await expect(receipt(page).locator('time')).toHaveCount(0);
  await expect.poll(async () => (await profile(page))?.subjectOf ?? null).toBe(null);
  await expect(page.locator('.about__intro')).toContainText('前端工程师');
  await expect(page.locator('.about__values')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('__private_growth_reason__');
};

test('about profile links connect current work and production notes', async ({ page }) => {
  await setup(page);
  const now = page.locator('.about__links a[href="/now"]');
  const colophon = page.locator('.about__links a[href="/colophon"]');
  await expect(now).toHaveText('最近在做 ↗');
  await expect(colophon).toHaveText('制作说明 ✎');
  for (const link of [now, colophon]) {
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await now.click();
  await expect(page).toHaveURL(/\/now$/);
  await expect(page.locator('#main-content h1')).toHaveText('最近在做');
});

test('unavailable public statistics offer a working archive exit', async ({ page }) => {
  await setup(page);
  await installRefresh(page, 'unavailable');
  await retry(page).click();
  await expectUnavailable(page);
  await page.locator('.growth-rest__archive').click();
  await expect(page).toHaveURL(/\/archive$/);
  await expect(page.locator('#main-content h1')).toHaveText('文章归档');
});

test('real initial HTML keeps its count, UTC receipt and Dataset on the same snapshot', async ({ page, request }) => {
  const response = await setup(page);
  const html = await response.text();
  const initial = await page.evaluate((html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const nodes = [...doc.querySelectorAll('script[type="application/ld+json"]')].flatMap((node) => {
      const value = JSON.parse(node.textContent || 'null');
      return Array.isArray(value) ? value : value?.['@graph'] || [value];
    });
    return {
      profile: nodes.find((node) => node?.['@type'] === 'ProfilePage'),
      time: doc.querySelector('#growth-status time')?.getAttribute('datetime'),
      badge: doc.querySelector('.about__grown b')?.textContent,
      figures: [...doc.querySelectorAll('.growth__figures dd')].map((node) => node.textContent),
    };
  }, html);
  const dataset = initial.profile.subjectOf as GrowthDataset;
  expect(dataset['@type']).toBe('Dataset');
  expect(initial.time).toBe(dataset.dateModified);
  const measurements = Object.fromEntries(dataset.variableMeasured.map((metric) => [metric.name, metric.value]));
  const total = measurements['文章数'] + measurements['微光数'];
  expect(initial.badge).toBe(total ? String(total) : undefined);
  if (total) expect(initial.figures.slice(0, 3)).toEqual([String(measurements['文章数']), String(measurements['微光数']), (measurements['正文字数'] / 1000).toFixed(1) + 'k 字']);
  expect((await profile(page))?.subjectOf).toEqual(dataset);
  await expect(receipt(page).locator('time')).toHaveAttribute('datetime', dataset.dateModified);
  const api = await request.get('/api/growth');
  expect(api.status()).toBe(200);
  expect(api.headers()['cache-control']).toContain('no-store');
  const snapshot = await api.json() as PublicGrowthSnapshot;
  expect(snapshot.articles.length).toBe(measurements['文章数']);
  expect(snapshot.glints.length).toBe(measurements['微光数']);
  expect(snapshot.articles.reduce((sum, article) => sum + article.wordCount, 0)).toBe(measurements['正文字数']);
});

test('refresh changes the whole snapshot, keeps glint-only rings, and distinguishes empty from unavailable', async ({ page }) => {
  await setup(page);
  await refreshTo(page, mixed);
  await expect(area(page).locator('.growth__entries a').first()).toHaveAttribute('href', '/article/' + encodeURIComponent(mixed.articles[0].slug));
  await refreshTo(page, glintsOnly);
  await expect(area(page).locator('.growth__entries a')).toHaveCount(1);
  await expect(area(page).locator('.growth__entries a')).toHaveAttribute('href', glintsOnly.glints[0].path);
  await refreshTo(page, empty);
  await installRefresh(page, 'unavailable');
  await retry(page).click();
  await expectUnavailable(page);
  await refreshTo(page, mixed);
  await expect(page.locator('.growth-rest')).toHaveCount(0);
});

test('a failed refresh removes stale counts and structured statistics, then keyboard retry restores them', async ({ page }) => {
  await setup(page);
  await refreshTo(page, mixed);
  await installRefresh(page, 'unavailable');
  await retry(page).focus();
  await page.keyboard.press('Enter');
  await expectUnavailable(page);
  await expect(retry(page)).toBeFocused();
  await installRefresh(page, glintsOnly);
  await page.keyboard.press('Enter');
  await expectSnapshot(page, glintsOnly);
  await expect(retry(page)).toBeFocused();
});

const holdRefresh = async (page: Page, value = mixed) => {
  let release!: () => void;
  let complete!: () => void;
  let calls = 0;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const done = new Promise<void>((resolve) => { complete = resolve; });
  await page.unroute('**/api/growth');
  await page.route('**/api/growth', async (route) => {
    calls += 1;
    await gate;
    try { await route.fulfill({ json: value }); } finally { complete(); }
  });
  return { calls: () => calls, release: async () => { release(); await done; } };
};

test('pending refresh has one request, retains the last valid snapshot, and returns keyboard focus', async ({ page }) => {
  await setup(page);
  await refreshTo(page, glintsOnly);
  const pending = await holdRefresh(page);
  await retry(page).focus();
  await page.keyboard.press('Enter');
  await expect.poll(pending.calls).toBe(1);
  await expect(retry(page)).toBeDisabled();
  await expect(receipt(page)).toContainText('正在读取公开统计…');
  await expect(receipt(page).locator('time')).toHaveAttribute('datetime', glintsOnly.capturedAt);
  await expect(area(page).locator('[aria-busy=true]')).toHaveCount(1);
  await expect(page.locator('.about__grown b')).toHaveText('1');
  expect((await profile(page))?.subjectOf?.dateModified).toBe(glintsOnly.capturedAt);
  await page.keyboard.press('Enter');
  expect(pending.calls()).toBe(1);
  await pending.release();
  await expectSnapshot(page, mixed);
  await expect(retry(page)).toBeFocused();
});

test('a completed refresh does not take focus back from another link', async ({ page }) => {
  await setup(page);
  const pending = await holdRefresh(page);
  await retry(page).focus();
  await page.keyboard.press('Enter');
  await expect(retry(page)).toBeDisabled();
  const link = page.locator('.about__links a').first();
  await link.focus();
  await pending.release();
  await expectSnapshot(page, mixed);
  await expect(link).toBeFocused();
});

test('a late refresh after navigation cannot replace the next page metadata or notice', async ({ page }) => {
  await setup(page);
  const pending = await holdRefresh(page);
  await retry(page).click();
  await expect(retry(page)).toBeDisabled();
  await page.locator('.about__links a[href="/subscribe"]').click();
  await expect(page).toHaveURL(/\/subscribe\/?$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('星光投递所');
  await pending.release();
  await expect(page.locator('.about__growth, #growth-status')).toHaveCount(0);
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\/subscribe$/);
  await expect.poll(() => profile(page)).toBe(undefined);
});

for (const { width, dark } of [{ width: 320, dark: true }, { width: 390, dark: false }, { width: 1280, dark: false }]) {
  test(String(width) + 'px ' + (dark ? 'dark' : 'light') + ' states keep paper cards and 44px retry inside the viewport', async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await setup(page, dark);
    for (const value of [mixed, glintsOnly, empty, 'unavailable'] as const) {
      await installRefresh(page, value);
      await retry(page).click();
      if (value === 'unavailable') await expectUnavailable(page);
      else await expectSnapshot(page, value);
      const bounds = await area(page).evaluate((root) => {
        const rect = root.querySelector('button')!.getBoundingClientRect();
        return {
          viewport: document.documentElement.clientWidth, width: document.documentElement.scrollWidth, height: rect.height,
          outside: [...root.querySelectorAll('button,a,section')].filter((node) => { const box = node.getBoundingClientRect(); return box.width && (box.left < 0 || box.right > document.documentElement.clientWidth + 1); }).map((node) => node.className),
        };
      });
      expect(bounds.width).toBeLessThanOrEqual(bounds.viewport + 1);
      expect(bounds.outside).toEqual([]);
      expect(bounds.height).toBeGreaterThanOrEqual(44);
    }
  });
}

test('system and site reduced-motion preferences stop the unfolding paper and pending seed live', async ({ page }) => {
  await setup(page, false, true);
  await refreshTo(page, empty);
  const pending = await holdRefresh(page);
  await retry(page).click();
  const seed = page.locator('.growth-rest__seed--pending');
  await expect(seed).toBeVisible();
  expect(await seed.evaluate((node) => getComputedStyle(node).animationName)).not.toBe('none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const selector of ['.growth-rest', '.growth-rest__seed', '.growth-receipt__retry']) {
    const styles = await page.locator(selector).evaluate((node) => ({ animation: getComputedStyle(node).animationName, transition: getComputedStyle(node).transitionDuration }));
    expect(styles.animation).toBe('none');
    // The global motion policy keeps 0.01ms transitions for lifecycle events.
    expect(styles.transition.split(',').every((value) => parseFloat(value) <= 0.00001)).toBe(true);
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => document.documentElement.classList.add('bs-reduced-motion'));
  expect(await seed.evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
  expect(await page.locator('.growth-rest').evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
  await pending.release();
  await expectSnapshot(page, mixed);
});

test('ambient pause holds the pending growth-seed sway without interrupting its refresh', async ({ page }) => {
  await setup(page, false, true);
  await refreshTo(page, empty);
  const pending = await holdRefresh(page);
  await retry(page).click();
  const seed = page.locator('.growth-rest__seed--pending');
  await expect(seed).toBeVisible();
  await expect.poll(pending.calls).toBe(1);
  await expect(seed).toHaveCSS('animation-play-state', 'running');

  await page.getByRole('button', { name: '打开菜单', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: /生活倒影/ });
  const pause = drawer.getByRole('button', { name: '暂停环境动效', exact: true });
  await pause.click();
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveClass(/bs-motion-paused/);
  await expect(seed).toHaveCSS('animation-play-state', 'paused');
  await expect(retry(page)).toBeDisabled();
  expect(pending.calls()).toBe(1);

  await pause.click();
  await expect(pause).toHaveAttribute('aria-pressed', 'false');
  await expect(seed).toHaveCSS('animation-play-state', 'running');
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await pending.release();
  await expectSnapshot(page, mixed);
});

test.describe('growth without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('renders crawlable statistics and the refresh form makes a native GET navigation', async ({ page }) => {
    await page.goto('/about');
    const initial = (await profile(page))?.subjectOf;
    expect(initial?.['@type']).toBe('Dataset');
    await expect(receipt(page).locator('time')).toHaveAttribute('datetime', initial!.dateModified);
    const form = area(page).locator('form');
    await expect(form).toHaveAttribute('action', '/about#growth-title');
    await expect(form).toHaveAttribute('method', 'get');
    await expect(retry(page)).toBeEnabled();
    const navigation = page.waitForEvent('request', (request) => request.isNavigationRequest() && new URL(request.url()).pathname === '/about');
    await retry(page).click();
    const request = await navigation;
    expect(request.method()).toBe('GET');
    await expect(page).toHaveURL(/\/about\/?\??#growth-title$/);
    await expect(page.locator('#growth-title')).toBeVisible();
    const current = (await profile(page))?.subjectOf;
    expect(current?.['@type']).toBe('Dataset');
    await expect(receipt(page).locator('time')).toHaveAttribute('datetime', current!.dateModified);
  });
});
