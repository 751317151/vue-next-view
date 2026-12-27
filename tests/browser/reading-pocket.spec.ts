import { expect, test, type Locator, type Page } from '@playwright/test';

const articleSlug = 'nuxt4-seo-checklist';
const articlePath = '/article/' + articleSlug;
const pocket = (page: Page) => page.getByRole('dialog', { name: '随身口袋', exact: true });
const pocketTrigger = (page: Page) => page.locator('.reading-pocket-trigger');
const jar = (page: Page) => page.locator('.star-jar__jar');
const shelf = (page: Page) => page.locator('.excerpt-shelf__book');
const jarPanel = (page: Page) => page.locator('#star-jar-panel');
const shelfPanel = (page: Page) => page.locator('#excerpt-shelf-panel');
const pocketClose = (page: Page) => pocket(page).getByRole('button', { name: '收起随身口袋', exact: true });
type Appearance = 'light-full' | 'dark-gentle';

const seedPocket = async (page: Page, options: { stars?: number; excerpts?: number; appearance?: Appearance } = {}) => {
  const { stars = 1, excerpts = 1, appearance = 'light-full' } = options;
  await page.emulateMedia({ colorScheme: appearance === 'dark-gentle' ? 'dark' : 'light', reducedMotion: appearance === 'dark-gentle' ? 'reduce' : 'no-preference' });
  await page.addInitScript(({ stars, excerpts, appearance, articleSlug }) => {
    const now = Date.parse('2026-11-28T00:00:00Z');
    localStorage.setItem('blackstar-star-jar', JSON.stringify(Array.from({ length: stars }, (_, index) => ({
      slug: index === 0 ? articleSlug : 'pocket-star-' + index,
      title: '口袋里的第 ' + (index + 1) + ' 颗星星', emoji: '✦', category: '温柔的阅读练习', savedAt: now - index,
    }))));
    localStorage.setItem('blackstar-excerpts', JSON.stringify(Array.from({ length: excerpts }, (_, index) => ({
      id: 'pocket-excerpt-' + index, slug: articleSlug, title: '口袋里的阅读练习',
      text: '第 ' + (index + 1) + ' 句摘抄：把今天的小小愿望夹在书页里，等下一次路过时再读给自己听。'.repeat(3),
      headingText: '让小小愿望慢慢发光', at: now - index,
    }))));
    localStorage.setItem('blackstar-theme', appearance === 'dark-gentle' ? 'dark' : 'light');
    localStorage.setItem('blackstar-motion', appearance === 'dark-gentle' ? 'reduced' : 'full');
    sessionStorage.setItem('mochi-companion-hidden', '1');
  }, { stars, excerpts, appearance, articleSlug });
};

