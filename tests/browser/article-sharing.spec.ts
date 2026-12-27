import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

type ClipboardMode = 'success' | 'rejected' | 'missing' | 'pending' | 'native';
type ShareMode = 'missing' | 'success' | 'cancelled' | 'rejected' | 'pending';
type SetupOptions = { clipboard?: ClipboardMode; share?: ShareMode; dark?: boolean; fullMotion?: boolean; canvasError?: boolean };

declare global {
  interface Window {
    __storyShareProbe: {
      writes: string[]; shares: ShareData[]; documentId: string; canvasError: boolean;
      copyJobs: Array<{ resolve: () => void; reject: (error: Error) => void }>;
      shareJobs: Array<{ resolve: () => void; reject: (error: Error) => void }>;
    };
  }
}

const articlePath = '/article/nuxt4-seo-checklist';
const note = (page: Page) => page.locator('.story-share');
const status = (page: Page) => note(page).getByRole('status');
const copy = (page: Page) => note(page).getByRole('button', { name: '只抄链接 ✂', exact: true });
const share = (page: Page) => note(page).getByRole('button', { name: '递给朋友 ➤', exact: true });
const openCard = (page: Page) => note(page).getByRole('button', { name: '收下纸卡 ↓', exact: true });
const manual = (page: Page) => note(page).getByLabel('手动带走的内容', { exact: true });
const errorsByPage = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  errorsByPage.set(page, errors);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (/hydration.*mismatch/i.test(message.text())) errors.push(message.text());
  });
});
test.afterEach(async ({ page }) => { expect(errorsByPage.get(page) || []).toEqual([]); });

const setup = async (page: Page, options: SetupOptions = {}) => {
  await page.emulateMedia({ colorScheme: options.dark ? 'dark' : 'light', reducedMotion: options.fullMotion ? 'no-preference' : 'reduce' });
  await page.addInitScript((options) => {
    localStorage.setItem('blackstar-theme', options.dark ? 'dark' : 'light');
    localStorage.setItem('blackstar-motion', options.fullMotion ? 'full' : 'reduced');
    sessionStorage.setItem('mochi-companion-hidden', '1');
    window.__storyShareProbe = {
      writes: [], shares: [], copyJobs: [], shareJobs: [], documentId: Math.random().toString(36), canvasError: Boolean(options.canvasError),
    };
    const probe = window.__storyShareProbe;
    if (options.clipboard !== 'native') {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: options.clipboard === 'missing' ? undefined : {
        writeText: (value: string) => {
          probe.writes.push(value);
          if (options.clipboard === 'rejected') return Promise.reject(new DOMException('Denied', 'NotAllowedError'));
          if (options.clipboard === 'pending') return new Promise<void>((resolve, reject) => probe.copyJobs.push({ resolve, reject }));
          return Promise.resolve();
        },
      } });
    }
    Object.defineProperty(navigator, 'share', { configurable: true, value: !options.share || options.share === 'missing' ? undefined : (data: ShareData) => {
      probe.shares.push(data);
      if (options.share === 'cancelled') return Promise.reject(new DOMException('Cancelled', 'AbortError'));
      if (options.share === 'rejected') return Promise.reject(new DOMException('Denied', 'NotAllowedError'));
      if (options.share === 'pending') return new Promise<void>((resolve, reject) => probe.shareJobs.push({ resolve, reject }));
      return Promise.resolve();
    } });
    const toDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function (...args) {
      if (probe.canvasError) throw new DOMException('Drawing unavailable', 'SecurityError');
      return toDataURL.apply(this, args);
    };
  }, options);
  await page.route('**/api/articles/nuxt4-seo-checklist/comments**', (route) => route.fulfill({ json: { comments: [], shared: true, nextCursor: null } }));
  await page.goto(articlePath);
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  await expect(copy(page)).toBeEnabled();
};
const canonical = async (page: Page) => {
  const url = await page.locator('link[rel=canonical]').getAttribute('href');
  if (!url) throw new Error('The public article must have a canonical URL');
  return url;
};
const expectManualSelection = async (page: Page, value: string) => {
  await expect(status(page)).toContainText('未能自动复制');
  await expect(manual(page)).toHaveValue(value);
  await expect(manual(page)).toBeFocused();
  expect(await manual(page).evaluate((area: HTMLTextAreaElement) => [area.selectionStart, area.selectionEnd])).toEqual([0, value.length]);
  await expect(note(page).locator('.story-share__stamp')).toHaveCount(0);
  await expect(copy(page)).toBeEnabled();
};

