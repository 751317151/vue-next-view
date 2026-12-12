import { devices, expect, test, type Page } from '@playwright/test';

test.setTimeout(90_000);
test.use({
  userAgent: devices['Desktop Chrome'].userAgent,
  isMobile: false, hasTouch: false, deviceScaleFactor: 1,
  viewport: { width: 390, height: 844 },
});

const articlePath = '/article/nuxt4-seo-checklist';
const bookmark = (page: Page) => page.locator('.waypoint');
const paper = (page: Page) => bookmark(page).locator('details');
const summary = (page: Page) => bookmark(page).locator('summary');
// Keep a DOM locator for assertions after the native details has closed.
const chapters = (page: Page) => bookmark(page).locator('.waypoint__chapters');
const steps = (page: Page) => bookmark(page).getByRole('navigation', { name: '前后章节', exact: true });
const headings = (page: Page) => page.locator('.reading__body').locator('h2[id], h3[id]');
const errorsByPage = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  errorsByPage.set(page, errors);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) errors.push(message.text());
  });
  await page.route('**/api/articles/*/comments**', (route) => route.fulfill({
    json: { comments: [], shared: true, nextCursor: null },
  }));
});
test.afterEach(async ({ page }) => { expect(errorsByPage.get(page) || []).toEqual([]); });

const setup = async (page: Page, preference: 'gentle' | 'system' | 'site' | 'paused' = 'gentle') => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: preference === 'system' ? 'reduce' : 'no-preference' });
  await page.addInitScript((preference) => {
    localStorage.setItem('blackstar-theme', 'light');
    localStorage.setItem('blackstar-motion', preference === 'gentle' || preference === 'site' ? 'reduced' : 'full');
    localStorage.setItem('blackstar-ambient-motion', preference === 'paused' ? 'paused' : 'on');
    sessionStorage.setItem('mochi-companion-hidden', '1');
  }, preference);
  const response = await page.goto(articlePath, { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);
  await expect(bookmark(page)).toHaveClass(/is-ready/);
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  return response!;
};

const openChapters = async (page: Page) => {
  if (await paper(page).getAttribute('open') === null) await summary(page).click();
  await expect(chapters(page)).toBeVisible();
};
const followChapter = async (page: Page, index: number) => {
  await openChapters(page);
  const link = chapters(page).getByRole('link').nth(index);
  const href = (await link.getAttribute('href'))!;
  await link.click();
  await expect.poll(() => page.evaluate(() => decodeURIComponent(location.hash))).toBe(decodeURIComponent(href));
  await expect(headings(page).nth(index)).toBeFocused();
  await expect(paper(page)).not.toHaveAttribute('open', '');
  await expect(bookmark(page).locator('.waypoint__copy strong')).toHaveText(await headings(page).nth(index).innerText());
  return href;
};
const scrollToChapter = async (page: Page, index: number) => {
  await headings(page).nth(index).evaluate((heading) => {
    const offset = Number.parseFloat(getComputedStyle(heading).scrollMarginTop) || 0;
    window.scrollTo({ top: window.scrollY + heading.getBoundingClientRect().top - offset, behavior: 'instant' });
  });
};
const assertWidth = async (page: Page) => {
  const sizes = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
  }));
  expect(sizes.content).toBeLessThanOrEqual(sizes.viewport);
};

