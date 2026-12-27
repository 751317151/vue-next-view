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
  heroCamera: getComputedStyle(document.querySelector('.home-hero__bg-layer--2 .home-hero__bg-frame')!).animationPlayState,
}));

test('phone message walls keep notes readable without starting decorative schedulers', async ({ page }) => {
  await installProbe(page);
  await mockMessages(page);
  await page.goto('/message');
  await page.locator('.letter-desk[data-ready="true"]').waitFor({ state: 'attached' });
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
    await page.locator('.letter-desk[data-ready="true"]').waitFor({ state: 'attached' });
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
    await page.locator('.letter-desk[data-ready="true"]').waitFor({ state: 'attached' });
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
    await page.locator('.letter-desk[data-ready="true"]').waitFor({ state: 'attached' });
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
    await page.locator('.letter-desk[data-ready="true"]').waitFor({ state: 'attached' });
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
  for (const [selector, animation] of [['.timeline__chapter', /^archive-unfold(?:-|$)/], ['.timeline__postmark', /^archive-stamp(?:-|$)/]] as const) {
    // A page turn may replace the chapter while a locator resolves. Retry
    // one connected-node snapshot with all finite-animation bounds intact.
    await expect(async () => {
      const motion = await page.locator(selector).first().evaluate((element) => {
        const style = getComputedStyle(element);
        return { connected: element.isConnected, name: style.animationName, duration: style.animationDuration, iterations: style.animationIterationCount };
      });
      expect(motion.connected, 'Read animation properties from the current document.').toBe(true);
      expect(motion.name).toMatch(animation);
      expect(motion.iterations, 'A capsule turns once instead of running a decorative loop.').toBe('1');
      expect(parseFloat(motion.duration)).toBeGreaterThan(0);
      expect(parseFloat(motion.duration)).toBeLessThanOrEqual(.65);
    }).toPass({ timeout: 5000 });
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
  await expect(page.locator('.home-note').first()).toBeVisible();
  const glintId = await page.locator('.home-note').first().getAttribute('id');
  await setMotion(page, '柔和');
  await page.evaluate((id) => { window.location.hash = id!; }, glintId);
  await expect(page.locator('.home-note details').first()).toHaveJSProperty('open', true);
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
  await expect.poll(() => ambientState(page)).toMatchObject({ paused: false, bodyBefore: 'running', heroCamera: 'running' });
  await openSettings(page);
  await settings(page).getByRole('radio', { name: '暂停' }).click();
  await expect.poll(() => ambientState(page)).toMatchObject({ paused: true, bodyBefore: 'paused', heroCamera: 'paused' });
  await settings(page).getByRole('button', { name: '关闭设置' }).click();
  await page.getByRole('link', { name: '归档', exact: true }).first().click();
  await expect(page).toHaveURL(/\/archive$/);
  await page.goto('/');
  await expect.poll(() => ambientState(page)).toMatchObject({ paused: true, bodyBefore: 'paused', heroCamera: 'paused' });
  await openSettings(page);
  await settings(page).getByRole('radio', { name: '播放' }).click();
  await expect.poll(() => ambientState(page)).toMatchObject({ paused: false, bodyBefore: 'running', heroCamera: 'running' });
  await settings(page).getByRole('button', { name: '关闭设置' }).click();
  await expect(page.getByRole('link', { name: '查看所有文章' })).toBeVisible();
});

test.describe('ambient pause controls', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`mobile ambient pause stays reachable and shares persisted state in ${theme} theme`, async ({ page }) => {
      const errors: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error' || /hydration/i.test(message.text())) errors.push(message.text());
      });
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript((theme) => {
        localStorage.setItem('blackstar-theme', theme);
        localStorage.setItem('blackstar-motion', 'full');
      }, theme);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.setViewportSize({ width: theme === 'light' ? 320 : 390, height: theme === 'light' ? 568 : 844 });
      await page.goto('/');
      await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
      const menu = page.getByRole('button', { name: '打开菜单' });
      await menu.click();
      const drawer = page.getByRole('dialog', { name: /生活倒影/ });
      const toggle = drawer.getByRole('button', { name: '暂停环境动效', exact: true });
      await expect(toggle).toBeInViewport();
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      const bounds = await toggle.boundingBox();
      expect(bounds!.height).toBeGreaterThanOrEqual(44);
      await page.keyboard.press('Tab');
      await expect(toggle).toBeFocused();
      await page.keyboard.press('Space');
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
      await expect(drawer).toBeVisible();
      await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
      await expect.poll(() => ambientState(page)).toMatchObject({ paused: true, bodyBefore: 'paused', heroCamera: 'paused' });
      await expect(drawer.locator('.drawer__spark')).toHaveCount(2);
      for (const spark of await drawer.locator('.drawer__spark').all()) {
        await expect(spark).toHaveCSS('animation-play-state', 'paused');
      }
      await page.keyboard.press('Escape');
      await expect(drawer).toHaveCount(0);
      await expect(menu).toBeFocused();
      await page.reload();
      await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
      await expect.poll(() => ambientState(page)).toMatchObject({ paused: true, bodyBefore: 'paused' });
      await page.setViewportSize({ width: 1440, height: 900 });
      const desktopToggle = page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('button', { name: '暂停环境动效', exact: true });
      await expect(desktopToggle).toHaveAttribute('aria-pressed', 'true');
      await desktopToggle.click();
      await expect(desktopToggle).toHaveAttribute('aria-pressed', 'false');
      await openSettings(page);
      await expect(settings(page).getByRole('radio', { name: '播放', exact: true })).toHaveAttribute('aria-checked', 'true');
      await settings(page).getByRole('radio', { name: '暂停', exact: true }).click();
      await settings(page).getByRole('button', { name: '关闭设置' }).click();
      await expect(desktopToggle).toHaveAttribute('aria-pressed', 'true');
      await desktopToggle.focus();
      await page.keyboard.press('Enter');
      await expect.poll(() => ambientState(page)).toMatchObject({ paused: false, bodyBefore: 'running', heroCamera: 'running' });
      await page.setViewportSize({ width: 320, height: 568 });
      await menu.click();
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      expect(errors).toEqual([]);
    });
  }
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
  await page.locator('.waypoint summary').click();
  const chapter = page.locator('.waypoint__chapters a').first();
  const chapterId = decodeURIComponent((await chapter.getAttribute('href'))!.slice(1));
  await chapter.click();
  await expect.poll(() => page.evaluate(() => decodeURIComponent(location.hash))).toBe('#' + chapterId);
  await expect.poll(() => page.evaluate((id) => document.activeElement?.id === id && getComputedStyle(document.documentElement).scrollBehavior === 'auto', chapterId)).toBe(true);
  await page.evaluate((headingId) => {
    localStorage.setItem('blackstar-reading-trail', JSON.stringify([{ slug: 'nuxt4-seo-checklist', title: 'Nuxt', emoji: '🌙', progress: .4, at: Date.now(), headingId }]));
    history.replaceState(null, '', location.pathname);
  }, chapterId);
  await page.reload();
  await page.getByRole('button', { name: '接着读 ✦', exact: true }).click();
  await expect.poll(() => page.evaluate((id) => (window as unknown as MotionTestWindow).__motionProbe.scrolls.filter((entry) => entry.target === id).at(-1)?.behavior, chapterId)).toBe('auto');
});

