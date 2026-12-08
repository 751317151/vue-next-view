import { expect, test, type Locator, type Page } from '@playwright/test';
import type { DeskCollections } from '../../nuxt/utils/desk-backup';

const keys = ['blackstar-reading-trail', 'blackstar-star-jar', 'blackstar-excerpts'];
const stamp = Date.parse('2026-11-29T00:00:00Z');
const privateToken = 'private-luggage-token-should-never-leave';
const article = (slug: string) => ({ slug, title: '行李里的故事：' + slug, emoji: '⭐', category: '温暖日常' });
const trail = (slug: string, progress = .3) => ({ ...article(slug), progress, at: stamp, headingId: 'opening', headingText: '开篇' });
const star = (slug: string) => ({ ...article(slug), savedAt: stamp });
const excerpt = (id: string) => ({ id, slug: 'warm-story', title: '窗边的小故事', text: '把今天的小小温暖夹进书页里。', at: stamp });
const initial = (): DeskCollections => ({ trail: [trail('local-story')], stars: [star('local-star')], excerpts: [excerpt('local-quote')] });
const incoming = (): DeskCollections => ({ trail: [trail('incoming-story', .8)], stars: [star('incoming-star')], excerpts: [excerpt('incoming-quote')] });
const backup = (collections: DeskCollections) => JSON.stringify({ format: 'blackstar-desk', version: 1, exportedAt: '2026-11-29T00:00:00.000Z', collections });
const surface = (page: Page) => page.getByRole('region', { name: '书桌行李箱', exact: true });
const summary = (page: Page) => surface(page).locator('summary');
const input = (page: Page) => surface(page).getByLabel('选择书桌备份', { exact: true });
const merge = (page: Page) => surface(page).getByRole('button', { name: '合并到书桌', exact: true });
const preview = (page: Page) => surface(page).locator('.desk-luggage__preview');
const temporary = (page: Page) => surface(page).locator('.desk-luggage__temporary');
const status = (page: Page) => surface(page).locator('.desk-luggage__status');

declare global {
  interface Window {
    __luggageTest: { writes: Array<{ key: string; value: string }>; rejectWrites: boolean; readBlocked: boolean; pending: Record<string, () => Promise<void>> };
  }
}

const seed = async (page: Page, collections = initial(), options: { rejectWrites?: boolean; readBlocked?: boolean; dark?: boolean } = {}) => {
  await page.emulateMedia({ colorScheme: options.dark ? 'dark' : 'light', reducedMotion: options.dark ? 'reduce' : 'no-preference' });
  await page.addInitScript(({ collections, keys, options, privateToken }) => {
    const stored = window.localStorage;
    // A reload must exercise what the application actually saved, not reseed it.
    if (!sessionStorage.getItem('desk-luggage-test-seeded')) {
      [collections.trail, collections.stars, collections.excerpts].forEach((entries, index) => stored.setItem(keys[index]!, JSON.stringify(entries)));
      stored.setItem('blackstar-comment-delete-tokens', JSON.stringify({ secret: privateToken }));
      stored.setItem('blackstar-message-tokens', privateToken);
      stored.setItem('blackstar-theme', options.dark ? 'dark' : 'light');
      stored.setItem('blackstar-motion', options.dark ? 'reduced' : 'full');
      sessionStorage.setItem('mochi-companion-hidden', '1');
      sessionStorage.setItem('desk-luggage-test-seeded', '1');
    }
    window.__luggageTest = { writes: [], rejectWrites: !!options.rejectWrites, readBlocked: !!options.readBlocked, pending: {} };
    const get = Storage.prototype.getItem;
    const set = Storage.prototype.setItem;
    Storage.prototype.getItem = function(key) {
      if (keys.includes(key) && window.__luggageTest.readBlocked) throw new DOMException('Storage blocked', 'SecurityError');
      return get.call(this, key);
    };
    Storage.prototype.setItem = function(key, value) {
      if (keys.includes(key)) {
        window.__luggageTest.writes.push({ key, value });
        if (window.__luggageTest.rejectWrites) throw new DOMException('Storage full', 'QuotaExceededError');
      }
      set.call(this, key, value);
    };
  }, { collections, keys, options, privateToken });
};

