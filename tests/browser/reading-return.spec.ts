import { devices, expect, test, type Page } from '@playwright/test';

test.setTimeout(90_000);
test.use({
  userAgent: devices['Desktop Chrome'].userAgent, isMobile: false, hasTouch: false,
  deviceScaleFactor: 1, viewport: { width: 390, height: 844 },
});

const slug = 'nuxt4-seo-checklist';
const path = '/article/' + slug;
const headingId = '爬虫文件的唯一来源';
const trailKey = 'blackstar-reading-trail';
const pendingKey = 'blackstar-excerpt-jump';
const excerpt = {
  id: 'return-excerpt', slug, title: 'Nuxt 4 上线前，我给博客做的 SEO 检查清单',
  headingId: '初始-html-必须自证', headingText: '初始 HTML 必须自证',
  text: '禁用 JavaScript，打开任意文章页，HTML 里应该直接有：', at: Date.parse('2026-12-06T08:00:00Z'),
};
const ticket = (page: Page) => page.getByRole('region', { name: '停泊书签', exact: true });
const body = (page: Page) => page.locator('.reading__body');
const heading = (page: Page) => body(page).locator('[id]').filter({ hasText: headingId });
const errorsByPage = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  errorsByPage.set(page, errors);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) errors.push(message.text()); });
  await page.route('**/api/articles/*/comments**', (route) => route.fulfill({ json: { comments: [], shared: true, nextCursor: null } }));
});
test.afterEach(({ page }) => { expect(errorsByPage.get(page) || []).toEqual([]); });

const ready = async (page: Page) => {
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/, { timeout: 30_000 });
};
const seed = async (page: Page, progress = .4, options: {
  heading?: string; headingText?: string; theme?: 'light' | 'dark';
  system?: 'reduce' | 'no-preference'; site?: 'reduced' | 'full'; ambient?: 'on' | 'paused';
} = {}, quote = excerpt) => {
  await page.emulateMedia({ colorScheme: options.theme || 'light', reducedMotion: options.system || 'reduce' });
  await page.addInitScript(({ progress, options, slug, trailKey, excerpt }) => {
    localStorage.setItem(trailKey, JSON.stringify([{
      slug, title: 'Nuxt 阅读停泊', emoji: '🌙', progress, at: Date.now(),
      headingId: options.heading === undefined ? '爬虫文件的唯一来源' : options.heading,
      headingText: options.headingText || '爬虫文件的唯一来源',
    }]));
    localStorage.setItem('blackstar-excerpts', JSON.stringify([excerpt]));
    localStorage.setItem('blackstar-theme', options.theme || 'light');
    localStorage.setItem('blackstar-motion', options.site || 'full');
    localStorage.setItem('blackstar-ambient-motion', options.ambient || 'on');
    sessionStorage.setItem('mochi-companion-hidden', '1');
  }, { progress, options, slug, trailKey, excerpt: quote });
};
const openArticle = async (page: Page, suffix = '') => {
  const response = await page.goto(path + suffix, { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);
  await ready(page);
  await expect(body(page)).toBeVisible();
};
const diskProgress = (page: Page) => page.evaluate(({ key, slug }) =>
  (JSON.parse(localStorage.getItem(key) || '[]') as Array<{ slug: string; progress: number }>).find((item) => item.slug === slug)?.progress, { key: trailKey, slug });
const hasHighlight = (page: Page) => page.evaluate(() =>
  Boolean((CSS as unknown as { highlights?: Map<string, unknown> }).highlights?.get('excerpt-jump'))
  || Boolean(document.querySelector('.reading__body .is-excerpt-glance')));
const openExcerpt = async (page: Page) => {
  // The header tucks away while scrolling down to the comment draft. Return
  // to its normal position before activating the real mobile pocket control.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(page.locator('.site-shell__header')).not.toHaveClass(/is-tucked/);
  await page.locator('.reading-pocket-trigger').click();
  const pocket = page.getByRole('dialog', { name: '随身口袋', exact: true });
  await expect(pocket).toBeVisible();
  await pocket.locator('.excerpt-shelf__book').click();
  await expect(page.locator('#excerpt-shelf-panel')).toBeVisible();
  return page.locator('#excerpt-shelf-panel .excerpt-shelf__source');
};

for (const progress of [.04, .98, .994]) {
  test(`${Math.round(progress * 1000) / 10}% progress offers the same return from home, desk and article`, async ({ page }) => {
    await seed(page, progress);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await ready(page);
    await expect(page.locator('.home__continue')).toHaveAttribute('href', path);
    await page.goto('/desk', { waitUntil: 'domcontentloaded' });
    await ready(page);
    const continuing = page.getByRole('region', { name: '接着读', exact: true });
    await expect(continuing.getByRole('link')).toContainText('Nuxt 阅读停泊');
    await continuing.getByRole('link').click();
    await expect(ticket(page)).toBeVisible();
    await expect(ticket(page)).toContainText(`${Math.min(99, Math.round(progress * 100))}%`);
    await expect(ticket(page)).not.toContainText('100%');
  });
}

for (const progress of [.995, 1]) {
  test(`${progress * 100}% completed reading is filed as finished and has no return ticket`, async ({ page }) => {
    await seed(page, progress);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await ready(page);
    await expect(page.locator('.home__continue')).toHaveCount(0);
    await page.goto('/desk', { waitUntil: 'domcontentloaded' });
    await ready(page);
    await expect(page.getByRole('region', { name: '读完的', exact: true }).getByRole('link')).toContainText('Nuxt 阅读停泊');
    await expect(page.getByRole('region', { name: '接着读', exact: true })).toHaveCount(0);
    await openArticle(page);
    await expect(ticket(page)).toHaveCount(0);
  });
}

test('explicit return focuses the saved chapter and reading backwards preserves the furthest bookmark', async ({ page }) => {
  await seed(page, .98);
  await openArticle(page);
  await ticket(page).getByRole('button', { name: '接着读 ✦', exact: true }).click();
  await expect(heading(page)).toBeFocused();
  await expect(ticket(page)).toHaveCount(0);
  const rect = await heading(page).boundingBox();
  expect(rect!.y).toBeGreaterThan(65);
  expect(rect!.y).toBeLessThan(350);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  expect(await diskProgress(page)).toBeGreaterThanOrEqual(.98);
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]')[0], trailKey);
  expect(saved.headingId).toBe(headingId);
});