test.describe('native chapter navigation', () => {
  test.use({ javaScriptEnabled: false });

  test('SSR supplies the complete chapter links and the paper opens without JavaScript', async ({ page }) => {
    const response = await page.goto(articlePath);
    expect(response?.status()).toBe(200);
    const html = await response!.text();
    expect(html).toMatch(/class="waypoint(?:\s|")/);
    expect(html).toContain('aria-label="文章章节"');
    await expect(bookmark(page)).not.toHaveClass(/is-ready/);
    await expect(bookmark(page)).toHaveCSS('position', 'relative');
    const count = await headings(page).count();
    expect(count).toBeGreaterThanOrEqual(2);
    await summary(page).click();
    await expect(paper(page)).toHaveAttribute('open', '');
    await expect(chapters(page).getByRole('link')).toHaveCount(count);
    for (let index = 0; index < count; index += 1) {
      const id = (await headings(page).nth(index).getAttribute('id'))!;
      await expect(chapters(page).getByRole('link').nth(index)).toHaveAttribute('href', '#' + encodeURIComponent(id));
      await expect(chapters(page).getByRole('link').nth(index)).toContainText(await headings(page).nth(index).innerText());
    }
    const target = chapters(page).getByRole('link').nth(1);
    const href = (await target.getAttribute('href'))!;
    await target.click();
    await expect.poll(() => page.evaluate(() => decodeURIComponent(location.hash))).toBe(decodeURIComponent(href));
    await expect(page.locator('.reading__body :target')).toHaveText(await headings(page).nth(1).innerText());
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/article\/nuxt4-seo-checklist$/);
  });
});

test('the chapter paper supports keyboard disclosure, tabbing and Escape focus return', async ({ page }) => {
  await setup(page);
  await summary(page).focus();
  await page.keyboard.press('Enter');
  await expect(paper(page)).toHaveAttribute('open', '');
  await page.keyboard.press('Tab');
  await expect(chapters(page).getByRole('link').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(paper(page)).not.toHaveAttribute('open', '');
  await expect(summary(page)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(chapters(page)).toBeVisible();
});

test('chapter activation uses native history and temporarily focuses the destination heading', async ({ page }) => {
  await setup(page);
  const firstHash = await followChapter(page, 1);
  const target = headings(page).nth(1);
  await expect(target).toHaveAttribute('tabindex', '-1');
  await expect(chapters(page).locator('a[aria-current="location"]')).toHaveAttribute('href', firstHash);
  await summary(page).focus();
  await expect(target).not.toHaveAttribute('tabindex', '-1');
  await followChapter(page, 2);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => decodeURIComponent(location.hash))).toBe(decodeURIComponent(firstHash));
});

test('previous and next chapter links respect both ends of the story', async ({ page }) => {
  await setup(page);
  await expect(steps(page).getByRole('link')).toHaveCount(1);
  await expect(steps(page).getByRole('link')).toHaveAttribute('aria-label', /^开始阅读：/);
  await expect(steps(page).getByText('没有上一节', { exact: true })).toHaveCount(1);
  await steps(page).getByRole('link').click();
  await expect(headings(page).first()).toBeFocused();
  await expect(steps(page).getByRole('link')).toHaveCount(1);
  await expect(steps(page).getByRole('link')).toHaveAttribute('aria-label', /^下一节：/);
  const last = (await headings(page).count()) - 1;
  await followChapter(page, last);
  await expect(steps(page).getByRole('link')).toHaveCount(1);
  await expect(steps(page).getByText('已经是最后一节', { exact: true })).toHaveCount(1);
  const previous = steps(page).getByRole('link', { name: /^上一节：/ });
  const previousId = (await headings(page).nth(last - 1).getAttribute('id'))!;
  await expect(previous).toHaveAttribute('href', '#' + encodeURIComponent(previousId));
  await previous.click();
  await expect(headings(page).nth(last - 1)).toBeFocused();
});

test('scroll tracking keeps the current hash, comment draft and focus owner', async ({ page }) => {
  await setup(page);
  await page.locator('#article-comments').scrollIntoViewIfNeeded();
  const draft = page.locator('.article-comments').getByLabel('评论内容', { exact: true });
  const text = '翻几页故事，这封还没写完的回信也留在原处。';
  await draft.fill(text);
  const hash = await followChapter(page, 2);
  await expect(draft).toHaveValue(text);
  await draft.focus();
  await scrollToChapter(page, 0);
  await expect(bookmark(page).locator('.waypoint__copy strong')).toHaveText(await headings(page).first().innerText());
  await expect(draft).toBeFocused();
  await expect(draft).toHaveValue(text);
  expect(await page.evaluate(() => decodeURIComponent(location.hash))).toBe(decodeURIComponent(hash));
  await expect(headings(page).first()).not.toHaveAttribute('tabindex', '-1');
});

