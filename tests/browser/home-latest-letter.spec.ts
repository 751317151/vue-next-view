import { devices, expect, test } from '@playwright/test';

test('the latest letter is a real article link before JavaScript', async ({ browser, request }) => {
  const articles = await (await request.get('/api/articles')).json();
  expect(articles.length).toBeGreaterThan(0);
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  try {
    await page.goto('/');
    const letter = page.locator('.home-hero .latest-letter');
    await expect(letter).toContainText(articles[0].articleTitle);
    await expect(letter).toContainText(`约 ${articles[0].readingMinutes} 分钟`);
    await expect(letter).toHaveAttribute('href', `/article/${articles[0].slug}`);
    await letter.click();
    await expect(page.locator('article h1')).toHaveText(articles[0].articleTitle);
  } finally { await context.close(); }
});

test('short and narrow screens keep the letter clear of the quote and reading cue', async ({ page }) => {
  await page.goto('/');
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme });
    for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 768, height: 600 }]) {
      await page.setViewportSize(viewport);
      const bounds = await page.evaluate(() => {
        const letter = document.querySelector('.latest-letter')!.getBoundingClientRect();
        const quote = document.querySelector('.home-hero__hitokoto')!.getBoundingClientRect();
        const cue = document.querySelector('.home-hero__scroll')!.getBoundingClientRect();
        return { left: letter.left, right: letter.right, top: letter.top, bottom: letter.bottom, quoteBottom: quote.bottom, cueTop: cue.top, width: document.documentElement.clientWidth, scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) };
      });
      expect(bounds.left).toBeGreaterThanOrEqual(0);
      expect(bounds.right).toBeLessThanOrEqual(viewport.width);
      expect(bounds.top).toBeGreaterThan(bounds.quoteBottom);
      expect(bounds.bottom).toBeLessThan(bounds.cueTop);
      expect(bounds.scrollWidth).toBeLessThanOrEqual(bounds.width);
    }
  }
});

test('client navigation uses the current publication and an empty publication has no letter', async ({ page, request }) => {
  const [article] = await (await request.get('/api/articles')).json();
  let publication = [{ ...article, slug: 'latest-letter-fixture', articleTitle: '一封来自当前文章集合的新来信' }];
  await page.route('**/api/articles', (route) => route.fulfill({ json: publication }));
  await page.route('**/_payload.json*', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/friend');
  await expect(page.locator('.mochi-companion__orb')).toBeVisible();
  await page.locator('.site-shell__brand').click();
  const letter = page.locator('.latest-letter');
  await expect(letter).toContainText(publication[0]!.articleTitle);
  await expect(letter).toHaveAttribute('href', '/article/latest-letter-fixture');

  // A fresh document avoids exercising Nuxt's legitimate per-session cache.
  publication = [];
  await page.goto('/friend');
  await expect(page.locator('.mochi-companion__orb')).toBeVisible();
  await page.locator('.site-shell__brand').click();
  await expect(page.locator('.home-hero')).toBeVisible();
  await expect(letter).toHaveCount(0);
});

test.describe('desktop letter', () => {
  test.use({ userAgent: devices['Desktop Chrome'].userAgent, isMobile: false, hasTouch: false, deviceScaleFactor: 1, viewport: { width: 1440, height: 900 } });

  test('keyboard focus reveals the paper corner and Enter opens the story', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.mochi-companion__orb')).toBeVisible();
    const letter = page.locator('.latest-letter');
    const href = await letter.getAttribute('href');
    await letter.focus();
    await expect(letter).toBeFocused();
    await expect(letter).toHaveCSS('outline-style', 'solid');
    await expect(letter.locator('.latest-letter__corner')).not.toHaveCSS('transform', 'none');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.locator('article h1')).toBeVisible();
  });

  for (const mode of ['system', 'saved'] as const) {
    test(`${mode} gentle motion removes paper travel while keeping the link usable`, async ({ page }) => {
      if (mode === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
      else await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'reduced'));
      await page.goto('/');
      const letter = page.locator('.latest-letter');
      await letter.focus();
      for (const element of [letter, letter.locator('.latest-letter__stamp'), letter.locator('.latest-letter__corner'), letter.locator('.latest-letter__open b')]) {
        // The global accessibility rule uses an effectively instant 0.01ms
        // important duration, so compare the meaningful bound, not notation.
        const durations = await element.evaluate((node) => getComputedStyle(node).transitionDuration.split(',').map((value) => Number.parseFloat(value)));
        expect(durations.every((seconds) => seconds <= .00001)).toBe(true);
        await expect(element).toHaveCSS('transform', 'none');
      }
      await expect(letter).toHaveAttribute('href', new RegExp('^/article/'));
    });
  }
});