test('missing chapters resume by progress and starting over hands focus to the article title', async ({ page }) => {
  await seed(page, .4, { heading: 'chapter-no-longer-here' });
  await openArticle(page);
  await ticket(page).getByRole('button', { name: '接着读 ✦', exact: true }).click();
  await expect(body(page)).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await ready(page);
  await ticket(page).getByRole('button', { name: '从头看', exact: true }).click();
  await expect(page.locator('.reading > h1')).toBeFocused();
  await expect(ticket(page)).toHaveCount(0);
});

test('a shared chapter hash keeps its native destination without a return prompt', async ({ page }) => {
  await seed(page, .98);
  await openArticle(page, '#' + encodeURIComponent(headingId));
  await expect(ticket(page)).toHaveCount(0);
  expect(await page.evaluate(() => decodeURIComponent(location.hash))).toBe('#' + headingId);
  // Hydration replaces v-html nodes, so Chromium can lose the :target pseudo
  // state even though the native shared URL scrolled to the right heading.
  await expect.poll(() => heading(page).evaluate((element) => element.getBoundingClientRect().top)).toBeGreaterThan(60);
  expect((await heading(page).boundingBox())!.y).toBeLessThan(350);
});

test('the return paper fits a 320px viewport in both themes with a long saved chapter', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await seed(page, .994, { headingText: '把一个非常漫长的故事慢慢读完'.repeat(10), system: 'no-preference' });
  await openArticle(page);
  for (const dark of [false, true]) {
    await page.evaluate((dark) => { document.documentElement.classList.toggle('bs-dark', dark); }, dark);
    await expect(ticket(page)).toBeVisible();
    const size = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, width: document.documentElement.scrollWidth }));
    expect(size.width).toBeLessThanOrEqual(size.viewport);
    for (const button of await ticket(page).getByRole('button').all()) {
      const box = await button.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    const animations = await ticket(page).evaluate((element) => [element, ...element.querySelectorAll('*')].map((node) => ({
      name: getComputedStyle(node).animationName, repeats: getComputedStyle(node).animationIterationCount,
    })));
    expect(animations.some((animation) => animation.name !== 'none')).toBe(true);
    expect(animations.every((animation) => !animation.repeats.includes('infinite'))).toBe(true);
  }
});

