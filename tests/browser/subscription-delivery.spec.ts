import { expect, test, type Download, type Page } from '@playwright/test';

// Cold production Worker assets may settle after DOMContentLoaded.
test.setTimeout(90_000);

interface DeliveryProbe { writes: string[]; jobs: Array<() => void>; timers: Set<number> }
interface DeliveryWindow extends Window { __deliveryProbe: DeliveryProbe }
type ClipboardMode = 'success' | 'rejected' | 'pending';
const privateMarker = 'delivery-private-reader-note-只留在浏览器';
const kit = (page: Page) => page.locator('#subscribe-delivery-kit');
const choice = (page: Page, mode: 'address' | 'file') => kit(page).getByRole('radio', { name: mode === 'address' ? '复制地址' : '导入文件', exact: true });
const addressPane = (page: Page) => kit(page).locator('.delivery-kit__pane--address');
const filePane = (page: Page) => kit(page).locator('.delivery-kit__pane--file');
const copyAddress = (page: Page) => kit(page).getByRole('button', { name: '复制订阅地址', exact: true, includeHidden: true });
const copyXml = (page: Page) => kit(page).getByRole('button', { name: '复制 OPML 内容', exact: true });
const downloadLink = (page: Page) => kit(page).getByRole('link', { name: /^下载订阅文件/ });
const xmlPreview = (page: Page) => kit(page).locator('.delivery-kit__xml');
const timerCount = (page: Page) => page.evaluate(() => (window as unknown as DeliveryWindow).__deliveryProbe.timers.size);

const pageErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = [];
  pageErrors.set(page, errors);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) errors.push(message.text()); });
});
test.afterEach(({ page }) => { expect(pageErrors.get(page) || []).toEqual([]); });

