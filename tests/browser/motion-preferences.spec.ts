import { devices, expect, test, type Page } from '@playwright/test';

type ScrollCall = { kind: 'element' | 'window'; behavior?: ScrollBehavior; target?: string };
interface MotionTestWindow extends Window {
  __motionProbe: {
    intervals: () => number;
    highlightTimers: () => number;
    setHidden: (hidden: boolean) => void;
    scrolls: ScrollCall[];
    documentId: string;
  };
}

const installProbe = async (page: Page, holdHighlights = false) => {
  await page.addInitScript((holdHighlights) => {
    const intervals = new Set<number>();
    const highlightTimers = new Set<number>();
    const originalInterval = window.setInterval.bind(window);
    const originalClearInterval = window.clearInterval.bind(window);
    const originalTimeout = window.setTimeout.bind(window);
    const originalClearTimeout = window.clearTimeout.bind(window);
    window.setInterval = ((handler: TimerHandler, delay?: number, ...args: unknown[]) => {
      const id = originalInterval(handler, delay, ...args);
      if (delay === 1450) intervals.add(id);
      return id;
    }) as typeof window.setInterval;
    window.clearInterval = (id) => { if (typeof id === 'number') intervals.delete(id); originalClearInterval(id); };
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) => {
      // Keep a lifecycle-test highlight alive until route teardown. Otherwise
      // its natural expiry could make a missing unmount cleanup look correct.
      const id = originalTimeout(handler, holdHighlights && delay === 2600 ? 60_000 : delay, ...args);
      if (delay === 2600) highlightTimers.add(id);
      return id;
    }) as typeof window.setTimeout;
    window.clearTimeout = (id) => { if (typeof id === 'number') highlightTimers.delete(id); originalClearTimeout(id); };
    const scrolls: ScrollCall[] = [];
    const originalElementScroll = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (options) {
      scrolls.push({ kind: 'element', target: this.id, behavior: typeof options === 'object' ? options.behavior : undefined });
      originalElementScroll.call(this, options);
    };
    const originalWindowScroll = window.scrollTo.bind(window);
    window.scrollTo = ((...args: [ScrollToOptions] | [number, number]) => {
      scrolls.push({ kind: 'window', behavior: typeof args[0] === 'object' ? args[0].behavior : undefined });
      if (typeof args[0] === 'object') originalWindowScroll(args[0]);
      else originalWindowScroll(args[0], args[1] ?? 0);
    }) as typeof window.scrollTo;
    (window as unknown as MotionTestWindow).__motionProbe = {
      intervals: () => intervals.size,
      highlightTimers: () => highlightTimers.size,
      scrolls,
      documentId: Math.random().toString(36),
      // Simulate the browser visibility notification without production hooks.
      setHidden(hidden) {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
        document.dispatchEvent(new Event('visibilitychange'));
      },
    };
  }, holdHighlights);
};

const mockMessages = async (page: Page, empty = false) => {
  await page.route('**/api/messages', (route) => route.fulfill({ json: {
    shared: true,
    messages: empty ? [] : ['把今天的小温柔留在这里', '愿你路过时也遇见星光', '慢慢写，故事会开花'].map((text, index) => ({
      id: `motion-note-${index}`, text, name: `旅人${index + 1}`, emoji: ['🌸', '🌙', '🍵'][index], createdAt: '2026-11-28T00:00:00Z',
    })),
  } }));
};

const intervalCount = (page: Page) => page.evaluate(() => (window as unknown as MotionTestWindow).__motionProbe.intervals());
const expectScheduler = async (page: Page, count: number) => {
  await expect.poll(() => intervalCount(page)).toBe(count);
  if (!count) await expect(page.locator('.danmaku-fly')).toHaveCount(0);
  else await expect(page.locator('.danmaku-fly').first()).toBeAttached();
};
const settings = (page: Page) => page.getByRole('dialog', { name: '设置' });
const movePointerUntilVisible = async (page: Page, x: number, y: number) => {
  let attempt = 0;
  // Media-query change events are delivered asynchronously. Keep exercising
  // a real pointer until the resumed listener is ready, rather than losing
  // the only move event between emulateMedia() and that browser notification.
  await expect.poll(async () => {
    await page.mouse.move(x + (attempt++ % 2), y);
    return page.locator('.pointer-glow').count();
  }).toBe(1);
  await expect(page.locator('.pointer-glow')).toBeVisible();
};
const openSettings = async (page: Page) => {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  const trigger = page.getByRole('button', { name: '主题与设置', exact: true }).first();
  // A year jump may still have the header tucked while its scroll frame is
  // pending. Keyboard focus reveals the header before the real pointer click.
  await trigger.focus();
  await expect(trigger).toBeFocused();
  await expect(trigger).toBeInViewport();
  await expect(trigger).toBeEnabled();
  await trigger.click();
  await expect(settings(page)).toBeVisible();
};
const setMotion = async (page: Page, name: '完整' | '柔和') => {
  await openSettings(page);
  await settings(page).getByRole('radio', { name }).click();
  await settings(page).getByRole('button', { name: '关闭设置' }).click();
};