test('system and site reduced motion plus ambient pause stop return-paper animation', async ({ page }) => {
  await seed(page, .4, { system: 'no-preference' });
  await openArticle(page);
  const animationNames = () => ticket(page).evaluate((element) => [element, ...element.querySelectorAll('*')].map((node) => getComputedStyle(node).animationName));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(animationNames).toEqual(expect.arrayContaining(['none']));
  expect((await animationNames()).every((name) => name === 'none')).toBe(true);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  for (const className of ['bs-reduced-motion', 'bs-motion-paused']) {
    await page.evaluate((name) => document.documentElement.classList.add(name), className);
    expect((await animationNames()).every((name) => name === 'none')).toBe(true);
    await page.evaluate((name) => document.documentElement.classList.remove(name), className);
  }
});

test('same-article excerpt return highlights repeatedly, preserves the draft and cannot leak into the next article', async ({ page }) => {
  await seed(page);
  await openArticle(page);
  await page.locator('#article-comments').scrollIntoViewIfNeeded();
  const draft = page.locator('.article-comments').getByLabel('评论内容', { exact: true });
  await draft.fill('这是一封还没有递出的回信');
  for (let pass = 0; pass < 2; pass++) {
    const source = await openExcerpt(page);
    if (pass === 0) {
      await source.evaluate((element) => { element.addEventListener('click', (event) => event.preventDefault(), { once: true }); });
      await source.dispatchEvent('click', { ctrlKey: true, button: 0 });
      await expect(page.locator('#excerpt-shelf-panel')).toBeVisible();
      expect(await page.evaluate((key) => sessionStorage.getItem(key), pendingKey)).toBeNull();
    }
    await source.click();
    await expect.poll(() => hasHighlight(page)).toBe(true);
    await expect(draft).toHaveValue('这是一封还没有递出的回信');
    expect(await page.evaluate((key) => sessionStorage.getItem(key), pendingKey)).toBeNull();
    await expect(page.getByRole('dialog', { name: '随身口袋', exact: true })).toBeHidden();
    // Clear only the visual mark to prove a repeated identical request runs again.
    await page.evaluate(() => (CSS as unknown as { highlights?: Map<string, unknown> }).highlights?.delete('excerpt-jump'));
  }
  const next = page.locator('.reading__step-link[href]').first();
  const href = (await next.getAttribute('href'))!;
  await next.click();
  await expect(page).toHaveURL((url) => url.pathname === href);
  await expect(page.locator('.reading__body')).toBeVisible();
  expect(await hasHighlight(page)).toBe(false);
  expect(await page.evaluate((key) => sessionStorage.getItem(key), pendingKey)).toBeNull();
});

test('cross-article excerpt return consumes its source identity while modified activation stays native', async ({ page }) => {
  await seed(page);
  await page.goto('/desk', { waitUntil: 'domcontentloaded' });
  await ready(page);
  await page.getByRole('tab', { name: /摘抄本/ }).click();
  const source = page.getByRole('region', { name: '摘抄翻页台', exact: true }).locator('.excerpt-folio__source a');
  await expect(source).toHaveAttribute('href', path + '#' + encodeURIComponent(excerpt.headingId));
  await source.evaluate((element) => { element.addEventListener('click', (event) => event.preventDefault(), { once: true }); });
  await source.dispatchEvent('click', { ctrlKey: true, button: 0 });
  expect(await page.evaluate((key) => sessionStorage.getItem(key), pendingKey)).toBeNull();
  await source.click();
  await expect(page).toHaveURL((url) => url.pathname === path);
  await expect.poll(() => hasHighlight(page)).toBe(true);
  expect(await page.evaluate((key) => sessionStorage.getItem(key), pendingKey)).toBeNull();
});

