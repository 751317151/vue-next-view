import { devices, expect, test, type Page } from '@playwright/test';
import type { PublicArticleListItem } from '../../src/types/article';

const stories: PublicArticleListItem[] = [
  ['first-note', '第一封前端观测手记', '前端手记'],
  ['quiet-note', '窗边的一杯慢茶', '生活手记'],
  ['second-tech', '给组件留一点呼吸', '前端手记'],
  ['loose-page', '还没归类的一页心事', ''],
  ['another-day', '在晚风里记下一天', '生活手记'],
  ['last-note', '第六页的星光', '前端手记'],
  ['older-note', '第七篇不进入首页最近六篇', '更早的分类'],
].map(([slug, articleTitle, category], index) => ({
  id: index + 401, slug: slug!, articleTitle: articleTitle!, category, articleCover: '',
  createTime: '2026-12-01', updateTime: '2026-12-01', tags: [],
  summary: '把正在学习的过程，写成以后还能读懂的小故事。', excerpt: '测试用的公开文章摘要。',
  wordCount: 800, readingMinutes: 2,
}));
const section = (page: Page) => page.locator('.home__latest');
const filters = (page: Page) => section(page).getByRole('group', { name: '筛选最近的故事' });
const links = (page: Page) => section(page).locator('.article-card');
const count = (page: Page) => section(page).getByRole('status');
const all = (page: Page) => filters(page).getByRole('button', { name: /全部故事/ });

