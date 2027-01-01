import { devices, expect, test, type Page } from '@playwright/test';

const moods = [
  { value: 'all', label: '全部文章', title: '按时间看全部文章' },
  { value: 'quiet', label: '生活随笔', title: '生活、随笔与日常记录' },
  { value: 'curious', label: '技术实践', title: 'Vue、Nuxt 和工程实践' },
  { value: 'brave', label: '设计实验', title: '创意、动画与设计实验' },
];
const station = (page: Page) => page.locator('.signal-station');
const slider = (page: Page) => station(page).getByRole('slider', { name: '筛选文章方向' });
const sweepCount = (page: Page) => station(page).evaluate((node) => node.getAnimations({ subtree: true }).filter((item) => item.id === 'signal-sweep' && item.playState !== 'finished').length);
const openStation = async (page: Page) => {
  await page.goto('/');
  await expect(slider(page)).toBeVisible();
  await slider(page).scrollIntoViewIfNeeded();
  await slider(page).focus();
  await expect(page.locator('.home-page')).toHaveCSS('transform', 'none');
};

for (const mood of moods) {
  test('the ' + mood.value + ' channel opens its real atlas destination', async ({ page }) => {
    await openStation(page);
    await station(page).getByRole('radio', { name: mood.label, exact: true }).check();
    await expect(station(page).getByRole('heading', { level: 3, name: mood.title })).toBeVisible();
    await station(page).getByRole('button', { name: '打开这组文章' }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/explore' && (url.searchParams.get('mood') || 'all') === mood.value);
    await expect(page.getByRole('navigation', { name: '按文章方向筛选' }).locator('[aria-current="page"]')).toContainText(mood.label);
  });
}

test('the dial steps through the four topics and cycles back without submitting', async ({ page }) => {
  await openStation(page);
  const dial = station(page).getByRole('button', { name: '切换到下一组文章' });
  for (const index of [1, 2, 3, 0]) {
    if (index % 2) await dial.click();
    else await dial.press('Enter');
    await expect(slider(page)).toHaveValue(String(index));
    await expect(station(page).getByRole('radio', { name: moods[index]!.label })).toBeChecked();
    await expect(station(page).getByRole('heading', { name: moods[index]!.title })).toBeVisible();
    await expect(page).toHaveURL((url) => url.pathname === '/');
  }
});

test('dragging the knob follows its four marks without a second step on release', async ({ page }) => {
  await openStation(page);
  const dial = station(page).getByRole('button', { name: '切换到下一组文章' });
  const box = (await dial.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (const [dx, dy, index] of [[-16, -16, 1], [16, -16, 2], [16, 16, 3], [0, 45, 3], [-16, 16, 0], [16, -16, 2]] as const) {
    await page.mouse.move(x + dx, y + dy);
    await expect(slider(page)).toHaveValue(String(index));
    await expect(station(page).getByRole('radio', { name: moods[index]!.label })).toBeChecked();
  }
  await page.mouse.up();
  await expect(slider(page)).toHaveValue('2');
  await dial.tap();
  await expect(slider(page)).toHaveValue('3');
  await dial.press('Space');
  await expect(slider(page)).toHaveValue('0');
});

test('native radio and range keyboard choices stay in sync without moving the submit target', async ({ page }) => {
  await openStation(page);
  const button = station(page).getByRole('button', { name: '打开这组文章' });
  const before = await button.boundingBox();
  const beforeTop = await button.evaluate((node) => node.getBoundingClientRect().top + window.scrollY);
  await station(page).getByRole('radio', { name: '全部文章', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(station(page).getByRole('radio', { name: '生活随笔', exact: true })).toBeChecked();
  await expect(slider(page)).toHaveValue('1');
  await slider(page).focus();
  await page.keyboard.press('End');
  await expect(slider(page)).toHaveAttribute('aria-valuetext', '设计实验');
  await expect(station(page).getByRole('radio', { name: '设计实验', exact: true })).toBeChecked();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(station(page).getByRole('radio', { name: '技术实践', exact: true })).toBeChecked();
  await expect(station(page).getByRole('status')).toContainText('已选技术实践');
  await expect.poll(() => sweepCount(page)).toBe(0);
  const after = await button.boundingBox();
  expect(after!.width).toBeCloseTo(before!.width, 1);
  expect(after!.height).toBeCloseTo(before!.height, 1);
  expect(await button.evaluate((node) => node.getBoundingClientRect().top + window.scrollY)).toBeCloseTo(beforeTop, 0);
  await button.click();
  await expect(page).toHaveURL(/\/explore\?mood=curious$/);
});

test('all four channels remain useful with JavaScript disabled', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    for (const mood of moods) {
      const response = await page.goto('/');
      expect(response?.status()).toBe(200);
      await expect(station(page).getByRole('slider')).toHaveCount(0);
      await station(page).getByRole('radio', { name: mood.label, exact: true }).check();
      await expect(station(page).getByRole('heading', { level: 3, name: mood.title })).toBeVisible();
      await Promise.all([
        page.waitForURL((url) => url.pathname === '/explore' && url.searchParams.get('mood') === mood.value),
        station(page).getByRole('button', { name: '打开这组文章' }).click(),
      ]);
    await expect(page.getByRole('navigation', { name: '按文章方向筛选' }).locator('[aria-current="page"]')).toContainText(mood.label);
    }
  } finally { await context.close(); }
});

test('hydration preserves a native channel chosen while scripts are loading', async ({ page }) => {
  let releaseEntry!: () => void;
  const entry = new Promise<void>((resolve) => { releaseEntry = resolve; });
  await page.route('**/_nuxt/**', async (route) => {
    if (route.request().resourceType() === 'script') await entry;
    await route.continue();
  });
  try {
    await page.goto('/', { waitUntil: 'commit' });
    await station(page).getByRole('radio', { name: '生活随笔', exact: true }).check();
    await expect(station(page).getByRole('heading', { name: moods[1]!.title })).toBeVisible();
    releaseEntry();
    await expect(slider(page)).toBeVisible();
    await expect(station(page).getByRole('radio', { name: '生活随笔', exact: true })).toBeChecked();
    await expect(slider(page)).toHaveValue('1');
    await station(page).getByRole('button', { name: '打开这组文章' }).click();
    await expect(page).toHaveURL(/\/explore\?mood=quiet$/);
  } finally { releaseEntry(); }
});

test('the receiver and every control fit both themes at 320–1440px', async ({ page }) => {
  await openStation(page);
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme });
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth), theme + ' ' + width).toBeLessThanOrEqual(0);
      for (const target of [slider(page), ...await station(page).getByRole('radio').all(), ...await station(page).getByRole('button').all(), ...await station(page).getByRole('link').all()]) {
        expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      for (const mood of moods) {
        await station(page).getByRole('radio', { name: mood.label, exact: true }).check();
        await expect(station(page).getByRole('heading', { name: mood.title })).toBeVisible();
      }
    }
  }
});

