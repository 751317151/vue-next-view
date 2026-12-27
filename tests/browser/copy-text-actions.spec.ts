import { expect, test, type Page } from '@playwright/test';

type ClipboardMode = 'success' | 'rejected' | 'missing' | 'pending';
type Surface = 'friend' | 'desk';

interface CopyReceiptWindow extends Window {
  __copyReceiptProbe: {
    writes: string[];
    jobs: Array<() => void>;
    timerCount: () => number;
    documentId: string;
  };
}

const quote = {
  id: 'copy-receipt-quote', slug: 'nuxt4-seo-checklist', title: '窗边的小故事',
  text: '把今天的小小温暖夹进书页里。', headingText: '给未来的自己', at: Date.parse('2026-12-01T00:00:00Z'),
};
const quoteText = `「${quote.text}」\n—— ${quote.title} · ${quote.headingText}`;
const labels = {
  friend: { copy: '复制公开链接资料 ↗', success: '资料收好啦 ✦', manual: '手动复制公开链接资料' },
  desk: { copy: '复制', success: '复制好了 ✨', manual: '手动复制这句摘抄' },
};
const action = (page: Page) => page.locator('.copy-text-action').first();
const button = (page: Page, surface: Surface) => action(page).getByRole('button', { name: labels[surface].copy, exact: true });
const manual = (page: Page, surface: Surface) => action(page).getByLabel(labels[surface].manual, { exact: true });
const status = (page: Page) => action(page).getByRole('status');
const timerCount = (page: Page) => page.evaluate(() => (window as unknown as CopyReceiptWindow).__copyReceiptProbe.timerCount());
const expectFriendCard = (value: string) => {
  const fields = Object.fromEntries(value.split('\n').map((line) => {
    const divider = line.indexOf('：');
    return [line.slice(0, divider), line.slice(divider + 1)];
  }));
  expect(fields['名称']).toBe('生活倒影');
  expect(fields['链接']).toMatch(/^https?:\/\/[^/]+\/$/);
  expect(fields['头像']).toBe(new URL('/luffy.jpg', fields['链接']).href);
  expect(fields['订阅']).toBe(new URL('/rss.xml', fields['链接']).href);
  expect(fields['一句介绍']).toBe('把技术、生活和灵感，写成会发光的小故事。');
};

const setup = async (page: Page, mode: ClipboardMode) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(({ mode, quote }) => {
    localStorage.setItem('blackstar-excerpts', JSON.stringify([quote]));
    localStorage.setItem('blackstar-motion', 'reduced');
    sessionStorage.setItem('mochi-companion-hidden', '1');
    const timers = new Set<number>();
    const schedule = window.setTimeout.bind(window);
    const cancel = window.clearTimeout.bind(window);
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) => {
      const id = schedule(handler, delay, ...args);
      if (delay === 3500) timers.add(id);
      return id;
    }) as typeof window.setTimeout;
    window.clearTimeout = (id) => { if (typeof id === 'number') timers.delete(id); cancel(id); };
    const probe: CopyReceiptWindow['__copyReceiptProbe'] = { writes: [], jobs: [], timerCount: () => timers.size, documentId: Math.random().toString(36) };
    (window as unknown as CopyReceiptWindow).__copyReceiptProbe = probe;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: mode === 'missing' ? undefined : {
      writeText(value: string) {
        probe.writes.push(value);
        if (mode === 'rejected') return Promise.reject(new DOMException('Denied', 'NotAllowedError'));
        if (mode === 'pending') return new Promise<void>((resolve) => probe.jobs.push(resolve));
        return Promise.resolve();
      },
    } });
  }, { mode, quote });
};

const open = async (page: Page, surface: Surface) => {
  await page.goto('/' + surface);
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  if (surface === 'desk') await page.getByRole('tab', { name: /摘抄本/ }).click();
  await expect(button(page, surface)).toBeEnabled();
};

const expectManual = async (page: Page, surface: Surface) => {
  await expect(status(page)).toContainText('未能自动复制');
  await expect(manual(page, surface)).toBeFocused();
  const value = await manual(page, surface).inputValue();
  if (surface === 'desk') expect(value).toBe(quoteText);
  else expectFriendCard(value);
  expect(await manual(page, surface).evaluate((area: HTMLTextAreaElement) => [area.selectionStart, area.selectionEnd])).toEqual([0, value.length]);
  await expect(button(page, surface)).not.toHaveText(labels[surface].success);
  await expect(button(page, surface)).toBeEnabled();
};