const openFixture = async (page: Page) => {
  await page.route('**/api/articles', (route) => route.fulfill({ json: stories }));
  // The fixture belongs to a real client navigation; avoid a previously built
  // homepage payload bypassing the API response under test.
  await page.route('**/_payload.json*', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/friend');
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  await page.locator('.site-shell__brand').click();
  await expect(page).toHaveURL(/\/$/);
  await expect(all(page)).toBeEnabled();
  await expect(links(page)).toHaveCount(6);
  await expect(links(page).first().getByRole('heading')).toHaveText(stories[0]!.articleTitle);
  // Client navigation briefly scales the whole page to .992. Measure targets
  // after that existing route entrance has settled, as a reader sees them.
  await expect(page.locator('.home-page')).toHaveCSS('transform', 'none');
};

test('recent-story filters use only the real six-story window and work with a keyboard', async ({ page }) => {
  await openFixture(page);
  await expect(filters(page).getByRole('button')).toHaveCount(4);
  await expect(filters(page)).not.toContainText('更早的分类');
  await expect(count(page)).toHaveText('显示 6 / 6 篇故事');
  await expect(section(page).locator('.article-card-wrap--featured')).toHaveCount(1);
  const life = filters(page).getByRole('button', { name: '只看生活手记', exact: true });
  await life.focus();
  await page.keyboard.press('Space');
  await expect(life).toBeFocused();
  await expect(life).toHaveAttribute('aria-pressed', 'true');
  await expect(all(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(filters(page).locator('button[aria-pressed="true"]')).toHaveCount(1);
  await expect(count(page)).toHaveText('显示 2 / 6 篇故事');
  expect(await links(page).evaluateAll((items) => items.map((item) => item.getAttribute('href')))).toEqual(['/article/quiet-note', '/article/another-day']);
  await expect(section(page).locator('.article-card-wrap--featured h3')).toHaveText('窗边的一杯慢茶');
  await filters(page).getByRole('button', { name: '只看随笔', exact: true }).click();
  await expect(links(page)).toHaveCount(1);
  await expect(links(page).first()).toHaveAttribute('href', '/article/loose-page');
  await all(page).focus();
  await page.keyboard.press('Enter');
  await expect(all(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(links(page)).toHaveCount(6);
  expect(await section(page).locator('h3').allTextContents()).toEqual(stories.slice(0, 6).map((story) => story.articleTitle));
});

test('paper cards and category controls fit narrow screens in either theme', async ({ page }) => {
  await openFixture(page);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth);
      expect(overflow, `${colorScheme} at ${width}px`).toBeLessThanOrEqual(0);
      for (const button of await filters(page).getByRole('button').all()) {
        expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      expect((await section(page).locator('.article-card__star').first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
      const first = await links(page).first().boundingBox();
      const second = await links(page).nth(1).boundingBox();
      expect(first).not.toBeNull();
      expect(second).not.toBeNull();
      if (width >= 768) expect(first!.width).toBeGreaterThan(second!.width * 1.7);
      const featured = links(page).first();
      await expect(featured.locator('.article-card__plate time')).toHaveCount(0);
      await expect(featured.locator('.article-card__meta time')).toHaveAttribute('datetime', stories[0]!.createTime);
    }
  }
  await filters(page).getByRole('button', { name: '只看前端手记', exact: true }).click();
  await expect(count(page)).toHaveText('显示 3 / 6 篇故事');
});

test('featured covers draw different small motifs for technical, creative and life categories', async ({ page }) => {
  await page.route('**/api/articles', (route) => route.fulfill({ json: [
    { ...stories[0]!, category: '前端架构' },
    { ...stories[1]!, category: '创意实验' },
    { ...stories[2]!, category: '生活手记' },
  ] }));
  await page.route('**/_payload.json*', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/friend');
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  await page.locator('.site-shell__brand').click();
  await expect(links(page)).toHaveCount(3);
  const covers = section(page).locator('.article-card__art');
  await expect(covers.nth(0)).toHaveClass(/article-card__art--technical/);
  await expect(covers.nth(1)).toHaveClass(/article-card__art--creative/);
  await expect(covers.nth(2)).toHaveClass(/article-card__art--life/);
  await expect(covers.nth(0).locator('.article-card__motif--technical')).toBeVisible();
  await expect(covers.nth(1).locator('.article-card__motif--creative')).toBeVisible();
  await expect(covers.nth(2).locator('.article-card__motif--life')).toBeVisible();
});

test('the desk note switches between current work, the latest post and the next stop', async ({ page }) => {
  await openFixture(page);
  const note = page.locator('.home__observatory');
  const switches = note.getByRole('group', { name: '查看桌上的不同记录' });
  const now = switches.getByRole('button', { name: '正在做', exact: true });
  const recent = switches.getByRole('button', { name: '最近写', exact: true });
  const next = switches.getByRole('button', { name: '下一步', exact: true });
  const status = note.getByRole('status');

  await expect(now).toHaveAttribute('aria-pressed', 'true');
  await expect(status).toContainText('把博客迁到 Nuxt 4');
  await expect(note.getByRole('link', { name: /查看最近进度/ })).toHaveAttribute('href', '/now');

  await recent.focus();
  await page.keyboard.press('Space');
  await expect(recent).toHaveAttribute('aria-pressed', 'true');
  await expect(now).toHaveAttribute('aria-pressed', 'false');
  await expect(status).toContainText(stories[0]!.articleTitle);
  await expect(status).toContainText(stories[0]!.summary!);
  await expect(note.getByRole('link', { name: /打开最近一篇/ })).toHaveAttribute('href', '/article/first-note');

  await next.click();
  await expect(next).toHaveAttribute('aria-pressed', 'true');
  await expect(status).toContainText('给首页再留一点空位');
  await expect(note.getByRole('link', { name: /去我的书桌/ })).toHaveAttribute('href', '/desk');
});

test('a keyboard reader can collect a paper without opening its article', async ({ page }) => {
  await openFixture(page);
  const star = section(page).locator('.article-card__star').first();
  await links(page).first().focus();
  await page.keyboard.press('Tab');
  await expect(star).toBeFocused();
  await expect(star).toHaveCSS('opacity', '1');
  await page.keyboard.press('Space');
  await expect(star).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('blackstar-star-jar') || '[]').map((item: { slug: string }) => item.slug))).toContain(stories[0]!.slug);
  await page.keyboard.press('Space');
  await expect(star).toHaveAttribute('aria-pressed', 'false');
});

for (const preference of ['system', 'site'] as const) {
  test(preference + ' reduced motion keeps card and filter focus feedback still', async ({ page }) => {
    if (preference === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
    else await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'reduced'));
    await openFixture(page);
    await all(page).focus();
    await page.keyboard.press('Tab');
    await links(page).first().focus();
    await expect(links(page).first()).toBeFocused();
    await expect(links(page).first()).toHaveCSS('transform', 'none');
    await expect(links(page).first().locator('.article-card__emblem')).toHaveCSS('transform', 'none');
    await expect(links(page).first().locator('.article-card__sky')).toHaveCSS('transform', 'none');
    await expect(links(page).first().locator('.article-card__light')).toHaveCSS('display', 'none');
    for (const element of [links(page).first(), links(page).first().locator('.article-card__orbits'), all(page)]) {
      const durations = await element.evaluate((node) =>
        getComputedStyle(node).transitionDuration
          .split(',')
          .map((value) => Number.parseFloat(value)),
      );
      expect(durations.every((seconds) => seconds <= .00001)).toBe(true);
    }
    await expect(section(page).locator('.article-card__star').first()).toHaveCSS('opacity', '1');
    await filters(page).getByRole('button', { name: '只看生活手记', exact: true }).click();
    await expect(links(page)).toHaveCount(2);
    expect(await page.locator('.home-page').evaluate((node) => node.getAnimations({ subtree: true }).filter((animation) => animation.id.startsWith('home-')).length)).toBe(0);
  });
}

test('rapid story changes keep only the final real list and settle at its natural height', async ({ page }) => {
  await openFixture(page);
  await filters(page).scrollIntoViewIfNeeded();
  await filters(page).evaluate(async (group) => {
    const buttons = Array.from(group.querySelectorAll('button'));
    for (const label of ['只看生活手记', '只看随笔', '全部故事']) {
      buttons.find((button) => label === '全部故事' ? !button.hasAttribute('aria-label') : button.getAttribute('aria-label') === label)!.click();
      await new Promise(requestAnimationFrame);
    }
  });
  await expect(links(page)).toHaveCount(6);
  await expect(count(page)).toHaveText('显示 6 / 6 篇故事');
  await expect(section(page).locator('.home__story-stage')).not.toHaveClass(/is-changing/);
  expect(await section(page).locator('h3').allTextContents()).toEqual(stories.slice(0, 6).map((story) => story.articleTitle));
  expect(await section(page).locator('.home__story-stage').evaluate((node) => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1);
});

test('focus restores an expanding story list before a lower card could be clipped', async ({ page }) => {
  await openFixture(page);
  await filters(page).getByRole('button', { name: '只看随笔', exact: true }).click();
  await expect(links(page)).toHaveCount(1);
  await expect(section(page).locator('.home__story-stage')).not.toHaveClass(/is-changing/);
  const expanding = await filters(page).evaluate(async (group) => {
    (group.querySelector('button') as HTMLButtonElement).click();
    await new Promise(requestAnimationFrame);
    const stage = document.querySelector('.home__story-stage')!;
    const animation = stage.getAnimations().find((item) => item.id === 'home-stories');
    animation?.pause();
    return Boolean(animation);
  });
  expect(expanding).toBe(true);
  await expect(links(page)).toHaveCount(6);
  await links(page).last().focus();
  await expect(links(page).last()).toBeFocused();
  await expect(section(page).locator('.home__story-stage')).not.toHaveClass(/is-changing/);
  expect(await section(page).locator('.home__story-stage').evaluate((node) => node.getAnimations().length)).toBe(0);
  expect(await section(page).locator('.home__story-stage').evaluate((node) => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1);
});

test('a section enters once, stays readable on return, and settles immediately for focus', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Element.prototype.animate;
    (window as typeof window & { observatoryEntrances: number }).observatoryEntrances = 0;
    Element.prototype.animate = function (...args) {
      if (this.matches('.home__observatory')) (window as typeof window & { observatoryEntrances: number }).observatoryEntrances++;
      return original.apply(this, args);
    };
  });
  await openFixture(page);
  const intro = page.locator('.home__observatory');
  await intro.scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => (window as typeof window & { observatoryEntrances: number }).observatoryEntrances)).toBe(1);
  await intro.getByRole('link').first().focus();
  await expect(intro).toHaveCSS('opacity', '1');
  await expect(intro).toHaveCSS('translate', 'none');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('.home-hero')).toBeInViewport();
  await intro.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => (window as typeof window & { observatoryEntrances: number }).observatoryEntrances)).toBe(1);
  await expect(intro).toHaveCSS('opacity', '1');
});

