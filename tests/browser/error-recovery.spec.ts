import { expect, test, type Page, type Route } from '@playwright/test';
import { MAX_SEARCH_LENGTH } from '../../src/utils/search';

const missingPath = '/__lost-star-browser-contract__';
const articlePath = '/article/nuxt4-seo-checklist';
const sourcePath = '/search?q=Nuxt';
const recovery = (page: Page) => page.locator('main#main-content.recovery-page');
const encourage = (page: Page) => recovery(page).getByRole('button', { name: '给小星星一点鼓励', exact: true });
const retry = (page: Page) => recovery(page).getByRole('button', { name: '再试一次', exact: true });
const previous = (page: Page) => recovery(page).getByRole('link', { name: '回到刚才那一页', exact: true });
const hydrationErrors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  hydrationErrors.set(page, errors);
  page.on('console', (message) => {
    if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) errors.push(message.text());
  });
  page.on('pageerror', (error) => {
    if (/hydration/i.test(error.message)) errors.push(error.message);
  });
});

test.afterEach(async ({ page }) => {
  expect(hydrationErrors.get(page) || []).toEqual([]);
});

const setup = async (page: Page, options: { dark?: boolean; reduced?: boolean } = {}) => {
  await page.emulateMedia({ colorScheme: options.dark ? 'dark' : 'light', reducedMotion: 'no-preference' });
  await page.addInitScript((options) => {
    localStorage.setItem('blackstar-theme', options.dark ? 'dark' : 'light');
    localStorage.setItem('blackstar-motion', options.reduced ? 'reduced' : 'full');
    sessionStorage.setItem('mochi-companion-hidden', '1');
    (window as unknown as { __recoveryDocumentId: string }).__recoveryDocumentId = Math.random().toString(36);
  }, options);
};

const documentId = (page: Page) => page.evaluate(() => (window as unknown as { __recoveryDocumentId: string }).__recoveryDocumentId);
const expectError = async (page: Page, code: number, heading: string) => {
  await expect(recovery(page)).toBeVisible();
  await expect(recovery(page).getByRole('heading', { level: 1 })).toHaveText(heading);
  await expect(recovery(page)).toContainText(String(code));
  await expect(page).toHaveTitle(new RegExp(String(code)));
  await expect(page).toHaveTitle(new RegExp(heading));
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await expect(page.locator('body')).not.toContainText('__private_upstream_reason__');
  expect(await page.title()).not.toContain('__private_upstream_reason__');
};

/** Intercept only browser API requests: HTML and SSR rendering stay real. */
const failApi = async (page: Page, apiPath: string, status: number) => {
  let calls = 0;
  const normalizedPath = new URL(apiPath, 'http://localhost').pathname;
  const pattern = '**/api/**';
  const handler = async (route: Route) => {
    if (new URL(route.request().url()).pathname !== normalizedPath) return route.fallback();
    calls += 1;
    await route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify({ statusCode: status, statusMessage: '__private_upstream_reason__', message: '__private_upstream_reason__' }),
    });
  };
  await page.route(pattern, handler);
  return { calls: () => calls, restore: () => page.unroute(pattern, handler) };
};

/**
 * A static Cloudflare build serves detail data from optional prerender payloads,
 * so a healthy payload would bypass the API altogether. Fail only that detail
 * transport to exercise Nuxt's real API fallback, as on a dynamic/D1 build.
 * Source-page HTML/payloads and the application renderer remain untouched.
 */
const failDetailPayloadTransport = async (page: Page) => {
  const pattern = /\/(?:article|glints|categories|tags)\/[^/?]+\/_payload\.json(?:\?|$)/;
  const handler = (route: Route) => route.abort('failed');
  await page.route(pattern, handler);
  return { restore: () => page.unroute(pattern, handler) };
};