const setup = async (page: Page, options: {
  clipboard?: ClipboardMode; dark?: boolean;
  motion?: 'system' | 'site' | 'ambient' | 'full';
} = {}) => {
  await page.emulateMedia({ colorScheme: options.dark ? 'dark' : 'light', reducedMotion: options.motion === 'system' ? 'reduce' : 'no-preference' });
  await page.addInitScript(({ options, privateMarker }) => {
    if (window.top !== window) return;
    localStorage.setItem('blackstar-theme', options.dark ? 'dark' : 'light');
    localStorage.setItem('blackstar-motion', options.motion === 'site' ? 'reduced' : 'full');
    localStorage.setItem('blackstar-ambient-motion', options.motion === 'ambient' ? 'paused' : 'on');
    localStorage.setItem('delivery-private-marker', privateMarker);
    sessionStorage.setItem('mochi-companion-hidden', '1');
    const probe: DeliveryProbe = { writes: [], jobs: [], timers: new Set() };
    (window as unknown as DeliveryWindow).__deliveryProbe = probe;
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
  }, { options, privateMarker });
};
const open = async (page: Page) => {
  const response = await page.goto('/subscribe', { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);
  await expect(kit(page)).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
};
const showFile = async (page: Page) => {
  await choice(page, 'file').check();
  await expect(filePane(page)).toBeVisible();
  await expect(addressPane(page)).toBeHidden();
};
const openXml = async (page: Page) => {
  const details = filePane(page).locator('details');
  if (await details.getAttribute('open') === null) await details.locator('summary').filter({ hasText: '看看文件里装了什么' }).click();
  await expect(xmlPreview(page)).toBeVisible();
};
const downloadedText = async (download: Download) => {
  const stream = await download.createReadStream();
  if (!stream) throw new Error('Missing OPML download stream');
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
};
const parseOpml = (page: Page, xml: string) => page.evaluate((xml) => {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  return {
    errors: doc.getElementsByTagName('parsererror').length,
    root: doc.documentElement.tagName, version: doc.documentElement.getAttribute('version'),
    title: doc.querySelector('head > title')?.textContent || '',
    outlines: [...doc.querySelectorAll('body outline')].map((outline) => ({
      text: outline.getAttribute('text'), type: outline.getAttribute('type'),
      xmlUrl: outline.getAttribute('xmlUrl'), htmlUrl: outline.getAttribute('htmlUrl'),
    })),
  };
}, xml);

test('the real OPML download matches its preview and contains exactly the public RSS subscription', async ({ page, request }) => {
  await setup(page);
  await open(page);
  const feed = await kit(page).locator('#post-feed-address').inputValue();
  await showFile(page);
  await expect(downloadLink(page)).toHaveAttribute('href', '/rss.opml');
  await expect(downloadLink(page)).toHaveAttribute('download', '生活倒影.opml');
  await openXml(page);
  const preview = await xmlPreview(page).textContent();
  const waiting = page.waitForEvent('download');
  await downloadLink(page).click();
  const download = await waiting;
  expect(download.suggestedFilename()).toBe('生活倒影.opml');
  const xml = await downloadedText(download);
  expect(xml).toBe(preview);
  expect(xml).not.toContain(privateMarker);
  const parsed = await parseOpml(page, xml);
  expect(parsed.errors).toBe(0);
  expect(parsed).toMatchObject({ root: 'opml', version: '2.0' });
  expect(parsed.title).toContain('生活倒影');
  expect(parsed.outlines).toHaveLength(1);
  expect(parsed.outlines[0]).toMatchObject({ type: 'rss', xmlUrl: feed, htmlUrl: new URL('/', feed).href });
  expect(parsed.outlines[0]!.text).toContain('生活倒影');
  const response = await request.get('/rss.opml');
  expect(response.ok()).toBe(true);
  const headers = response.headers();
  expect(headers['content-type']).toMatch(/^text\/x-opml;\s*charset=utf-8$/i);
  expect(headers['content-disposition']).toContain('attachment;');
  expect(headers['content-disposition']).toContain(`filename*=UTF-8''${encodeURIComponent('生活倒影.opml')}`);
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-robots-tag']).toBe('noindex');
  expect(headers['cache-control']).toMatch(/\bpublic\b/);
  expect(headers['cache-control']).toMatch(/\bmax-age=300\b/);
  expect(await response.text()).toBe(xml);
  await expect(kit(page)).not.toContainText('订阅成功');
});

test('the mailbag preview shows the newest real article and glint as readable links', async ({ page, request }) => {
  await setup(page);
  const browserApiRequests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/api\/(?:articles|glints|subscription-preview)$/.test(path)) browserApiRequests.push(path);
  });
  await open(page);
  const [articleResponse, glintResponse, previewResponse] = await Promise.all([
    request.get('/api/articles'),
    request.get('/api/glints'),
    request.get('/api/subscription-preview'),
  ]);
  expect(articleResponse.ok()).toBe(true);
  expect(glintResponse.ok()).toBe(true);
  expect(previewResponse.ok()).toBe(true);
  const articles = await articleResponse.json() as Array<{ slug: string; articleTitle: string; summary: string; createTime: string }>;
  const glints = await glintResponse.json() as Array<{ slug: string; title: string; path?: string; date: string }>;
  const mailbag = await previewResponse.json() as {
    article: { slug: string; articleTitle: string; summary: string; createTime: string } | null;
    glint: { slug: string; title: string; summary: string; date: string; path: string } | null;
  };
  expect(articles.length + glints.length).toBeGreaterThan(0);
  const newestArticle = [...articles].sort((left, right) =>
    right.createTime.localeCompare(left.createTime) || left.slug.localeCompare(right.slug),
  )[0];
  const newestGlint = [...glints].sort((left, right) =>
    right.date.localeCompare(left.date) || left.slug.localeCompare(right.slug),
  )[0];
  expect(mailbag.article?.slug ?? null).toBe(newestArticle?.slug ?? null);
  expect(mailbag.glint?.slug ?? null).toBe(newestGlint?.slug ?? null);

  const preview = page.getByRole('region', { name: '邮袋里的最新两封信', exact: true });
  await expect(preview).toBeVisible();
  if (mailbag.article) {
    const letter = preview.getByRole('link').filter({ hasText: mailbag.article.articleTitle });
    await expect(letter).toHaveAttribute('href', `/article/${mailbag.article.slug}`);
    if (mailbag.article.summary) await expect(letter).toContainText(mailbag.article.summary);
  }
  if (mailbag.glint) {
    const letter = preview.getByRole('link').filter({ hasText: mailbag.glint.title });
    await expect(letter).toHaveAttribute('href', mailbag.glint.path);
    if (mailbag.glint.summary) await expect(letter).toContainText(mailbag.glint.summary);
  }
  expect(browserApiRequests).toEqual([]);
});

