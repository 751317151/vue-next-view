import { expect, test, type Locator, type Page } from '@playwright/test';

const post = (page: Page) => page.getByRole('region', { name: '黄昏邮局' });
const collect = (page: Page) => post(page).getByRole('button', { name: /收一封/ });
const letter = (page: Page) => post(page).getByRole('link', { name: /拆信/ });
const openPost = async (page: Page) => {
  await page.goto('/#home-post-office');
  await expect(collect(page)).toBeEnabled();
  await expect(collect(page)).toBeInViewport();
  await expect(page.locator('.home-page')).toHaveCSS('transform', 'none');
  // Entering the viewport is only the beginning of the native hash scroll.
  await expect.poll(() => post(page).evaluate(node =>
    Math.abs(node.getBoundingClientRect().top - parseFloat(getComputedStyle(node).scrollMarginTop)),
  )).toBeLessThan(1);
};
const place = async (scene: Locator, top: number) => {
  await scene.evaluate((node, y) => {
    window.scrollBy({ top: node.getBoundingClientRect().top - y, behavior: 'instant' });
  }, top);
};
const arrival = (scene: Locator) => scene.evaluate(node => Number((node as HTMLElement).style.getPropertyValue('--arrival')));

test('a real letter opens its permalink and survives both ways back without replaying the handoff', async ({ page }) => {
  await openPost(page);
  const notes = page.locator('.home-note__link');
  const path = await notes.first().getAttribute('href');
  const title = await page.locator('.home-note summary strong').first().innerText();
  await expect(post(page)).toHaveAttribute('data-in-frame', '');
  await collect(page).tap();
  await expect(letter(page)).toHaveAttribute('href', path!);
  await expect(letter(page)).toContainText(title);
  await expect(post(page)).not.toHaveClass(/is-delivering/);
  await expect(post(page)).toHaveAttribute('data-in-frame', '');
  await letter(page).click();
  await expect(page.locator('.glint-detail h1')).toHaveText(title);
  await expect(page.locator('.glint-detail__date')).toContainText('黄昏邮局');
  expect(new URL(page.url()).pathname).toBe(path);
  expect(new URL((await page.locator('link[rel=canonical]').getAttribute('href'))!).pathname).toBe(path);
  await page.goBack();
  await expect(letter(page)).toBeInViewport();
  await expect(letter(page)).toHaveAttribute('href', path!);
  await expect(post(page).locator('.courier')).toHaveCSS('animation-name', 'none');
  await letter(page).click();
  await page.getByRole('link', { name: '回到黄昏邮局' }).click();
  await expect(letter(page)).toBeInViewport();
  await expect(letter(page)).toHaveAttribute('href', path!);
  await expect(post(page)).not.toHaveClass(/is-delivering/);
  await page.goto(path!);
  await expect(page.locator('.glint-detail__date')).toContainText('一则微光');
  await expect(page.getByRole('link', { name: '回到微光' })).toHaveAttribute('href', '/glints');
});

test('quick successive collections cycle real notes and a keyboard reader can open the letter immediately', async ({ page }) => {
  await openPost(page);
  const paths = await page.locator('.home-note__link').evaluateAll(nodes => nodes.map(node => node.getAttribute('href')));
  expect(paths.length).toBeGreaterThan(1);
  for (const path of paths) {
    await collect(page).click();
    await expect(letter(page)).toHaveAttribute('href', path!);
  }
  await collect(page).press('Enter');
  await expect(letter(page)).toHaveAttribute('href', paths[0]!);
  await expect(letter(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.glint-detail__date')).toContainText('黄昏邮局');
});

test('a partly scrolled past letter clears the fixed header without moving an already readable letter', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 667 });
  await openPost(page);
  const top = async () => (await post(page).boundingBox())!.y;
  const initial = await top();
  await collect(page).tap();
  await expect(post(page)).not.toHaveClass(/is-delivering/);
  expect(await top()).toBeCloseTo(initial, 0);

  await place(post(page), -123);
  await expect(collect(page)).toBeInViewport();
  expect((await letter(page).boundingBox())!.y).toBeLessThan(0);
  const first = await letter(page).getAttribute('href');
  await collect(page).tap();
  await expect(letter(page)).not.toHaveAttribute('href', first!);
  await expect(post(page)).not.toHaveClass(/is-delivering/);
  // A rotated sheet can have a fractional intersection ratio even when all
  // four corners fit. Check the actual bounds, including the fixed bar.
  await expect.poll(() => letter(page).evaluate(node => {
    const paper = node.getBoundingClientRect();
    const header = document.querySelector('.site-shell__header')!.getBoundingClientRect();
    return Math.min(paper.top - header.bottom, innerHeight - paper.bottom, paper.left, innerWidth - paper.right);
  })).toBeGreaterThan(0);
});