test.describe('ambient pause feedback', () => {
  test.use({ userAgent: devices['Desktop Chrome'].userAgent, isMobile: false, hasTouch: false, deviceScaleFactor: 1, viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });

  test('ambient pause stops reading decorations and preserves the collection response', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('blackstar-motion', 'full');
      localStorage.setItem('blackstar-ambient-motion', 'paused');
      sessionStorage.setItem('mochi-companion-hidden', '1');
    });
    await page.goto('/article/nuxt4-seo-checklist');
    await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
    await page.evaluate(() => window.scrollTo({ top: window.innerHeight, behavior: 'instant' }));
    await page.locator('#article-comments').scrollIntoViewIfNeeded();
    for (const selector of ['.reading-progress__star', '.article-comments__spark', '.mochi-companion__whisper-text']) {
      await expect(page.locator(selector)).toHaveCSS('animation-play-state', 'paused');
    }
    // Capture the short response in the same browser turn as the real class
    // change, so a slow assertion cannot miss the 700ms feedback window.
    await page.evaluate(() => {
      const orb = document.querySelector('.mochi-companion__orb')!;
      const observer = new MutationObserver(() => {
        if (!orb.classList.contains('is-reacting')) return;
        const style = getComputedStyle(orb.querySelector('.mochi-companion__orb-inner')!);
        (window as unknown as { __ambientReaction: unknown }).__ambientReaction = {
          name: style.animationName, state: style.animationPlayState, iterations: style.animationIterationCount,
        };
        observer.disconnect();
      });
      observer.observe(orb, { attributes: true, attributeFilter: ['class'] });
    });
    await page.getByRole('button', { name: /收进星愿瓶/ }).first().click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __ambientReaction?: unknown }).__ambientReaction))
      .toMatchObject({ name: expect.stringMatching(/^mochi-react(?:-|$)/), state: 'running', iterations: '1' });
    await expect(page.locator('.mochi-companion__orb')).not.toHaveClass(/is-reacting/);
    await expect(page.locator('.mochi-companion__orb-inner')).toHaveCSS('animation-play-state', 'paused');
    await expect(page.locator('.mochi-companion__pip')).toHaveCSS('animation-play-state', 'paused');
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await openSettings(page);
    await settings(page).getByRole('radio', { name: '播放', exact: true }).click();
    await settings(page).getByRole('button', { name: '关闭设置' }).click();
    await expect(page.locator('.article-comments__spark')).toHaveCSS('animation-play-state', 'running');
    await expect(page.locator('.mochi-companion__whisper-text')).toHaveCSS('animation-play-state', 'running');
  });

  test('ambient pause reaches the standalone recovery page and preserves encouragement', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('blackstar-motion', 'full');
      localStorage.setItem('blackstar-ambient-motion', 'paused');
    });
    const response = await page.goto('/__ambient-pause-missing-page__');
    expect(response!.status()).toBe(404);
    const sprite = page.locator('.lost-sprite');
    const body = sprite.locator('.lost-sprite__body');
    const encourage = page.getByRole('button', { name: '给小星星一点鼓励', exact: true });
    await expect(encourage).toBeEnabled();
    for (const [selector, count] of [['.lost-sprite__body', 1], ['.lost-sprite__eye', 2], ['.lost-sprite__brow', 2], ['.lost-sprite__question', 1], ['.lost-sprite__spark', 2]] as const) {
      await expect(sprite.locator(selector)).toHaveCount(count);
      for (const part of await sprite.locator(selector).all()) {
        await expect(part).toHaveCSS('animation-play-state', 'paused');
      }
    }
    await encourage.click();
    await expect(body).toHaveCSS('animation-name', /^sprite-cheer(?:-|$)/);
    await expect(body).toHaveCSS('animation-play-state', 'running');
    await expect(body).toHaveCSS('animation-iteration-count', '1');
    await expect(page.getByRole('status')).toContainText('收到鼓励啦');
    await encourage.click();
    await expect(body).toHaveCSS('animation-play-state', 'paused');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await encourage.click();
    await expect(body).toHaveCSS('animation-name', 'none');
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex, nofollow');
  });
});