test('open desktop collections keep both illustrated dock controls clear and pause their ambient motion', async ({ page }) => {
  await page.setViewportSize({ width: 1181, height: 710 });
  await seedPocket(page, { stars: 8, excerpts: 6 });
  await page.goto('/');
  await expect(page.locator('.site-shell--tools-ready')).toBeVisible();
  const collected = jar(page).locator('.star-jar__stars path');
  await expect(collected).toHaveCount(6);
  await expect(jar(page)).toHaveAccessibleName(/8 颗星星/);
  const eyes = page.locator('.mochi-companion__eyes');
  const pause = page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('button', { name: '暂停环境动效' });
  await pause.click();
  for (const target of [collected.first(), eyes]) await expect(target).toHaveCSS('animation-play-state', 'paused');
  await pause.click();
  for (const target of [collected.first(), eyes]) await expect(target).toHaveCSS('animation-play-state', 'running');
  for (const [button, panel] of [[jar(page), jarPanel(page)], [shelf(page), shelfPanel(page)]] as const) {
    await button.click();
    await expect(panel).toBeVisible();
    await expect.poll(() => panel.evaluate(node => {
      const bounds = node.getBoundingClientRect();
      return ['.star-jar__jar', '.excerpt-shelf__book'].every(selector => {
        const tool = document.querySelector(selector)!;
        const rect = tool.getBoundingClientRect();
        return bounds.left > rect.right && tool.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
      });
    })).toBe(true);
  }
  await expect(jarPanel(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(shelf(page)).toBeFocused();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const target of [collected.first(), eyes]) await expect(target).toHaveCSS('animation-name', 'none');
});

for (const width of [1440, 390]) {
  test('the same illustrated star lands in the ' + (width > 1180 ? 'desktop jar by keyboard' : 'returning pocket by touch'), async ({ page }) => {
    const desktop = width > 1180;
    await page.setViewportSize({ width, height: 844 });
    await seedPocket(page, { stars: 0, excerpts: 0 });
    await page.goto(articlePath);
    await expect(page.locator('.site-shell--tools-ready')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const toggle = page.locator('.reading__star');
    const destination = desktop ? jar(page) : pocketTrigger(page);
    const path = await toggle.locator('path').getAttribute('d');
    if (!desktop) {
      await page.evaluate(() => window.scrollTo({ top: 150, behavior: 'instant' }));
      await expect(pocketTrigger(page)).not.toBeInViewport();
    }
    const start = (await toggle.boundingBox())!;
    expect(Math.min(start.width, start.height)).toBeGreaterThanOrEqual(44);
    if (desktop) await toggle.press('Enter');
    else await toggle.tap();
    const flight = page.locator('.star-jar__flyer').first();
    const trajectory = await flight.evaluate(el => {
      const frames = (el.getAnimations()[0]!.effect as KeyframeEffect).getKeyframes();
      const point = (index: number) => {
        const matrix = new DOMMatrix(frames.at(index)!.transform as string);
        return { x: matrix.e, y: matrix.f };
      };
      return { path: el.querySelector('path')!.getAttribute('d'), start: point(0), end: point(-1) };
    });
    expect(trajectory.path).toBe(path);
    expect(Math.abs(trajectory.start.x - start.x - start.width / 2)).toBeLessThan(2);
    expect(Math.abs(trajectory.start.y - start.y - start.height / 2)).toBeLessThan(2);
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(destination).toBeInViewport();
    await expect(flight).toHaveCount(0);
    await expect(jar(page).locator('.star-jar__stars path')).toHaveAttribute('d', path!);
    await expect(destination).not.toHaveClass(/is-bump/);
    const end = (await destination.locator('svg').first().boundingBox())!;
    expect(Math.abs(trajectory.end.x - end.x - end.width / 2)).toBeLessThan(2);
    expect(Math.abs(trajectory.end.y - end.y - end.height * (desktop ? 42 / 64 : 20 / 34))).toBeLessThan(2);
    if (!desktop) await destination.tap();
    await jar(page).click();
    const emoji = await page.evaluate(() => JSON.parse(localStorage.getItem('blackstar-star-jar')!)[0].emoji);
    expect(emoji).toBeTruthy();
    await expect(jarPanel(page).locator('.star-jar__emoji')).toHaveText(emoji);
  });
}

test('undo and reduced motion leave no flying star or delayed arrival', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await seedPocket(page, { stars: 0 });
  await page.goto(articlePath);
  await expect(page.locator('.site-shell--tools-ready')).toBeVisible();
  const toggle = page.locator('.reading__star');
  const flight = page.locator('.star-jar__flight');
  await toggle.click();
  await expect(flight).toBeAttached();
  await toggle.press('Space');
  await expect(flight).toHaveCount(0);
  await expect(jar(page)).toHaveAccessibleName(/还是空的/);
  await toggle.press('Space');
  await expect(flight).toBeAttached();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(flight).toHaveCount(0);
  await expect(jar(page)).not.toHaveClass(/is-bump/);
  await toggle.click();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(flight).toHaveCount(0);
  await expect(jar(page).locator('.star-jar__stars path')).toHaveCount(1);
});

const mockComments = async (page: Page) => {
  const submissions: Array<{ name: string; text: string; parentId: string | null }> = [];
  await page.route('**/api/articles/' + articleSlug + '/comments', (route) => {
    if (route.request().method() !== 'POST') return route.fulfill({ json: { comments: [], shared: true, nextCursor: null } });
    const body = route.request().postDataJSON() as typeof submissions[number];
    submissions.push(body);
    return route.fulfill({ json: {
      comment: { ...body, id: 'pocket-comment-' + submissions.length, articleSlug, createdAt: '2026-11-28T00:00:00Z', likeCount: 0 },
      deleteToken: 'pocket-test-token-' + submissions.length,
    } });
  });
  return submissions;
};

const expectScrollLocked = async (page: Page, locked: boolean) => {
  await expect.poll(() => page.locator('body').evaluate((element) => (element as HTMLElement).style.overflow)).toBe(locked ? 'hidden' : '');
};

const wakeComments = async (page: Page) => {
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  await page.locator('#article-comments').evaluate((gate) => gate.scrollIntoView({ block: 'start', behavior: 'instant' }));
  // Let the near-viewport island finish mounting before the caller changes the
  // scroll position or inspects controls docked inside the pocket.
  await expect(page.locator('.article-comments')).toBeVisible();
};

const openPocket = async (page: Page) => {
  // The SSR entry is visible before layout mounting finishes. Wait for the
  // real media-query move and both ClientOnly/SSR tools before pressing once.
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  await expect(page.locator('#reading-pocket-stars > .star-jar--pocket')).toHaveCount(1);
  await expect(page.locator('#reading-pocket-excerpts > .excerpt-shelf--pocket')).toHaveCount(1);
  await expect(pocketTrigger(page)).toBeVisible();
  await expect(pocketTrigger(page)).toHaveAccessibleName(/随身口袋/);
  // Focusing the entry also reveals a header tucked away by the preceding scroll.
  await pocketTrigger(page).focus();
  await expect(pocketTrigger(page)).toBeFocused();
  await pocketTrigger(page).press('Enter');
  await expect(pocket(page)).toBeVisible();
  await expectScrollLocked(page, true);
};

const expectFitsViewport = async (surface: Locator) => {
  await expect.poll(() => surface.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    return { left: rect.left >= 0, top: rect.top >= 0,
      right: rect.right <= width + 1, bottom: rect.bottom <= window.innerHeight + 1,
      document: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) <= width + 1 };
  })).toEqual({ left: true, top: true, right: true, bottom: true, document: true });
};