const open = async (page: Page) => {
  await page.goto('/desk');
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  await summary(page).click();
  await expect(input(page)).toBeEnabled();
  await expect(surface(page).locator('details')).toHaveAttribute('open', '');
};
const choose = async (page: Page, collections: DeskCollections, name = 'desk-backup.json') => {
  await input(page).setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(backup(collections)) });
  await expect(preview(page)).toBeVisible();
};
const disk = (page: Page): Promise<DeskCollections> => page.evaluate((keys) => {
  const [trail, stars, excerpts] = keys.map((key) => JSON.parse(localStorage.getItem(key) || '[]'));
  return { trail, stars, excerpts };
}, keys);
const download = async (page: Page, button: Locator) => {
  const waiting = page.waitForEvent('download');
  await button.click();
  const file = await waiting;
  expect(file.suggestedFilename()).toMatch(/^blackstar-desk-\d{4}-\d{2}-\d{2}\.json$/);
  const stream = await file.createReadStream();
  if (!stream) throw new Error('The browser did not produce a readable backup download');
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const text = Buffer.concat(chunks).toString('utf8');
  return { text, value: JSON.parse(text) as { format: string; version: number; exportedAt: string; collections: DeskCollections } };
};
const performanceNumbers = new Set(['startTime', 'firstPaint', 'firstContentfulPaint', 'st']);
const timingNumbers = new Set(['domainLookupStart', 'domainLookupEnd', 'connectStart', 'connectEnd', 'secureConnectionStart', 'redirectStart', 'redirectEnd', 'requestStart', 'responseStart', 'responseEnd', 'domInteractive', 'domComplete', 'loadEventStart', 'loadEventEnd', 'finalResponseHeadersStart', 'firstInterimResponseStart', 'transferSize', 'decodedBodySize']);
const privateMarkers = [privateToken, 'blackstar-desk', 'local-story', 'local-star', 'local-quote', 'incoming-story', 'incoming-star', 'incoming-quote', 'warm-story', '把今天的小小温暖夹进书页里。'];
const finiteNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const metadataRecord = (value: unknown, validate: (key: string, value: unknown) => boolean): boolean =>
  !!value && typeof value === 'object' && !Array.isArray(value) && Object.entries(value).every(([key, item]) => validate(key, item));
const versionNumber = (value: unknown) => typeof value === 'string' && /^[0-9.]{1,32}$/.test(value);
const isPerformanceMetadata = (url: string, origin: string, body: string): boolean => {
  try {
    const target = new URL(url);
    if (target.origin !== origin || target.pathname !== '/cdn-cgi/rum' || target.search || target.hash || target.username || target.password) return false;
    const data = JSON.parse(body);
    const normalized = JSON.stringify(data);
    if (privateMarkers.some((marker) => normalized.includes(marker)) || /"(?:collections|trail|stars|excerpts)"\s*:/.test(normalized)) return false;
    if (!data || data.eventType !== 1 || typeof data.pageloadId !== 'string' || typeof data.siteToken !== 'string' || typeof data.location !== 'string') return false;
    return metadataRecord(data, (field, value) => {
      if (performanceNumbers.has(field)) return finiteNumber(value);
      switch (field) {
        case 'eventType': return value === 1;
        case 'pageloadId': return typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
        case 'siteToken': return typeof value === 'string' && /^[0-9a-f]{32}$/i.test(value);
        case 'nt': return typeof value === 'string' && ['navigate', 'reload', 'back_forward'].includes(value);
        case 'location': {
          return value === origin + '/desk' || value === origin + '/desk/';
        }
        case 'versions': return metadataRecord(value, (key, item) => key === 'timings' ? finiteNumber(item) : ['fl', 'js'].includes(key) && versionNumber(item));
        case 'bi': return metadataRecord(value, (key, item) => key === 'be' ? typeof item === 'string' && ['Blink', 'WebKit', 'Gecko'].includes(item) : ['bev', 'bv', 'ov'].includes(key) && versionNumber(item));
        case 'memory': return metadataRecord(value, (key, item) => ['totalJSHeapSize', 'usedJSHeapSize', 'jsHeapSizeLimit'].includes(key) && finiteNumber(item));
        case 'timingsV2': return metadataRecord(value, (key, item) => key === 'nextHopProtocol' ? typeof item === 'string' && ['', 'h2', 'h3', 'http/1.1'].includes(item) : timingNumbers.has(key) && finiteNumber(item));
        default: return false;
      }
    });
  } catch { return false; }
};
const watchUploads = (page: Page) => {
  const sent: string[] = [];
  page.on('request', (request) => {
    const body = request.postData();
    if (!body) return;
    // Production Cloudflare injects a page-performance beacon. Only known
    // metadata fields pass; private fixtures and all other POST targets fail.
    if (request.method() !== 'POST' || !isPerformanceMetadata(request.url(), new URL(page.url()).origin, body)) sent.push(request.url() + '\n' + body);
  });
  return sent;
};