const openArticleFailure = async (page: Page, status: number) => {
  const payload = await failDetailPayloadTransport(page);
  const failure = await failApi(page, '/api/articles/nuxt4-seo-checklist', status);
  await page.goto(sourcePath);
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  const before = await documentId(page);
  await page.locator('a.search-slip__link[href="' + articlePath + '"]').first().click();
  await expect(page).toHaveURL((url) => url.pathname === articlePath);
  await expect.poll(failure.calls).toBeGreaterThan(0);
  expect(await documentId(page)).toBe(before);
  return {
    calls: failure.calls,
    restore: async () => { await failure.restore(); await payload.restore(); },
  };
};

test('raw SSR keeps unknown routes and all missing content types at HTTP 404 with safe error metadata', async ({ request }) => {
  const home = await request.get('/');
  expect(home.status()).toBe(200);
  const homeTitle = (await home.text()).match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  for (const path of [missingPath, '/article/__missing-recovery-story__', '/glints/__missing-recovery-glint__', '/categories/__missing-recovery-room__', '/tags/__missing-recovery-tag__']) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
    const html = await response.text();
    const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
    expect(title, path).toContain('404');
    expect(title, path).toContain('这条路好像走丢了');
    expect(title, path).not.toBe(homeTitle);
    expect(title, path).not.toContain('__missing-');
    expect(title, path).not.toContain('__lost-star');
    const robots = html.match(/<meta\b[^>]*\bname=["']robots["'][^>]*>/i)?.[0];
    expect(robots, path).toMatch(/\bcontent=["']noindex, nofollow["']/i);
    expect(html, path).toContain('recovery-page');
    expect(html, path).toContain('输入搜索词');
  }
});

test.describe('native exits without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('home and discovery exits are real links and the home link reaches a healthy SSR page', async ({ page }) => {
    const response = await page.goto(missingPath);
    expect(response?.status()).toBe(404);
    await expectError(page, 404, '这条路好像走丢了');
    await expect(recovery(page)).toHaveAttribute('tabindex', '-1');
    await expect(recovery(page).getByRole('link', { name: '翻翻故事归档', exact: true })).toHaveAttribute('href', '/archive');
    await expect(recovery(page).getByRole('link', { name: '看看小小微光', exact: true })).toHaveAttribute('href', '/glints');
    await expect(encourage(page)).toBeDisabled();
    await expect(previous(page)).toHaveCount(0);
    await expect(retry(page)).toHaveCount(0);
    const home = recovery(page).getByRole('link', { name: '回到首页', exact: true });
    await expect(home).toHaveAttribute('href', '/');
    const destination = new URL('/', page.url()).href;
    await home.click();
    await expect(page).toHaveURL(destination);
    await expect(page.locator('.home')).toBeVisible();
    await expect(recovery(page)).toHaveCount(0);
  });

  test('the labelled GET form actually searches and preserves its shared input limit', async ({ page }) => {
    await page.goto(missingPath);
    const input = recovery(page).getByLabel('输入搜索词', { exact: true });
    await expect(input).toHaveAttribute('type', 'search');
    await expect(input).toHaveAttribute('name', 'q');
    await expect(input).toHaveAttribute('maxlength', String(MAX_SEARCH_LENGTH));
    await expect(input.locator('xpath=ancestor::form')).toHaveAttribute('method', /get/i);
    await expect(input.locator('xpath=ancestor::form')).toHaveAttribute('action', '/search');
    await input.fill('Nuxt');
    await recovery(page).getByRole('button', { name: '开始搜索', exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/search' && url.searchParams.get('q') === 'Nuxt');
    await expect(page.locator('.search-office h1')).toContainText('站内搜索');
    await expect(page.locator('.search-slip').filter({ hasText: 'Nuxt 4 上线前' }).first()).toBeVisible();
    await expect(recovery(page)).toHaveCount(0);
  });
});

test('encouragement is a reversible local delight, without requests, navigation or a false repair receipt', async ({ page }) => {
  await setup(page);
  await page.goto(missingPath);
  await expectError(page, 404, '这条路好像走丢了');
  await expect(encourage(page)).toBeEnabled();
  const before = await documentId(page);
  const url = page.url();
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.isNavigationRequest() || new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url());
  });
  await expect(encourage(page)).toHaveAttribute('aria-pressed', 'false');
  await encourage(page).click();
  await expect(encourage(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(recovery(page).locator('.lost-sprite')).toHaveClass(/is-cheered/);
  const status = recovery(page).getByRole('status');
  await expect(status).not.toBeEmpty();
  await expect(status).not.toContainText(/已恢复|已修复|已解决|错误已消失|页面已正常/);
  await encourage(page).click();
  await expect(encourage(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(recovery(page).locator('.lost-sprite')).not.toHaveClass(/is-cheered/);
  expect(page.url()).toBe(url);
  expect(await documentId(page)).toBe(before);
  expect(requests).toEqual([]);
});

for (const viewport of [{ width: 320, height: 740 }, { width: 844, height: 320 }, { width: 1440, height: 900 }]) {
  test('the recovery paper fits ' + viewport.width + '×' + viewport.height + ' and keeps its form keyboard usable', async ({ page }) => {
    await page.setViewportSize(viewport);
    await setup(page, { dark: viewport.width === 320, reduced: true });
    await page.goto(missingPath);
    await expect(encourage(page)).toBeEnabled();
    const input = recovery(page).getByLabel('输入搜索词', { exact: true });
    const submit = recovery(page).getByRole('button', { name: '开始搜索', exact: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    for (const control of [input, submit, encourage(page), recovery(page).getByRole('link', { name: '回到首页', exact: true })]) {
      await expect(control).toBeVisible();
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
      expect(box!.height).toBeGreaterThanOrEqual(40);
    }
    await input.focus();
    await page.keyboard.press('Tab');
    await expect(submit).toBeFocused();
    expect(await submit.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe('none');
    await encourage(page).focus();
    await page.keyboard.press('Space');
    await expect(encourage(page)).toHaveAttribute('aria-pressed', 'true');
    if (viewport.width === 320) await expect(page.locator('html')).toHaveClass(/bs-dark/);
  });
}

test('a real same-site router history offers a native return to the previous search', async ({ page }) => {
  await setup(page);
  await openArticleFailure(page, 404);
  await expect(previous(page)).toHaveAttribute('href', sourcePath);
  await previous(page).click();
  await expect(page).toHaveURL((url) => url.pathname === '/search' && url.searchParams.get('q') === 'Nuxt');
  await expect(page.locator('.search-office h1')).toContainText('站内搜索');
});

test('external, scheme-relative, backslash and self history cannot become a previous-page link', async ({ page }) => {
  await setup(page);
  await page.addInitScript((missingPath) => {
    if (location.pathname !== missingPath) return;
    const candidate = new URLSearchParams(location.search).get('back');
    history.replaceState({ ...history.state, back: candidate === 'self' ? location.pathname + location.search : candidate }, '', location.href);
  }, missingPath);
  await page.goto('/archive');
  for (const candidate of ['https://evil.example/story', '//evil.example/story', '/\\evil.example/story', '\\\\evil.example/story', 'javascript:alert(1)', 'self', '']) {
    await page.goto(missingPath + '?back=' + encodeURIComponent(candidate), { referer: 'https://evil.example/pretend-previous' });
    await expect(encourage(page)).toBeEnabled();
    expect(await page.evaluate(() => history.length)).toBeGreaterThan(1);
    await expect(previous(page)).toHaveCount(0);
    await expect(recovery(page).getByRole('link', { name: '回到首页', exact: true })).toHaveAttribute('href', '/');
  }
});

const runningAnimations = (page: Page) => recovery(page).evaluate((root) => root.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running' || animation.pending).length);

test('a saved reduced-motion preference stops the recovery page and sprite animations', async ({ page }) => {
  await setup(page, { reduced: true });
  await page.goto(missingPath);
  await expect(encourage(page)).toBeEnabled();
  await expect(page.locator('html')).toHaveClass(/bs-reduced-motion/);
  await encourage(page).click();
  await expect.poll(() => runningAnimations(page)).toBe(0);
  expect(await recovery(page).locator('.lost-sprite__body').evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
});

test('live system and site reduced-motion changes stop and resume the same decorative sprite', async ({ page }) => {
  await setup(page);
  await page.goto(missingPath);
  await expect(encourage(page)).toBeEnabled();
  await expect.poll(() => runningAnimations(page)).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => runningAnimations(page)).toBe(0);
  await encourage(page).click();
  await expect.poll(() => runningAnimations(page)).toBe(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(() => runningAnimations(page)).toBeGreaterThan(0);
  // The error document has no settings sheet; this is the central class emitted
  // by useAppearance.setMotion, so test the page's live CSS response directly.
  await page.evaluate(() => document.documentElement.classList.add('bs-reduced-motion'));
  await expect.poll(() => runningAnimations(page)).toBe(0);
  await page.evaluate(() => document.documentElement.classList.remove('bs-reduced-motion'));
  await expect.poll(() => runningAnimations(page)).toBeGreaterThan(0);
});

for (const [code, heading] of [[503, '服务器打了个小盹'], [403, '这扇门暂时打不开'], [429, '星星邮路有点拥挤'], [410, '这颗星星已经迁居']] as const) {
  test('a real article client navigation preserves API ' + code + ' instead of relabelling it 404', async ({ page }) => {
    await setup(page);
    await openArticleFailure(page, code);
    await expectError(page, code, heading);
    if (code === 503 || code === 429) await expect(retry(page)).toBeEnabled();
    else await expect(retry(page)).toHaveCount(0);
  });
}

for (const resource of [
  { source: '/glints', link: '.glint__open-page', prefix: '/api/glints/', switchView: true },
  { source: '/categories', link: '.room', prefix: '/api/categories/', switchView: false },
  { source: '/tags', link: '.tag-pill', prefix: '/api/tags/', switchView: false },
]) {
  test(resource.source + ' detail keeps its API outage distinct from a missing resource', async ({ page }) => {
    await setup(page);
    await failDetailPayloadTransport(page);
    await page.goto(resource.source);
    await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
    if (resource.switchView) await page.getByRole('button', { name: '纸带清单', exact: true }).click();
    const link = page.locator(resource.link).first();
    const path = await link.getAttribute('href');
    expect(path).toBeTruthy();
    const slug = path!.split('/').filter(Boolean).at(-1)!;
    const failure = await failApi(page, resource.prefix + slug, 503);
    await link.click();
    await expectError(page, 503, '服务器打了个小盹');
    expect(failure.calls()).toBeGreaterThan(0);
  });
}

for (const resource of [{ source: '/categories', link: '.room' }, { source: '/tags', link: '.tag-pill' }]) {
  test(resource.source + ' cannot render an article-list failure as an empty successful collection', async ({ page }) => {
    await setup(page);
    await failDetailPayloadTransport(page);
    await page.goto(resource.source);
    await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
    const failure = await failApi(page, '/api/articles', 503);
    await page.locator(resource.link).first().click();
    await expectError(page, 503, '服务器打了个小盹');
    expect(failure.calls()).toBeGreaterThan(0);
  });
}

test('retry performs a real hard reload and healthy article SEO replaces the transient error metadata', async ({ page }) => {
  await setup(page);
  const failure = await openArticleFailure(page, 503);
  await expectError(page, 503, '服务器打了个小盹');
  await expect(retry(page)).toBeEnabled();
  const before = await documentId(page);
  await failure.restore();
  const navigation = page.waitForResponse((response) => response.request().isNavigationRequest() && new URL(response.url()).pathname === articlePath);
  await retry(page).click();
  expect((await navigation).status()).toBe(200);
  await expect(page.locator('.reading h1')).toContainText('Nuxt 4 上线前');
  await expect(page).toHaveTitle(/Nuxt 4 上线前/);
  await expect(page).not.toHaveTitle(/503|服务器打了个小盹/);
  await expect(recovery(page)).toHaveCount(0);
  expect(await documentId(page)).not.toBe(before);
  const robots = await page.locator('meta[name="robots"]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('content') || ''));
  expect(robots.every((content) => !/noindex/i.test(content))).toBe(true);
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(articlePath + '/?$'));
});
