import { expect, test, type Locator, type Page } from '@playwright/test';
import type { DeskCollections } from '../../nuxt/utils/desk-backup';

// Each journey hydrates two independent documents before exercising the event.
test.setTimeout(60_000);

const keys = ['blackstar-reading-trail', 'blackstar-star-jar', 'blackstar-excerpts'] as const;
const stamp = Date.parse('2026-12-01T10:00:00Z');
const story = (slug: string) => ({ slug, title: `传信里的故事：${slug}`, emoji: '🌠', category: '窗边日常' });
const trail = (slug: string) => ({ ...story(slug), progress: .6, at: stamp, headingId: 'window', headingText: '窗边' });
const star = (slug: string) => ({ ...story(slug), savedAt: stamp });
const quote = (id: string) => ({ id, slug: 'window-story', title: '窗边来信', text: `把这一点温暖夹进书页里：${id}。`, at: stamp });
const initial = (): DeskCollections => ({ trail: [trail('local-trail')], stars: [star('local-star')], excerpts: [quote('local-quote')] });
const empty = (): DeskCollections => ({ trail: [], stars: [], excerpts: [] });
const signal = (page: Page) => page.getByRole('region', { name: '书桌传信', exact: true });
const luggage = (page: Page) => page.getByRole('region', { name: '书桌行李箱', exact: true });
const panel = (page: Page) => page.getByRole('tabpanel');
const errors = new WeakMap<Page, string[]>();

interface SignalProbe {
  writes: Array<{ key: string; value: string }>;
  rejectKey: string;
  copies: string[];
  pendingCopies: Array<() => void>;
}
interface SignalWindow extends Window { __deskSignalProbe: SignalProbe }

function observe(page: Page) {
  const found: string[] = [];
  errors.set(page, found);
  page.on('pageerror', (error) => found.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) found.push(message.text()); });
}

test.beforeEach(({ page }) => { observe(page); });
test.afterEach(({ context }) => {
  for (const page of context.pages()) expect(errors.get(page) || [], `Unexpected errors in ${page.url()}`).toEqual([]);
});

async function seed(page: Page, collections = initial(), options: { rejectKey?: string; invalidKey?: string; dark?: boolean; pendingClipboard?: boolean; motion?: 'full' | 'reduced' } = {}) {
  await page.emulateMedia({ colorScheme: options.dark ? 'dark' : 'light', reducedMotion: options.motion === 'full' ? 'no-preference' : 'reduce' });
  await page.addInitScript(({ collections, keys, options }) => {
    if (window.top !== window) return;
    if (!sessionStorage.getItem('desk-signal-seeded')) {
      [collections.trail, collections.stars, collections.excerpts].forEach((entries, index) => localStorage.setItem(keys[index]!, options.invalidKey === keys[index] ? '{broken-json' : JSON.stringify(entries)));
      localStorage.setItem('blackstar-theme', options.dark ? 'dark' : 'light');
      localStorage.setItem('blackstar-motion', options.motion || 'reduced');
      sessionStorage.setItem('mochi-companion-hidden', '1');
      sessionStorage.setItem('desk-signal-seeded', '1');
    }
    const probe: SignalProbe = { writes: [], rejectKey: options.rejectKey || '', copies: [], pendingCopies: [] };
    (window as unknown as SignalWindow).__deskSignalProbe = probe;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (this === localStorage && keys.includes(key as typeof keys[number])) {
        probe.writes.push({ key, value });
        if (probe.rejectKey === key) throw new DOMException('Storage full', 'QuotaExceededError');
      }
      return set.call(this, key, value);
    };
    if (options.pendingClipboard) Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText(value: string) {
      probe.copies.push(value);
      return new Promise<void>((resolve) => probe.pendingCopies.push(resolve));
    } } });
  }, { collections, keys, options });
}