test('opening the same note from the ordinary list does not return focus to an earlier delivery', async ({ page }) => {
  await page.goto('/');
  await expect(collect(page)).toBeEnabled();
  await collect(page).press('Enter');
  const first = page.locator('.home-note__link').first();
  await expect(letter(page)).toHaveAttribute('href', (await first.getAttribute('href'))!);
  await first.click();
  await expect(page.locator('.glint-detail__date')).toContainText('一则微光');
  await page.goBack();
  await expect(letter(page)).toBeAttached();
  await expect(page.locator('#main-content')).toBeFocused();
});

test('browser back restores the filtered list height above the same letter', async ({ page }) => {
  await page.goto('/');
  const category = page.locator('.home__story-filters button').last();
  await expect(category).toBeEnabled();
  await category.click();
  await expect(category).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.home__story-filters button').first()).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.home__story-stage')).not.toHaveClass(/is-changing/);
  await place(post(page), 130);
  await expect(post(page)).toHaveAttribute('data-in-frame', '');
  await collect(page).click();
  await expect(post(page)).not.toHaveClass(/is-delivering/);
  const before = (await post(page).boundingBox())!.y;
  await letter(page).click();
  await expect(page.locator('.glint-detail__date')).toContainText('黄昏邮局');
  await page.goBack();
  await expect(category).toHaveAttribute('aria-pressed', 'true');
  await expect(letter(page)).toBeInViewport();
  await expect.poll(async () => Math.abs((await post(page).boundingBox())!.y - before)).toBeLessThan(2);
});

test('reloading a permalink preserves the letter and category, with a separate history entry per visit', async ({ page }) => {
  await page.goto('/');
  const category = page.locator('.home__story-filters button').last();
  await category.click();
  await expect(category).toHaveAttribute('aria-pressed', 'true');
  await collect(page).press('Enter');
  await collect(page).press('Enter');
  const path = await letter(page).getAttribute('href');
  await letter(page).press('Enter');
  const heading = page.locator('.glint-detail.from-post h1');
  await expect(heading).toBeInViewport();
  await page.reload();
  await page.getByRole('link', { name: '回到黄昏邮局' }).press('Enter');
  await expect(letter(page)).toBeFocused();
  await expect(category).toHaveAttribute('aria-pressed', 'true');
  await expect(letter(page)).toHaveAttribute('href', path!);
  await expect(letter(page)).toBeInViewport();
  await collect(page).press('Enter');
  await expect(letter(page)).not.toHaveAttribute('href', path!);
  await page.goBack();
  await expect(heading).toBeAttached();
  await page.goBack();
  await expect(letter(page)).toHaveAttribute('href', path!);
  await expect(letter(page)).toBeFocused();
  await expect(category).toHaveAttribute('aria-pressed', 'true');
});

