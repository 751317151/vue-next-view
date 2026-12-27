import { expect, test, type Page } from '@playwright/test';

// Local production Worker assets can settle after the initial HTML arrives.
test.setTimeout(90_000);

declare global {
  interface Window {
    __postCopy: { writes: string[]; resolvers: Array<() => void> };
  }
}

const surface = (page: Page) => page.locator('.post-office');
const address = (page: Page) => page.getByLabel('生活倒影 · 文章与微光', { exact: true });
const copy = (page: Page) => page.getByRole('button', { name: '复制订阅地址', exact: true });
const status = (page: Page) => surface(page).getByRole('status');

const setup = async (page: Page, mode: 'success' | 'rejected' | 'missing' | 'pending' = 'success', dark = false) => {
  await page.addInitScript(({ mode, dark }) => {
    localStorage.setItem('blackstar-theme', dark ? 'dark' : 'light');
    sessionStorage.setItem('mochi-companion-hidden', '1');
    window.__postCopy = { writes: [], resolvers: [] };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: mode === 'missing' ? undefined : {
        writeText: (value: string) => {
          window.__postCopy.writes.push(value);
          if (mode === 'rejected') return Promise.reject(new DOMException('Denied', 'NotAllowedError'));
          if (mode === 'pending') return new Promise<void>((resolve) => window.__postCopy.resolvers.push(resolve));
          return Promise.resolve();
        },
      },
    });
  }, { mode, dark });
  await page.goto('/subscribe', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#subscribe-delivery-kit')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await expect(copy(page)).toBeEnabled();
};

test.describe('subscription without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('footer leads to a complete guide with a usable feed address and native letter', async ({ page, request }) => {
    await page.goto('/');
    await page.locator('footer').getByRole('link', { name: '订阅 · 星光投递所', exact: true }).click();
    await expect(page).toHaveURL(/[/]subscribe[/]?$/);
    await expect(page.getByRole('heading', { level: 1, name: '星光投递所', exact: true })).toBeVisible();
    await expect(address(page)).toHaveValue(/^https:[/][/][^/]+[/]rss[.]xml$/);
    await expect(copy(page)).toBeDisabled();
    await expect(surface(page)).toContainText('复制地址本身不会完成订阅');
    const envelope = surface(page).locator('.post-envelope');
    await envelope.locator('summary').click();
    await expect(envelope.locator('.post-envelope__letter')).toBeVisible();
    await expect(envelope).toContainText('订阅源里提供完整正文');
    const question = surface(page).locator('.post-questions details').filter({ hasText: '点开是一页代码' });
    await question.locator('summary').click();
    await expect(question.locator('p')).toBeVisible();
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /^https:[/][/][^/]+[/]subscribe$/);
    await expect(page.locator('meta[name=robots][content*=noindex]')).toHaveCount(0);
    await expect(page.locator('link[rel=alternate][type="application/rss+xml"]')).toHaveCount(1);
    const nodes = (await page.locator('script[type="application/ld+json"]').allTextContents()).flatMap((text) => {
      const value = JSON.parse(text);
      return Array.isArray(value) ? value : value['@graph'] || [value];
    });
    expect(nodes.find((node) => node['@type'] === 'WebPage')?.mainEntity).toMatchObject({
      '@type': 'DataFeed', url: await address(page).inputValue(), encodingFormat: 'application/rss+xml',
    });
    const sitemap = await request.get('/sitemap.xml');
    expect(await sitemap.text()).toContain('/subscribe</loc>');
    const corpus = await request.get('/llms.txt');
    expect(await corpus.text()).toContain('/subscribe)');
  });
});

test('copy gives a truthful receipt and the envelope opens with a keyboard', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await setup(page);
  const feed = await address(page).inputValue();
  await expect(surface(page).getByRole('link', { name: '查看原始 RSS 文件' })).toHaveAttribute('href', feed);
  await copy(page).click();
  await expect(status(page)).toHaveText('地址已复制。还差一步：到阅读器中添加并确认订阅。');
  await expect(surface(page).locator('.post-address__stamp')).toBeVisible();
  expect(await page.evaluate(() => window.__postCopy.writes)).toEqual([feed]);
  await copy(page).click();
  expect(await page.evaluate(() => window.__postCopy.writes)).toEqual([feed, feed]);
  await expect(surface(page)).not.toContainText('订阅成功');
  const summary = surface(page).locator('.post-envelope summary');
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(surface(page).locator('.post-envelope')).toHaveAttribute('open', '');
  await expect(surface(page).locator('.post-envelope__letter')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(surface(page).locator('.post-envelope__letter')).toBeHidden();
  expect(errors).toEqual([]);
});

for (const mode of ['rejected', 'missing'] as const) {
  test(`clipboard ${mode} offers a selected manual address without a success claim`, async ({ page }) => {
    await setup(page, mode);
    await copy(page).click();
    await expect(status(page)).toContainText('未能自动复制，已选中地址');
    await expect(copy(page)).toBeEnabled();
    await expect(address(page)).toBeFocused();
    const selected = await address(page).evaluate((input: HTMLInputElement) => ({ start: input.selectionStart, end: input.selectionEnd, length: input.value.length }));
    expect(selected).toEqual({ start: 0, end: selected.length, length: selected.length });
    await expect(surface(page).locator('.post-address__stamp')).toHaveCount(0);
  });
}

test('stalled permission has a manual exit and a late resolution cannot overwrite a retry', async ({ page }) => {
  await setup(page, 'pending');
  await copy(page).click();
  await expect(copy(page)).toBeDisabled();
  await expect(status(page)).toContainText('未能自动复制', { timeout: 7000 });
  await expect(copy(page)).toBeEnabled();
  await copy(page).click();
  await page.evaluate(() => window.__postCopy.resolvers.shift()?.());
  await expect(copy(page)).toBeDisabled();
  await expect(status(page)).toBeEmpty();
  await page.evaluate(() => window.__postCopy.resolvers.shift()?.());
  await expect(status(page)).toContainText('地址已复制');
});

