import { expect, test, type Request } from '@playwright/test';

test('the production article becomes interactive within a bounded initial module graph', async ({ page }) => {
  const errors: string[] = [];
  const browserErrors: string[] = [];
  const scripts = new Map<string, Request>();
  const requestedAssets: string[] = [];
  const startedAt = Date.now();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(message.text());
    if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) errors.push(message.text());
  });
  page.on('request', (request) => {
    const type = request.resourceType();
    const pathname = new URL(request.url()).pathname;
    if ((type === 'script' && pathname.startsWith('/_nuxt/')) ||
      ((type === 'stylesheet' && pathname.startsWith('/_nuxt/')) || (type === 'font' && pathname.startsWith('/fonts/')))) {
      requestedAssets.push(`${type} ${pathname}`);
    }
    if (type === 'script' && pathname.startsWith('/_nuxt/')) {
      scripts.set(request.url(), request);
    }
  });
  await page.addInitScript(() => sessionStorage.setItem('mochi-companion-hidden', '1'));
  await page.route('**/api/articles/*/comments**', (route) => route.fulfill({
    json: { comments: [], shared: true, nextCursor: null },
  }));

  let response: Awaited<ReturnType<typeof page.goto>>;
  try {
    // Leave room inside the test timeout to print useful evidence if a remote
    // asset stalls the document before DOMContentLoaded.
    response = await page.goto('/article/nuxt4-seo-checklist', { waitUntil: 'domcontentloaded', timeout: 20_000 });
  } catch (error) {
    console.error('[client-startup] navigation did not reach DOMContentLoaded', JSON.stringify({
      elapsedMs: Date.now() - startedAt,
      error: String(error),
      requestedAssets,
      browserErrors,
      pageErrors: errors,
    }));
    throw error;
  }
  expect(response?.status()).toBe(200);
  await expect(page.locator('link[rel="modulepreload"]').first()).toBeAttached();
  expect(await page.locator('script[type="module"][src]').first().getAttribute('src'),
    'use a built production entry, not Vite development transforms').toMatch(/^\/_nuxt\/[\w.-]+\.js$/);
  // Subtract time spent checking the production entry from the same DCL
  // deadline; a slow prerequisite must not silently grant another five seconds.
  const remainingMs = await page.evaluate(() => {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    return 5_000 - (performance.now() - navigation.domContentLoadedEventEnd);
  });
  expect(remainingMs, 'the shared readiness deadline begins at the actual DCL event').toBeGreaterThan(0);
  let observedReadyAfterDclMs = Infinity;
  try {
    await expect.poll(async () => {
      const snapshot = await page.evaluate(() => {
        const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
        return {
          studio: document.querySelector('#reading-studio')?.getAttribute('data-ready') === 'true',
          waypoint: document.querySelector('.waypoint')?.classList.contains('is-ready') === true,
          tools: document.querySelector('.site-shell')?.classList.contains('site-shell--tools-ready') === true,
          afterDclMs: performance.now() - navigation.domContentLoadedEventEnd,
        };
      });
      observedReadyAfterDclMs = snapshot.afterDclMs;
      return { studio: snapshot.studio, waypoint: snapshot.waypoint, tools: snapshot.tools };
    }, { timeout: remainingMs }).toEqual({ studio: true, waypoint: true, tools: true });
  } catch (error) {
    const snapshot = await page.evaluate(() => {
      const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
      return {
        readyState: document.readyState,
        dclMs: navigation.domContentLoadedEventEnd,
        responseEndMs: navigation.responseEnd,
        readiness: {
          studio: document.querySelector('#reading-studio')?.getAttribute('data-ready'),
          waypoint: document.querySelector('.waypoint')?.classList.contains('is-ready') === true,
          tools: document.querySelector('.site-shell')?.classList.contains('site-shell--tools-ready') === true,
        },
        resources: performance.getEntriesByType('resource')
          .filter((resource) => resource.name.includes('/_nuxt/') || resource.name.includes('/fonts/'))
          .map((resource) => ({
            url: new URL(resource.name).pathname,
            startMs: Math.round(resource.startTime),
            durationMs: Math.round(resource.duration),
            transferBytes: resource.transferSize,
          })),
      };
    });
    console.error('[client-startup] readiness deadline expired', JSON.stringify({
      elapsedMs: Date.now() - startedAt,
      error: String(error),
      requestedAssets,
      browserErrors,
      pageErrors: errors,
      snapshot,
    }));
    throw error;
  }
  expect(observedReadyAfterDclMs, 'even a late successful poll must meet the original DCL deadline').toBeLessThanOrEqual(5_000);

  const initialScripts = [...scripts.values()];
  expect(initialScripts.length, 'the initial graph should not fragment into tiny shared requests').toBeLessThanOrEqual(10);
  const sizes = await Promise.all(initialScripts.map(async (request) => {
    expect(new URL(request.url()).pathname).not.toContain('/@vite/');
    const asset = await request.response();
    expect(asset, request.url()).not.toBeNull();
    expect(await asset!.finished(), request.url()).toBeNull();
    expect(asset!.status(), request.url()).toBe(200);
    // Read every observed body, including a script still pending at readiness.
    return (await asset!.body()).byteLength;
  }));
  const decodedBytes = sizes.reduce((total, size) => total + size, 0);
  expect(decodedBytes, 'request reduction must not load entire unrelated pages').toBeGreaterThan(0);
  expect(decodedBytes).toBeLessThanOrEqual(380_000);
  expect(errors).toEqual([]);
});