test.describe('excerpt highlight ownership', () => {
  test.use({ userAgent: devices['Desktop Chrome'].userAgent, isMobile: false, hasTouch: false, deviceScaleFactor: 1, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });

  for (const replaceHighlight of [false, true]) {
    test(`route leave clears its highlight timer and ${replaceHighlight ? 'preserves a replacement' : 'removes its own highlight'}`, async ({ page }) => {
      await installProbe(page, true);
      await page.addInitScript(() => sessionStorage.setItem('blackstar-excerpt-jump', JSON.stringify({ slug: 'nuxt4-seo-checklist', text: '纯客户端渲染的 SPA 对爬虫总是多一层不确定' })));
      await page.goto('/article/nuxt4-seo-checklist');
      // Permalinks are created by the article's mounted enhancement. The SSR
      // load event alone does not establish client ownership of its highlight.
      await page.locator('.reading__body .heading-permalink').first().waitFor({ state: 'attached' });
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
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('link', { name: '归档', exact: true }).click();
      await expect(page).toHaveURL((url) => url.pathname === '/archive');
      await expect.poll(() => page.evaluate(() => (window as unknown as MotionTestWindow).__motionProbe.highlightTimers())).toBe(0);
      expect(await hasHighlight()).toBe(replaceHighlight);
      expect(await page.evaluate(() => (window as unknown as MotionTestWindow).__motionProbe.documentId)).toBe(documentId);
    });
  }
});