async function open(page: Page) {
  const response = await page.goto('/desk', { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/, { timeout: 20_000 });
  await expect(signal(page)).toBeVisible();
}

async function companion(page: Page) {
  const other = await page.context().newPage();
  observe(other);
  await other.emulateMedia({ reducedMotion: 'reduce' });
  await open(other);
  return other;
}

async function publish(page: Page, collections: DeskCollections) {
  await page.evaluate(({ collections, keys }) => {
    [collections.trail, collections.stars, collections.excerpts].forEach((entries, index) => localStorage.setItem(keys[index]!, JSON.stringify(entries)));
  }, { collections, keys });
}

async function counts(page: Page, values: readonly [number, number, number]) {
  await expect(page.locator('.desk__stats dd')).toHaveText([`${values[0]}篇`, `${values[1]}颗星`, `${values[2]}句话`]);
}

async function disk(page: Page): Promise<DeskCollections> {
  return page.evaluate((keys) => {
    const [trail, stars, excerpts] = keys.map((key) => JSON.parse(localStorage.getItem(key) || '[]'));
    return { trail, stars, excerpts };
  }, keys);
}

async function writes(page: Page) {
  return page.evaluate(() => (window as unknown as SignalWindow).__deskSignalProbe.writes);
}

const backup = (collections: DeskCollections) => JSON.stringify({ format: 'blackstar-desk', version: 1, exportedAt: '2026-12-01T10:00:00.000Z', collections });
async function choose(page: Page, collections: DeskCollections) {
  if (!await luggage(page).locator('details').evaluate((element) => (element as HTMLDetailsElement).open)) await luggage(page).locator('summary').click();
  await luggage(page).getByLabel('选择书桌备份', { exact: true }).setInputFiles({ name: 'signal-desk.json', mimeType: 'application/json', buffer: Buffer.from(backup(collections)) });
  await expect(luggage(page).locator('.desk-luggage__preview')).toBeVisible();
}
async function download(page: Page, button: Locator): Promise<DeskCollections> {
  const waiting = page.waitForEvent('download');
  await button.click();
  const file = await waiting;
  const stream = await file.createReadStream();
  if (!stream) throw new Error('No readable browser download');
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString('utf8')).collections;
}

test('clean desks accept current complete snapshots, including individual key removal and localStorage.clear, without writing them back', async ({ page }) => {
  await seed(page);
  await open(page);
  const other = await companion(page);
  const expanded = { trail: [trail('new-trail'), ...initial().trail], stars: [star('new-star'), ...initial().stars], excerpts: [quote('new-quote'), ...initial().excerpts] };
  await publish(other, expanded);
  await counts(page, [2, 2, 2]);
  await page.getByRole('tab', { name: /星愿瓶/ }).click();
  await expect(panel(page)).toContainText('传信里的故事：new-star');
  await publish(other, { trail: [expanded.trail[0]!], stars: [expanded.stars[0]!], excerpts: [expanded.excerpts[0]!] });
  await counts(page, [1, 1, 1]);
  await expect(panel(page)).not.toContainText('传信里的故事：local-star');
  await other.evaluate((key) => localStorage.removeItem(key), keys[1]);
  await counts(page, [1, 0, 1]);
  await other.evaluate(() => localStorage.clear());
  await counts(page, [0, 0, 0]);
  expect(await writes(page)).toEqual([]);
  await page.reload();
  await expect(signal(page)).toBeVisible();
  await counts(page, [0, 0, 0]);
  expect(await disk(page)).toEqual(empty());
});

test('a second desk can import, remove, and clear through its real controls while the first stays current', async ({ page }) => {
  await seed(page);
  await open(page);
  const other = await companion(page);
  await choose(other, { trail: [trail('imported-trail')], stars: [star('imported-star')], excerpts: [quote('imported-quote')] });
  await luggage(other).getByRole('button', { name: '合并到书桌', exact: true }).click();
  await counts(page, [2, 2, 2]);
  await other.getByRole('tab', { name: /星愿瓶/ }).click();
  await panel(other).getByRole('button', { name: '从星愿瓶移除《传信里的故事：imported-star》', exact: true }).click();
  await counts(page, [2, 1, 2]);
  await other.getByRole('tab', { name: /阅读足迹/ }).click();
  await panel(other).getByRole('button', { name: '清空', exact: true }).click();
  await counts(page, [0, 1, 2]);
  expect(await writes(page)).toEqual([]);
});

test('an old storage event payload never revives a snapshot already deleted on disk', async ({ page }) => {
  await seed(page);
  await open(page);
  const other = await companion(page);
  await publish(other, empty());
  await counts(page, [0, 0, 0]);
  await page.evaluate(({ keys, collections }) => {
    [collections.trail, collections.stars, collections.excerpts].forEach((entries, index) => window.dispatchEvent(new StorageEvent('storage', { key: keys[index]!, oldValue: '[]', newValue: JSON.stringify(entries), storageArea: localStorage })));
  }, { keys, collections: initial() });
  await counts(page, [0, 0, 0]);
  expect(await disk(page)).toEqual(empty());
  expect(await writes(page)).toEqual([]);
});