test.describe('fine-pointer paper covers', () => {
  test.use({ userAgent: devices['Desktop Chrome'].userAgent, isMobile: false, hasTouch: false, deviceScaleFactor: 1, viewport: { width: 1440, height: 900 } });

  const aimAtPaper = async (page: Page, fraction: number) => {
    const paper = section(page).locator('.article-card-wrap').first();
    await paper.scrollIntoViewIfNeeded();
    await links(page).first().focus();
    const box = (await paper.boundingBox())!;
    await page.mouse.move(box.x + box.width * fraction, box.y + box.height * .6, { steps: 8 });
    return paper;
  };

  test('cover depth follows the pointer while the title and collection target stay stable', async ({ page }) => {
    await openFixture(page);
    const paper = await aimAtPaper(page, .2);
    await expect.poll(() => paper.evaluate((node) => Number(node.style.getPropertyValue('--paper-x')))).toBeLessThan(-.3);
    await expect(links(page).first()).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -3)');
    const title = await links(page).first().getByRole('heading').boundingBox();
    const star = await paper.locator('.article-card__star').boundingBox();
    await aimAtPaper(page, .8);
    await expect.poll(() => paper.evaluate((node) => Number(node.style.getPropertyValue('--paper-x')))).toBeGreaterThan(.3);
    expect(await links(page).first().getByRole('heading').boundingBox()).toEqual(title);
    expect(await paper.locator('.article-card__star').boundingBox()).toEqual(star);
    await page.mouse.move(0, 0);
    await expect(paper).not.toHaveClass(/is-tracking/);
    expect(await paper.getAttribute('style')).not.toContain('--paper-x');
  });

  test('pausing ambient motion and changing system preference both stop pointer work', async ({ page }) => {
    await openFixture(page);
    const paper = await aimAtPaper(page, .8);
    await expect(paper).toHaveClass(/is-tracking/);
    await page.getByRole('button', { name: '暂停环境动效', exact: true }).evaluate((button) => (button as HTMLButtonElement).click());
    await expect(paper).not.toHaveClass(/is-tracking/);
    await aimAtPaper(page, .2);
    expect(await paper.getAttribute('style')).not.toContain('--paper-x');
    await page.getByRole('button', { name: '暂停环境动效', exact: true }).evaluate((button) => (button as HTMLButtonElement).click());
    await aimAtPaper(page, .8);
    await expect(paper).toHaveClass(/is-tracking/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(paper).not.toHaveClass(/is-tracking/);
    await expect(paper.locator('.article-card__sky')).toHaveCSS('transform', 'none');
    await expect(paper.locator('.article-card__emblem')).toHaveCSS('transform', 'none');
    expect(await page.locator('.home-page').evaluate((node) => node.getAnimations({ subtree: true }).filter((animation) => animation.id.startsWith('home-')).length)).toBe(0);
  });
});

test.describe('editorial homepage without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('renders all recent stories and native article links before enhancement', async ({ page, request }) => {
    const response = await request.get('/api/articles');
    expect(response.ok()).toBe(true);
    const recent = (await response.json() as PublicArticleListItem[]).slice(0, 6);
    expect(recent.length).toBeGreaterThan(0);
    await page.goto('/');
    await expect(links(page)).toHaveCount(recent.length);
    expect(await section(page).locator('h3').allTextContents()).toEqual(recent.map((story) => story.articleTitle));
    for (const [index, story] of recent.entries()) await expect(links(page).nth(index)).toHaveAttribute('href', '/article/' + story.slug);
    for (const button of await filters(page).getByRole('button').all()) await expect(button).toBeDisabled();
    await expect(count(page)).toHaveText(`显示 ${recent.length} / ${recent.length} 篇故事`);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /^https?:\/\/[^/]+\/$/);
  });
});
