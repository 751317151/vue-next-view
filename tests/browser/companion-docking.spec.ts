import { devices, expect, test, type Page, type Route } from '@playwright/test';

const orb = (page: Page) => page.locator('.mochi-companion__orb');
const header = (page: Page) => page.locator('.site-shell__header');
const card = (page: Page) => page.locator('.mochi-companion__card');
const assertFits = async (page: Page) => {
  const result = await page.evaluate(() => {
    const viewport = document.documentElement.clientWidth;
    const bar = document.querySelector('.site-shell__header')!.getBoundingClientRect();
    const buttons = [...document.querySelectorAll('.site-shell__actions > button, .site-shell__actions .mochi-companion__orb')]
      .filter((button) => button.getClientRects().length > 0)
      .map((button) => button.getBoundingClientRect());
    const bubble = document.querySelector('.mochi-companion__card')?.getBoundingClientRect();
    return {
      width: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth), viewport,
      buttonsInside: buttons.every((button) => button.left >= bar.left && button.right <= bar.right && button.top >= bar.top && button.bottom <= bar.bottom),
      separated: buttons.every((button, index) => !index || button.left >= buttons[index - 1].right),
      cardInside: !bubble || bubble.left >= 0 && bubble.right <= viewport && bubble.bottom <= window.innerHeight,
    };
  });
  expect(result.width).toBeLessThanOrEqual(result.viewport);
  expect(result.buttonsInside).toBe(true);
  expect(result.separated).toBe(true);
  expect(result.cardInside).toBe(true);
};

for (const mode of ['light-full', 'dark-gentle']) {
  test(mode + ' companion lives in the header and leaves bottom-edge paper actions clickable', async ({ page }) => {
    if (mode === 'dark-gentle') {
      await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
      await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'reduced'));
    }
    const messages = Array.from({ length: 9 }, (_, index) => ({
      id: 'dock-note-' + index, text: index === 7 ? '底边也能收回的小纸条' : '留在墙上的信 ' + index,
      name: '本机旅人', emoji: '🌸', createdAt: '2026-11-28T00:00:00Z',
    }));
    await page.addInitScript(() => localStorage.setItem('message-board-tokens-v1', JSON.stringify({ 'dock-note-7': 'dock-token' })));
    const deletes: Route[] = [];
    await page.route('**/api/messages', (route) => {
      if (route.request().method() === 'DELETE') { deletes.push(route); return; }
      return route.fulfill({ json: { messages, shared: true } });
    });
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/message');
      await expect(page.locator('.note')).toHaveCount(9);
      await expect(header(page).locator('.mochi-companion__orb')).toBeVisible();
      expect(await orb(page).count()).toBe(1);
      await orb(page).click();
      await expect(card(page)).toBeVisible();
      await assertFits(page);
      await card(page).getByRole('button', { name: '收起陪伴提示' }).focus();
      await page.keyboard.press('Escape');
      await expect(card(page)).toHaveCount(0);
      await expect(orb(page)).toBeFocused();
      const remove = page.locator('.note').filter({ hasText: messages[7].text }).locator('.note__remove');
      await remove.evaluate((element) => {
        const target = element.getBoundingClientRect();
        window.scrollTo({ top: window.scrollY + target.top + target.height / 2 - (window.innerHeight - 92), behavior: 'instant' });
      });
      await expect.poll(() => remove.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return Math.abs(box.top + box.height / 2 - (window.innerHeight - 92));
      })).toBeLessThanOrEqual(1);
      // This is the old collapsed companion's hit area. Verify the real hit
      // target at the viewport edge before asking Playwright to click it.
      await expect.poll(() => remove.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
      })).toBe(true);
      const before = deletes.length;
      await remove.click();
      await expect.poll(() => deletes.length).toBe(before + 1);
      await deletes[before].fulfill({ json: { ok: true } });
      await expect(page.locator('.note')).toHaveCount(8);
      await assertFits(page);
    }
  });
}

test('resizing moves one companion between header and dock without losing keyboard focus', async ({ page }) => {
  await page.goto('/message');
  await expect(header(page).locator('.mochi-companion__orb')).toBeVisible();
  await orb(page).click();
  await card(page).getByRole('button', { name: '换一句 ✨' }).focus();
  await expect(card(page).getByRole('button', { name: '换一句 ✨' })).toBeFocused();
  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(header(page).locator('.mochi-companion__orb')).toHaveCount(0);
  await expect(card(page)).toHaveCount(0);
  await expect(orb(page)).toBeFocused();
  await orb(page).click();
  await expect(card(page)).toBeVisible();
  await card(page).getByRole('button', { name: '换一句 ✨' }).focus();
  await expect(card(page).getByRole('button', { name: '换一句 ✨' })).toBeFocused();
  await page.setViewportSize({ width: 320, height: 844 });
  await expect(header(page).locator('.mochi-companion__orb')).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await expect(orb(page)).toBeFocused();
  expect(await orb(page).count()).toBe(1);
  await assertFits(page);
});

test('an open mobile companion keeps its header visible while scrolling and yields to other panels', async ({ page }) => {
  await page.goto('/article/nuxt4-seo-checklist');
  await orb(page).click();
  await expect(card(page)).toBeVisible();
  await page.evaluate(() => { (document.activeElement as HTMLElement)?.blur(); window.scrollTo({ top: 900, behavior: 'instant' }); });
  await expect(header(page)).not.toHaveClass(/is-tucked/);
  await expect(orb(page)).toBeInViewport();
  await expect(card(page)).toBeInViewport();
  await page.getByRole('button', { name: '主题与设置', exact: true }).first().click();
  await expect(page.getByRole('dialog', { name: '设置', exact: true })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: '主题与设置', exact: true }).first()).toBeFocused();
  await assertFits(page);
});

test('desktop mochi eyes follow a fine pointer and stay still when motion is paused or docked on mobile', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ ...devices['Desktop Chrome'], baseURL, viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false });
  try {
    const page = await context.newPage();
    await page.goto('/message');
    const orb = page.locator('.mochi-companion__orb');
    await expect(orb).toBeVisible();
    const box = (await orb.boundingBox())!;
    await page.mouse.move(box.x - 260, box.y + box.height / 2);
    await expect.poll(() => orb.evaluate((node) => node.style.getPropertyValue('--mochi-look-x'))).not.toBe('0px');
    const left = await orb.evaluate((node) => node.style.getPropertyValue('--mochi-look-x'));
    await page.mouse.move(box.x + box.width + 260, box.y + box.height / 2);
    await expect.poll(() => orb.evaluate((node) => node.style.getPropertyValue('--mochi-look-x'))).not.toBe(left);
    const right = await orb.evaluate((node) => node.style.getPropertyValue('--mochi-look-x'));
    expect(right).not.toBe(left);

    const pause = page.getByRole('navigation', { name: '主导航', exact: true }).getByRole('button', { name: '暂停环境动效', exact: true });
    await pause.click();
    await expect(pause).toHaveAttribute('aria-pressed', 'true');
    await expect(orb.locator('.mochi-companion__face')).toHaveCSS('transform', 'none');
    await page.mouse.move(box.x - 200, box.y + box.height / 2);
    await expect(orb).toHaveAttribute('style', /--mochi-look-x: 0px/);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.mouse.move(0, 400);
    await expect(orb.locator('.mochi-companion__face')).toHaveCSS('transform', 'none');
  } finally {
    await context.close();
  }
});
