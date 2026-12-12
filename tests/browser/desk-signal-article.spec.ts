import { devices, expect, test, type Page } from '@playwright/test';

test.setTimeout(60_000);
test.use({ ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } });

const slug = 'nuxt4-seo-checklist';
const path = `/article/${slug}`;
const key = 'blackstar-reading-trail';
interface ArticleSignalProbe {
  externalEvents: number;
  pendingTimers(): number;
  releaseOldTimers(): void;
  deliverFinale(): void;
  documentId: string;
}
interface ArticleSignalWindow extends Window { __articleSignal: ArticleSignalProbe }
const errors = new WeakMap<Page, string[]>();
const body = (page: Page) => page.locator('.reading__body');
const ticket = (page: Page) => page.getByRole('region', { name: '停泊书签', exact: true });
const disk = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]') as Array<{ slug: string; progress: number }>, key);

test.beforeEach(async ({ page }) => {
  const found: string[] = [];
  errors.set(page, found);
  page.on('pageerror', (error) => found.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) found.push(message.text()); });
  await page.route('**/api/articles/*/comments**', (route) => route.fulfill({ json: { comments: [], shared: true, nextCursor: null } }));
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.addInitScript(({ key, slug }) => {
    localStorage.setItem(key, JSON.stringify([{ slug, title: '不该被悄悄放回的足迹', emoji: '🌙', progress: .4, at: Date.now(), headingId: '爬虫文件的唯一来源', headingText: '爬虫文件的唯一来源' }]));
    localStorage.setItem('blackstar-theme', 'light');
    localStorage.setItem('blackstar-motion', 'reduced');
    sessionStorage.setItem('mochi-companion-hidden', '1');
    const schedule = window.setTimeout.bind(window);
    const cancel = window.clearTimeout.bind(window);
    // Retain callbacks even after cancellation: a callback already queued by
    // the browser must still check whether recording is currently permitted.
    const held: Array<{ id: number; run: () => void }> = [];
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) => {
      if (delay !== 4000 || typeof handler !== 'function') return schedule(handler, delay, ...args);
      const id = schedule(() => {}, 60_000);
      held.push({ id, run: () => handler(...args) });
      return id;
    }) as typeof window.setTimeout;
    const finales: Array<() => void> = [];
    const NativeObserver = window.IntersectionObserver;
    class ProbeObserver extends NativeObserver {
      private deliver: IntersectionObserverCallback;
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        super(callback, options);
        this.deliver = callback;
      }
      override observe(target: Element) {
        if (target.classList.contains('reading__finale')) finales.push(() => this.deliver([{ target, isIntersecting: true } as IntersectionObserverEntry], this));
        super.observe(target);
      }
    }
    window.IntersectionObserver = ProbeObserver;
    const probe: ArticleSignalProbe = {
      externalEvents: 0, pendingTimers: () => held.length,
      releaseOldTimers() { for (const { id, run } of held.splice(0)) { cancel(id); run(); } },
      deliverFinale() { for (const deliver of finales) deliver(); },
      documentId: Math.random().toString(36),
    };
    (window as unknown as ArticleSignalWindow).__articleSignal = probe;
    window.addEventListener('storage', (event) => { if (event.key === key && event.storageArea === localStorage) probe.externalEvents++; });
  }, { key, slug });
});
test.afterEach(({ page }) => { expect(errors.get(page) || []).toEqual([]); });

async function open(page: Page) {
  const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/, { timeout: 20_000 });
  await expect(body(page)).toBeVisible();
  await expect(ticket(page)).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as unknown as ArticleSignalWindow).__articleSignal.pendingTimers())).toBe(1);
  const other = await page.context().newPage();
  await other.goto('/desk', { waitUntil: 'domcontentloaded' });
  await expect(other.getByRole('region', { name: '书桌传信', exact: true })).toBeVisible();
  await expect(other.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/, { timeout: 20_000 });
  return other;
}

async function removeElsewhere(page: Page, other: Page) {
  const before = await page.evaluate(() => (window as unknown as ArticleSignalWindow).__articleSignal.externalEvents);
  await other.getByRole('tabpanel').getByRole('button', { name: /从阅读足迹移除/ }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as ArticleSignalWindow).__articleSignal.externalEvents)).toBeGreaterThan(before);
  expect(await disk(page)).toEqual([]);
}
const releasePassive = (page: Page) => page.evaluate(() => {
  const probe = (window as unknown as ArticleSignalWindow).__articleSignal;
  probe.releaseOldTimers();
  probe.deliverFinale();
});
const expectRecorded = async (page: Page) => { await expect.poll(async () => (await disk(page)).some((item) => item.slug === slug)).toBe(true); };