for (const preference of ['system', 'site'] as const) {
  test(preference + ' reduced motion preserves tuning without a sweep or dial transition', async ({ page }) => {
    if (preference === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
    else await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'reduced'));
    await openStation(page);
    await slider(page).press('End');
    await expect(station(page).getByRole('radio', { name: '设计实验', exact: true })).toBeChecked();
    expect(await sweepCount(page)).toBe(0);
    expect(await station(page).locator('.signal-station__knob i').evaluate((node) => parseFloat(getComputedStyle(node).transitionDuration))).toBeLessThanOrEqual(.00001);
    await station(page).getByRole('button', { name: '打开这组文章' }).click();
    await expect(page).toHaveURL(/\/explore\?mood=brave$/);
  });
}

test.describe('finite desktop feedback', () => {
  test.use({ userAgent: devices['Desktop Chrome'].userAgent, isMobile: false, hasTouch: false, deviceScaleFactor: 1, viewport: { width: 1440, height: 1000 } });

  test('live pause, reduced motion, background and leaving the viewport cancel the sweep', async ({ page }) => {
    await openStation(page);
    const startSweep = async (value: string) => {
      await station(page).getByRole('radio', { name: value, exact: true }).check();
      const running = await station(page).evaluate((node) => {
        const sweep = node.getAnimations({ subtree: true }).find((item) => item.id === 'signal-sweep');
        if (sweep) sweep.pause();
        return Boolean(sweep);
      });
      expect(running).toBe(true);
    };
    await startSweep('设计实验');
    const toggle = page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('button', { name: '暂停环境动效', exact: true });
    // Scrolling upwards reveals the existing auto-hiding desktop header.
    await page.mouse.wheel(0, -60);
    await expect(page.locator('.site-shell__header')).not.toHaveClass(/is-tucked/);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(await sweepCount(page)).toBe(0);
    await station(page).getByRole('radio', { name: '技术实践', exact: true }).check();
    expect(await sweepCount(page)).toBe(0);
    await page.mouse.wheel(0, -60);
    await expect(page.locator('.site-shell__header')).not.toHaveClass(/is-tucked/);
    await toggle.click();
    await startSweep('生活随笔');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => sweepCount(page)).toBe(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await startSweep('全部文章');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); });
    expect(await sweepCount(page)).toBe(0);
    await page.evaluate(() => { delete (document as unknown as { hidden?: boolean }).hidden; document.dispatchEvent(new Event('visibilitychange')); });
    await startSweep('设计实验');
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => sweepCount(page)).toBe(0);
  });
});