test('the film stays inside the viewport throughout its approach and on reverse scroll', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await openPost(page);
  const film = page.locator('.home-note__film').first();
  const reel = page.locator('.home-note__reel').first();
  for (const width of [320, 390, 540, 541, 640, 768, 980, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const [top, end] of [[210, 1], [810, 0]] as const) {
      await place(reel, top);
      await expect.poll(() => arrival(reel)).toBe(end);
      const box = (await film.boundingBox())!;
      expect(box.x, 'left edge at ' + width).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, 'right edge at ' + width).toBeLessThanOrEqual(width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
});

test('native scroll reverses the flight, then leaving mid-delivery settles the queue only once', async ({ page }) => {
  await openPost(page);
  const office = post(page);
  await place(office, 520);
  await expect.poll(() => arrival(office)).toBeLessThan(.6);
  const before = await arrival(office);
  expect(before).toBeGreaterThan(0);
  await place(office, 120);
  await expect.poll(() => arrival(office)).toBe(1);
  await place(office, 520);
  await expect.poll(() => arrival(office)).toBeCloseTo(before, 2);
  await place(office, 120);
  await expect.poll(() => arrival(office)).toBe(1);
  const coat = (selector: string, index = 0) => office.locator(selector).nth(index).evaluate(node => getComputedStyle(node).getPropertyValue('--fur'));
  const first = await coat('.waiter');
  const second = await coat('.waiter', 1);
  await collect(page).click();
  await expect(office).toHaveClass(/is-delivering/);
  expect(await coat('.courier')).toBe(first);
  expect(await coat('.waiter')).toBe(second);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(office).not.toHaveAttribute('data-in-frame');
  await expect(office).not.toHaveClass(/is-delivering/);
  await place(office, 120);
  await expect(office).toHaveAttribute('data-in-frame', '');
  await expect(office.locator('.courier')).toHaveCSS('animation-name', 'none');
  await expect(letter(page)).toBeInViewport();
});

test('no notes skip the scene, one long note leaves focus on its only letter', async ({ page, request }) => {
  const [note] = await (await request.get('/api/glints')).json();
  const title = '收信的那天，风把很长很长的纸条吹过海面' + 'AfterTheLastTrain'.repeat(3);
  let empty = true;
  await page.route('**/api/glints', route => route.fulfill({ json: empty ? [] : [{ ...note, title }] }));
  await page.route('**/_payload.json*', route => route.fulfill({ status: 404, body: '' }));
  const load = async () => {
    await page.goto('/friend');
    await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
    await page.locator('.site-shell__brand').click();
    await expect(page.locator('.home-page')).toHaveCSS('transform', 'none');
    await expect(page.locator('.signal-station__knob')).toBeEnabled();
  };
  await load();
  await expect(post(page)).toHaveCount(0);
  await expect(page.locator('.home__glints')).toHaveCount(0);
  empty = false;
  await load();
  await collect(page).press('Enter');
  await expect(letter(page)).toBeFocused();
  await expect(letter(page)).toContainText(title);
  await expect(collect(page)).toHaveCount(0);
  for (const width of [320, 390, 768, 979, 980, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const box = await letter(page).boundingBox();
    expect(box!.x).toBeGreaterThan(0);
    expect(box!.x + box!.width).toBeLessThan(width);
    expect((await post(page).locator('.post__actions').boundingBox())!.y).toBeGreaterThan(box!.y + box!.height);
  }
});

test('live motion changes settle an active delivery without restarting it on resume', async ({ page }) => {
  await openPost(page);
  await expect(post(page)).toHaveAttribute('data-in-frame', '');
  // Some browsers skip animationcancel when the preference changes before
  // the courier's first paint. Exercise that path deterministically.
  await post(page).evaluate(node => {
    node.addEventListener('animationcancel', event => event.stopPropagation(), true);
  });
  await collect(page).tap();
  await expect(post(page)).toHaveClass(/is-delivering/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(post(page)).not.toHaveClass(/is-delivering/);
  await expect(post(page)).not.toHaveAttribute('data-in-frame');
  await expect(letter(page)).toHaveCSS('opacity', '1');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(post(page)).toHaveAttribute('data-in-frame', '');
  await expect(post(page).locator('.courier')).toHaveCSS('animation-name', 'none');
  await expect(post(page).locator('.waiter .tail').first()).not.toHaveCSS('animation-name', 'none');
});

for (const setting of ['system', 'site', 'pause'] as const) {
  test(setting + ' motion preference leaves static, usable letters without scroll tracking', async ({ page }) => {
    if (setting === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
    else if (setting === 'site') await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'reduced'));
    else await page.addInitScript(() => localStorage.setItem('blackstar-ambient-motion', 'paused'));
    await openPost(page);
    await collect(page).tap();
    await expect(letter(page)).toBeInViewport();
    await expect(post(page)).not.toHaveClass(/is-delivering/);
    await expect(page.locator('[data-home-scene][data-in-frame]')).toHaveCount(0);
    expect(await post(page).evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);
    await letter(page).click();
    await expect(page.locator('.glint-detail__date')).toContainText('黄昏邮局');
    await expect(page.locator('.glint-detail__head')).toHaveCSS('animation-name', 'none');
  });
}

test('no script leaves a working path past the post office and a link to each note', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  try {
    await page.goto('/');
    await expect(collect(page)).toHaveCount(0);
    await post(page).getByRole('link', { name: '看短记' }).click();
    await expect(page.locator('#home-glints-title')).toBeInViewport();
    await page.locator('.home-note__link').first().click();
    await expect(page.locator('.glint-detail h1')).toBeVisible();
  } finally { await page.close(); }
});