const expectFocusInside = async (surface: Locator) => {
  await expect.poll(() => surface.evaluate((element) => {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !active.isConnected || !element.contains(active)) return false;
    const rect = active.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && getComputedStyle(active).visibility !== 'hidden';
  })).toBe(true);
};

const scrollLastItemIntoView = async (item: Locator) => {
  // Follow the actual scroll hierarchy: the list, its panel or the pocket may
  // own overflow as the available height changes. Never scroll the page behind it.
  const moved = await item.evaluate((element) => {
    let parent = element.parentElement;
    let scrolled = false;
    while (parent) {
      const overflow = getComputedStyle(parent).overflowY;
      if (/(auto|scroll)/.test(overflow) && parent.scrollHeight > parent.clientHeight) {
        const before = parent.scrollTop;
        const itemRect = element.getBoundingClientRect();
        const parentRect = parent.getBoundingClientRect();
        const top = parentRect.top + parent.clientTop;
        const bottom = top + parent.clientHeight;
        if (itemRect.bottom > bottom) parent.scrollTop += itemRect.bottom - bottom;
        else if (itemRect.top < top) parent.scrollTop += itemRect.top - top;
        scrolled = scrolled || parent.scrollTop !== before;
      }
      if (parent.matches('.reading-pocket')) break;
      parent = parent.parentElement;
    }
    return scrolled;
  });
  expect(moved, 'a full collection must have a usable internal scroll container').toBe(true);
  await expect(item).toBeInViewport();
};

const expectSingleDockInstances = async (page: Page) => {
  await expect(page.locator('.star-jar')).toHaveCount(1);
  await expect(page.locator('.excerpt-shelf')).toHaveCount(1);
  expect(await page.locator('.to-top').count()).toBeLessThanOrEqual(1);
};

