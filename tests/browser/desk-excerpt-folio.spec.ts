import { expect, test, type Page } from '@playwright/test';
import type { ExcerptItem } from '../../nuxt/composables/useExcerpts';

// The local production Worker can serve cold JS/CSS after DOMContentLoaded.
// Wait for actual hydration before testing interactions, including on slower disks.
test.setTimeout(60_000);

const key = 'blackstar-excerpts';
const stamp = Date.parse('2026-12-01T10:00:00Z');
const quotes: ExcerptItem[] = [
  { id: 'folio-rain', slug: 'paper / # 中文', title: '雨天来信', text: '在窗边读书，把一场雨慢慢听完。COZY', headingId: '窗边 / # 一', headingText: '留给雨天的书页', at: stamp },
  { id: 'folio-light', slug: 'paper / # 中文', title: '雨天来信', text: '灯亮着，故事就有一个可以回来的地方。', headingText: '灯下的故事', at: stamp - 1000 },
  { id: 'folio-nuxt', slug: 'nuxt4-seo-checklist', title: 'Nuxt 4 实验笔记', text: '让每一次构建，都留下一点清楚的证据。', headingText: '关于构建与验证', at: stamp - 2000 },
  { id: 'folio-moon', slug: 'moonlight-notes', title: '月光手记', text: '不必追赶月亮，也能收下一点光。', headingText: '十月的夜晚', at: stamp - 3000 },
];
interface FolioProbe {
  storageWrites: string[]; writes: string[]; jobs: Array<() => void>; timers: Set<number>;
}
interface FolioWindow extends Window { __folioProbe: FolioProbe }
const folio = (page: Page) => page.getByRole('region', { name: '摘抄翻页台', exact: true });
const card = (page: Page) => folio(page).getByRole('group', { name: '摘抄纸卡', exact: true });
const search = (page: Page) => folio(page).getByLabel('找一句话', { exact: true });
const source = (page: Page) => folio(page).getByLabel('来自哪篇', { exact: true });
const jump = (page: Page) => folio(page).getByLabel('跳到第几张摘抄', { exact: true });
const next = (page: Page) => folio(page).getByRole('button', { name: '下一张摘抄', exact: true });
const previous = (page: Page) => folio(page).getByRole('button', { name: '上一张摘抄', exact: true });
const copy = (page: Page) => folio(page).getByRole('button', { name: '复制', exact: true }).first();
const results = (page: Page) => folio(page).locator('.excerpt-folio__results').getByRole('status');
const disk = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]') as ExcerptItem[], key);
const expectCard = async (page: Page, item: ExcerptItem) => {
  await expect(card(page)).toHaveAttribute('data-excerpt-id', item.id);
  await expect(card(page).locator('blockquote')).toHaveText(item.text);
};
const errorsByPage = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = [];
  errorsByPage.set(page, errors);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(errorsByPage.get(page) || []).toEqual([]); });