test('a failed local clear stays empty through outside changes and its backup preserves the local session', async ({ page }) => {
  await seed(page, initial(), { rejectKey: keys[2] });
  await open(page);
  const other = await companion(page);
  await page.getByRole('tab', { name: /摘抄本/ }).click();
  await panel(page).getByRole('button', { name: '清空', exact: true }).click();
  await counts(page, [1, 1, 0]);
  const outside = { trail: [trail('outside-trail'), ...initial().trail], stars: [star('outside-star'), ...initial().stars], excerpts: [quote('outside-quote'), ...initial().excerpts] };
  await publish(other, outside);
  await counts(page, [2, 2, 0]);
  await expect(signal(page)).toContainText(/冲突|两|保留|另/);
  await expect(luggage(page).locator('.desk-luggage__temporary')).toContainText(/另一|变化/);
  const saved = await download(page, luggage(page).getByRole('button', { name: '下载当前书桌备份', exact: true }));
  expect(saved).toEqual({ ...outside, excerpts: [] });
  expect(await disk(other)).toEqual(outside);
  await page.evaluate(() => { (window as unknown as SignalWindow).__deskSignalProbe.rejectKey = ''; });
  await luggage(page).getByRole('button', { name: '重新保存书桌', exact: true }).click();
  expect(await disk(other)).toEqual(outside);
  expect((await writes(page)).filter((entry) => entry.key === keys[2])).toHaveLength(1);
});

test('an unknown initial snapshot remains protected even when another tab later writes valid records', async ({ page }) => {
  await seed(page, initial(), { invalidKey: keys[1] });
  await open(page);
  await counts(page, [1, 0, 1]);
  const other = await companion(page);
  await publish(other, { ...initial(), stars: [star('recovered-outside-star')] });
  await counts(page, [1, 0, 1]);
  await expect(luggage(page).locator('.desk-luggage__temporary')).toContainText(/无法|确认|读取/);
  await choose(page, { ...empty(), stars: [star('session-import')] });
  await expect(luggage(page).getByRole('button', { name: '合并到书桌', exact: true })).toBeDisabled();
  expect(await writes(page)).toEqual([]);
  expect((await disk(other)).stars).toEqual([star('recovered-outside-star')]);
});

test('an open import preview follows a clean external update and confirmation keeps both current records', async ({ page }) => {
  await seed(page);
  await open(page);
  const other = await companion(page);
  const incoming = { ...empty(), stars: [star('arriving-star')] };
  await choose(page, incoming);
  const starPreview = luggage(page).locator('.desk-luggage__preview').getByRole('region', { name: '星愿瓶', exact: true });
  await expect(starPreview).toContainText('新增1');
  await publish(other, { ...initial(), stars: [star('arriving-star'), star('outside-extra-star'), ...initial().stars] });
  await counts(page, [1, 3, 1]);
  await expect(starPreview).toContainText('新增0');
  await expect(starPreview).toContainText('已有1');
  const merge = luggage(page).getByRole('button', { name: '合并到书桌', exact: true });
  await expect(merge).toBeEnabled();
  await merge.click();
  expect((await disk(page)).stars.map((item) => item.slug)).toEqual(['arriving-star', 'outside-extra-star', 'local-star']);
  expect(await writes(page)).toEqual([]);
});

test('clean updates keep a surviving focused control and scroll position; removing that focused row leaves a usable focus target', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await seed(page);
  await open(page);
  const other = await companion(page);
  await page.getByRole('tab', { name: /星愿瓶/ }).click();
  const tab = page.getByRole('tab', { name: /星愿瓶/ });
  await tab.focus();
  const before = await page.evaluate(() => scrollY);
  await publish(other, { ...initial(), stars: [star('new-star'), ...initial().stars] });
  await counts(page, [1, 2, 1]);
  await expect(tab).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(before);
  const remove = panel(page).getByRole('button', { name: '从星愿瓶移除《传信里的故事：new-star》', exact: true });
  await remove.focus();
  await publish(other, initial());
  await counts(page, [1, 1, 1]);
  await expect(tab).toBeFocused();
  await tab.press('ArrowRight');
  await expect(page.getByRole('tab', { name: /摘抄本/ })).toBeFocused();
});

test('deleting a focused dock item restores its panel control and a pending excerpt copy cannot report stale success', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await seed(page, initial(), { pendingClipboard: true });
  await open(page);
  const other = await companion(page);
  await page.getByRole('button', { name: '星愿瓶里有 1 颗星星，点击查看', exact: true }).click();
  const jar = page.locator('#star-jar-panel');
  await jar.getByRole('button', { name: /从星愿瓶移除/ }).focus();
  await publish(other, { ...initial(), stars: [] });
  await expect(jar.getByRole('button', { name: '收起星愿瓶', exact: true })).toBeFocused();
  await jar.getByRole('button', { name: '收起星愿瓶', exact: true }).click();
  await page.getByRole('button', { name: '摘抄本里有 1 句话，点击查看', exact: true }).click();
  const shelf = page.locator('#excerpt-shelf-panel');
  await shelf.getByRole('button', { name: /复制这句摘抄/ }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as SignalWindow).__deskSignalProbe.pendingCopies.length)).toBe(1);
  await publish(other, { ...initial(), stars: [], excerpts: [] });
  await expect(shelf.getByRole('button', { name: '收起摘抄本', exact: true })).toBeFocused();
  await page.evaluate(() => { for (const resolve of (window as unknown as SignalWindow).__deskSignalProbe.pendingCopies.splice(0)) resolve(); });
  await expect(shelf).not.toContainText('复制好了');
  await expect(shelf).toContainText('在文章里划一句');
});