test.describe('article sharing without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('keeps the real permanent address readable and does not promise working browser actions', async ({ page }) => {
    await page.goto(articlePath);
    const url = await canonical(page);
    await expect(note(page).getByRole('link', { name: url, exact: true })).toHaveAttribute('href', url);
    await expect(note(page)).toContainText('可以直接选中上面的永久链接复制');
    for (const button of await note(page).getByRole('button').all()) await expect(button).toBeDisabled();
    await expect(note(page).getByRole('img')).toHaveCount(0);
    await expect(page.locator('h1')).toHaveText('Nuxt 4 上线前，我给博客做的 SEO 检查清单');
    const structured = (await page.locator('script[type="application/ld+json"]').allTextContents()).flatMap((value) => {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : parsed['@graph'] || [parsed];
    });
    expect(structured.find((node) => node['@type'] === 'BlogPosting')?.headline).toBe('Nuxt 4 上线前，我给博客做的 SEO 检查清单');
  });
});

test('copies exactly the canonical address and gives a truthful repeatable receipt', async ({ page }) => {
  await setup(page);
  const url = await canonical(page);
  await copy(page).click();
  await expect(status(page)).toContainText('链接已复制');
  await expect(note(page).locator('.story-share__stamp')).toBeVisible();
  expect(await page.evaluate(() => window.__storyShareProbe.writes)).toEqual([url]);
  await copy(page).click();
  await expect(status(page)).toContainText('链接已复制');
  expect(await page.evaluate(() => window.__storyShareProbe.writes)).toEqual([url, url]);
  await expect(manual(page)).toHaveCount(0);
});

test('the real browser clipboard receives the article URL after permission is granted', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await setup(page, { clipboard: 'native' });
  await copy(page).click();
  await expect(status(page)).toContainText('链接已复制');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await canonical(page));
});

for (const clipboard of ['rejected', 'missing'] as const) {
  test('clipboard ' + clipboard + ' keeps a selected manual link instead of claiming success', async ({ page }) => {
    await setup(page, { clipboard });
    await copy(page).click();
    await expectManualSelection(page, await canonical(page));
    await expect(status(page)).not.toContainText('链接已复制');
    await expect(page).toHaveURL(new RegExp(articlePath + '$'));
  });
}

for (const late of ['resolve', 'reject'] as const) {
  test('a stalled clipboard has a manual exit and a late ' + late + ' cannot complete a newer copy', async ({ page }) => {
    await setup(page, { clipboard: 'pending' });
    await copy(page).click();
    await expect(note(page).getByRole('button', { name: '正在抄写…', exact: true })).toBeDisabled();
    await expectManualSelection(page, await canonical(page));
    await copy(page).click();
    await page.evaluate((late) => {
      const job = window.__storyShareProbe.copyJobs[0];
      if (late === 'resolve') job.resolve();
      else job.reject(new DOMException('Late denial', 'NotAllowedError'));
    }, late);
    await expect(note(page).getByRole('button', { name: '正在抄写…', exact: true })).toBeDisabled();
    await expect(status(page)).toBeEmpty();
    await expect(note(page).locator('.story-share__stamp')).toHaveCount(0);
    await page.evaluate(() => window.__storyShareProbe.copyJobs[1].resolve());
    await expect(status(page)).toContainText('链接已复制');
    await expect(copy(page)).toBeEnabled();
  });
}

for (const pending of ['copy', 'share'] as const) {
  test('leaving during pending ' + pending + ' ignores its late result in the same document', async ({ page }) => {
    await setup(page, pending === 'copy' ? { clipboard: 'pending' } : { share: 'pending' });
    const documentId = await page.evaluate(() => window.__storyShareProbe.documentId);
    await (pending === 'copy' ? copy(page) : share(page)).click();
    await expect(note(page)).toHaveAttribute('aria-busy', 'true');
    await page.locator('.reading__finale').getByRole('link', { name: '再读一篇', exact: true }).click();
    await expect(page).toHaveURL(/[/]archive[/]?$/);
    await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
    expect(await page.evaluate(() => window.__storyShareProbe.documentId)).toBe(documentId);
    await page.evaluate((pending) => {
      const jobs = pending === 'copy' ? window.__storyShareProbe.copyJobs : window.__storyShareProbe.shareJobs;
      jobs[0].resolve();
    }, pending);
    await expect(note(page)).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText('链接已复制');
    await expect(page.locator('main')).not.toContainText('已完成系统分享操作');
  });
}

test('cancelling native sharing has no hidden clipboard side effect', async ({ page }) => {
  await setup(page, { share: 'cancelled' });
  await share(page).click();
  await expect(status(page)).toContainText('这次先不分享');
  await expect(share(page)).toBeEnabled();
  expect(await page.evaluate(() => ({ writes: window.__storyShareProbe.writes, count: window.__storyShareProbe.shares.length }))).toEqual({ writes: [], count: 1 });
  await expect(manual(page)).toHaveCount(0);
});