for (const appearance of ['light-full', 'dark-gentle'] as const) {
  test(appearance + ' closed pocket leaves both bottom corners available for real comment submission', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await seedPocket(page, { appearance });
    const submissions = await mockComments(page);
    await page.goto(articlePath);
    await wakeComments(page);
    const comments = page.locator('.article-comments');
    const draft = comments.getByLabel('评论内容', { exact: true });
    const submit = comments.getByRole('button', { name: '贴上评论 ✦', exact: true });
    await expect(submit).toBeEnabled();
    await expect(pocket(page)).toBeHidden();
    await expectSingleDockInstances(page);

    for (const side of ['left', 'right'] as const) {
      const text = side === 'left' ? '左下角也能递出的回声' : '右下角也能递出的回声';
      await draft.fill(text);
      await expect.poll(() => submit.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const offset = rect.top + rect.height / 2 - (window.innerHeight - rect.height * .75);
        // A full-motion post/hover can change layout after the first measure.
        // Correct each current sample, then require a later measured fit.
        if (Math.abs(offset) > 1) window.scrollTo({ top: window.scrollY + offset, behavior: 'instant' });
        return Math.abs(offset);
      })).toBeLessThanOrEqual(1);
      await expect(jar(page)).toBeHidden();
      await expect(shelf(page)).toBeHidden();
      await expect(page.locator('.to-top')).toBeHidden();
      const point = await submit.evaluate((element, side) => {
        const rect = element.getBoundingClientRect();
        const inset = Math.min(rect.height / 2, rect.width / 4);
        const x = side === 'left' ? rect.left + inset : rect.right - inset;
        const y = rect.top + rect.height / 2;
        return { x, y, hitsSubmit: element.contains(document.elementFromPoint(x, y)) };
      }, side);
      expect(point.hitsSubmit, side + ' bottom-edge point must hit the real submit button').toBe(true);
      const before = submissions.length;
      await page.mouse.click(point.x, point.y);
      await expect.poll(() => submissions.length).toBe(before + 1);
      expect(submissions[before]).toMatchObject({ text, parentId: null });
      await expect(comments.locator('.comment-note').filter({ hasText: text })).toBeVisible();
      await expect(draft).toHaveValue('');
    }
    if (appearance === 'dark-gentle') {
      await expect(page.locator('html')).toHaveClass(/bs-dark/);
      await expect(page.locator('html')).toHaveClass(/bs-reduced-motion/);
    } else {
      await expect(page.locator('html')).not.toHaveClass(/bs-dark/);
      await expect(page.locator('html')).not.toHaveClass(/bs-reduced-motion/);
    }
  });
}

test('full sixty-star and eighty-excerpt collections fit short screens and scroll inside the pocket', async ({ page }) => {
  await seedPocket(page, { stars: 60, excerpts: 80 });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 320 }, { width: 1024, height: 390 }]) {
    await page.setViewportSize(viewport);
    await openPocket(page);
    await expectFitsViewport(pocket(page));
    await expect(pocketClose(page)).toBeInViewport();
    await jar(page).click();
    await expect(jarPanel(page)).toBeVisible();
    await expect(shelfPanel(page)).toBeHidden();
    await expect(jarPanel(page).locator('.star-jar__item')).toHaveCount(60);
    await expect(jarPanel(page).getByRole('button', { name: '收起星愿瓶', exact: true })).toBeInViewport();
    await scrollLastItemIntoView(jarPanel(page).locator('.star-jar__item').last());
    await expectFitsViewport(pocket(page));
    await shelf(page).click();
    await expect(shelfPanel(page)).toBeVisible();
    await expect(jarPanel(page)).toBeHidden();
    await expect(shelfPanel(page).locator('.excerpt-shelf__item')).toHaveCount(80);
    await expect(shelfPanel(page).getByRole('button', { name: '收起摘抄本', exact: true })).toBeInViewport();
    await scrollLastItemIntoView(shelfPanel(page).locator('.excerpt-shelf__item').last());
    await expectFitsViewport(pocket(page));
    await expectSingleDockInstances(page);
    await page.keyboard.press('Escape');
    await expect(pocket(page)).toBeHidden();
    await expect(pocketTrigger(page)).toBeFocused();
    await expectScrollLocked(page, false);
  }
});

test('keyboard trap survives clearing stars and removing the last excerpt, then Escape returns to the entry', async ({ page }) => {
  await seedPocket(page);
  await page.goto('/');
  await openPocket(page);
  await expectFocusInside(pocket(page));
  const stops = pocket(page).locator('a[href]:visible, button:not([disabled]):visible, input:not([disabled]):not([type="hidden"]):visible, select:not([disabled]):visible, textarea:not([disabled]):visible, [tabindex]:not([tabindex="-1"]):visible');
  const first = stops.first();
  const last = stops.last();
  await first.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(last).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  await jar(page).click();
  await jarPanel(page).getByRole('button', { name: '倒空瓶子', exact: true }).click();
  await expect(jar(page)).toHaveAccessibleName('星愿瓶还是空的');
  await expect(page.locator('.star-jar__item')).toHaveCount(0);
  await expectFocusInside(pocket(page));
  await shelf(page).click();
  const remove = shelfPanel(page).getByRole('button', { name: /^删除这句摘抄：/ });
  await remove.focus();
  await remove.press('Enter');
  await expect(shelf(page)).toHaveAccessibleName('摘抄本还是空的');
  await expect(page.locator('.excerpt-shelf__item')).toHaveCount(0);
  await expectFocusInside(pocket(page));
  await page.keyboard.press('Escape');
  await expect(pocket(page)).toBeHidden();
  await expect(pocketTrigger(page)).toBeFocused();
  await expectScrollLocked(page, false);
});

