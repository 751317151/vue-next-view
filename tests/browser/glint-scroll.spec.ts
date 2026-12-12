import { expect, test, type Page } from '@playwright/test';

test.setTimeout(60_000);

type ScrollCall = { kind: 'window' | 'element'; id?: string; folding?: boolean; behavior?: string; hash?: string; before?: number; top?: number };
type ProbedWindow = Window & { scrollCalls: ScrollCall[] };
const first = '冰箱上的一句话';
const second = '早上的窗台';
const paper = (page: Page, slug: string) => page.locator('.glint[id="' + slug + '"]');
const ready = async (page: Page) => {
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/, { timeout: 30_000 });
};
const calls = (page: Page) => page.evaluate(() => (window as ProbedWindow).scrollCalls);
const anchorCalls = async (page: Page) => (await calls(page)).filter((call) => call.kind === 'element' || call.hash);
const reset = (page: Page) => page.evaluate(() => { (window as ProbedWindow).scrollCalls = []; });
const navigate = (page: Page, path: string, hash = '') => page.evaluate(async (to) => {
  const root = document.getElementById('__nuxt') as HTMLElement & {
    __vue_app__: { config: { globalProperties: { $router: { push: (to: { path: string; hash: string }) => Promise<unknown> } } } };
  };
  await root.__vue_app__.config.globalProperties.$router.push(to);
}, { path, hash });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('mochi-companion-hidden', '1');
    localStorage.setItem('blackstar-motion', 'full');
    (window as ProbedWindow).scrollCalls = [];
    const scrollTo = window.scrollTo;
    const scrollIntoView = Element.prototype.scrollIntoView;
    window.scrollTo = function (...args: [options?: ScrollToOptions] | [x: number, y: number]) {
      const position = args[0];
      (window as ProbedWindow).scrollCalls.push({
        kind: 'window', hash: location.hash, before: window.scrollY,
        top: typeof position === 'object' ? position.top : args[1],
      });
      Reflect.apply(scrollTo, this, args);
    };
    Element.prototype.scrollIntoView = function (options?: boolean | ScrollIntoViewOptions) {
      (window as ProbedWindow).scrollCalls.push({
        kind: 'element', id: this.id,
        folding: Boolean(this.querySelector('.glint-fold-enter-active, .glint-fold-leave-active')),
        behavior: typeof options === 'object' ? options.behavior : undefined,
      });
      scrollIntoView.call(this, options);
    };
  });
});

for (const preference of ['full', 'system', 'site'] as const) {
  test('direct and same-document links position the opened paper once, motion: ' + preference, async ({ page }) => {
    const warnings: string[] = [];
    page.on('console', (message) => {
      if (/Couldn't find element|hydration.*mismatch|mismatch.*hydration/i.test(message.text())) warnings.push(message.text());
    });
    const reduced = preference !== 'full';
    await page.emulateMedia({ reducedMotion: preference === 'system' ? 'reduce' : 'no-preference' });
    if (preference === 'site') await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'reduced'));
    await page.goto('/glints#' + encodeURIComponent(first));
    await ready(page);
    const arrival = async (slug: string) => {
      await expect(paper(page, slug)).toHaveClass(/is-open/);
      await expect.poll(() => anchorCalls(page)).toEqual([
        { kind: 'element', id: slug, folding: false, behavior: reduced ? 'auto' : 'smooth' },
      ]);
      await expect(paper(page, slug)).toBeInViewport();
      // A prerendered payload temporarily restores its hashless URL during
      // hydration. Its top:0 reset must cause no movement before the paper.
      for (const call of await calls(page)) {
        if (call.kind === 'window' && !call.hash) expect(call.top).toBe(call.before);
      }
    };
    await arrival(first);
    await reset(page);
    await navigate(page, '/glints', '#' + second);
    await arrival(second);
    await reset(page);
    await page.goBack();
    await arrival(first);
    expect(warnings).toEqual([]);
  });
}

test('cross-page shares use the final paper, while ordinary routes restore their saved position', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/glints');
  await ready(page);
  await page.evaluate(() => window.scrollTo({ top: 600, behavior: 'instant' }));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(600);
  const saved = await page.evaluate(() => window.scrollY);
  await navigate(page, '/about');
  await expect(page).toHaveURL(/\/about$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/glints\/?$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(saved, 0);

  await navigate(page, '/about');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await reset(page);
  await navigate(page, '/glints', '#' + first);
  await expect(paper(page, first)).toHaveClass(/is-open/);
  await expect.poll(() => calls(page)).toEqual([
    { kind: 'element', id: first, folding: false, behavior: 'auto' },
  ]);
  await expect(paper(page, first)).toBeInViewport();
});