test('the bookmark docks above a chapter and leaves with the end of the body', async ({ page }) => {
  await setup(page);
  await followChapter(page, 1);
  await expect.poll(() => bookmark(page).evaluate((element) => {
    const top = Number.parseFloat(getComputedStyle(element).top);
    return Math.abs(element.getBoundingClientRect().top - top);
  })).toBeLessThanOrEqual(1);
  const placement = await headings(page).nth(1).evaluate((heading) => {
    const paper = document.querySelector('.waypoint')!.getBoundingClientRect();
    const chapter = heading.getBoundingClientRect();
    return { paperBottom: paper.bottom, chapterTop: chapter.top };
  });
  expect(placement.chapterTop).toBeGreaterThan(placement.paperBottom + 4);
  await page.locator('.reading__finale').evaluate((element) => element.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await expect.poll(() => bookmark(page).evaluate((element) => element.getBoundingClientRect().bottom)).toBeLessThanOrEqual(0);
  await expect(bookmark(page)).not.toBeInViewport();
});

test('opening the paper before it docks keeps the complete menu inside the viewport', async ({ page }) => {
  await setup(page);
  await bookmark(page).evaluate((element) => {
    const top = element.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: Math.max(0, top - window.innerHeight * .68), behavior: 'instant' });
  });
  await summary(page).click();
  await expect(chapters(page)).toBeVisible();
  await expect.poll(() => chapters(page).evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= window.innerHeight;
  })).toBe(true);
  await expect(summary(page)).toBeFocused();
});

test('a wrapped desktop header leaves room for the bookmark and native chapter target', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await setup(page);
  await followChapter(page, 1);
  const header = page.locator('.site-shell__header');
  await header.locator('a').first().focus();
  await expect.poll(() => page.evaluate(() => {
    const header = document.querySelector('.site-shell__header')!.getBoundingClientRect();
    const bookmark = document.querySelector('.waypoint')!.getBoundingClientRect();
    const target = document.querySelector('.reading__body h2:nth-of-type(2)')!.getBoundingClientRect();
    return header.top >= 0 && bookmark.top >= header.bottom + 4 && target.top >= bookmark.bottom + 4;
  })).toBe(true);
  await assertWidth(page);
});

for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
  test(`chapter links remain usable at ${viewport.width} by ${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await setup(page);
    await scrollToChapter(page, 0);
    await openChapters(page);
    await assertWidth(page);
    const menu = chapters(page);
    await expect(menu).toBeVisible();
    await expect.poll(() => menu.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= document.documentElement.clientWidth;
    })).toBe(true);
    const last = menu.getByRole('link').last();
    await last.focus();
    await expect(last).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(headings(page).last()).toBeFocused();
    await expect(paper(page)).not.toHaveAttribute('open', '');
    await assertWidth(page);
    if (viewport.height < 480) await expect(bookmark(page)).toHaveCSS('position', 'relative');
  });
}

for (const preference of ['system', 'site', 'paused'] as const) {
  test(`${preference} motion preference quiets ink and paper while retaining navigation`, async ({ page }) => {
    await setup(page, preference);
    await followChapter(page, 1);
    await expect(bookmark(page).locator('.waypoint__stamp b')).toHaveCSS('animation-name', 'none');
    await openChapters(page);
    await expect(chapters(page)).toHaveCSS('animation-name', 'none');
    await expect(chapters(page).getByRole('link').nth(1)).toHaveAttribute('aria-current', 'location');
  });
}
