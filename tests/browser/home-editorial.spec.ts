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
  id: index + 401, slug: slug!, articleTitle: articleTitle!, category, articleCover: index === 0 ? '/covers/nuxt-seo.svg' : '',
  createTime: '2026-12-01', updateTime: '2026-12-01', tags: [],
  summary: '把正在学习的过程，写成以后还能读懂的小故事。', excerpt: '测试用的公开文章摘要。',
  wordCount: 800, readingMinutes: 2,
}));
const section = (page: Page) => page.locator('.home__latest');
const filters = (page: Page) => section(page).getByRole('group', { name: '按分类筛选文章' });
const links = (page: Page) => section(page).locator('.article-card');
const count = (page: Page) => section(page).getByRole('status');
const all = (page: Page) => filters(page).getByRole('button', { name: /全部/ });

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
  await expect(count(page)).toHaveText('显示 6 / 6 篇文章');
  await expect(section(page).locator('.article-card-wrap--featured')).toHaveCount(1);
  const life = filters(page).getByRole('button', { name: '只看生活手记', exact: true });
  await life.focus();
  await page.keyboard.press('Space');
  await expect(life).toBeFocused();
  await expect(life).toHaveAttribute('aria-pressed', 'true');
  await expect(all(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(filters(page).locator('button[aria-pressed="true"]')).toHaveCount(1);
  await expect(count(page)).toHaveText('显示 2 / 6 篇文章');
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

test('articles precede notes and the lead story adapts to the viewport in both themes', async ({ page }) => {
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
      if (width >= 980) expect(first!.width).toBeGreaterThan(second!.width * 1.65);
      else expect(first!.width).toBeCloseTo(second!.width, 0);
      expect(second!.y).toBeGreaterThan(first!.y + first!.height);
      const gaps = await page.locator('.home__chapters').evaluate((root) => {
        const box = (selector: string) => root.querySelector(selector)!.getBoundingClientRect();
        const art = box('.article-card__art');
        const body = box('.article-card__body');
        return {
          chapter: box('.home__glints').top - box('.home__latest').bottom,
          image: innerWidth >= 980 ? body.left - art.right : body.top - art.bottom,
          titleWidth: body.width,
        };
      });
      expect(gaps.chapter).toBeGreaterThan(0);
      expect(gaps.image).toBeGreaterThan(0);
      expect(gaps.titleWidth).toBeGreaterThan(240);
      const featured = links(page).first();
      await expect(featured.locator('.article-card__art img')).toHaveAttribute('src', stories[0]!.articleCover);
      await expect(featured.locator('.article-card__meta time')).toHaveAttribute('datetime', stories[0]!.createTime);
    }
  }
  await filters(page).getByRole('button', { name: '只看前端手记', exact: true }).click();
  await expect(count(page)).toHaveText('显示 3 / 6 篇文章');
});

test('real covers and plain entries stay attached to the right article', async ({ page }) => {
  await openFixture(page);
  const first = links(page).first();
  const image = first.locator('img');
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
  await expect(image).toHaveAttribute('loading', 'lazy');
  await expect(first.locator('p')).toHaveText(stories[0]!.summary);
  await expect(links(page).nth(1).locator('img')).toHaveCount(0);
  await filters(page).getByRole('button', { name: '只看生活手记' }).click();
  await expect(links(page)).toHaveCount(2);
  await expect(first.locator('img')).toHaveCount(0);
  await all(page).click();
  await expect(image).toHaveAttribute('src', stories[0]!.articleCover);
});