const setup = async (page: Page, entries = quotes, options: {
  dark?: boolean; clipboard?: 'success' | 'pending' | 'rejected'; rejectWrites?: boolean;
  systemMotion?: 'reduce' | 'no-preference'; siteMotion?: 'reduced' | 'full'; ambient?: 'paused' | 'on';
} = {}) => {
  await page.emulateMedia({ colorScheme: options.dark ? 'dark' : 'light', reducedMotion: options.systemMotion || 'reduce' });
  await page.addInitScript(({ entries, options, key }) => {
    if (window.top !== window) return;
    localStorage.setItem(key, JSON.stringify(entries));
    localStorage.setItem('blackstar-theme', options.dark ? 'dark' : 'light');
    localStorage.setItem('blackstar-motion', options.siteMotion || 'full');
    localStorage.setItem('blackstar-ambient-motion', options.ambient || 'on');
    sessionStorage.setItem('mochi-companion-hidden', '1');
    const probe: FolioProbe = { storageWrites: [], writes: [], jobs: [], timers: new Set() };
    (window as unknown as FolioWindow).__folioProbe = probe;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(name, value) {
      if (this === localStorage && name === key) {
        probe.storageWrites.push(value);
        if (options.rejectWrites) throw new DOMException('Storage full', 'QuotaExceededError');
      }
      return set.call(this, name, value);
    };
    const schedule = window.setTimeout.bind(window);
    const cancel = window.clearTimeout.bind(window);
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) => {
      const id = schedule(handler, delay, ...args);
      if (delay === 3500) probe.timers.add(id);
      return id;
    }) as typeof window.setTimeout;
    window.clearTimeout = (id) => { if (typeof id === 'number') probe.timers.delete(id); cancel(id); };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText(value: string) {
      probe.writes.push(value);
      if (options.clipboard === 'pending') return new Promise<void>((resolve) => probe.jobs.push(resolve));
      if (options.clipboard === 'rejected') return Promise.reject(new DOMException('Denied', 'NotAllowedError'));
      return Promise.resolve();
    } } });
  }, { entries, options, key });
};
const open = async (page: Page) => {
  const response = await page.goto('/desk', { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/, { timeout: 20_000 });
  await page.getByRole('tab', { name: /摘抄本/ }).click();
};

test('real saved excerpts cycle in their stored order and native jump keeps its selection', async ({ page }) => {
  await setup(page);
  await open(page);
  await expectCard(page, quotes[0]!);
  await previous(page).click();
  await expectCard(page, quotes[3]!);
  await expect(previous(page)).toBeFocused();
  await next(page).click();
  await expectCard(page, quotes[0]!);
  await jump(page).focus();
  await jump(page).selectOption(quotes[2]!.id);
  await expectCard(page, quotes[2]!);
  await expect(jump(page)).toBeFocused();
  await folio(page).getByRole('button', { name: /看清单/ }).click();
  await expect(folio(page).locator('.excerpt-folio__list blockquote')).toHaveText(quotes.map((item) => item.text));
  await expect(card(page)).toHaveCount(0);
  await folio(page).getByRole('button', { name: /翻页读/ }).click();
  await expectCard(page, quotes[2]!);
  expect(await disk(page)).toEqual(quotes);
});

test('paper keyboard navigation retains focus and leaves descendant keys native', async ({ page }) => {
  await setup(page);
  await open(page);
  await card(page).focus();
  const nativeShortcuts: KeyboardEventInit[] = [
    { key: 'ArrowLeft', altKey: true },
    { key: 'Home', ctrlKey: true },
    { key: 'End', metaKey: true },
    { key: 'ArrowRight', shiftKey: true },
    { key: 'ArrowRight', isComposing: true },
  ];
  for (const shortcut of nativeShortcuts) {
    const result = await card(page).evaluate((element, init) => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      const allowed = element.dispatchEvent(event);
      return { allowed, prevented: event.defaultPrevented };
    }, shortcut);
    expect(result).toEqual({ allowed: true, prevented: false });
    await expectCard(page, quotes[0]!);
    await expect(card(page)).toBeFocused();
  }
  for (const [key, index] of [['ArrowRight', 1], ['End', 3], ['Home', 0], ['ArrowLeft', 3]] as const) {
    await page.keyboard.press(key);
    await expectCard(page, quotes[index]!);
    await expect(card(page)).toBeFocused();
  }
  await card(page).getByRole('link').focus();
  await page.keyboard.press('Home');
  await expectCard(page, quotes[3]!);
  await expect(card(page).getByRole('link')).toBeFocused();
});

test('search covers text title and section with source intersection and useful empty recovery', async ({ page }) => {
  await setup(page);
  await open(page);
  await search(page).fill('ｃｏｚｙ');
  await expect(results(page)).toContainText('找到 1 / 4 句');
  await expectCard(page, quotes[0]!);
  await search(page).fill('NUXT  实验');
  await expectCard(page, quotes[2]!);
  await search(page).fill('灯下');
  await expectCard(page, quotes[1]!);
  await source(page).selectOption(quotes[0]!.slug);
  await expect(results(page)).toContainText('找到 1 / 4 句');
  await source(page).selectOption(quotes[2]!.slug);
  await expect(folio(page).getByRole('heading', { name: '这次没找到那句话' })).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator('#desk-panel .first-steps')).toHaveCount(0);
  await folio(page).getByRole('button', { name: '重置筛选', exact: true }).click();
  await expect(search(page)).toBeFocused();
  await expect(search(page)).toHaveValue('');
  await expect(source(page)).toHaveValue('');
  await expect(results(page)).toContainText('收着 4 句');
  await search(page).fill('月光');
  const composingEscape = await search(page).evaluate((element) => {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, isComposing: true });
    const allowed = element.dispatchEvent(event);
    return { allowed, prevented: event.defaultPrevented };
  });
  expect(composingEscape).toEqual({ allowed: true, prevented: false });
  await expect(search(page)).toHaveValue('月光');
  await expect(results(page)).toContainText('找到 1 / 4 句');
  await search(page).press('Escape');
  await expect(search(page)).toBeFocused();
  await expect(results(page)).toContainText('收着 4 句');
});