test('an external deletion survives the old arrival timer, finale observation, and programmatic scroll or focus', async ({ page }) => {
  const other = await open(page);
  await removeElsewhere(page, other);
  await releasePassive(page);
  expect(await disk(page)).toEqual([]);
  await expect(ticket(page)).toHaveCount(0);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
    window.dispatchEvent(new Event('resize'));
    window.scrollTo(0, document.querySelector('.reading__body')!.getBoundingClientRect().top + scrollY + 600);
    window.dispatchEvent(new Event('scroll'));
    (window as unknown as ArticleSignalWindow).__articleSignal.deliverFinale();
  });
  expect(await disk(page)).toEqual([]);
});

test('removing a focused return ticket hands focus to the article title without scrolling or recreating the trail', async ({ page }) => {
  const other = await open(page);
  const action = ticket(page).getByRole('button', { name: /接着读/ });
  await action.focus();
  const before = await page.evaluate(() => scrollY);
  await removeElsewhere(page, other);
  await expect(ticket(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(before);
  await releasePassive(page);
  expect(await disk(page)).toEqual([]);
  await page.getByRole('heading', { level: 1 }).evaluate((element) => (element as HTMLElement).blur());
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveAttribute('tabindex');
});

test('fresh wheel and reading-key intent can each start a new trail after deletion', async ({ page }) => {
  const other = await open(page);
  await removeElsewhere(page, other);
  await body(page).hover({ position: { x: 80, y: 40 } });
  await page.mouse.wheel(0, 300);
  await expectRecorded(page);
  await expect(other.locator('.desk__stats dd').first()).toHaveText('1篇');
  await removeElsewhere(page, other);
  await page.evaluate(() => {
    document.activeElement instanceof HTMLElement && document.activeElement.blur();
  });
  await page.keyboard.press('PageDown');
  await expectRecorded(page);
});

test('comment editing, modified keys, IME, and synthetic gestures do not silently resume recording', async ({ page }) => {
  const other = await open(page);
  await page.locator('#article-comments').scrollIntoViewIfNeeded();
  const draft = page.locator('.article-comments').getByLabel('评论内容', { exact: true });
  await draft.fill('保留这封还没寄出的回信');
  await removeElsewhere(page, other);
  await releasePassive(page);
  await draft.focus();
  await draft.press('PageDown');
  await draft.press('ArrowDown');
  await draft.press('End');
  await page.evaluate(() => {
    document.activeElement instanceof HTMLElement && document.activeElement.blur();
    const body = document.querySelector('.reading__body')!;
    body.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', isComposing: true, bubbles: true }));
    body.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }));
    body.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true }));
    body.dispatchEvent(new Event('touchmove', { bubbles: true }));
    window.dispatchEvent(new Event('scroll'));
  });
  await page.keyboard.press('Control+ArrowDown');
  expect(await disk(page)).toEqual([]);
  await expect(draft).toHaveValue('保留这封还没寄出的回信');
  await page.keyboard.press('PageUp');
  await expectRecorded(page);
});

test('a fresh chapter choice resumes recording while keeping the article instance, focus handoff and comment draft', async ({ page }) => {
  const other = await open(page);
  await page.locator('#article-comments').scrollIntoViewIfNeeded();
  const draft = page.locator('.article-comments').getByLabel('评论内容', { exact: true });
  await draft.fill('章节换了，回信也还在');
  const identity = await page.evaluate(() => (window as unknown as ArticleSignalWindow).__articleSignal.documentId);
  await removeElsewhere(page, other);
  await releasePassive(page);
  expect(await disk(page)).toEqual([]);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('.waypoint summary').click();
  const chapter = page.getByRole('navigation', { name: '文章章节', exact: true }).getByRole('link').nth(1);
  const href = await chapter.getAttribute('href');
  await chapter.click();
  await expectRecorded(page);
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(href);
  await expect(body(page).locator('h2[id], h3[id]').nth(1)).toBeFocused();
  await expect(draft).toHaveValue('章节换了，回信也还在');
  expect(await page.evaluate(() => (window as unknown as ArticleSignalWindow).__articleSignal.documentId)).toBe(identity);
});