test('the network guard permits only clean same-origin performance metadata', () => {
  const origin = 'https://desk.example';
  const url = origin + '/cdn-cgi/rum';
  const metadata = { eventType: 1, pageloadId: '00000000-0000-4000-8000-000000000000', siteToken: '0'.repeat(32), location: origin + '/desk/' };
  expect(isPerformanceMetadata(url, origin, JSON.stringify(metadata))).toBe(true);
  expect(isPerformanceMetadata(url, origin, JSON.stringify({ ...metadata, memory: { totalJSHeapSize: 10000000 }, timingsV2: { nextHopProtocol: 'h2', requestStart: 123 } }))).toBe(true);
  for (const data of [
    { ...metadata, collections: initial() },
    { ...metadata, memory: { note: privateToken } },
    { ...metadata, memory: { slug: 'incoming-story' } },
    { ...metadata, memory: { note: '任意私有标题' } },
    { ...metadata, nt: '任意私有标题' },
    { ...metadata, location: 'https://private-data@desk.example/desk/' },
    { ...metadata, unknown: 'unexpected payload' },
  ]) expect(isPerformanceMetadata(url, origin, JSON.stringify(data))).toBe(false);
  const escaped = JSON.stringify({ ...metadata, memory: { note: privateToken } }).replace('private-', String.fromCharCode(92) + 'u0070rivate-');
  expect(isPerformanceMetadata(url, origin, escaped)).toBe(false);
  expect(isPerformanceMetadata(url + '?backup=' + privateToken, origin, JSON.stringify(metadata))).toBe(false);
  expect(isPerformanceMetadata('https://private-data@desk.example/cdn-cgi/rum', origin, JSON.stringify(metadata))).toBe(false);
  expect(isPerformanceMetadata(url, origin, 'null')).toBe(false);
  expect(isPerformanceMetadata('https://elsewhere.example/cdn-cgi/rum', origin, JSON.stringify(metadata))).toBe(false);
  expect(isPerformanceMetadata(origin + '/api/backup', origin, JSON.stringify(metadata))).toBe(false);
});
const expectDocumentFits = async (page: Page) => {
  const dimensions = await page.evaluate(() => {
    const viewport = document.documentElement.clientWidth;
    return { viewport, document: document.documentElement.scrollWidth, body: document.body.scrollWidth,
      outside: [...document.querySelectorAll('body *')].map((element) => ({ tag: element.tagName, class: element.className.toString(), rect: element.getBoundingClientRect() }))
        .filter(({ rect }) => rect.width && (rect.right > viewport + 1 || rect.left < -1))
        .slice(0, 18).map(({ tag, class: className, rect }) => ({ tag, className, left: rect.left, right: rect.right, width: rect.width })) };
  });
  expect(Math.max(dimensions.document, dimensions.body), JSON.stringify(dimensions)).toBeLessThanOrEqual(dimensions.viewport + 1);
};