test('search and reading choices neither rewrite the collection nor send private words', async ({ page }) => {
  await setup(page);
  await open(page);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url() + ' ' + (request.postData() || '')));
  const privateSearch = 'folio-private-search-读者自己的句子';
  await search(page).fill(privateSearch);
  await source(page).selectOption(quotes[0]!.slug);
  await folio(page).getByRole('button', { name: '重置筛选', exact: true }).click();
  await next(page).click();
  await folio(page).getByRole('button', { name: /看清单/ }).click();
  await folio(page).getByRole('button', { name: /翻页读/ }).click();
  expect(await disk(page)).toEqual(quotes);
  expect(await page.evaluate(() => (window as unknown as FolioWindow).__folioProbe.storageWrites)).toEqual([]);
  expect(requests.some((request) => request.includes(privateSearch) || request.includes(encodeURIComponent(privateSearch)))).toBe(false);
});

test('deleting a paper selects a neighbor and deleting the last paper restores the drawer tab', async ({ page }) => {
  await setup(page, quotes.slice(0, 2));
  await open(page);
  await next(page).click();
  await folio(page).getByRole('button', { name: /^删除这句摘抄：/ }).click();
  await expectCard(page, quotes[0]!);
  await expect(folio(page).getByRole('button', { name: /^删除这句摘抄：/ })).toBeFocused();
  await expect(next(page)).toBeDisabled();
  expect(await disk(page)).toEqual([quotes[0]]);
  await folio(page).getByRole('button', { name: /^删除这句摘抄：/ }).click();
  await expect(folio(page)).toHaveCount(0);
  await expect(page.getByRole('tab', { name: /摘抄本/ })).toBeFocused();
  await expect(page.locator('#desk-panel .first-steps')).toBeVisible();
  expect(await disk(page)).toEqual([]);
});

test('list deletion restores the neighboring action and unmatched deletion restores search', async ({ page }) => {
  await setup(page);
  await open(page);
  await folio(page).getByRole('button', { name: /看清单/ }).click();
  await folio(page).getByRole('button', { name: /^删除这句摘抄：/ }).nth(1).click();
  await expect(folio(page).locator('.excerpt-folio__list blockquote')).toHaveText([quotes[0]!.text, quotes[2]!.text, quotes[3]!.text]);
  await expect(folio(page).getByRole('button', { name: /^删除这句摘抄：/ }).nth(1)).toBeFocused();
  await search(page).fill('关于构建');
  await expect(results(page)).toContainText('找到 1 / 3 句');
  await folio(page).getByRole('button', { name: /^删除这句摘抄：/ }).click();
  await expect(search(page)).toBeFocused();
  await expect(results(page)).toContainText('找到 0 / 2 句');
  await expect(folio(page).getByRole('heading', { name: '这次没找到那句话' })).toBeVisible();
  expect(await disk(page)).toEqual([quotes[0], quotes[3]]);
});

test('removing the last excerpt from a filtered source preserves its identity and empty recovery', async ({ page }) => {
  await setup(page);
  await open(page);
  await source(page).selectOption(quotes[2]!.slug);
  await expectCard(page, quotes[2]!);
  await expect(results(page)).toContainText('找到 1 / 4 句');
  await folio(page).getByRole('button', { name: /^删除这句摘抄：/ }).click();
  await expect(search(page)).toBeFocused();
  await expect(source(page)).toHaveValue(quotes[2]!.slug);
  await expect(source(page).locator('option:checked')).toHaveText(quotes[2]!.title + ' · 已无摘抄');
  await expect(results(page)).toContainText('找到 0 / 3 句');
  await expect(card(page)).toHaveCount(0);
  await expect(folio(page).getByRole('heading', { name: '这次没找到那句话' })).toBeVisible();
  await expect(page.locator('#desk-panel .first-steps')).toHaveCount(0);
  const remaining = [quotes[0]!, quotes[1]!, quotes[3]!];
  expect(await disk(page)).toEqual(remaining);
  await folio(page).getByRole('button', { name: '重置筛选', exact: true }).click();
  await expect(search(page)).toBeFocused();
  await expect(source(page)).toHaveValue('');
  await expect(results(page)).toContainText('收着 3 句');
  await expectCard(page, remaining[0]!);
  await folio(page).getByRole('button', { name: /看清单/ }).click();
  await expect(folio(page).locator('.excerpt-folio__list blockquote')).toHaveText(remaining.map((item) => item.text));
});