test('following a saved article closes the pocket and leaves focus with the new page', async ({ page }) => {
  await seedPocket(page);
  await mockComments(page);
  await page.goto('/');
  await openPocket(page);
  await jar(page).click();
  await jarPanel(page).getByRole('link', { name: /口袋里的第 1 颗星星/ }).click();
  await expect(page).toHaveURL(new RegExp(articlePath + '/?$'));
  await expect(pocket(page)).toBeHidden();
  await expect(jarPanel(page)).toBeHidden();
  await expectScrollLocked(page, false);
  await expect(page.locator('#main-content')).toBeFocused();
});

test('Control K hands the pocket to the compass without unlocking or trapping focus in a hidden panel', async ({ page }) => {
  await seedPocket(page);
  await page.goto('/');
  await openPocket(page);
  await shelf(page).click();
  await shelfPanel(page).getByRole('button', { name: '收起摘抄本', exact: true }).focus();
  await page.keyboard.press('Control+k');
  const compass = page.getByRole('dialog', { name: '星海罗盘', exact: true });
  await expect(compass).toBeVisible();
  await expect(pocket(page)).toBeHidden();
  await expect(page.locator('[aria-modal="true"]:visible')).toHaveCount(1);
  await expectScrollLocked(page, true);
  await expect(compass.getByRole('combobox', { name: '搜索文章、短记或页面' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(compass).toBeHidden();
  await expectScrollLocked(page, false);
  const visibleEntry = await pocketTrigger(page).isVisible()
    ? pocketTrigger(page)
    : page.locator('.site-shell__compass-btn');
  await expect(visibleEntry).toBeFocused();
});

test('width and height breakpoints move single instances and transfer focus to their visible entry', async ({ page }) => {
  await seedPocket(page);
  await mockComments(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(articlePath);
  await openPocket(page);
  await jar(page).click();
  await jarPanel(page).getByRole('button', { name: '收起星愿瓶', exact: true }).focus();
  await page.setViewportSize({ width: 1360, height: 900 });
  await expect(pocket(page)).toBeHidden();
  await expect(jarPanel(page)).toBeHidden();
  await expect(jar(page)).toBeVisible();
  await expect(jar(page)).toBeFocused();
  await expectSingleDockInstances(page);
  await expectScrollLocked(page, false);
  await shelf(page).click();
  await shelfPanel(page).getByRole('button', { name: '收起摘抄本', exact: true }).focus();
  await page.setViewportSize({ width: 1180, height: 900 });
  await expect(pocket(page)).toBeHidden();
  await expect(shelfPanel(page)).toBeHidden();
  await expect(pocketTrigger(page)).toBeFocused();
  await expect(jar(page)).toBeHidden();
  await expect(shelf(page)).toBeHidden();
  await expectSingleDockInstances(page);
  await page.setViewportSize({ width: 1360, height: 900 });
  await jar(page).click();
  await jarPanel(page).getByRole('button', { name: '收起星愿瓶', exact: true }).focus();
  await page.setViewportSize({ width: 1360, height: 600 });
  await expect(pocket(page)).toBeHidden();
  await expect(jarPanel(page)).toBeHidden();
  await expect(pocketTrigger(page)).toBeFocused();
  await expect(jar(page)).toBeHidden();
  await expect(shelf(page)).toBeHidden();
  await expectSingleDockInstances(page);
  await expectScrollLocked(page, false);
});

test('compact return to top closes the pocket before scrolling and gives focus to the content', async ({ page }) => {
  await seedPocket(page);
  await mockComments(page);
  await page.goto(articlePath);
  await wakeComments(page);
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await expect(page.locator('#reading-pocket-jump .to-top')).toBeAttached();
  await expect(page.locator('.article-comments button[type="submit"]')).toBeEnabled();
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await expect.poll(() => page.evaluate(() => window.scrollY > window.innerHeight * .75)).toBe(true);
  await openPocket(page);
  const returnToTop = pocket(page).getByRole('button', { name: '回到顶部', exact: true });
  await expect(returnToTop).toBeVisible();
  await returnToTop.click();
  await expect(pocket(page)).toBeHidden();
  await expectScrollLocked(page, false);
  await expect(page.locator('#main-content')).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(jar(page)).toBeHidden();
  await expect(shelf(page)).toBeHidden();
  await expect(page.locator('.to-top')).toBeHidden();
});