test('real JSON downloads contain only the three whitelisted collections and never send private browser data', async ({ page }) => {
  const local = initial();
  Object.assign(local.trail[0]!, { deleteToken: privateToken, unknown: 'omit-this-property' });
  Object.assign(local.stars[0]!, { sourceHash: privateToken });
  Object.assign(local.excerpts[0]!, { envSecret: privateToken });
  await seed(page, local);
  const sent = watchUploads(page);
  await open(page);
  const result = await download(page, surface(page).getByRole('button', { name: '下载书桌备份', exact: true }));
  expect(Object.keys(result.value).sort()).toEqual(['collections', 'exportedAt', 'format', 'version']);
  expect(Object.keys(result.value.collections).sort()).toEqual(['excerpts', 'stars', 'trail']);
  expect(result.value.format).toBe('blackstar-desk');
  expect(result.value.version).toBe(1);
  expect(Number.isFinite(Date.parse(result.value.exportedAt))).toBe(true);
  expect(result.value.collections).toEqual(initial());
  expect(result.text).not.toMatch(/deleteToken|sourceHash|envSecret|omit-this-property|private-luggage-token/);
  expect(sent).toEqual([]);
  expect(await page.evaluate(() => window.__luggageTest.writes)).toEqual([]);
});

test('selection only previews; confirmed merge preserves current records, advances progress, and is idempotent', async ({ page }) => {
  const local = initial();
  const imported = incoming();
  imported.trail.push({ ...trail('local-story', .9), title: '不能覆盖本地标题', headingId: 'last-light', headingText: '最后一束光' });
  imported.stars.push({ ...star('local-star'), title: '不能覆盖本地收藏' });
  imported.excerpts.push({ ...excerpt('local-quote'), text: '相同编号不能覆盖原来的纪念。' });
  await seed(page, local);
  const sent = watchUploads(page);
  await open(page);
  await choose(page, imported);
  expect(await disk(page)).toEqual(local);
  expect(await page.evaluate(() => window.__luggageTest.writes)).toEqual([]);
  await expect(preview(page).getByRole('region', { name: '阅读足迹', exact: true })).toContainText('更新1');
  await merge(page).click();
  await expect(status(page)).toContainText('新增 3 条，更新 1 条');
  await expect(status(page)).toBeFocused();
  const saved = await disk(page);
  expect(saved.trail).toHaveLength(2);
  expect(saved.stars).toHaveLength(2);
  expect(saved.excerpts).toHaveLength(2);
  expect(saved.trail.find((item) => item.slug === 'local-story')).toEqual({ ...local.trail[0], progress: .9, headingId: 'last-light', headingText: '最后一束光' });
  expect(saved.stars.find((item) => item.slug === 'local-star')).toEqual(local.stars[0]);
  expect(saved.excerpts.find((item) => item.id === 'local-quote')).toEqual(local.excerpts[0]);
  await expect(page.locator('.desk__stats dd')).toHaveText(['2篇', '2颗星', '2句话']);
  const writes = await page.evaluate(() => window.__luggageTest.writes.length);
  await choose(page, imported);
  await merge(page).click();
  await expect(status(page)).toContainText('本次没有需要合并的记录');
  expect(await disk(page)).toEqual(saved);
  expect(await page.evaluate(() => window.__luggageTest.writes.length)).toBe(writes);
  expect(sent).toEqual([]);
  await page.reload();
  await expect(page.locator('.desk__stats dd')).toHaveText(['2篇', '2颗星', '2句话']);
  expect(await disk(page)).toEqual(saved);
});

test('full compartments keep every existing record and clearly report capacity skips', async ({ page }) => {
  const local = { trail: Array.from({ length: 24 }, (_, i) => trail('trail-' + i)), stars: Array.from({ length: 60 }, (_, i) => star('star-' + i)), excerpts: Array.from({ length: 80 }, (_, i) => excerpt('quote-' + i)) };
  const imported = incoming();
  imported.trail.push(trail('trail-0', .95));
  await seed(page, local);
  await open(page);
  await choose(page, imported);
  await expect(surface(page).locator('.desk-luggage__capacity')).toContainText('有 3 条新记录暂时装不下');
  for (const compartment of await preview(page).locator('.desk-luggage__compartment').all()) await expect(compartment).toContainText('容量略过1');
  await merge(page).click();
  await expect(status(page)).toContainText('另有 3 条因容量不足留在原备份中');
  const saved = await disk(page);
  expect(saved.trail.map((item) => item.slug).sort()).toEqual(local.trail.map((item) => item.slug).sort());
  expect(saved.trail.find((item) => item.slug === 'trail-0')?.progress).toBe(.95);
  expect(saved.stars).toEqual(local.stars);
  expect(saved.excerpts).toEqual(local.excerpts);
  expect((await page.evaluate(() => window.__luggageTest.writes)).map((item) => item.key)).toEqual([keys[0]]);
});