test('short and long papers keep pager geometry and native jump focus stable', async ({ page }) => {
  const long = { ...quotes[1]!, text: '把一个不必赶路的下午夹在这里，等风翻过这一页。'.repeat(30).slice(0, 400) };
  await setup(page, [quotes[0]!, long]);
  await open(page);
  await next(page).scrollIntoViewIfNeeded();
  const boxes = async () => Promise.all([previous(page).boundingBox(), jump(page).boundingBox(), next(page).boundingBox()]);
  const before = await boxes();
  const shortHeight = (await card(page).boundingBox())!.height;
  await next(page).click();
  await expectCard(page, long);
  expect((await card(page).boundingBox())!.height).toBeGreaterThan(shortHeight);
  expect(await boxes()).toEqual(before);
  await expect(next(page)).toBeFocused();
  await jump(page).focus();
  await jump(page).selectOption(quotes[0]!.id);
  await expectCard(page, quotes[0]!);
  expect(await boxes()).toEqual(before);
  await expect(jump(page)).toBeFocused();
  await jump(page).focus();
  await jump(page).selectOption(long.id);
  await expectCard(page, long);
  expect(await boxes()).toEqual(before);
  await expect(jump(page)).toBeFocused();
});

test('flipping cancels a pending copy and its late completion cannot acknowledge another paper', async ({ page }) => {
  await setup(page, quotes, { clipboard: 'pending' });
  await open(page);
  await copy(page).click();
  await expect(copy(page)).toBeDisabled();
  await expect.poll(() => page.evaluate(() => (window as unknown as FolioWindow).__folioProbe.timers.size)).toBe(1);
  await next(page).click();
  await expectCard(page, quotes[1]!);
  await expect(copy(page)).toBeEnabled();
  await expect.poll(() => page.evaluate(() => (window as unknown as FolioWindow).__folioProbe.timers.size)).toBe(0);
  await page.evaluate(() => (window as unknown as FolioWindow).__folioProbe.jobs.shift()?.());
  await expect(folio(page).locator('.copy-text-action').getByRole('status')).toBeEmpty();
  await expect(copy(page)).toHaveText('复制');
  await copy(page).click();
  await page.evaluate(() => (window as unknown as FolioWindow).__folioProbe.jobs.shift()?.());
  await expect(copy(page)).toHaveText('复制好了 ✨');
  expect(await page.evaluate(() => (window as unknown as FolioWindow).__folioProbe.writes)).toEqual(quotes.slice(0, 2).map((item) => `「${item.text}」\n—— ${item.title} · ${item.headingText}`));
});

test('export still contains every saved excerpt while filtering and clear returns focus', async ({ page }) => {
  await setup(page);
  await open(page);
  await search(page).fill('月光');
  await expect(results(page)).toContainText('找到 1 / 4 句');
  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出为 Markdown ↓', exact: true }).click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe('我的摘抄本.md');
  const stream = await download.createReadStream();
  if (!stream) throw new Error('Missing excerpt download stream');
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const text = Buffer.concat(chunks).toString('utf8');
  for (const item of quotes) expect(text).toContain(item.text);
  expect(text).toContain('共 4 句');
  expect(await disk(page)).toEqual(quotes);
  await page.locator('#desk-panel').getByRole('button', { name: '清空', exact: true }).click();
  await expect(page.getByRole('tab', { name: /摘抄本/ })).toBeFocused();
  await expect(folio(page)).toHaveCount(0);
  expect(await disk(page)).toEqual([]);
});

test('source links encode identity and only an ordinary unhandled click leaves a structured private hint', async ({ page }) => {
  await setup(page);
  await open(page);
  const deskUrl = page.url();
  const link = card(page).getByRole('link');
  await expect(link).toHaveAttribute('href', '/article/' + encodeURIComponent(quotes[0]!.slug) + '#' + encodeURIComponent(quotes[0]!.headingId!));
  await page.evaluate(() => {
    document.addEventListener('click', (event) => { if ((event.target as Element).closest('.excerpt-folio a')) event.preventDefault(); }, { capture: true, once: true });
    sessionStorage.setItem('blackstar-excerpt-jump', 'untouched');
  });
  await link.click();
  expect(await page.evaluate(() => sessionStorage.getItem('blackstar-excerpt-jump'))).toBe('untouched');
  // The component's capture handler records before RouterLink handles a normal
  // click. This later test listener cancels navigation without hiding that state.
  await link.evaluate((element) => element.addEventListener('click', (event) => event.preventDefault(), true));
  await link.dispatchEvent('click', { button: 0, ctrlKey: true });
  expect(await page.evaluate(() => sessionStorage.getItem('blackstar-excerpt-jump'))).toBe('untouched');
  await link.click();
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem('blackstar-excerpt-jump') || 'null'))).toEqual({
    slug: quotes[0]!.slug, headingId: quotes[0]!.headingId, text: quotes[0]!.text,
  });
  await expect(page).toHaveURL(deskUrl);
});