test('the mailbag cards remain inside a 320px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await setup(page);
  await open(page);
  const preview = page.getByRole('region', { name: '邮袋里的最新两封信', exact: true });
  await expect(preview).toBeVisible();
  const geometry = await preview.evaluate((section) => {
    const bounds = section.getBoundingClientRect();
    const links = Array.from(section.querySelectorAll('a')).map((link) => {
      const rect = link.getBoundingClientRect();
      return { left: rect.left, right: rect.right };
    });
    return {
      viewportWidth: window.innerWidth,
      sectionLeft: bounds.left,
      sectionRight: bounds.right,
      sectionClientWidth: section.clientWidth,
      sectionScrollWidth: section.scrollWidth,
      documentWidth: document.documentElement.scrollWidth,
      links,
    };
  });
  expect(geometry.sectionLeft).toBeGreaterThanOrEqual(0);
  expect(geometry.sectionRight).toBeLessThanOrEqual(geometry.viewportWidth);
  expect(geometry.documentWidth).toBeLessThanOrEqual(geometry.viewportWidth);
  for (const link of geometry.links) {
    expect(link.left).toBeGreaterThanOrEqual(0);
    expect(link.right).toBeLessThanOrEqual(geometry.viewportWidth);
  }
});

test('native keyboard modes retain focus without changing the URL, storage or making subscription requests', async ({ page }) => {
  await setup(page);
  await open(page);
  const originalUrl = page.url();
  const stored = await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }));
  const requests: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/^\/api\/|^\/rss\.opml$/.test(path) || (request.postData() || '').includes(privateMarker)) requests.push(request.url());
  });
  await expect(kit(page).getByRole('group', { name: '选择订阅方式', exact: true })).toBeVisible();
  await choice(page, 'address').focus();
  await page.keyboard.press('ArrowRight');
  await expect(choice(page, 'file')).toBeChecked();
  await expect(choice(page, 'file')).toBeFocused();
  await expect(filePane(page)).toBeVisible();
  await expect(addressPane(page)).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(choice(page, 'address')).toBeChecked();
  await expect(choice(page, 'address')).toBeFocused();
  await expect(addressPane(page)).toBeVisible();
  await expect(filePane(page)).toBeHidden();
  expect(page.url()).toBe(originalUrl);
  expect(await page.evaluate(() => ({ local: { ...localStorage }, session: { ...sessionStorage } }))).toEqual(stored);
  expect(requests).toEqual([]);
});

test('hydration preserves a file mode selected before entry scripts arrive', async ({ page }) => {
  await setup(page);
  let releaseEntry!: () => void;
  const entry = new Promise<void>((resolve) => { releaseEntry = resolve; });
  await page.route('**/_nuxt/**', async (route) => {
    if (route.request().resourceType() === 'script') await entry;
    await route.continue();
  });
  try {
    const response = await page.goto('/subscribe', { waitUntil: 'commit' });
    expect(response?.status()).toBe(200);
    await showFile(page);
    await expect(copyAddress(page)).toBeDisabled();
    releaseEntry();
    await expect(kit(page)).toHaveAttribute('data-ready', 'true', { timeout: 30_000 });
    await expect(choice(page, 'file')).toBeChecked();
    await expect(filePane(page)).toBeVisible();
    await expect(addressPane(page)).toBeHidden();
    await expect(downloadLink(page)).toBeVisible();
  } finally { releaseEntry(); }
});