test('native sharing refusal offers an explicit copy action without silently copying', async ({ page }) => {
  await setup(page, { share: 'rejected' });
  await share(page).click();
  await expect(status(page)).toContainText('系统分享暂时不可用');
  expect(await page.evaluate(() => window.__storyShareProbe.writes)).toEqual([]);
  await copy(page).click();
  await expect(status(page)).toContainText('链接已复制');
  expect(await page.evaluate(() => window.__storyShareProbe.writes)).toEqual([await canonical(page)]);
});

test('native sharing receives the actual story and reports only the confirmed system operation', async ({ page }) => {
  await setup(page, { share: 'success' });
  await share(page).click();
  await expect(status(page)).toHaveText('已完成系统分享操作。');
  const probe = await page.evaluate(() => ({ writes: window.__storyShareProbe.writes, shares: window.__storyShareProbe.shares }));
  expect(probe.writes).toEqual([]);
  expect(probe.shares).toHaveLength(1);
  expect(probe.shares[0]).toMatchObject({ title: 'Nuxt 4 上线前，我给博客做的 SEO 检查清单', url: await canonical(page) });
  expect(probe.shares[0].text).toContain('服务端首屏 HTML');
});

test('a browser without native sharing copies the title, summary and permanent URL together', async ({ page }) => {
  await setup(page);
  await share(page).click();
  await expect(status(page)).toContainText('标题、摘要和链接已复制');
  const writes = await page.evaluate(() => window.__storyShareProbe.writes);
  expect(writes).toHaveLength(1);
  expect(writes[0].startsWith('《Nuxt 4 上线前，我给博客做的 SEO 检查清单》' + String.fromCharCode(10))).toBe(true);
  expect(writes[0]).toContain('服务端首屏 HTML');
  expect(writes[0].split(String.fromCharCode(10)).at(-1)).toBe(await canonical(page));
});

test('when neither sharing nor copying is available the entire note remains selectable', async ({ page }) => {
  await setup(page, { clipboard: 'rejected' });
  await share(page).click();
  await expect(status(page)).toContainText('未能自动复制');
  const value = await manual(page).inputValue();
  expect(value.startsWith('《Nuxt 4 上线前，我给博客做的 SEO 检查清单》')).toBe(true);
  expect(value).toContain('服务端首屏 HTML');
  expect(value.endsWith(await canonical(page))).toBe(true);
  await expectManualSelection(page, value);
});

for (const dpr of [1, 3]) {
  test.describe('paper card at device pixel ratio ' + dpr, () => {
    test.use({ deviceScaleFactor: dpr });
    test('previews and downloads a real fixed-size PNG without copying or reloading', async ({ page }) => {
      await setup(page);
      const documentId = await page.evaluate(() => window.__storyShareProbe.documentId);
      await openCard(page).click();
      const image = note(page).getByRole('img');
      await expect(image).toBeVisible();
      await expect(image).toHaveAttribute('src', /^data:image[/]png;base64,/);
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([1200, 630]);
      const source = await image.getAttribute('src');
      const downloadPromise = page.waitForEvent('download');
      await note(page).getByRole('button', { name: '下载 PNG 纸卡 ↓', exact: true }).click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toBe('nuxt4-seo-checklist-share-card.png');
      const path = await download.path();
      if (!path) throw new Error('The browser must finish a real download');
      const bytes = await readFile(path);
      expect(bytes.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630]);
      await expect(status(page)).toContainText('已交给浏览器下载，请确认文件已保存');
      await note(page).getByRole('button', { name: '合上预览', exact: true }).click();
      await expect(image).toHaveCount(0);
      await expect(openCard(page)).toBeFocused();
      await openCard(page).click();
      await expect(image).toHaveAttribute('src', source!);
      expect(await page.evaluate(() => ({ writes: window.__storyShareProbe.writes, id: window.__storyShareProbe.documentId }))).toEqual({ writes: [], id: documentId });
    });
  });
}

test('drawing failure leaves the actions usable and a subsequent preview can recover', async ({ page }) => {
  await setup(page, { canvasError: true });
  await openCard(page).click();
  await expect(status(page)).toContainText('暂时没能折好纸卡');
  await expect(openCard(page)).toBeEnabled();
  await expect(note(page).getByRole('img')).toHaveCount(0);
  await page.evaluate(() => { window.__storyShareProbe.canvasError = false; });
  await openCard(page).click();
  await expect(note(page).getByRole('img')).toBeVisible();
  await expect(status(page)).toContainText('纸卡展开啦');
});

