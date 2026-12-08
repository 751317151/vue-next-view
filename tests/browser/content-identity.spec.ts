import { expect, test, type Page } from '@playwright/test';

const shipped = [
  { slug: '冰箱上的一句话', id: 987352827 },
  { slug: '早上的窗台', id: 91442614 },
  { slug: '雨天的图书馆', id: 172917321 },
  { slug: '晒太阳的猫', id: 430243460 },
  { slug: '傍晚沿着河边慢慢走', id: 1759764120 },
];
const path = (slug: string) => '/glints/' + encodeURIComponent(slug);
const card = (page: Page, slug: string) => page.locator('.glint[id="' + slug + '"]');
const setup = async (page: Page, reduced = false) => {
  await page.addInitScript((reduce) => {
    if (window.top !== window) return;
    sessionStorage.setItem('mochi-companion-hidden', '1');
    localStorage.setItem('blackstar-motion', reduce ? 'reduced' : 'full');
  }, reduced);
};

test.describe('published glint identity without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('all five original permalinks retain API IDs, SSR bodies, canonical and citation URLs', async ({ page, request }) => {
    const outlets = await Promise.all(['/rss.xml', '/sitemap.xml', '/llms.txt', '/llms-full.txt'].map(async (url) => {
      const response = await request.get(url);
      expect(response.ok()).toBe(true);
      return response.text();
    }));
    const listResponse = await request.get('/api/glints');
    expect(listResponse.ok()).toBe(true);
    const list = await listResponse.json() as Array<{ id: number; slug: string; path: string }>;
    for (const original of shipped) {
      const pathname = path(original.slug);
      expect(list.find((value) => value.slug === original.slug)).toMatchObject({ ...original, path: pathname });
      const api = await request.get('/api' + pathname);
      expect(api.ok()).toBe(true);
      const record = await api.json() as { id: number; slug: string; title: string; text: string; path: string };
      expect(record).toMatchObject({ ...original, path: pathname });
      expect(record.text.length).toBeGreaterThan(20);
      const response = await page.goto(pathname);
      expect(response?.status()).toBe(200);
      await expect(page.locator('.glint-detail h1')).toHaveText(record.title);
      await expect(page.locator('.glint-detail__body')).toContainText(record.text);
      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      expect(canonical?.endsWith(pathname)).toBe(true);
      await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
      const nodes = (await page.locator('script[type="application/ld+json"]').allTextContents()).flatMap((text) => {
        const node = JSON.parse(text);
        return Array.isArray(node) ? node : node['@graph'] || [node];
      });
      expect(nodes.find((node) => node['@type'] === 'SocialMediaPosting')).toMatchObject({
        mainEntityOfPage: { '@id': canonical }, headline: record.title, articleBody: record.text,
      });
      for (const output of outlets) expect(output).toContain(canonical);
      expect(outlets[0]).toContain('<guid isPermaLink="true">' + canonical + '</guid>');
    }
  });
});

for (const reduced of [false, true]) {
  test('old hash links reveal their original paper on arrival, reduced motion: ' + reduced, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (/hydration/i.test(message.text())) errors.push(message.text());
    });
    await setup(page, reduced);
    for (const original of shipped) {
      await page.goto('/');
      const response = await page.goto('/glints#' + encodeURIComponent(original.slug));
      expect(response?.status()).toBe(200);
      const target = card(page, original.slug);
      await expect(page.getByRole('button', { name: '纸带清单' })).toHaveAttribute('aria-pressed', 'true');
      await expect(target).toHaveClass(/is-open/);
      await expect(target.locator('.glint__toggle-hit')).toHaveAttribute('aria-expanded', 'true');
      await expect(target.locator('.glint__body')).toBeVisible();
      await expect(target).toBeInViewport();
      await expect(target.locator('.glint__permalink')).toHaveAttribute('href', path(original.slug));
      await expect(page.locator('.glint.is-open')).toHaveCount(1);
    }
    await card(page, shipped.at(-1)!.slug).locator('.glint__permalink').click();
    await expect(page.locator('.glint-detail h1')).toHaveText(shipped.at(-1)!.slug);
    expect(errors).toEqual([]);
  });
}

const routerHash = (page: Page, hash: string) => page.evaluate(async (fragment) => {
  const root = document.getElementById('__nuxt') as HTMLElement & {
    __vue_app__?: { config: { globalProperties: { $router?: { push: (to: { hash: string }) => Promise<unknown> } } } };
  };
  const router = root?.__vue_app__?.config.globalProperties.$router;
  if (!router) throw new Error('the real application router must be mounted');
  let nativeHashChanges = 0;
  const observe = () => { nativeHashChanges += 1; };
  window.addEventListener('hashchange', observe);
  try { await router.push({ hash: fragment }); }
  finally { window.removeEventListener('hashchange', observe); }
  return nativeHashChanges;
}, hash);

test('same-document router hash changes and history reveal the new target', async ({ page }) => {
  await setup(page, true);
  const [first, second, third] = shipped;
  await page.goto('/glints#' + encodeURIComponent(first!.slug));
  await expect(card(page, first!.slug)).toHaveClass(/is-open/);
  const documentTime = await page.evaluate(() => performance.timeOrigin);
  expect(await routerHash(page, '#' + second!.slug)).toBe(0);
  expect(new URL(page.url()).hash).toBe('#' + encodeURIComponent(second!.slug));
  await expect(card(page, second!.slug)).toHaveClass(/is-open/);
  await expect(card(page, second!.slug)).toBeInViewport();
  await expect(card(page, first!.slug)).not.toHaveClass(/is-open/);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentTime);

  await page.getByRole('button', { name: '拾光年历' }).click();
  await expect(page.locator('.glint-calendar')).toBeVisible();
  expect(await routerHash(page, '#' + third!.slug)).toBe(0);
  expect(new URL(page.url()).hash).toBe('#' + encodeURIComponent(third!.slug));
  await expect(card(page, third!.slug)).toHaveClass(/is-open/);
  await expect(card(page, third!.slug)).toBeInViewport();
  await page.goBack();
  await expect(card(page, second!.slug)).toHaveClass(/is-open/);
  await expect(card(page, second!.slug)).toBeInViewport();
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentTime);
});

test('empty, unknown, malformed and double-encoded fragments preserve the calendar and manual view choice', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await setup(page, true);
  for (const hash of ['', '#not-a-published-glint', '#%E0%A4%A', '#' + encodeURIComponent(encodeURIComponent(shipped[0]!.slug))]) {
    await page.goto('/');
    await page.goto('/glints' + hash);
    // The calendar is server-rendered; wait for hydration before testing controls.
    await page.waitForFunction(() => {
      const root = document.getElementById('__nuxt') as HTMLElement & {
        __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating: boolean } } } };
      };
      return root?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false;
    });
    await expect(page.locator('.glint-calendar')).toBeVisible();
    await expect(page.getByRole('button', { name: '拾光年历' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: '纸带清单' }).click();
    await expect(page.locator('.glint-strip')).toBeVisible();
    await expect(page.locator('.glint.is-open')).toHaveCount(0);
  }
  await routerHash(page, '#another-unknown-glint');
  await expect(page.locator('.glint-strip')).toBeVisible();
  await expect(page.getByRole('button', { name: '纸带清单' })).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});