test('malformed, unsupported, and over-512-KiB files leave the original desk untouched', async ({ page }) => {
  const local = initial();
  await seed(page, local);
  await open(page);
  const future = JSON.parse(backup(incoming()));
  future.version = 999;
  for (const [name, buffer, message] of [
    ['broken.json', Buffer.from('{broken'), /有效的 JSON/],
    ['future.json', Buffer.from(JSON.stringify(future)), /版本/],
    ['huge.json', Buffer.alloc(512 * 1024 + 1, ' '), /512 KiB/],
  ] as const) {
    await input(page).setInputFiles({ name, mimeType: 'application/json', buffer });
    await expect(surface(page).getByRole('alert')).toContainText(message);
    await expect(preview(page)).toHaveCount(0);
    expect(await disk(page)).toEqual(local);
    expect(await page.evaluate(() => window.__luggageTest.writes)).toEqual([]);
  }
});

test('late file reads cannot replace a newer preview, undo cancellation, or reopen a closed case', async ({ page }) => {
  await seed(page);
  await open(page);
  await page.evaluate(() => {
    const read = File.prototype.text;
    File.prototype.text = function() {
      const file = this;
      return new Promise<string>((resolve, reject) => { window.__luggageTest.pending[file.name] = () => read.call(file).then(resolve, reject); });
    };
  });
  const a = { name: 'older-A.json', mimeType: 'application/json', buffer: Buffer.from(backup(incoming())) };
  const b = { name: 'newer-B.json', mimeType: 'application/json', buffer: Buffer.from(backup({ trail: [trail('newer-b')], stars: [], excerpts: [] })) };
  await input(page).setInputFiles(a);
  await expect(surface(page).getByText('正在整理行李…', { exact: true })).toBeVisible();
  await input(page).setInputFiles(b);
  await page.evaluate(() => window.__luggageTest.pending['newer-B.json']!());
  await expect(preview(page)).toContainText('newer-B.json');
  await page.evaluate(() => window.__luggageTest.pending['older-A.json']!());
  await expect(preview(page)).toContainText('newer-B.json');
  await input(page).setInputFiles({ ...a, name: 'cancelled-C.json' });
  await input(page).setInputFiles({ ...b, name: 'cancelling-D.json' });
  await page.evaluate(() => window.__luggageTest.pending['cancelling-D.json']!());
  await expect(preview(page)).toContainText('cancelling-D.json');
  await surface(page).getByRole('button', { name: '先不合并', exact: true }).click();
  await expect(input(page)).toBeFocused();
  await page.evaluate(() => window.__luggageTest.pending['cancelled-C.json']!());
  await expect(preview(page)).toHaveCount(0);
  await input(page).setInputFiles({ ...a, name: 'closing-E.json' });
  await summary(page).click();
  await expect(surface(page).locator('details')).not.toHaveAttribute('open', '');
  await page.evaluate(() => window.__luggageTest.pending['closing-E.json']!());
  await summary(page).click();
  await expect(preview(page)).toHaveCount(0);
  await expect(surface(page).getByText('正在整理行李…', { exact: true })).toHaveCount(0);
  expect(await disk(page)).toEqual(initial());
  expect(await page.evaluate(() => window.__luggageTest.writes)).toEqual([]);
});

