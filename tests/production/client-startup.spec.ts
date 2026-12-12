import { expect, test, type Request } from '@playwright/test';

test('the production article becomes interactive within a bounded initial module graph', async ({ page }) => {
  const errors: string[] = [];
  const browserErrors: string[] = [];
  const documentRequests: string[] = [];
  const requestFailures: string[] = [];
  const assetRequests = new Map<Request, { type: string; path: string; startedAt: number; status?: number; finishedAt?: number; failure?: string }>();
  // Chromium reports modulepreload and some dynamically imported modules as
  // `other`/`link` rather than `script`. Keep every observed JS request here,
  // then select the URLs that the initial document actually declared below;
  // otherwise later panel imports would be mistaken for the initial graph.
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
    if (type === 'document') documentRequests.push(`${request.method()} ${pathname}`);
    if (type === 'document' || (type === 'script' && pathname.startsWith('/_nuxt/')) ||
      ((type === 'stylesheet' && pathname.startsWith('/_nuxt/')) || (type === 'font' && pathname.startsWith('/fonts/')))) {
      requestedAssets.push(`${type} ${pathname}`);
      assetRequests.set(request, { type, path: pathname, startedAt: Date.now() });
    }
    if (pathname.startsWith('/_nuxt/') && pathname.endsWith('.js')) {
      scripts.set(pathname, request);
    }
  });
  page.on('requestfailed', (request) => {
    requestFailures.push(`${request.resourceType()} ${new URL(request.url()).pathname}: ${request.failure()?.errorText || 'unknown failure'}`);
    const entry = assetRequests.get(request);
    if (entry) entry.failure = request.failure()?.errorText || 'unknown failure';
  });
  page.on('response', (response) => {
    const entry = assetRequests.get(response.request());
    if (entry) entry.status = response.status();
  });
  page.on('requestfinished', (request) => {
    const entry = assetRequests.get(request);
    if (entry) entry.finishedAt = Date.now();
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
      documentRequests,
      requestFailures,
      assetRequests: [...assetRequests.values()].map(({ type, path, startedAt, status, finishedAt, failure }) => ({
        type, path, status, durationMs: finishedAt ? finishedAt - startedAt : Date.now() - startedAt, finished: Boolean(finishedAt), failure,
      })),
      browserErrors,
      pageErrors: errors,
    }));
    throw error;
  }
  expect(response?.status()).toBe(200);
  // Read the SSR document itself. Waiting for DOMContentLoaded can already
  // allow Nuxt to append preload links for interaction-only panels, so the
  // hydrated DOM is too late to define the initial graph.
  const initialHtml = await response!.text();
  const initialModulePaths = (() => {
    const paths = new Set<string>();
    for (const tag of initialHtml.match(/<(?:link|script)\b[^>]*>/gi) || []) {
      const rel = tag.match(/\brel\s*=\s*["']([^"']*)["']/i)?.[1]?.toLowerCase().split(/\s+/) || [];
      const type = tag.match(/\btype\s*=\s*["']([^"']*)["']/i)?.[1]?.toLowerCase();
      const value = rel.includes('modulepreload')
        ? tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1]
        : type === 'module' ? tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1] : undefined;
      if (!value) continue;
      const url = new URL(value, 'https://startup.invalid');
      if (url.pathname.startsWith('/_nuxt/') && url.pathname.endsWith('.js')) paths.add(url.pathname);
    }
    return [...paths];
  })();
  expect(initialModulePaths.length, 'the SSR document must declare a production module entry').toBeGreaterThan(0);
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
        resources: (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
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

  const initialScripts = initialModulePaths.map((path) => scripts.get(path)).filter((request): request is Request => Boolean(request));
  expect(initialScripts.length, 'every document-declared module must be observed').toBe(initialModulePaths.length);
  expect(initialScripts.length,
    `the initial graph should not fragment into tiny shared requests (${initialScripts.map((request) => new URL(request.url()).pathname).join(', ')})`)
    .toBeLessThanOrEqual(10);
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

  const timing = await page.evaluate(() => {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    const paints = performance.getEntriesByType('paint');
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    return {
      requestStartMs: Math.round(navigation.requestStart),
      responseStartMs: Math.round(navigation.responseStart),
      responseEndMs: Math.round(navigation.responseEnd),
      domInteractiveMs: Math.round(navigation.domInteractive),
      dclMs: Math.round(navigation.domContentLoadedEventEnd),
      firstContentfulPaintMs: Math.round(paints.find((entry) => entry.name === 'first-contentful-paint')?.startTime || 0),
      readyMs: Math.round(performance.now()),
      resources: resources
        .filter((resource) => resource.name.includes('/_nuxt/') || resource.name.includes('/fonts/'))
        .map((resource) => ({
          path: new URL(resource.name).pathname,
          initiatorType: resource.initiatorType,
          startMs: Math.round(resource.startTime),
          responseStartMs: Math.round(resource.responseStart),
          responseEndMs: Math.round(resource.responseEnd),
          durationMs: Math.round(resource.duration),
          transferBytes: resource.transferSize,
          decodedBytes: resource.decodedBodySize,
        })),
    };
  });
  if (process.env.STARTUP_DIAGNOSTICS === '1') {
    console.log('[client-startup] successful readiness', JSON.stringify({
      elapsedMs: Date.now() - startedAt,
      requestStartMs: timing.requestStartMs,
      responseStartMs: timing.responseStartMs,
      responseEndMs: timing.responseEndMs,
      domInteractiveMs: timing.domInteractiveMs,
      dclMs: timing.dclMs,
      firstContentfulPaintMs: timing.firstContentfulPaintMs,
      readyMs: timing.readyMs,
      readyAfterDclMs: observedReadyAfterDclMs,
      initialScriptCount: initialScripts.length,
      initialScriptDecodedBytes: decodedBytes,
      resources: timing.resources,
    }));
  }
});
