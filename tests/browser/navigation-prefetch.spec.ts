import { devices, expect, test, type Page } from '@playwright/test';

const openQuietHome = async (page: Page) => {
  const offPagePayloads: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/_payload.json') && path !== '/_payload.json') offPagePayloads.push(path);
  });
  await page.addInitScript(() => {
    (window as Window & { __navigationDocumentId: string }).__navigationDocumentId = Math.random().toString(36);
  });
  const response = await page.goto('/');
  // Nuxt deliberately omits route-component/payload prefetch in development.
  test.skip((await response!.text()).includes('/@vite/client'), 'Prefetch network contracts require a production build.');
  await expect(page.locator('.mochi-companion__orb')).toBeVisible();
  // Cross Nuxt's readiness and link-observer idle turns before observing the
  // settled network. This catches visibility prefetch without a fixed sleep.
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestIdleCallback(() => requestIdleCallback(() => resolve()));
  }));
  await page.waitForLoadState('networkidle');
  expect(offPagePayloads, 'visible links must not fetch other pages before reader intent').toEqual([]);
  return page.evaluate(() => (window as Window & { __navigationDocumentId: string }).__navigationDocumentId);
};

test.describe('intent-based route prefetch', () => {
  test.use({
    userAgent: devices['Desktop Chrome'].userAgent,
    isMobile: false,
    hasTouch: false,
    deviceScaleFactor: 1,
    viewport: { width: 1440, height: 900 },
  });

  for (const interaction of ['hover', 'focus'] as const) {
    test(`${interaction} warms the chosen glint collection without navigating or warming every visible link`, async ({ page }) => {
      const documentId = await openQuietHome(page);
      // Archives are runtime-only so query filters cannot be frozen by a static
      // payload. Glints retain a prerendered payload in both content modes.
      const glints = page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('link', { name: '微光', exact: true });
      const warmedPayloads: string[] = [];
      page.on('request', (request) => {
        const path = new URL(request.url()).pathname;
        if (path.endsWith('/_payload.json') && path !== '/_payload.json') warmedPayloads.push(path);
      });
      const payload = page.waitForResponse((response) => new URL(response.url()).pathname === '/glints/_payload.json');
      if (interaction === 'hover') await glints.hover();
      else await glints.focus();
      expect((await payload).ok()).toBe(true);
      await page.waitForLoadState('networkidle');
      expect([...new Set(warmedPayloads)]).toEqual(['/glints/_payload.json']);
      await expect(page).toHaveURL((url) => url.pathname === '/');
      await glints.click();
      await expect(page).toHaveURL((url) => url.pathname === '/glints');
      await expect(page.locator('#main-content')).toBeFocused();
      expect(await page.evaluate(() => (window as Window & { __navigationDocumentId: string }).__navigationDocumentId)).toBe(documentId);
    });
  }
});

test('touch drawer links navigate without requiring hover prefetch', async ({ page }) => {
  const documentId = await openQuietHome(page);
  await page.getByRole('button', { name: '打开菜单' }).tap();
  const drawer = page.getByRole('dialog', { name: /生活倒影/ });
  await expect(drawer).toBeVisible();
  await drawer.getByRole('navigation', { name: '移动端导航' }).getByRole('link', { name: /归档/ }).tap();
  await expect(page).toHaveURL((url) => url.pathname === '/archive');
  await expect(drawer).toHaveCount(0);
  await expect(page.locator('#main-content')).toBeFocused();
  expect(await page.evaluate(() => (window as Window & { __navigationDocumentId: string }).__navigationDocumentId)).toBe(documentId);
});