for (const dark of [false, true]) {
  test(`320px ${dark ? 'dark' : 'light'} desk signals wrap without horizontal overflow and respect reduced motion`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await seed(page, initial(), { dark });
    await open(page);
    const other = await companion(page);
    await publish(other, empty());
    await counts(page, [0, 0, 0]);
    const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
    expect(Math.max(dimensions.document, dimensions.body), JSON.stringify(dimensions)).toBeLessThanOrEqual(dimensions.viewport + 1);
    const moving = await signal(page).evaluate((element) => element.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running' && Number(animation.effect?.getComputedTiming().duration) > 0).length);
    expect(moving).toBe(0);
  });
}

test('a failed star change marks the closed jar and offers a native recovery link to the suitcase', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await seed(page, initial(), { rejectKey: keys[1] });
  await open(page);
  await page.getByRole('tab', { name: /星愿瓶/ }).click();
  await panel(page).getByRole('button', { name: '清空', exact: true }).click();
  await expect(signal(page)).toHaveAttribute('data-state', 'temporary');
  const jar = page.getByRole('button', { name: '星愿瓶还是空的，保存状态需要确认', exact: true });
  await expect(jar.locator('.star-jar__pending')).toBeVisible();
  await jar.click();
  const note = page.locator('#star-jar-panel .star-jar__storage-note');
  await expect(note).toContainText('只留在本次阅读');
  const recovery = note.getByRole('link', { name: '到书桌带走备份 ↗', exact: true });
  await expect(recovery).toHaveAttribute('href', '/desk#desk-luggage');
  await recovery.click();
  await expect(page).toHaveURL((url) => url.pathname === '/desk' && url.hash === '#desk-luggage');
  await expect(page.locator('#star-jar-panel')).toHaveCount(0);
  expect((await disk(page)).stars).toEqual(initial().stars);
});

test('a failed excerpt change remains visible in the 320px pocket and its recovery link releases the pocket', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await seed(page, initial(), { rejectKey: keys[2], dark: true });
  await open(page);
  await page.getByRole('tab', { name: /摘抄本/ }).click();
  await panel(page).getByRole('button', { name: '清空', exact: true }).click();
  await page.locator('.reading-pocket-trigger').focus();
  await page.locator('.reading-pocket-trigger').click();
  const pocket = page.getByRole('dialog', { name: '随身口袋', exact: true });
  const book = pocket.getByRole('button', { name: '摘抄本还是空的，保存状态需要确认', exact: true });
  await expect(book.locator('.excerpt-shelf__pending')).toBeVisible();
  await book.click();
  const note = pocket.locator('.excerpt-shelf__storage-note');
  await expect(note).toContainText('只留在本次阅读');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(321);
  await note.getByRole('link', { name: '到书桌带走备份 ↗', exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === '/desk' && url.hash === '#desk-luggage');
  await expect(pocket).toBeHidden();
  expect((await disk(page)).excerpts).toEqual(initial().excerpts);
});

test('the delivery stamp settles once and live system, site, and ambient preferences can stop its motion', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await seed(page, initial(), { motion: 'full' });
  await open(page);
  const other = await companion(page);
  await publish(other, empty());
  await page.bringToFront();
  await counts(page, [0, 0, 0]);
  const stamp = signal(page).locator('.desk-signal__letter');
  await expect(stamp).toHaveCSS('animation-iteration-count', '1');
  await expect(stamp).toHaveCSS('animation-duration', '0.7s');
  await expect.poll(() => stamp.evaluate((element) => element.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(stamp).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const settingsButton = page.getByRole('button', { name: '主题与设置', exact: true }).first();
  await settingsButton.focus();
  await settingsButton.click();
  const settings = page.getByRole('dialog', { name: '设置', exact: true });
  await settings.getByRole('radio', { name: '柔和', exact: true }).click();
  await expect(stamp).toHaveCSS('animation-name', 'none');
  await settings.getByRole('radio', { name: '完整', exact: true }).click();
  await settings.getByRole('button', { name: '关闭设置', exact: true }).click();
  await page.getByRole('button', { name: '暂停环境动效', exact: true }).first().click();
  await publish(other, initial());
  await counts(page, [1, 1, 1]);
  await expect(stamp).toHaveCSS('animation-name', 'none');
  await expect(signal(page)).toHaveAttribute('data-state', 'received');
});