test('optional legacy fields stay harmless and failed persistence keeps the session usable', async ({ page }) => {
  const legacy = { ...quotes[0]!, headingText: 42, headingId: { invalid: true } } as unknown as ExcerptItem;
  await setup(page, [legacy, quotes[1]!], { rejectWrites: true });
  await open(page);
  await expect(card(page).getByRole('link')).toHaveAttribute('href', '/article/' + encodeURIComponent(legacy.slug));
  await search(page).fill('窗边');
  await expectCard(page, legacy);
  await copy(page).click();
  await expect(copy(page)).toHaveText('复制好了 ✨');
  expect(await page.evaluate(() => (window as unknown as FolioWindow).__folioProbe.writes)).toEqual([`「${legacy.text}」\n—— ${legacy.title}`]);
  await folio(page).getByRole('button', { name: '重置筛选', exact: true }).click();
  await folio(page).getByRole('button', { name: /^删除这句摘抄：/ }).click();
  await expectCard(page, quotes[1]!);
  await expect(folio(page).locator('.excerpt-folio__storage')).toContainText('暂时只留在当前会话');
  expect(await disk(page)).toEqual([legacy, quotes[1]]);
});

for (const dark of [false, true]) {
  test(`400-character paper and manual copy fit 320px in ${dark ? 'dark' : 'light'} theme`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    const long = { ...quotes[0]!, title: '很长的文章标题' + 'W'.repeat(100), text: '想把每个不必赶路的下午都夹在这里。'.repeat(30).slice(0, 400), headingText: '小节' + 'S'.repeat(100) };
    await setup(page, [long, quotes[1]!], { dark, clipboard: 'rejected' });
    await open(page);
    await expect(card(page).locator('blockquote')).toHaveText(long.text);
    await copy(page).click();
    await expect(folio(page).getByLabel('手动复制这句摘抄', { exact: true })).toBeFocused();
    for (const mode of ['folio', 'list']) {
      if (mode === 'list') await folio(page).getByRole('button', { name: /看清单/ }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const escaped = await folio(page).locator('button, input, select, textarea, blockquote').evaluateAll((elements) => elements.filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && (rect.left < -1 || rect.right > window.innerWidth + 1);
      }).map((element) => element.tagName));
      expect(escaped).toEqual([]);
    }
  });
}

test('full motion uses one finite decorative turn while interactive paper stays still', async ({ page }) => {
  await setup(page, quotes, { systemMotion: 'no-preference', siteMotion: 'full', ambient: 'on' });
  await open(page);
  const leaf = folio(page).locator('.excerpt-folio__leaf');
  await next(page).scrollIntoViewIfNeeded();
  const before = await card(page).boundingBox();
  await next(page).click();
  await expectCard(page, quotes[1]!);
  const animation = await leaf.evaluate((element) => {
    const style = getComputedStyle(element);
    return { name: style.animationName, count: style.animationIterationCount, duration: parseFloat(style.animationDuration) };
  });
  expect(animation.name).toContain('excerpt-paper-turn');
  expect(animation.count).toBe('1');
  expect(animation.duration).toBeGreaterThan(0);
  expect(animation.duration).toBeLessThanOrEqual(.5);
  expect(await card(page).boundingBox()).toEqual(before);
  await expect(next(page)).toBeFocused();
  await expect.poll(() => leaf.evaluate((element) => element.getAnimations().filter((entry) => entry.playState === 'running').length)).toBe(0);
});

for (const preference of ['system', 'site', 'ambient'] as const) {
  test(`${preference} motion preference removes finite paper animation without losing navigation`, async ({ page }) => {
    await setup(page, quotes, { systemMotion: preference === 'system' ? 'reduce' : 'no-preference', siteMotion: preference === 'site' ? 'reduced' : 'full', ambient: preference === 'ambient' ? 'paused' : 'on' });
    await open(page);
    await next(page).click();
    await expectCard(page, quotes[1]!);
    expect(await folio(page).locator('.excerpt-folio__leaf').evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
    await expect(next(page)).toBeFocused();
  });
}