test('the complete inline-code excerpt is found inside the body without window.find', async ({ page }) => {
  const quote = { ...excerpt, headingId, headingText: headingId,
    text: 'robots.txt、sitemap.xml、rss.xml 只能有一个权威来源。如果静态占位文件和 Nitro 路由同时存在，预渲染产物会覆盖动态路由——这是我在真实部署里踩过的坑。',
  };
  await seed(page, .4, {}, quote);
  await page.addInitScript(() => { Object.defineProperty(window, 'find', { configurable: true, value: undefined }); });
  await openArticle(page);
  await (await openExcerpt(page)).click();
  await expect.poll(() => hasHighlight(page)).toBe(true);
  const marked = await page.evaluate(() => {
    const highlight = (CSS as unknown as { highlights: Map<string, Set<Range>> }).highlights.get('excerpt-jump');
    const range = highlight ? Array.from(highlight)[0] : null;
    return {
      text: range?.toString().replace(/\s+/g, ' ').trim(),
      insideBody: Boolean(range && document.querySelector('.reading__body')?.contains(range.commonAncestorContainer)),
    };
  });
  expect(marked).toEqual({ text: quote.text, insideBody: true });
  await expect(body(page).locator('p').filter({ hasText: quote.text })).toBeFocused();
});

test('old text-only and another-article hints are discarded without a highlight or leftover request', async ({ page }) => {
  await seed(page);
  await page.clock.install();
  await openArticle(page);
  for (const stale of [excerpt.text, JSON.stringify({ slug: 'another-article', text: excerpt.text, headingId: excerpt.headingId })]) {
    await page.evaluate(({ key, stale }) => sessionStorage.setItem(key, stale), { key: pendingKey, stale });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await ready(page);
    await expect(body(page)).toBeVisible();
    await page.clock.fastForward(1_000);
    await expect.poll(() => page.evaluate((key) => sessionStorage.getItem(key), pendingKey)).toBeNull();
    expect(await hasHighlight(page)).toBe(false);
  }
});

test('a repeated quotation returns to its saved later chapter instead of the first copy', async ({ page }) => {
  const laterHeading = '搜索页不要预渲染';
  await seed(page, .4, {}, { ...excerpt, headingId: laterHeading, headingText: laterHeading });
  await openArticle(page);
  await body(page).evaluate((element, { laterHeading, text }) => {
    const section = Array.from(element.querySelectorAll('h2[id]')).find((heading) => heading.id === laterHeading)!;
    const duplicate = document.createElement('p');
    duplicate.dataset.laterExcerpt = 'true';
    duplicate.textContent = text;
    section.after(duplicate);
  }, { laterHeading, text: excerpt.text });
  await (await openExcerpt(page)).click();
  await expect.poll(() => hasHighlight(page)).toBe(true);
  const location = await page.evaluate(() => {
    const highlight = (CSS as unknown as { highlights: Map<string, Set<Range>> }).highlights.get('excerpt-jump');
    const range = highlight ? Array.from(highlight)[0] : null;
    return range?.startContainer.parentElement?.closest('[data-later-excerpt]')?.getAttribute('data-later-excerpt');
  });
  expect(location).toBe('true');
  await expect(body(page).locator('[data-later-excerpt]')).toBeFocused();
});

test('choosing another chapter during an excerpt delay keeps the newer focus and hash', async ({ page }) => {
  await seed(page);
  await page.clock.install();
  await openArticle(page);
  const source = await openExcerpt(page);
  await page.clock.pauseAt(new Date(Date.now() + 1_000));
  await source.click();
  await page.clock.runFor(32);
  await expect(page.getByRole('dialog', { name: '随身口袋', exact: true })).toBeHidden();
  await page.locator('.waypoint summary').click();
  const chapter = page.locator('.waypoint__chapters').getByRole('link', { name: /搜索页不要预渲染/ });
  await chapter.click();
  const newerHeading = body(page).locator('h2').filter({ hasText: '搜索页不要预渲染' });
  await expect(newerHeading).toBeFocused();
  await expect.poll(() => page.evaluate(() => decodeURIComponent(location.hash))).toBe('#搜索页不要预渲染');
  const newerHash = await page.evaluate(() => location.hash);
  await page.clock.fastForward(800);
  await expect(newerHeading).toBeFocused();
  expect(await page.evaluate(() => location.hash)).toBe(newerHash);
  expect(await hasHighlight(page)).toBe(false);
});