test('unanswered font loading still yields a usable card preview', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => { document.fonts.load = () => new Promise(() => {}); });
  await openCard(page).click();
  await expect(note(page).getByRole('button', { name: '正在折纸…' })).toBeDisabled();
  await expect(note(page).getByRole('img')).toBeVisible();
  await expect(note(page).getByRole('button', { name: '下载 PNG 纸卡 ↓', exact: true })).toBeEnabled();
});

test('starting a navigation cancels the card even if fonts arrive before the next page mounts', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => {
    const probe = { finish: [] as Array<() => void>, drawings: 0 };
    (window as unknown as { __cardFonts: typeof probe }).__cardFonts = probe;
    document.fonts.load = () => new Promise((resolve) => probe.finish.push(() => resolve([])));
    const encode = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function (...args) { probe.drawings += 1; return encode.apply(this, args); };
  });
  await openCard(page).click();
  await expect(note(page).getByRole('button', { name: '正在折纸…' })).toBeDisabled();
  const documentId = await page.evaluate(() => window.__storyShareProbe.documentId);
  const subscription = page.locator('.reading__finale').getByRole('link', { name: '订阅新文章和短记' });
  // Finish the pending fonts on the next task after the real navigation click.
  // Waiting for the destination URL first misses the slow-route race.
  await subscription.evaluate((link) => {
    const probe = (window as unknown as { __cardFonts: { finish: Array<() => void> } }).__cardFonts;
    link.addEventListener('click', () => setTimeout(() => probe.finish.forEach((done) => done()), 0), { once: true });
  });
  await subscription.click();
  await expect(page).toHaveURL(/[/]subscribe[/]?$/);
  expect(await page.evaluate(() => (window as unknown as { __cardFonts: { drawings: number } }).__cardFonts.drawings)).toBe(0);
  expect(await page.evaluate(() => window.__storyShareProbe.documentId)).toBe(documentId);
  await expect(note(page)).toHaveCount(0);
});

test('keyboard copy keeps focus through its pending and confirmed states', async ({ page }) => {
  await setup(page, { clipboard: 'pending' });
  await copy(page).focus();
  await page.keyboard.press('Enter');
  await expect(note(page).getByRole('button', { name: '正在抄写…' })).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => window.__storyShareProbe.writes.length)).toBe(1);
  await page.evaluate(() => window.__storyShareProbe.copyJobs.shift()?.resolve());
  await expect(status(page)).toContainText('链接已复制');
  await expect(copy(page)).toBeFocused();
});

test('finishing a keyboard copy does not steal focus after the reader moves away', async ({ page }) => {
  await setup(page, { clipboard: 'pending' });
  await copy(page).focus();
  await page.keyboard.press('Enter');
  await expect(note(page).getByRole('button', { name: '正在抄写…' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(openCard(page)).toBeFocused();
  await page.evaluate(() => window.__storyShareProbe.copyJobs.shift()?.resolve());
  await expect(status(page)).toContainText('链接已复制');
  await expect(openCard(page)).toBeFocused();
});

test('320px dark reduced-motion paper keeps all controls visible and returns keyboard focus after closing', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await setup(page, { dark: true });
  await openCard(page).focus();
  await page.keyboard.press('Enter');
  await expect(note(page).getByRole('img')).toBeVisible();
  const close = note(page).getByRole('button', { name: '合上预览', exact: true });
  await close.focus();
  await page.keyboard.press('Enter');
  await expect(openCard(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await copy(page).click();
  await expect(status(page)).toContainText('链接已复制');
  const layout = await note(page).evaluate((root) => ({
    viewport: document.documentElement.clientWidth, width: document.documentElement.scrollWidth,
    outside: [...root.querySelectorAll('button,a,textarea,img')].filter((node) => {
      const box = node.getBoundingClientRect();
      return box.width > 0 && (box.left < 0 || box.right > document.documentElement.clientWidth + 1);
    }).map((node) => node.tagName),
    moving: [...root.querySelectorAll('*')].filter((node) => getComputedStyle(node).animationName !== 'none').map((node) => node.className),
  }));
  expect(layout.width).toBeLessThanOrEqual(layout.viewport + 1);
  expect(layout.outside).toEqual([]);
  expect(layout.moving).toEqual([]);
});

test('a live site motion preference stills both paper unfolding and the copy stamp', async ({ page }) => {
  await setup(page, { fullMotion: true });
  await page.evaluate(() => document.documentElement.classList.add('bs-reduced-motion'));
  await openCard(page).click();
  await copy(page).click();
  await expect(status(page)).toContainText('链接已复制');
  for (const selector of ['.story-share__preview', '.story-share__stamp']) {
    expect(await note(page).locator(selector).evaluate((node) => getComputedStyle(node).animationName)).toBe('none');
  }
});
