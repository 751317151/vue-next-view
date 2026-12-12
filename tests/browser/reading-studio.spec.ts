import { expect, test, type Page } from '@playwright/test';

const studio = (page: Page) => page.getByRole('region', { name: '阅读排版', exact: true });
const disclosure = (page: Page) => studio(page).locator('details');
const sizeGroup = (page: Page) => studio(page).getByRole('group', { name: '正文字号', exact: true });
const leadingGroup = (page: Page) => studio(page).getByRole('group', { name: '正文行距', exact: true });
const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const messages: string[] = []; errors.set(page, messages);
  page.on('pageerror', (error) => messages.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) messages.push(message.text()); });
  await page.addInitScript(() => sessionStorage.setItem('mochi-companion-hidden', '1'));
  await page.route('**/api/articles/*/comments**', (route) => route.fulfill({ json: { comments: [], shared: true, nextCursor: null } }));
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));
const open = async (page: Page) => {
  await page.goto('/article/nuxt4-seo-checklist', { waitUntil: 'domcontentloaded' });
  await expect(studio(page)).toHaveAttribute('data-ready', 'true');
};
const unfold = async (page: Page) => { await disclosure(page).locator('summary').click(); };
const followAnotherStory = async (page: Page) => {
  const title = page.getByRole('heading', { level: 1 });
  const previousTitle = await title.textContent();
  const nextStory = page.locator('.reading__step-link[href]').first();
  const destination = new URL((await nextStory.getAttribute('href'))!, page.url()).href;
  await nextStory.click();
  await expect(page).toHaveURL(destination);
  // The URL changes before the article transition replaces its old controls.
  await expect(title).not.toHaveText(previousTitle!);
  await expect(studio(page)).toHaveAttribute('data-ready', 'true');
  await expect(disclosure(page)).not.toHaveAttribute('open');
};
const typography = (page: Page, selector: string) => page.locator(selector).first().evaluate((node) => {
  const style = getComputedStyle(node); return { size: style.fontSize, leading: style.lineHeight };
});

test('the reading studio is folded before the body and opens with native keyboard focus', async ({ page }) => {
  await open(page);
  await expect(disclosure(page)).not.toHaveAttribute('open');
  expect(await studio(page).evaluate((node) => Boolean(node.compareDocumentPosition(document.querySelector('.reading__body')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
  await disclosure(page).locator('summary').focus(); await page.keyboard.press('Enter');
  await expect(disclosure(page)).toHaveAttribute('open', '');
  await expect(disclosure(page).locator('summary')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(sizeGroup(page).getByRole('radio', { name: '中', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(sizeGroup(page).getByRole('radio', { name: '大', exact: true })).toBeChecked();
  await expect(sizeGroup(page).getByRole('radio', { name: '大', exact: true })).toBeFocused();
  await expect(studio(page).getByRole('status')).toContainText('已记住这次排版');
  const sample = await typography(page, '.reading-studio__sample-text');
  const body = await typography(page, '.reading__body p');
  expect(sample.size).toBe(body.size);
});

test('both controls change the real body and sample, persist across reload, and reset without moving focus', async ({ page }) => {
  await open(page); await unfold(page);
  await sizeGroup(page).locator('label[for="reading-size-lg"]').click();
  await leadingGroup(page).locator('label[for="reading-leading-loose"]').click();
  await expect.poll(() => typography(page, '.reading__body p')).toEqual(await typography(page, '.reading-studio__sample-text'));
  expect(await page.evaluate(() => [localStorage.getItem('blackstar-read-size'), localStorage.getItem('blackstar-read-leading')])).toEqual(['lg', 'loose']);
  await page.reload({ waitUntil: 'domcontentloaded' }); await expect(studio(page)).toHaveAttribute('data-ready', 'true'); await unfold(page);
  await expect(sizeGroup(page).getByRole('radio', { name: '大', exact: true })).toBeChecked();
  await expect(leadingGroup(page).getByRole('radio', { name: '松', exact: true })).toBeChecked();
  const reset = studio(page).getByRole('button', { name: '回到初始排版', exact: true });
  await reset.focus(); await page.keyboard.press('Enter');
  await expect(reset).toBeFocused();
  await expect(sizeGroup(page).getByRole('radio', { name: '中', exact: true })).toBeChecked();
  await expect(leadingGroup(page).getByRole('radio', { name: '适中', exact: true })).toBeChecked();
  expect(await page.evaluate(() => [localStorage.getItem('blackstar-read-size'), localStorage.getItem('blackstar-read-leading')])).toEqual(['md', 'cozy']);
});

test('a blocked preference write keeps this visit comfortable and gives an honest receipt', async ({ page }) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key.startsWith('blackstar-read-')) throw new DOMException('Denied', 'QuotaExceededError');
      return write.call(this, key, value);
    };
  });
  await open(page); await unfold(page);
  const before = await typography(page, '.reading__body p');
  await sizeGroup(page).locator('label[for="reading-size-lg"]').click();
  await expect.poll(async () => (await typography(page, '.reading__body p')).size).not.toBe(before.size);
  await expect(studio(page).getByRole('status')).toContainText('浏览器没有允许保存');
  await expect(studio(page).getByRole('status')).not.toContainText('已记住');
});

test('a saved preference initializes without writes and follows client navigation to another story', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('blackstar-read-size', 'lg'); localStorage.setItem('blackstar-read-leading', 'loose');
    const write = Storage.prototype.setItem;
    (window as any).__readingWrites = [];
    Storage.prototype.setItem = function(key, value) {
      if (key.startsWith('blackstar-read-')) (window as any).__readingWrites.push([key, value]);
      return write.call(this, key, value);
    };
  });
  await open(page); await unfold(page);
  await expect(sizeGroup(page).getByRole('radio', { name: '大', exact: true })).toBeChecked();
  await expect(leadingGroup(page).getByRole('radio', { name: '松', exact: true })).toBeChecked();
  expect(await page.evaluate(() => (window as any).__readingWrites)).toEqual([]);
  await followAnotherStory(page); await unfold(page);
  await expect(sizeGroup(page).getByRole('radio', { name: '大', exact: true })).toBeChecked();
  await expect(leadingGroup(page).getByRole('radio', { name: '松', exact: true })).toBeChecked();
  expect(await page.evaluate(() => (window as any).__readingWrites)).toEqual([]);
});