test('changing modes cancels pending address and XML receipts without stealing the new focus', async ({ page }) => {
  await setup(page, { clipboard: 'pending' });
  await open(page);
  await copyAddress(page).click();
  await expect(copyAddress(page)).toBeDisabled();
  await expect.poll(() => timerCount(page)).toBe(1);
  await showFile(page);
  await expect(choice(page, 'file')).toBeFocused();
  await expect.poll(() => timerCount(page)).toBe(0);
  await page.evaluate(() => (window as unknown as DeliveryWindow).__deliveryProbe.jobs.shift()?.());
  await expect(kit(page).locator('.post-address__stamp')).toHaveCount(0);
  await expect(choice(page, 'file')).toBeFocused();
  await openXml(page);
  await copyXml(page).click();
  await expect(copyXml(page)).toBeDisabled();
  await expect.poll(() => timerCount(page)).toBe(1);
  await choice(page, 'address').check();
  await expect(choice(page, 'address')).toBeFocused();
  await expect.poll(() => timerCount(page)).toBe(0);
  await page.evaluate(() => (window as unknown as DeliveryWindow).__deliveryProbe.jobs.shift()?.());
  await expect(copyAddress(page)).toBeEnabled();
  await expect(addressPane(page).getByRole('status')).toBeEmpty();
  await expect(choice(page, 'address')).toBeFocused();
  await showFile(page);
  await openXml(page);
  await expect(filePane(page).locator('.copy-text-action').getByRole('status')).toBeEmpty();
});

test('copying the OPML text writes the complete visible document without claiming subscription', async ({ page }) => {
  await setup(page);
  await open(page);
  await showFile(page);
  await openXml(page);
  const xml = await xmlPreview(page).textContent();
  await copyXml(page).click();
  await expect(copyXml(page)).toHaveText('文件内容已复制');
  expect(await page.evaluate(() => (window as unknown as DeliveryWindow).__deliveryProbe.writes)).toEqual([xml]);
  await expect(filePane(page).getByLabel('手动复制 OPML 内容', { exact: true })).toHaveCount(0);
  await expect(kit(page)).not.toContainText('订阅成功');
  await expect(choice(page, 'file')).toBeChecked();
});

test('closing the native file preview cancels its pending copy and ignores a late receipt', async ({ page }) => {
  await setup(page, { clipboard: 'pending' });
  await open(page);
  await showFile(page);
  await openXml(page);
  const details = filePane(page).locator('details');
  const summary = details.locator('summary');
  await copyXml(page).click();
  await expect(copyXml(page)).toBeDisabled();
  await expect.poll(() => timerCount(page)).toBe(1);
  await summary.click();
  await expect(details).not.toHaveAttribute('open', '');
  await expect(summary).toBeFocused();
  await expect.poll(() => timerCount(page)).toBe(0);
  await page.evaluate(() => (window as unknown as DeliveryWindow).__deliveryProbe.jobs.shift()?.());
  await expect(summary).toBeFocused();
  await openXml(page);
  await expect(filePane(page).locator('.copy-text-action').getByRole('status')).toBeEmpty();
  await expect(filePane(page).getByLabel('手动复制 OPML 内容', { exact: true })).toHaveCount(0);
  await expect(copyXml(page)).toBeEnabled();
  await copyXml(page).click();
  await expect(copyXml(page)).toBeDisabled();
  expect(await page.evaluate(() => (window as unknown as DeliveryWindow).__deliveryProbe.writes.length)).toBe(2);
  await page.evaluate(() => (window as unknown as DeliveryWindow).__deliveryProbe.jobs.shift()?.());
  await expect(copyXml(page)).toHaveText('文件内容已复制');
  await expect.poll(() => timerCount(page)).toBe(0);
});