const ambientState = (page: Page) => page.evaluate(() => ({
  paused: document.documentElement.classList.contains('bs-motion-paused'),
  bodyBefore: getComputedStyle(document.body, '::before').animationPlayState,
  heroTitle: getComputedStyle(document.querySelector('.home-hero__title-text')!).animationPlayState,
}));

test('phone message walls keep notes readable without starting decorative schedulers', async ({ page }) => {
  await installProbe(page);
  await mockMessages(page);
  await page.goto('/message');
  await expect(page.locator('.note')).toHaveCount(3);
  await expectScheduler(page, 0);
  await page.mouse.move(200, 200);
  await expect(page.locator('.pointer-glow')).toHaveCount(0);
});

test.describe('desktop motion lifecycle', () => {
  test.use({ userAgent: devices['Desktop Chrome'].userAgent, isMobile: false, hasTouch: false, deviceScaleFactor: 1, viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });

  test.beforeEach(async ({ page }) => { await installProbe(page); await mockMessages(page); });

  test('pointer glow follows real controls and live site/system preferences', async ({ page }) => {
    await page.goto('/message');
    await expect(page.locator('.note')).toHaveCount(3);
    await movePointerUntilVisible(page, 730, 75);
    await page.getByLabel('你的称呼', { exact: true }).hover();
    await expect(page.locator('.pointer-glow')).toHaveClass(/is-interactive/);
    await expect(page.locator('.pointer-glow__ring')).toHaveCSS('width', '48px');
    await setMotion(page, '柔和');
    await expect(page.locator('.pointer-glow')).toHaveCount(0);
    await setMotion(page, '完整');
    await movePointerUntilVisible(page, 730, 75);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('.pointer-glow')).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await movePointerUntilVisible(page, 731, 75);
    await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'touch', clientX: 300, clientY: 200 })));
    await expect(page.locator('.pointer-glow')).toHaveCount(0);
    await movePointerUntilVisible(page, 732, 75);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(page.locator('.pointer-glow')).toHaveCount(0);
  });

  test('danmaku starts once, resets held lanes, and disposes on route leave', async ({ page }) => {
    await page.goto('/message');
    await expect(page.locator('.note')).toHaveCount(3);
    const documentId = await page.evaluate(() => (window as unknown as MotionTestWindow).__motionProbe.documentId);
    await expectScheduler(page, 1);
    await page.locator('.danmaku-fly').first().dispatchEvent('pointerenter');
    await expect(page.locator('.danmaku-fly.is-paused')).toHaveCount(1);
    await setMotion(page, '柔和');
    await expectScheduler(page, 0);
    await setMotion(page, '完整');
    await expectScheduler(page, 1);
    await expect(page.locator('.danmaku-fly.is-paused')).toHaveCount(0);
    await openSettings(page);
    const checkbox = settings(page).getByRole('checkbox');
    const toggleLabel = settings(page).getByText('留言板弹幕', { exact: true });
    await toggleLabel.click();
    await expect(checkbox).not.toBeChecked();
    await expectScheduler(page, 0);
    await toggleLabel.click();
    await expect(checkbox).toBeChecked();
    await expectScheduler(page, 1);
    await settings(page).getByRole('button', { name: '关闭设置' }).click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expectScheduler(page, 0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expectScheduler(page, 1);
    await page.evaluate(() => (window as unknown as MotionTestWindow).__motionProbe.setHidden(true));
    await expectScheduler(page, 0);
    await expect(page.locator('.pointer-glow')).toHaveCount(0);
    await page.evaluate(() => (window as unknown as MotionTestWindow).__motionProbe.setHidden(false));
    await expectScheduler(page, 1);
    await page.setViewportSize({ width: 700, height: 900 });
    await expectScheduler(page, 0);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expectScheduler(page, 1);
    await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('link', { name: '归档', exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/archive');
    await expectScheduler(page, 0);
    expect(await page.evaluate(() => (window as unknown as MotionTestWindow).__motionProbe.documentId)).toBe(documentId);
    await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('link', { name: '留言板', exact: true }).click();
    await expect(page.locator('.note')).toHaveCount(3);
    await expectScheduler(page, 1);
  });

  test('saved gentle preference and empty walls never start a hidden flight loop', async ({ page }) => {
    await page.addInitScript(() => {
      if (!localStorage.getItem('blackstar-motion')) localStorage.setItem('blackstar-motion', 'reduced');
    });
    await page.goto('/message');
    await expect(page.locator('.note')).toHaveCount(3);
    await expectScheduler(page, 0);
    await page.mouse.move(700, 150);
    await expect(page.locator('.pointer-glow')).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await setMotion(page, '完整');
    await expectScheduler(page, 0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expectScheduler(page, 1);
    await mockMessages(page, true);
    await page.reload();
    await expect(page.locator('.board__empty')).toBeVisible();
    await expectScheduler(page, 0);
  });
});

test('archive page turns and glint jumps respect the site setting as well as the system', async ({ page }) => {
  await installProbe(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'reduced'));
  await page.goto('/archive');
  await expect(page.locator('.mochi-companion__orb')).toBeVisible();
  const documentId = await page.evaluate(() => (window as unknown as MotionTestWindow).__motionProbe.documentId);
  const yearLink = page.locator('.timeline__years a[href*="year="]').first();
  const year = new URL((await yearLink.getAttribute('href'))!, page.url()).searchParams.get('year');
  expect(year).toMatch(/^[1-9]\d{3}$/);
  const expectStillPage = async () => {
    await expect(page.locator('.timeline__chapter').first()).toHaveCSS('animation-name', 'none');
    await expect(page.locator('.timeline__postmark').first()).toHaveCSS('animation-name', 'none');
  };
  await yearLink.click();
  await expect(page).toHaveURL((url) => url.pathname === '/archive' && url.searchParams.get('year') === year);
  await expect(yearLink).toBeFocused();
  await expectStillPage();
  await setMotion(page, '完整');
  const allYears = page.locator('.timeline__years a[href="/archive"]');
  await allYears.click();
  await expect(page).toHaveURL((url) => url.pathname === '/archive' && !url.searchParams.has('year'));
  await expect(allYears).toBeFocused();
  await expect(page.locator('.timeline__chapter').first()).toHaveCSS('animation-name', /^archive-unfold(?:-|$)/);
  await expect(page.locator('.timeline__postmark').first()).toHaveCSS('animation-name', /^archive-stamp(?:-|$)/);
  for (const selector of ['.timeline__chapter', '.timeline__postmark']) {
    const motion = await page.locator(selector).first().evaluate((element) => {
      const style = getComputedStyle(element);
      return { duration: style.animationDuration, iterations: style.animationIterationCount };
    });
    expect(motion.iterations, 'A capsule turns once instead of running a decorative loop.').toBe('1');
    expect(parseFloat(motion.duration)).toBeGreaterThan(0);
    expect(parseFloat(motion.duration)).toBeLessThanOrEqual(.65);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expectStillPage();
  await yearLink.click();
  await expect(page).toHaveURL((url) => url.searchParams.get('year') === year);
  await expect(yearLink).toBeFocused();
  await expectStillPage();
  expect(await page.evaluate(() => (window as unknown as MotionTestWindow).__motionProbe.documentId)).toBe(documentId);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(page.locator('.glint').first()).toBeVisible();
  const glintId = await page.locator('.glint').first().getAttribute('id');
  await setMotion(page, '柔和');
  await page.evaluate((id) => { window.location.hash = id!; }, glintId);
  await expect(page.locator('.glint').first()).toHaveClass(/is-open/);
  await expect.poll(() => page.evaluate((id) => (window as unknown as MotionTestWindow).__motionProbe.scrolls.filter((entry) => entry.target === id).at(-1)?.behavior, glintId)).toBe('auto');
});

test('ambient motion can be paused independently, persists across reloads, and leaves controls usable', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'full'));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.waitForFunction(() => {
    const root = document.getElementById('__nuxt') as HTMLElement & { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating: boolean } } } } };
    return root?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false;
  });
  await expect(page.locator('.home-hero__title-text')).toBeVisible();
  await expect.poll(() => ambientState(page)).toMatchObject({ paused: false, bodyBefore: 'running', heroTitle: 'running' });
  await openSettings(page);
  await settings(page).getByRole('radio', { name: '暂停' }).click();
  await expect.poll(() => ambientState(page)).toMatchObject({ paused: true, bodyBefore: 'paused', heroTitle: 'paused' });
  await settings(page).getByRole('button', { name: '关闭设置' }).click();
  await page.getByRole('link', { name: '归档', exact: true }).first().click();
  await expect(page).toHaveURL(/\/archive$/);
  await page.goto('/');
  await expect.poll(() => ambientState(page)).toMatchObject({ paused: true, bodyBefore: 'paused', heroTitle: 'paused' });
  await openSettings(page);
  await settings(page).getByRole('radio', { name: '播放' }).click();
  await expect.poll(() => ambientState(page)).toMatchObject({ paused: false, bodyBefore: 'running', heroTitle: 'running' });
  await settings(page).getByRole('button', { name: '关闭设置' }).click();
  await expect(page.getByRole('link', { name: '去星图漫游' })).toBeVisible();
});