test('a successful line-spacing write cannot hide an earlier unsaved font choice across client navigation', async ({ page }) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'blackstar-read-size') throw new DOMException('Denied', 'QuotaExceededError');
      return write.call(this, key, value);
    };
  });
  await open(page); await unfold(page);
  await sizeGroup(page).locator('label[for="reading-size-lg"]').click();
  await leadingGroup(page).locator('label[for="reading-leading-loose"]').click();
  await expect(studio(page).getByRole('status')).toContainText('浏览器没有允许保存');
  await followAnotherStory(page); await unfold(page);
  await expect(sizeGroup(page).getByRole('radio', { name: '大', exact: true })).toBeChecked();
  await leadingGroup(page).locator('label[for="reading-leading-snug"]').click();
  await expect(studio(page).getByRole('status')).toContainText('浏览器没有允许保存');
});

test('resetting with one denied write keeps an honest receipt and both controls usable', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('blackstar-read-size', 'lg'); localStorage.setItem('blackstar-read-leading', 'loose');
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'blackstar-read-size') throw new DOMException('Denied', 'QuotaExceededError');
      return write.call(this, key, value);
    };
  });
  await open(page); await unfold(page);
  await studio(page).getByRole('button', { name: '回到初始排版', exact: true }).click();
  await expect(sizeGroup(page).getByRole('radio', { name: '中', exact: true })).toBeChecked();
  await expect(leadingGroup(page).getByRole('radio', { name: '适中', exact: true })).toBeChecked();
  await expect(studio(page).getByRole('status')).toContainText('浏览器没有允许保存');
  expect(await page.evaluate(() => [localStorage.getItem('blackstar-read-size'), localStorage.getItem('blackstar-read-leading')])).toEqual(['lg', 'cozy']);
  await expect(sizeGroup(page).getByRole('radio', { name: '大', exact: true })).toBeEnabled();
});

