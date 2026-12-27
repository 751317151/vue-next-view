import { expect, test, type Locator, type Page } from '@playwright/test';

test.setTimeout(60_000);

const papers = (page: Page) => page.locator('.glint-strip .glint');
const fold = (paper: Locator) => paper.locator('.glint__body');
const toggle = (paper: Locator) => paper.locator('.glint__toggle-hit');
const errors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const messages: string[] = [];
  errors.set(page, messages);
  page.on('pageerror', (error) => messages.push(error.message));
  page.on('console', (message) => {
    if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) messages.push(message.text());
  });
  await page.addInitScript(() => {
    sessionStorage.setItem('mochi-companion-hidden', '1');
    localStorage.setItem('blackstar-theme', 'system');
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
});
test.afterEach(async ({ page }) => { expect(errors.get(page) || []).toEqual([]); });

const openList = async (page: Page) => {
  await page.goto('/glints');
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/, { timeout: 30_000 });
  await page.getByRole('button', { name: '纸带清单', exact: true }).click();
  await expect(papers(page).first()).toBeVisible();
};

test('a keyboard reader unfolds one paper and skips its links after closing it', async ({ page }) => {
  await openList(page);
  const first = papers(page).first();
  const second = papers(page).nth(1);
  await expect(toggle(first)).toHaveAttribute('aria-controls', await fold(first).getAttribute('id') || 'missing');
  await expect(fold(first)).toBeHidden();
  await expect(fold(first)).toHaveJSProperty('inert', true);
  await toggle(first).focus();
  await page.keyboard.press('Space');
  await expect(toggle(first)).toHaveAttribute('aria-expanded', 'true');
  await expect(fold(first)).toBeVisible();
  await expect(fold(first)).toHaveJSProperty('inert', false);
  await page.keyboard.press('Tab');
  await expect(first.locator('.glint__open-page')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(first.getByRole('button', { name: /播放无声短片。.*列车/ })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(first.locator('.glint__permalink')).toBeFocused();
  await toggle(first).focus();
  await page.keyboard.press('Enter');
  await expect(toggle(first)).toHaveAttribute('aria-expanded', 'false');
  await expect(fold(first)).toHaveJSProperty('inert', true);
  await page.keyboard.press('Tab');
  await expect(first.locator('.glint__open-page')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(toggle(second)).toBeFocused();
  await expect(fold(first)).toBeHidden();
});

test('opening and closing move the next paper continuously through intermediate heights', async ({ page }) => {
  await openList(page);
  await page.setViewportSize({ width: 1280, height: 1000 });
  const first = papers(page).first();
  await first.scrollIntoViewIfNeeded();
  const sampleFold = () => first.evaluate(async (paper) => {
    const body = paper.querySelector<HTMLElement>('.glint__body')!;
    const next = paper.nextElementSibling as HTMLElement;
    const samples: Array<{ height: number; nextTop: number }> = [];
    const start = performance.now();
    paper.querySelector<HTMLButtonElement>('button')!.click();
    await new Promise<void>((resolve) => {
      const sample = () => {
        samples.push({ height: body.clientHeight, nextTop: next.offsetTop });
        if (performance.now() - start < 500) requestAnimationFrame(sample);
        else resolve();
      };
      requestAnimationFrame(sample);
    });
    return samples;
  });
  const opened = await sampleFold();
  const fullHeight = opened.at(-1)!.height;
  expect(fullHeight).toBeGreaterThan(80);
  expect(opened.some((sample) => sample.height > 2 && sample.height < fullHeight - 2)).toBe(true);
  expect(new Set(opened.map((sample) => sample.nextTop)).size).toBeGreaterThan(3);
  const closed = await sampleFold();
  expect(closed[0]!.height).toBeGreaterThan(fullHeight * .9);
  expect(closed.at(-1)!.height).toBe(0);
  expect(closed.some((sample) => sample.height > 2 && sample.height < fullHeight - 2)).toBe(true);
  expect(new Set(closed.map((sample) => sample.nextTop)).size).toBeGreaterThan(3);
  await expect(fold(first)).toBeHidden();
  await expect(first.locator('video')).toHaveCount(0);
});

test('closing a playing note pauses it before removing the video and skips the hidden controls', async ({ page }) => {
  await openList(page);
  const first = papers(page).first();
  const clip = first.locator('video');
  await expect(clip).toHaveCount(0);
  await toggle(first).click();
  await first.getByRole('button', { name: /播放无声短片/ }).click();
  await expect.poll(() => clip.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0);
  const closing = await first.evaluate(async (paper) => {
    const video = paper.querySelector('video')!;
    paper.querySelector<HTMLButtonElement>('.glint__toggle-hit')!.click();
    await new Promise(requestAnimationFrame);
    return { playing: !video.paused, mounted: video.isConnected, inert: Boolean(video.closest('[inert]')) };
  });
  expect(closing).toEqual({ playing: false, mounted: true, inert: true });
  await expect(clip).toHaveCount(0);
  await toggle(first).click();
  await expect(first.getByRole('button', { name: /播放无声短片/ })).toBeVisible();
});

test('repeated clicks and switching papers leave exactly the requested fold open', async ({ page }) => {
  await openList(page);
  await papers(page).first().evaluate(async (paper) => {
    const button = paper.querySelector<HTMLButtonElement>('button')!;
    for (let index = 0; index < 5; index++) {
      button.click();
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }
    (paper.nextElementSibling as HTMLElement).querySelector<HTMLButtonElement>('button')!.click();
  });
  await expect(toggle(papers(page).first())).toHaveAttribute('aria-expanded', 'false');
  await expect(fold(papers(page).first())).toBeHidden();
  await expect(toggle(papers(page).nth(1))).toHaveAttribute('aria-expanded', 'true');
  await expect(fold(papers(page).nth(1))).toBeVisible();
  await expect(page.locator('.glint.is-open')).toHaveCount(1);
  await expect(papers(page).locator('.glint__body:not([inert])')).toHaveCount(1);
  await expect(papers(page).first().locator('video')).toHaveCount(0);
});

for (const preference of ['system', 'site'] as const) {
  test('reduced motion via ' + preference + ' opens immediately and still closes completely', async ({ page }) => {
    if (preference === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
    else await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'reduced'));
    await openList(page);
    const first = papers(page).first();
    const quiet = await first.evaluate(async (paper) => {
      paper.querySelector<HTMLButtonElement>('button')!.click();
      await Promise.resolve();
      const body = paper.querySelector<HTMLElement>('.glint__body')!;
      const content = paper.querySelector<HTMLElement>('.glint__body-content')!;
      return [body, content].map((element) => getComputedStyle(element).transitionDuration.split(',').map(parseFloat));
    });
    for (const durations of quiet) expect(Math.max(...durations)).toBeLessThanOrEqual(.001);
    await expect(fold(first)).toBeVisible();
    await toggle(first).click();
    await expect(fold(first)).toBeHidden();
    await expect(fold(first)).toHaveJSProperty('inert', true);
    await page.getByRole('button', { name: '拾光年历', exact: true }).click();
    await page.getByRole('button', { name: '纸带清单', exact: true }).click();
    await expect(fold(papers(page).first())).toBeHidden();
  });
}

test('320px folds and detail links fit both themes with usable touch targets', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await openList(page);
  const first = papers(page).first();
  await toggle(first).click();
  await expect(fold(first)).toHaveClass('glint__body');
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const control of [toggle(first), first.locator('.glint__open-page'), first.locator('.glint__permalink')]) {
      const box = await control.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(320);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  }
});