test('article chapter, finale and both resume paths share motion preferences', async ({ page }) => {
  await installProbe(page);
  await page.addInitScript(() => {
    localStorage.setItem('blackstar-motion', 'reduced');
    if (!localStorage.getItem('blackstar-reading-trail')) {
      localStorage.setItem('blackstar-reading-trail', JSON.stringify([{ slug: 'nuxt4-seo-checklist', title: 'Nuxt', emoji: '🌙', progress: .4, at: Date.now() }]));
    }
  });
  await page.goto('/article/nuxt4-seo-checklist');
  await expect(page.locator('.reading__resume')).toBeVisible();
  await page.evaluate(() => { (window as unknown as MotionTestWindow).__motionProbe.scrolls.length = 0; });
  await page.getByRole('button', { name: '接着读 ✦', exact: true }).click();
  const lastWindowBehavior = () => page.evaluate(() => (window as unknown as MotionTestWindow).__motionProbe.scrolls.filter((entry) => entry.kind === 'window').at(-1)?.behavior);
  await expect.poll(lastWindowBehavior).toBe('auto');
  await page.evaluate(() => { (window as unknown as MotionTestWindow).__motionProbe.scrolls.length = 0; });
  await page.locator('.reading__finale').getByRole('button', { name: '回到顶部 ☝' }).click();
  await expect.poll(lastWindowBehavior).toBe('auto');
  await page.locator('.reading__toc-compact summary').click();
  const chapter = page.locator('.reading__toc-compact a').first();
  const chapterId = (await chapter.getAttribute('href'))!.slice(1);
  await chapter.click();
  await expect.poll(() => page.evaluate((id) => (window as unknown as MotionTestWindow).__motionProbe.scrolls.filter((entry) => entry.target === id).at(-1)?.behavior, chapterId)).toBe('auto');
  await page.evaluate((headingId) => {
    localStorage.setItem('blackstar-reading-trail', JSON.stringify([{ slug: 'nuxt4-seo-checklist', title: 'Nuxt', emoji: '🌙', progress: .4, at: Date.now(), headingId }]));
    history.replaceState(null, '', location.pathname);
  }, chapterId);
  await page.reload();
  await page.getByRole('button', { name: '接着读 ✦', exact: true }).click();
  await expect.poll(() => page.evaluate((id) => (window as unknown as MotionTestWindow).__motionProbe.scrolls.filter((entry) => entry.target === id).at(-1)?.behavior, chapterId)).toBe('auto');
});