test('quota failure preserves all three session collections with an outside warning, rescue download, and successful retry', async ({ page }) => {
  await seed(page);
  const sent = watchUploads(page);
  await open(page);
  await page.evaluate(() => { window.__luggageTest.rejectWrites = true; });
  await choose(page, incoming());
  await merge(page).click();
  await expect(status(page)).toContainText('部分记录暂时只留在本次会话');
  await expect(status(page)).not.toContainText('已保存到当前浏览器');
  await expect(temporary(page)).toContainText('刷新或离开后可能丢失');
  await expect(page.locator('.desk__stats dd')).toHaveText(['2篇', '2颗星', '2句话']);
  expect(await disk(page)).toEqual(initial());
  expect((await page.evaluate(() => window.__luggageTest.writes)).map((item) => item.key).sort()).toEqual([...keys].sort());
  await summary(page).click();
  await expect(temporary(page)).toBeVisible();
  expect(await temporary(page).evaluate((element) => element.closest('details') === null)).toBe(true);
  const rescue = await download(page, temporary(page).getByRole('button', { name: '下载当前书桌备份', exact: true }));
  expect(Object.values(rescue.value.collections).map((items) => items.length)).toEqual([2, 2, 2]);
  expect(rescue.text).not.toContain(privateToken);
  await page.evaluate(() => { window.__luggageTest.rejectWrites = false; });
  await temporary(page).getByRole('button', { name: '重新保存书桌', exact: true }).click();
  await expect(status(page)).toContainText('书桌已重新保存到当前浏览器');
  await expect(temporary(page)).toHaveCount(0);
  expect(await disk(page)).toEqual(rescue.value.collections);
  expect(sent).toEqual([]);
  await page.reload();
  await expect(page.locator('.desk__stats dd')).toHaveText(['2篇', '2颗星', '2句话']);
  expect(await disk(page)).toEqual(rescue.value.collections);
});

test('external changes after preview block confirmation and preserve the newer disk contents', async ({ page }) => {
  await seed(page);
  await open(page);
  await choose(page, incoming());
  const external = [star('other-tab-star')];
  await page.evaluate(({ key, external }) => localStorage.setItem(key, JSON.stringify(external)), { key: keys[1]!, external });
  // This same-document write emits no storage event: confirmation must preflight.
  await expect(merge(page)).toBeEnabled();
  await merge(page).click();
  await expect(surface(page).getByRole('alert')).toContainText('另一处书桌有了新变化');
  await expect(temporary(page)).toContainText('先下载当前会话备份，再刷新页面');
  await expect(merge(page)).toBeDisabled();
  expect((await disk(page)).stars).toEqual(external);
  expect((await disk(page)).trail).toEqual(initial().trail);
  expect((await disk(page)).excerpts).toEqual(initial().excerpts);
  expect((await page.evaluate(() => window.__luggageTest.writes)).map((item) => item.key)).toEqual([keys[1]]);
  await temporary(page).getByRole('button', { name: '重新保存书桌', exact: true }).click();
  expect((await disk(page)).stars).toEqual(external);
});

test('a clean storage event refreshes a prepared import without writing the received snapshot back', async ({ page }) => {
  await seed(page);
  await open(page);
  await choose(page, incoming());
  const changed = [excerpt('from-another-tab')];
  await page.evaluate(({ key, changed }) => {
    const oldValue = localStorage.getItem(key);
    const newValue = JSON.stringify(changed);
    localStorage.setItem(key, newValue);
    window.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue, storageArea: localStorage }));
  }, { key: keys[2]!, changed });
  await expect(merge(page)).toBeEnabled();
  await expect(temporary(page)).toHaveCount(0);
  expect((await disk(page)).excerpts).toEqual(changed);
  expect((await page.evaluate(() => window.__luggageTest.writes)).map((item) => item.key)).toEqual([keys[2]]);
  await merge(page).click();
  await expect(status(page)).toContainText('已保存到当前浏览器');
  expect((await disk(page)).excerpts.map((item) => item.id).sort()).toEqual(['from-another-tab', 'incoming-quote']);
});

test('a storage event still protects failed session changes and blocks a prepared import', async ({ page }) => {
  await seed(page, initial(), { rejectWrites: true });
  await open(page);
  await choose(page, incoming());
  await merge(page).click();
  await expect(temporary(page)).toBeVisible();
  await choose(page, incoming());
  const changed = [excerpt('from-another-tab')];
  await page.evaluate(({ key, changed }) => {
    window.__luggageTest.rejectWrites = false;
    const oldValue = localStorage.getItem(key);
    const newValue = JSON.stringify(changed);
    localStorage.setItem(key, newValue);
    window.__luggageTest.rejectWrites = true;
    window.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue, storageArea: localStorage }));
  }, { key: keys[2]!, changed });
  await expect(merge(page)).toBeDisabled();
  await expect(temporary(page)).toContainText('已暂停本页保存与导入');
  await expect(page.locator('.desk__stats dd')).toHaveText(['2篇', '2颗星', '2句话']);
  expect((await disk(page)).excerpts).toEqual(changed);
  const writesBefore = await page.evaluate(() => window.__luggageTest.writes.length);
  await temporary(page).getByRole('button', { name: '重新保存书桌', exact: true }).click();
  expect(await page.evaluate(() => window.__luggageTest.writes.length)).toBe(writesBefore);
  expect((await disk(page)).excerpts).toEqual(changed);
  const rescue = await download(page, temporary(page).getByRole('button', { name: '下载当前书桌备份', exact: true }));
  expect(rescue.value.collections.excerpts.map((item) => item.id).sort()).toEqual(['incoming-quote', 'local-quote']);
});

