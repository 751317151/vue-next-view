import { expect, test, type Page } from '@playwright/test';

const shelf = (page: Page) => page.getByRole('region', { name: '续页书摊', exact: true });
const books = (page: Page) => shelf(page).locator('.next-books__book');
const issues = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const messages: string[] = []; issues.set(page, messages);
  page.on('pageerror', (error) => messages.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) messages.push(message.text()); });
  await page.addInitScript(() => sessionStorage.setItem('mochi-companion-hidden', '1'));
  await page.route('**/api/articles/*/comments**', (route) => route.fulfill({ json: { comments: [], shared: true, nextCursor: null } }));
});
test.afterEach(({ page }) => expect(issues.get(page)).toEqual([]));

const openArticle = async (page: Page) => {
  await page.goto('/article/nuxt4-seo-checklist', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#reading-studio')).toHaveAttribute('data-ready', 'true');
  await expect(shelf(page)).toBeAttached();
};
const visitFixture = async (page: Page, recommendations: unknown[], current: { tags?: string[]; category?: string } = {}) => {
  await openArticle(page);
  const data = await (await page.request.get('/api/articles/vue3-composition-patterns')).json();
  await page.route('**/api/articles/vue3-composition-patterns', (route) => route.fulfill({ json: { ...data, category: '前端架构', tags: [' Nuxt ', 'SEO'], ...current, recommendations } }));
  await page.route('**/article/vue3-composition-patterns/_payload.json*', (route) => route.fulfill({ status: 404, body: '' }));
  const response = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/articles/vue3-composition-patterns');
  await shelf(page).locator('a[href="/article/vue3-composition-patterns"]').click();
  await response;
  await expect(page).toHaveURL(/vue3-composition-patterns$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(data.articleTitle);
};
const fixture = (overrides = {}) => ({ id: 101, slug: 'fixture-tag', articleTitle: '一篇可以慢慢挑的故事', articleCover: '', createTime: '2026-01-01', tags: ['nuxt', 'seo'], category: '创意实验', summary: '真实的简介，会在翻开后出现。', ...overrides });

test('the bookstall uses real recommendation links and summaries without pretending unrelated stories share a topic', async ({ page }) => {
  const data = await (await page.request.get('/api/articles/nuxt4-seo-checklist')).json();
  await openArticle(page);
  await expect(books(page)).toHaveCount(data.recommendations.length);
  for (const [index, recommendation] of data.recommendations.entries()) {
    const book = books(page).nth(index);
    await expect(book.locator('details')).not.toHaveAttribute('open');
    await expect(book.getByRole('link')).toHaveAttribute('href', '/article/' + recommendation.slug);
    await expect(book.getByRole('link')).toHaveText(recommendation.articleTitle);
    await expect(book.locator('.next-books__reason')).toHaveText('换个话题逛逛');
    await expect(book.locator('.next-books__description')).not.toBeVisible();
    await book.locator('summary').click();
    await expect(book.locator('.next-books__description')).toHaveText(recommendation.summary);
  }
  expect(await shelf(page).evaluate((node) => node.closest('.reading__body, .reading__journey, .reading__finale') === null)).toBe(true);
});

test('native keyboard unfolding leaves title navigation independent and preserves body nodes and comment drafts', async ({ page }) => {
  await openArticle(page);
  const body = await page.locator('.reading__body').elementHandle();
  await page.locator('#article-comments').scrollIntoViewIfNeeded();
  await page.getByRole('textbox', { name: '评论内容', exact: true }).fill('挑好下一本，再带着这句话回来。');
  const first = books(page).first(); const summary = first.locator('summary');
  await summary.focus(); await page.keyboard.press('Enter');
  await expect(first.locator('details')).toHaveAttribute('open', '');
  await expect(summary).toBeFocused();
  await page.keyboard.press('Space');
  await expect(first.locator('details')).not.toHaveAttribute('open');
  await page.keyboard.press('Shift+Tab');
  await expect(first.getByRole('link')).toBeFocused();
  expect(await shelf(page).locator('summary a, a details, a summary').count()).toBe(0);
  expect(await body!.evaluate((node) => node === document.querySelector('.reading__body'))).toBe(true);
  await expect(page.getByRole('textbox', { name: '评论内容', exact: true })).toHaveValue('挑好下一本，再带着这句话回来。');
  const destination = new URL((await first.getByRole('link').getAttribute('href'))!, page.url()).href;
  const title = await first.getByRole('link').textContent();
  await page.keyboard.press('Enter'); await expect(page).toHaveURL(destination);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title!);
  await expect(books(page).first().locator('details')).not.toHaveAttribute('open');
});

test('matching reasons share the ranking rules, missing summaries stay honest, and markup stays text', async ({ page }) => {
  await visitFixture(page, [fixture(), fixture({ id: 102, slug: 'fixture-category', tags: [], category: '前端架构', summary: '  ' }), fixture({ id: 103, slug: 'fixture-neutral', tags: [' '], category: '另一类', summary: '<img src=x onerror="window.__unsafeBook=true">' })]);
  await expect(books(page)).toHaveCount(3);
  await expect(books(page).nth(0).locator('.next-books__reason')).toHaveText('也在写 Nuxt');
  await expect(books(page).nth(1).locator('.next-books__reason')).toHaveText('同在「前端架构」');
  await expect(books(page).nth(2).locator('.next-books__reason')).toHaveText('换个话题逛逛');
  for (const book of await books(page).all()) await book.locator('summary').click();
  await expect(books(page).nth(0).locator('.next-books__shared-tags')).toHaveText(/Nuxt.*SEO/);
  await expect(books(page).nth(1).locator('.next-books__description')).toHaveText('这页还没有简介，可以直接翻进故事里。');
  await expect(books(page).nth(2).locator('.next-books__description')).toContainText('<img src=x');
  expect(await books(page).nth(2).locator('.next-books__description img').count()).toBe(0);
  expect(await page.evaluate(() => (window as any).__unsafeBook)).toBeUndefined();
});

test('a modified title click opens a real second page and keeps the current book unfolded', async ({ page }) => {
  await openArticle(page);
  const first = books(page).first(); await first.locator('summary').click();
  const destination = new URL((await first.getByRole('link').getAttribute('href'))!, page.url()).href;
  const popupPromise = page.context().waitForEvent('page');
  await first.getByRole('link').click({ modifiers: ['ControlOrMeta'] });
  const popup = await popupPromise;
  try {
    await popup.waitForURL(destination, { waitUntil: 'domcontentloaded' });
    await expect(popup.getByRole('heading', { level: 1 })).toHaveText((await first.getByRole('link').textContent())!);
    await expect(page).toHaveURL(/nuxt4-seo-checklist$/);
    await expect(first.locator('details')).toHaveAttribute('open', '');
  } finally { await popup.close(); }
});

test('no recommendations leave no empty stall or invented books', async ({ page }) => {
  await visitFixture(page, []);
  await expect(shelf(page)).toHaveCount(0);
  await expect(page.locator('.reading__body')).toBeAttached();
});

test('a larger response is bounded to four real books in API order', async ({ page }) => {
  await visitFixture(page, Array.from({ length: 6 }, (_, index) => fixture({ id: index + 101, slug: 'book-' + index, articleTitle: '第 ' + index + ' 本故事' })));
  await expect(books(page)).toHaveCount(4);
  await expect(shelf(page).getByRole('link')).toHaveText(['第 0 本故事', '第 1 本故事', '第 2 本故事', '第 3 本故事']);
});

for (const theme of ['light', 'dark']) {
  test('320px ' + theme + ' keeps long titles, tags and open pages readable with generous controls', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.addInitScript((value) => localStorage.setItem('blackstar-theme', value), theme);
    const longTag = 'VeryLongUnbrokenCreativeTag'.repeat(5);
    await visitFixture(page, [fixture({ articleTitle: '慢慢读也不会被裁掉的长长长长长长长长长长长长长长长长标题', tags: [longTag, 'nuxt'], summary: 'AReallyLongUnbrokenSummary'.repeat(16) })], { tags: [longTag, 'Nuxt'] });
    // An unbroken tag also appears in the article metadata, before the stall.
    // Page-wide overflow changes a mobile browser's visual viewport and hit targets.
    expect(await page.evaluate(() => Math.max(document.body.scrollWidth, document.documentElement.scrollWidth))).toBe(320);
    await expect(page.locator('.reading__tags li').first()).toHaveText('#' + longTag);
    expect(await page.locator('.reading__tags').evaluate((node) => {
      const tag = node.querySelector('li')!.getBoundingClientRect();
      const list = node.getBoundingClientRect();
      return tag.width <= list.width && tag.left >= 0 && tag.right <= 320;
    })).toBe(true);
    const first = books(page).first(); await first.locator('summary').click();
    await expect(first.locator('.next-books__reason')).toHaveText('也在写 ' + longTag);
    await expect(first.locator('.next-books__shared-tags li').first()).toHaveText(longTag);
    await expect(first.locator('.next-books__shared-tags li').first()).toBeVisible();
    expect(await page.evaluate(() => Math.max(document.body.scrollWidth, document.documentElement.scrollWidth))).toBe(320);
    for (const node of [shelf(page), first, first.getByRole('link'), first.locator('summary'), first.locator('.next-books__description'), first.locator('.next-books__reason'), first.locator('.next-books__shared-tags li').first()]) {
      const rect = await node.boundingBox(); expect(rect!.x).toBeGreaterThanOrEqual(0); expect(rect!.x + rect!.width).toBeLessThanOrEqual(320);
    }
    expect((await first.locator('summary').boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect((await first.getByRole('link').boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /bs-dark/ : /^(?!.*bs-dark)/);
  });
}

for (const preference of ['system', 'site', 'paused'] as const) {
  test(preference + ' motion preference stops decorative page turning while native disclosure still works', async ({ page }) => {
    if (preference === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
    else await page.addInitScript((key) => localStorage.setItem(key, key === 'blackstar-motion' ? 'reduced' : 'paused'), preference === 'site' ? 'blackstar-motion' : 'blackstar-ambient-motion');
    await openArticle(page); await books(page).first().locator('summary').click();
    await expect(books(page).first().locator('.next-books__description')).toBeVisible();
    for (const selector of ['.next-books__leaf', '.next-books__page']) {
      expect(await books(page).first().locator(selector).evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
      expect(await books(page).first().locator(selector).evaluate((node) => getComputedStyle(node).transitionDuration)).toBe('0s');
    }
  });
}

test('a native page opened before hydration stays open without a mismatch', async ({ page }) => {
  let release!: () => void; const gate = new Promise<void>((done) => { release = done; });
  await page.route('**/_nuxt/**', async (route) => { if (route.request().resourceType() === 'script') await gate; await route.continue(); });
  await page.goto('/article/nuxt4-seo-checklist', { waitUntil: 'commit' });
  await books(page).first().locator('summary').click();
  await expect(books(page).first().locator('details')).toHaveAttribute('open', '');
  release(); await expect(page.locator('#reading-studio')).toHaveAttribute('data-ready', 'true');
  await expect(books(page).first().locator('details')).toHaveAttribute('open', '');
  await expect(books(page).first().locator('.next-books__description')).toBeVisible();
});

test('without JavaScript the real summaries unfold and title links still reach the next story', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 740 } });
  const page = await context.newPage();
  try {
    await page.goto('/article/nuxt4-seo-checklist', { waitUntil: 'domcontentloaded' });
    const first = books(page).first(); await first.locator('summary').click();
    await expect(first.locator('.next-books__description')).toBeVisible();
    const title = await first.getByRole('link').textContent();
    const destination = new URL((await first.getByRole('link').getAttribute('href'))!, page.url()).href;
    await first.getByRole('link').click(); await expect(page).toHaveURL(destination);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title!);
  } finally { await context.close(); }
});