test('adjusting the paper preserves body nodes, code actions, comment drafts and usable chapter targets', async ({ page }) => {
  await open(page);
  const body = await page.locator('.reading__body').elementHandle();
  const paragraph = await page.locator('.reading__body p').first().elementHandle();
  await page.locator('#article-comments').scrollIntoViewIfNeeded();
  await page.getByRole('textbox', { name: '评论内容', exact: true }).fill('排版调整后也替我留着。');
  const copies = page.locator('.reading__body').getByRole('button', { name: '复制代码', exact: true });
  const count = await copies.count();
  expect(count).toBeGreaterThan(0);
  await unfold(page); await sizeGroup(page).locator('label[for="reading-size-lg"]').click();
  await leadingGroup(page).locator('label[for="reading-leading-loose"]').click();
  expect(await body!.evaluate((node) => node === document.querySelector('.reading__body'))).toBe(true);
  expect(await paragraph!.evaluate((node) => node === document.querySelector('.reading__body p'))).toBe(true);
  await expect(copies).toHaveCount(count);
  await expect(page.getByRole('textbox', { name: '评论内容', exact: true })).toHaveValue('排版调整后也替我留着。');
  await page.locator('.waypoint summary').click();
  const chapter = page.locator('.waypoint__chapters a').nth(1);
  const targetHash = await chapter.getAttribute('href');
  await chapter.click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(targetHash);
  await expect(page.locator('.reading__body h2, .reading__body h3').nth(1)).toBeFocused();
});

for (const theme of ['light', 'dark']) {
  test(`320px ${theme} layout keeps every control and sample within the page`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.addInitScript((theme) => localStorage.setItem('blackstar-theme', theme), theme);
    await open(page); await unfold(page);
    await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /bs-dark/ : /^(?!.*bs-dark)/);
    await sizeGroup(page).locator('label[for="reading-size-lg"]').click();
    await leadingGroup(page).locator('label[for="reading-leading-loose"]').click();
    expect(await page.evaluate(() => Math.max(document.body.scrollWidth, document.documentElement.scrollWidth))).toBe(320);
    for (const node of [studio(page), studio(page).locator('.reading-studio__sample'), studio(page).getByRole('button')]) {
      expect(await node.evaluate((element) => { const rect = element.getBoundingClientRect(); return rect.left >= 0 && rect.right <= innerWidth; })).toBe(true);
    }
    expect(await sizeGroup(page).locator('label').first().evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  });
}

for (const preference of ['system', 'site', 'paused'] as const) {
  test(`${preference} motion preference stops the decorative print while typography still works`, async ({ page }) => {
    if (preference === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
    if (preference !== 'system') await page.addInitScript((key) => localStorage.setItem(key, key === 'blackstar-motion' ? 'reduced' : 'paused'), preference === 'site' ? 'blackstar-motion' : 'blackstar-ambient-motion');
    await open(page); await unfold(page);
    await sizeGroup(page).locator('label[for="reading-size-sm"]').click();
    await expect(sizeGroup(page).getByRole('radio', { name: '小', exact: true })).toBeChecked();
    for (const selector of ['.reading-studio__ink', '.reading-studio__book', '.reading-studio__panel']) {
      expect(await studio(page).locator(selector).evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
    }
  });
}

test('an early native unfold survives hydration while typography controls wait honestly for readiness', async ({ page }) => {
  let release!: () => void; const gate = new Promise<void>((done) => { release = done; });
  await page.route('**/_nuxt/**', async (route) => { if (route.request().resourceType() === 'script') await gate; await route.continue(); });
  await page.goto('/article/nuxt4-seo-checklist', { waitUntil: 'commit' });
  await disclosure(page).locator('summary').click();
  await expect(disclosure(page)).toHaveAttribute('open', '');
  await expect(sizeGroup(page).getByRole('radio', { name: '大', exact: true })).toBeDisabled();
  release();
  await expect(studio(page)).toHaveAttribute('data-ready', 'true');
  await expect(disclosure(page)).toHaveAttribute('open', '');
  await expect(sizeGroup(page).getByRole('radio', { name: '大', exact: true })).toBeEnabled();
});

test('without JavaScript the disclosure and article remain readable with an explicit settings limitation', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 740 } });
  const page = await context.newPage();
  try {
    await page.goto('/article/nuxt4-seo-checklist', { waitUntil: 'domcontentloaded' });
    await disclosure(page).locator('summary').click();
    await expect(studio(page).getByText('排版调整需要 JavaScript；正文仍可直接阅读。', { exact: true })).toBeVisible();
    await expect(sizeGroup(page).getByRole('radio', { name: '大', exact: true })).toBeDisabled();
    await expect(studio(page).getByRole('button', { name: '回到初始排版', exact: true })).toBeDisabled();
    await expect(page.locator('.reading__body h2').first()).toBeAttached();
    await page.locator('.reading__body h2').first().scrollIntoViewIfNeeded();
    await expect(page.locator('.reading__body h2').first()).toBeVisible();
  } finally { await context.close(); }
});