test('unavailable cover and missing summary still leave a readable article', async ({ page }) => {
  await page.route('**/api/articles', (route) => route.fulfill({ json: [
    { ...stories[0]!, articleCover: '/missing-home-image.webp', summary: ' ' },
  ] }));
  await page.route('**/missing-home-image.webp', (route) => route.abort());
  await page.route('**/_payload.json*', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/friend');
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  await page.locator('.site-shell__brand').click();
  await links(page).first().scrollIntoViewIfNeeded();
  await expect(links(page).first().locator('p')).toHaveText(stories[0]!.excerpt);
  await expect(links(page).first().locator('img')).toHaveCount(0);
  await expect(links(page).first()).toHaveAttribute('href', '/article/first-note');
  await expect(filters(page)).toHaveCount(0);
});

test('the first content is the latest articles and real notes with native detail links', async ({ page, request }) => {
  const notes = await (await request.get('/api/glints')).json();
  await page.goto('/');
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  await expect(page.locator('#home-body > :first-child')).toHaveClass('home__chapters');
  await expect(page.locator('#home-body h2').first()).toHaveText('最新文章');
  await expect(page.locator('.ambient-constellation')).toHaveCount(0);
  await expect(page.locator('.home-page')).not.toContainText('这周在桌上');
  await expect(page.locator('.home__latest a[href="/archive"]')).toBeVisible();
  const notesSection = page.getByRole('region', { name: '短记', exact: true });
  await expect(notesSection.locator('article')).toHaveCount(Math.min(notes.length, 3));
  const note = notesSection.locator('article').first();
  await expect(note.locator('strong')).toHaveText(notes[0].title);
  await expect(note.locator('.home-note__summary')).toHaveText(notes[0].summary);
  await expect(note.locator('time')).toHaveAttribute('datetime', notes[0].date);
  await expect(note.getByRole('link')).toHaveAttribute('href', notes[0].path);
  await note.locator('summary').focus();
  await page.keyboard.press('Space');
  await expect(note.locator('.home-note__body')).toBeVisible();
  await expect(note.locator('.home-note__summary')).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(note.locator('.home-note__body')).toBeHidden();
  await note.getByRole('link').click();
  await expect(page).toHaveURL((url) => decodeURIComponent(url.pathname) === '/glints/' + notes[0].slug);
});

test('a keyboard reader can save an article without opening it', async ({ page }) => {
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

test('the published cover matches the article, its social image and the home card', async ({ page, request }) => {
  const slug = 'nuxt4-seo-checklist';
  const { articleCover, articleTitle } = await (await request.get('/api/articles/' + slug)).json();
  expect(articleCover).toBe('/covers/nuxt-seo.svg');
  await page.goto('/');
  const link = page.locator('.article-card[href="/article/' + slug + '"]');
  await expect(link.locator('img')).toHaveAttribute('src', articleCover);
  await link.click();
  await expect(page.locator('.reading h1')).toHaveText(articleTitle);
  const cover = page.locator('.reading__cover');
  await expect(cover).toHaveAttribute('src', articleCover);
  await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  const social = page.locator('meta[property="og:image"]');
  await expect(social).toHaveAttribute('content', /\/covers\/nuxt-seo\.svg$/);
  await expect(page.locator('.reading__hero-emoji')).toHaveCount(0);
});

test('the river poster plays on request, then hands keyboard focus to native controls', async ({ page }) => {
  const clips: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.endsWith('.mp4')) clips.push(request.url());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const note = page.locator('.home-note').filter({ hasText: '傍晚沿着河边慢慢走' });
  const clip = note.locator('video');
  const play = note.getByRole('button', { name: /播放无声短片。.*列车/ });
  await play.scrollIntoViewIfNeeded();
  await expect(clip).toHaveAttribute('preload', 'none');
  await expect(clip).toHaveAttribute('poster', '/glints-media/river-evening.webp');
  await expect(clip).not.toHaveAttribute('autoplay');
  expect(clips).toEqual([]);
  await play.press('Enter');
  await expect(clip).toBeFocused();
  await expect(clip).toHaveAttribute('controls', '');
  await expect.poll(() => clip.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0);
  expect(clips.length).toBeGreaterThan(0);
  await clip.press('Space');
  await expect.poll(() => clip.evaluate((video: HTMLVideoElement) => video.paused)).toBe(true);
  const count = clips.length;
  await note.locator('a').click();
  await expect(page.locator('.glint-detail h1')).toHaveText('傍晚沿着河边慢慢走');
  await expect(page.locator('.glint-detail video')).toHaveAttribute('src', '/clips/river-evening.mp4');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/glints-media\/river-evening\.webp$/);
  await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute('content', /列车驶过河桥/);
  expect(clips).toHaveLength(count);
});

test('a failed river clip keeps the note readable and can be retried by touch', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const url = '**/clips/river-evening.mp4';
  await page.route(url, (route) => route.fulfill({ status: 503, body: '' }));
  await page.goto('/');
  const note = page.locator('.home-note').filter({ hasText: '傍晚沿着河边慢慢走' });
  const clip = note.locator('video');
  await note.getByRole('button', { name: /播放无声短片/ }).tap();
  await expect(note.getByRole('status')).toHaveText('短片暂时无法播放。');
  await expect(clip).toHaveAttribute('controls', '');
  await note.locator('summary').tap();
  await expect(note.locator('.home-note__body')).toContainText('沿着河边走了二十分钟');
  const retry = note.getByRole('button', { name: '重新播放', exact: true });
  expect((await retry.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.unroute(url);
  await retry.tap();
  await expect(clip).toBeFocused();
  await expect.poll(() => clip.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0);
  await expect(note.getByRole('status')).toHaveCount(0);
  await expect(retry).toHaveCount(0);
});

test('a reader can seek both ways and resume the river short using the native player', async ({ page }) => {
  await page.goto('/');
  const note = page.locator('.home-note').filter({ hasText: '傍晚沿着河边慢慢走' });
  const clip = note.locator('video');
  await note.getByRole('button', { name: /播放无声短片/ }).tap();
  await expect.poll(() => clip.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0);
  await clip.evaluate((video: HTMLVideoElement) => video.pause());
  for (const time of [6, 1]) {
    await clip.evaluate((video: HTMLVideoElement, seconds) => { video.currentTime = seconds; }, time);
    await expect.poll(() => clip.evaluate((video: HTMLVideoElement) => video.seeking ? -1 : video.currentTime)).toBeCloseTo(time, 1);
  }
  await clip.press('Space');
  await expect.poll(() => clip.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(1.1);
});

test('the home footer keeps all destinations and native folding on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  const footer = page.getByRole('navigation', { name: '页脚导航' });
  await expect(footer.getByRole('link')).toHaveCount(15);
  await expect(footer.getByRole('link', { name: '最近在做' })).toHaveAttribute('href', '/now');
  await expect(footer.getByRole('link', { name: '首页' })).toHaveAttribute('aria-current', 'page');
  const bounds = await footer.getByRole('link').evaluateAll((links) => links.map((link) => link.getBoundingClientRect().toJSON()));
  for (const box of bounds) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(320);
  }
  await footer.locator('summary').press('Enter');
  await expect(footer.getByRole('link')).toHaveCount(0);
  await footer.locator('summary').press('Space');
  await expect(footer.getByRole('link')).toHaveCount(15);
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
    await expect(links(page).first().locator('img')).toHaveCSS('transform', 'none');
    for (const element of [links(page).first(), links(page).first().locator('img'), all(page)]) {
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
    for (const label of ['只看生活手记', '只看随笔', '全部']) {
      buttons.find((button) => label === '全部' ? !button.hasAttribute('aria-label') : button.getAttribute('aria-label') === label)!.click();
      await new Promise(requestAnimationFrame);
    }
  });
  await expect(links(page)).toHaveCount(6);
  await expect(count(page)).toHaveText('显示 6 / 6 篇文章');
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
    (window as typeof window & { noteEntrances: number }).noteEntrances = 0;
    Element.prototype.animate = function (...args) {
      if (this.matches('.home__glints')) (window as typeof window & { noteEntrances: number }).noteEntrances++;
      return original.apply(this, args);
    };
  });
  await openFixture(page);
  const intro = page.locator('.home__glints');
  await intro.scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => (window as typeof window & { noteEntrances: number }).noteEntrances)).toBe(1);
  await intro.getByRole('link').first().focus();
  await expect(intro).toHaveCSS('opacity', '1');
  await expect(intro).toHaveCSS('translate', 'none');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('.home-hero')).toBeInViewport();
  await intro.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => (window as typeof window & { noteEntrances: number }).noteEntrances)).toBe(1);
  await expect(intro).toHaveCSS('opacity', '1');
});