test('an unreadable first hydrate stays protected after storage access recovers', async ({ page }) => {
  await seed(page, initial(), { readBlocked: true });
  await open(page);
  await expect(temporary(page)).toContainText('暂时无法确认原有的书桌');
  await page.evaluate(() => { window.__luggageTest.readBlocked = false; });
  expect(await disk(page)).toEqual(initial());
  await choose(page, incoming());
  await expect(merge(page)).toBeDisabled();
  await temporary(page).getByRole('button', { name: '重新保存书桌', exact: true }).click();
  await expect(status(page)).toContainText('检查浏览器存储权限并刷新页面');
  expect(await disk(page)).toEqual(initial());
  expect(await page.evaluate(() => window.__luggageTest.writes)).toEqual([]);
  const rescue = await download(page, temporary(page).getByRole('button', { name: '下载当前书桌备份', exact: true }));
  expect(rescue.value.collections).toEqual({ trail: [], stars: [], excerpts: [] });
  await expect(status(page)).toContainText('暂时无法读取的记录不在这份备份里');
});

test('320px dark reduced-motion luggage remains usable by keyboard without horizontal overflow', async ({ page }) => {
  const failures: string[] = [];
  page.on('pageerror', (error) => failures.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error' || /hydration/i.test(message.text())) failures.push(message.text()); });
  await page.setViewportSize({ width: 320, height: 568 });
  await seed(page, initial(), { dark: true });
  await page.goto('/desk');
  await expect(page.locator('html')).toHaveClass(/bs-dark/);
  await expect(page.locator('html')).toHaveClass(/bs-reduced-motion/);
  await summary(page).focus();
  await summary(page).press('Enter');
  await expect(input(page)).toBeEnabled();
  await page.keyboard.press('Tab');
  await expect(surface(page).getByRole('button', { name: '下载书桌备份', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(input(page)).toBeFocused();
  await choose(page, incoming(), '一只带着很长很长很长很长很长很长名字的小小书桌行李箱.json');
  await expect(preview(page).locator('.desk-luggage__compartment')).toHaveCount(3);
  for (const compartment of await preview(page).locator('.desk-luggage__compartment').all()) {
    expect(await compartment.evaluate((element) => { const rect = element.getBoundingClientRect(); return rect.left >= 0 && rect.right <= document.documentElement.clientWidth + 1; })).toBe(true);
  }
  await expectDocumentFits(page);
  await page.screenshot({ path: 'docs/qa/2026-11-29-desk-luggage/dark-320.png', fullPage: true });
  const durations = await surface(page).locator('.desk-luggage__drawing, .desk-luggage__body').evaluateAll((elements) => elements.flatMap((element) => getComputedStyle(element).animationDuration.split(',').map((duration) => parseFloat(duration) * (duration.trim().endsWith('ms') ? 1 : 1000))));
  expect(durations.every((duration) => duration <= .01)).toBe(true);
  const cancel = surface(page).getByRole('button', { name: '先不合并', exact: true });
  await cancel.focus();
  await cancel.press('Enter');
  await expect(input(page)).toBeFocused();
  await expect(preview(page)).toHaveCount(0);
  await choose(page, incoming());
  await merge(page).focus();
  await merge(page).press('Enter');
  await expect(status(page)).toBeFocused();
  await expect(status(page)).toContainText('已保存到当前浏览器');
  await expectDocumentFits(page);
  expect(failures).toEqual([]);
});