test.describe('excerpt highlight ownership', () => {
  test.use({ userAgent: devices['Desktop Chrome'].userAgent, isMobile: false, hasTouch: false, deviceScaleFactor: 1, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });

  for (const replaceHighlight of [false, true]) {
    test(`route leave clears its highlight timer and ${replaceHighlight ? 'preserves a replacement' : 'removes its own highlight'}`, async ({ page }) => {
      await installProbe(page, true);
      await page.addInitScript(() => sessionStorage.setItem('blackstar-excerpt-jump', '纯客户端渲染的 SPA 对爬虫总是多一层不确定'));
      await page.goto('/article/nuxt4-seo-checklist');
      const hasHighlight = () => page.evaluate(() => Boolean((CSS as unknown as { highlights: Map<string, unknown> }).highlights.get('excerpt-jump')));
      await expect.poll(hasHighlight).toBe(true);
      await expect.poll(() => page.evaluate(() => (window as unknown as MotionTestWindow).__motionProbe.highlightTimers())).toBe(1);
      if (replaceHighlight) {
        await page.evaluate(() => {
          const ctor = (window as unknown as { Highlight: new () => unknown }).Highlight;
          (CSS as unknown as { highlights: Map<string, unknown> }).highlights.set('excerpt-jump', new ctor());
        });
      }
      const documentId = await page.evaluate(() => (window as unknown as MotionTestWindow).__motionProbe.documentId);
      await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('link', { name: '归档', exact: true }).click();
      await expect(page).toHaveURL((url) => url.pathname === '/archive');
      await expect.poll(() => page.evaluate(() => (window as unknown as MotionTestWindow).__motionProbe.highlightTimers())).toBe(0);
      expect(await hasHighlight()).toBe(replaceHighlight);
      expect(await page.evaluate(() => (window as unknown as MotionTestWindow).__motionProbe.documentId)).toBe(documentId);
    });
  }
});