test.describe('fine-pointer article covers', () => {
  test.use({ userAgent: devices['Desktop Chrome'].userAgent, isMobile: false, hasTouch: false, deviceScaleFactor: 1, viewport: { width: 1440, height: 900 } });

  test('floating reading tools clear the text and footer on both sides of the pocket breakpoint', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('.mochi-companion__orb')).toBeVisible();
    for (const width of [769, 900, 1024, 1180, 1181, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.locator('.home__chapters').scrollIntoViewIfNeeded();
      if (width > 1180) await expect(page.locator('.star-jar__jar')).toBeVisible();
      const clearance = await page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
        const content = [box('.home__chapters'), box('.site-shell__footer-inner'), box('.signal-station')];
        const right = box('.mochi-companion__orb').left;
        const left = document.querySelector('.star-jar__jar')?.getBoundingClientRect().right || 0;
        return Math.min(...content.flatMap((rect) => [rect.left - left, right - rect.right]));
      });
      expect(clearance, 'space between content and tools at ' + width + 'px').toBeGreaterThanOrEqual(8);
    }
  });

  test('the ten-div cat blinks and wags once, respecting live pause and reduced motion', async ({ page }) => {
    await page.goto('/');
    const link = page.locator('.article-card[href="/article/css-art"]');
    await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
    await expect(link.locator('.cat, .cat div')).toHaveCount(10);
    await link.focus();
    const eyes = link.locator('.eyes');
    const tail = link.locator('.tail');
    await expect(eyes).toHaveCSS('animation-name', /blink/);
    await expect(tail).toHaveCSS('animation-name', /wag/);
    await expect(tail).toHaveCSS('animation-iteration-count', '1');
    const toggle = page.getByRole('button', { name: '暂停环境动效', exact: true });
    await toggle.evaluate((button: HTMLButtonElement) => button.click());
    await expect(eyes).toHaveCSS('animation-name', 'none');
    await expect(tail).toHaveCSS('animation-name', 'none');
    await toggle.evaluate((button: HTMLButtonElement) => button.click());
    await expect(tail).toHaveCSS('animation-name', /wag/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(eyes).toHaveCSS('animation-name', 'none');
    await expect(tail).toHaveCSS('animation-name', 'none');
    await link.press('Enter');
    await expect(page).toHaveURL(/\/article\/css-art\/?$/);
  });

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
    await expect(links(page).first()).toHaveCSS('transform', 'none');
    await expect(paper.locator('img')).not.toHaveCSS('transform', 'none');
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
    await expect(paper.locator('img')).toHaveCSS('transform', 'none');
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
    await expect(count(page)).toHaveText(`显示 ${recent.length} / ${recent.length} 篇文章`);
    const note = page.locator('.home-note').first();
    await note.locator('summary').click();
    await expect(note.locator('.home-note__body')).toBeVisible();
    await expect(page.locator('.home-note video').first()).toHaveAttribute('controls', '');
    await expect(note.getByRole('link')).toHaveAttribute('href', /^\/glints\//);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /^https?:\/\/[^/]+\/$/);
  });
});