test('navigation during a pending copy leaves no stale notice on the next page', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await setup(page, 'pending');
  await copy(page).click();
  await surface(page).getByRole('link', { name: '先捡一颗微光' }).click();
  await expect(page).toHaveURL(/[/]glints[/]?$/, { timeout: 30_000 });
  await page.evaluate(() => window.__postCopy.resolvers.shift()?.());
  await expect(page.locator('main')).not.toContainText('地址已复制');
  expect(errors).toEqual([]);
});

test('320px dark reduced-motion layout keeps controls inside the viewport and animations still', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await setup(page, 'success', true);
  await surface(page).locator('.post-envelope summary').click();
  await copy(page).click();
  await expect(status(page)).toContainText('地址已复制');
  const bounds = await surface(page).evaluate((root) => ({
    viewport: document.documentElement.clientWidth, width: document.documentElement.scrollWidth,
    outside: [...root.querySelectorAll('input,button,summary,a')].filter((node) => { const rect = node.getBoundingClientRect(); return rect.width && (rect.left < 0 || rect.right > document.documentElement.clientWidth + 1); }).map((node) => node.tagName),
    animations: [...root.querySelectorAll('*')].filter((node) => getComputedStyle(node).animationName !== 'none').map((node) => node.className),
  }));
  expect(bounds.width).toBeLessThanOrEqual(bounds.viewport + 1);
  expect(bounds.outside).toEqual([]);
  expect(bounds.animations).toEqual([]);
});

test('site motion preference also stops the letter and receipt animations', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => document.documentElement.classList.add('bs-reduced-motion'));
  await surface(page).locator('.post-envelope summary').click();
  await copy(page).click();
  expect(await surface(page).locator('.post-envelope__letter').evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
  expect(await surface(page).locator('.post-address__stamp').evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
});

test('about and article endings offer the same subscription destination', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch/i.test(message.text())) errors.push(message.text()); });
  await page.goto('/about');
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/, { timeout: 30_000 });
  await expect(page.locator('main').getByRole('link', { name: 'RSS 订阅' })).toHaveAttribute('href', '/subscribe');
  await page.goto('/article/nuxt4-seo-checklist');
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/, { timeout: 30_000 });
  await expect(page.locator('.reading__finale').getByRole('link', { name: '订阅新文章和短记' })).toHaveAttribute('href', '/subscribe');
  expect(errors).toEqual([]);
});

test('the real RSS is valid XML with every public story, full content, stable identities and mixed chronology', async ({ page, request }) => {
  await setup(page);
  const [feedResponse, articleResponse, glintResponse] = await Promise.all([request.get('/rss.xml'), request.get('/api/articles'), request.get('/api/glints')]);
  expect(feedResponse.status()).toBe(200);
  expect(feedResponse.headers()['content-type']).toContain('application/rss+xml');
  expect(feedResponse.headers()['cache-control']).toContain('s-maxage=900');
  expect(articleResponse.ok()).toBe(true);
  expect(glintResponse.ok()).toBe(true);
  const xml = await feedResponse.text();
  const parsed = await page.evaluate((xml) => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const channel = doc.querySelector('channel');
    return {
      errors: doc.getElementsByTagName('parsererror').length,
      self: doc.getElementsByTagNameNS('http://www.w3.org/2005/Atom', 'link')[0]?.getAttribute('href'),
      items: [...doc.querySelectorAll('item')].map((item) => ({
        link: item.querySelector('link')?.textContent || '',
        guid: item.querySelector('guid')?.textContent || '',
        permalink: item.querySelector('guid')?.getAttribute('isPermaLink'),
        date: Date.parse(item.querySelector('pubDate')?.textContent || ''),
        content: item.getElementsByTagNameNS('http://purl.org/rss/1.0/modules/content/', 'encoded')[0]?.textContent || '',
      })),
      channelDate: Date.parse(channel?.querySelector(':scope > lastBuildDate')?.textContent || ''),
    };
  }, xml);
  expect(parsed.errors).toBe(0);
  const feedUrl = await address(page).inputValue();
  expect(parsed.self).toBe(feedUrl);
  const articles = await articleResponse.json() as Array<{ slug: string; createTime: string; updateTime: string }>;
  const glints = await glintResponse.json() as Array<{ path: string; date: string }>;
  const stories = [
    ...articles.map((article) => ({ path: '/article/' + article.slug.split('/').map(encodeURIComponent).join('/'), date: article.createTime })),
    ...glints.map((glint) => ({ path: glint.path, date: glint.date })),
  ];
  expect(parsed.items).toHaveLength(stories.length);
  expect(new Set(parsed.items.map((item) => item.guid)).size).toBe(stories.length);
  expect(parsed.items.map((item) => item.date)).toEqual(parsed.items.map((item) => item.date).toSorted((a, b) => b - a));
  for (const story of stories) {
    const link = new URL(story.path, feedUrl).href;
    const item = parsed.items.find((item) => item.link === link);
    expect(item).toMatchObject({ guid: link, permalink: 'true', date: Date.parse(story.date + 'T00:00:00Z') });
    expect(item?.content.length).toBeGreaterThan(0);
  }
  expect(parsed.channelDate).toBe(Math.max(...articles.map((article) => Date.parse((article.updateTime || article.createTime) + 'T00:00:00Z')), ...glints.map((glint) => Date.parse(glint.date + 'T00:00:00Z'))));
});