for (const surface of ['friend', 'desk'] as const) {
  test(surface + ' copies the actual content and acknowledges only a completed write', async ({ page }) => {
    await setup(page, 'success');
    await open(page, surface);
    await button(page, surface).click();
    await expect(button(page, surface)).toHaveText(labels[surface].success);
    await expect(status(page)).toHaveText(labels[surface].success);
    const writes = await page.evaluate(() => (window as unknown as CopyReceiptWindow).__copyReceiptProbe.writes);
    expect(writes).toHaveLength(1);
    if (surface === 'desk') expect(writes[0]).toBe(quoteText);
    else expectFriendCard(writes[0]!);
    await expect(action(page).getByRole('textbox')).toHaveCount(0);
  });

  test(surface + ' clipboard denial offers selected content without a success claim', async ({ page }) => {
    await setup(page, 'rejected');
    await open(page, surface);
    await button(page, surface).click();
    await expectManual(page, surface);
  });
}

test('a missing clipboard API leaves the full friend card ready for manual copying', async ({ page }) => {
  await setup(page, 'missing');
  await open(page, 'friend');
  await button(page, 'friend').click();
  await expectManual(page, 'friend');
});

test('a stalled write releases the action and an old completion cannot acknowledge a retry', async ({ page }) => {
  await setup(page, 'pending');
  await open(page, 'friend');
  await button(page, 'friend').click();
  await expect(button(page, 'friend')).toBeDisabled();
  await expect(button(page, 'friend')).toHaveAttribute('aria-busy', 'true');
  await expect.poll(() => timerCount(page)).toBe(1);
  await expect(status(page)).toContainText('未能自动复制', { timeout: 7000 });
  await expectManual(page, 'friend');
  await button(page, 'friend').click();
  await page.evaluate(() => (window as unknown as CopyReceiptWindow).__copyReceiptProbe.jobs.shift()?.());
  await expect(button(page, 'friend')).toBeDisabled();
  await expect(status(page)).toBeEmpty();
  await page.evaluate(() => (window as unknown as CopyReceiptWindow).__copyReceiptProbe.jobs.shift()?.());
  await expect(status(page)).toHaveText(labels.friend.success);
  await expect.poll(() => timerCount(page)).toBe(0);
});

test('leaving during a permission prompt clears its timer and ignores the old completion', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await setup(page, 'pending');
  await open(page, 'friend');
  const documentId = await page.evaluate(() => (window as unknown as CopyReceiptWindow).__copyReceiptProbe.documentId);
  await button(page, 'friend').click();
  await expect.poll(() => timerCount(page)).toBe(1);
  await page.locator('footer').getByRole('link', { name: '我的书桌', exact: true }).click();
  await expect(page).toHaveURL(/\/desk\/?$/);
  expect(await page.evaluate(() => (window as unknown as CopyReceiptWindow).__copyReceiptProbe.documentId)).toBe(documentId);
  await expect.poll(() => timerCount(page)).toBe(0);
  await page.evaluate(() => (window as unknown as CopyReceiptWindow).__copyReceiptProbe.jobs.shift()?.());
  await expect(page.locator('main')).not.toContainText(labels.friend.success);
  await expect(page.locator('.copy-text-action__manual')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('manual copying stays within narrow paper layouts in both themes', async ({ page }) => {
  await setup(page, 'rejected');
  for (const surface of ['friend', 'desk'] as const) {
    await open(page, surface);
    await button(page, surface).click();
    await expectManual(page, surface);
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        const layout = await page.evaluate(() => ({
          width: document.documentElement.clientWidth,
          scrollWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        }));
        expect(layout.scrollWidth).toBeLessThanOrEqual(layout.width);
        const box = await button(page, surface).boundingBox();
        expect(box?.height).toBeGreaterThanOrEqual(44);
      }
    }
  }
});

test.describe('friend card without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('keeps the name and address visible while disabling automatic copying', async ({ page }) => {
    await page.goto('/friend');
    await expect(page.locator('.friends__card')).toContainText('生活倒影');
    await expect(page.locator('.friends__card code')).toContainText(/^https?:/);
    await expect(button(page, 'friend')).toBeDisabled();
  });
});