for (const dark of [false, true]) {
  test(`both delivery papers and manual XML fit 320px in ${dark ? 'dark' : 'light'} theme`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 780 });
    await setup(page, { dark, clipboard: 'rejected', motion: 'system' });
    await open(page);
    await copyAddress(page).click();
    await expect(kit(page).locator('#post-feed-address')).toBeFocused();
    await expect(addressPane(page).getByRole('status')).toContainText('未能自动复制');
    const bounds = () => kit(page).evaluate((root) => ({
      viewport: document.documentElement.clientWidth, width: document.documentElement.scrollWidth,
      escaped: [...root.querySelectorAll('button,input,select,textarea,a,summary,pre')].filter((node) => {
        const rect = node.getBoundingClientRect();
        return rect.width > 0 && (rect.left < -1 || rect.right > document.documentElement.clientWidth + 1);
      }).map((node) => node.tagName),
    }));
    let geometry = await bounds();
    expect(geometry.width).toBeLessThanOrEqual(geometry.viewport + 1);
    expect(geometry.escaped).toEqual([]);
    await showFile(page);
    await openXml(page);
    await copyXml(page).click();
    const manual = filePane(page).getByLabel('手动复制 OPML 内容', { exact: true });
    await expect(manual).toBeFocused();
    const xml = await xmlPreview(page).textContent();
    await expect(manual).toHaveValue(xml || '');
    expect(await manual.evaluate((area: HTMLTextAreaElement) => [area.selectionStart, area.selectionEnd])).toEqual([0, xml!.length]);
    geometry = await bounds();
    expect(geometry.width).toBeLessThanOrEqual(geometry.viewport + 1);
    expect(geometry.escaped).toEqual([]);
  });
}

test('full motion decorates only one finite leaf and keeps the mode controls still', async ({ page }) => {
  await setup(page, { motion: 'full' });
  await open(page);
  await choice(page, 'address').scrollIntoViewIfNeeded();
  const documentBounds = () => kit(page).getByRole('group', { name: '选择订阅方式', exact: true }).evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return { top: rect.top + window.scrollY, left: rect.left + window.scrollX, width: rect.width, height: rect.height };
  });
  const before = await documentBounds();
  await showFile(page);
  const leaf = kit(page).locator('.delivery-kit__leaf:visible');
  await expect(leaf).toHaveCount(1);
  const animation = await leaf.evaluate((node) => {
    const style = getComputedStyle(node);
    return { name: style.animationName, count: style.animationIterationCount, duration: parseFloat(style.animationDuration) };
  });
  expect(animation.name).not.toBe('none');
  expect(animation.count).toBe('1');
  expect(animation.duration).toBeGreaterThan(0);
  expect(animation.duration).toBeLessThanOrEqual(.62);
  expect(await documentBounds()).toEqual(before);
  await expect(choice(page, 'file')).toBeFocused();
  await expect.poll(() => leaf.evaluate((node) => node.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
});

for (const motion of ['system', 'site', 'ambient'] as const) {
  test(`${motion} motion preference stops the delivery leaf while preserving native mode choice`, async ({ page }) => {
    await setup(page, { motion });
    await open(page);
    await showFile(page);
    await expect(choice(page, 'file')).toBeFocused();
    expect(await kit(page).locator('.delivery-kit__leaf:visible').evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
    await expect(downloadLink(page)).toBeVisible();
    await choice(page, 'address').check();
    await expect(copyAddress(page)).toBeEnabled();
  });
}

test('without JavaScript native modes, file preview and the real OPML download remain usable', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    const response = await page.goto('/subscribe');
    expect(response?.status()).toBe(200);
    const dispatchPreview = page.getByRole('region', { name: '邮袋里的最新两封信', exact: true });
    await expect(dispatchPreview).toBeVisible();
    const previewLinks = await dispatchPreview.getByRole('link').evaluateAll((nodes) => nodes.map((node) => (node as HTMLAnchorElement).pathname));
    expect(previewLinks.length).toBeGreaterThan(0);
    expect(previewLinks.every((path) => /^\/(?:article|glints)\//.test(path))).toBe(true);
    await expect(choice(page, 'address')).toBeChecked();
    await expect(copyAddress(page)).toBeDisabled();
    await showFile(page);
    await openXml(page);
    await expect(copyXml(page)).toBeDisabled();
    const preview = await xmlPreview(page).textContent();
    const waiting = page.waitForEvent('download');
    await downloadLink(page).click();
    const download = await waiting;
    expect(download.suggestedFilename()).toBe('生活倒影.opml');
    expect(await downloadedText(download)).toBe(preview);
    await choice(page, 'file').focus();
    await page.keyboard.press('ArrowLeft');
    await expect(choice(page, 'address')).toBeChecked();
    await expect(choice(page, 'address')).toBeFocused();
    await expect(addressPane(page)).toBeVisible();
  } finally { await context.close(); }
});
