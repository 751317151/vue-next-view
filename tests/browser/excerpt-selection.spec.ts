import { expect, test, type Locator, type Page } from '@playwright/test';

declare global {
  interface Window {
    __excerptProbe: { copied: string[]; fallbackCopies: number; writeFailures: number };
    __excerptPendingCopy: { resolve: () => void; reject: (error: Error) => void } | null;
  }
}

const articleSlug = 'nuxt4-seo-checklist';
const articlePath = '/article/' + articleSlug;
const storageKey = 'blackstar-excerpts';
const toolbar = (page: Page) => page.getByRole('toolbar', { name: '摘抄工具栏', exact: true });
const saveButton = (page: Page) => toolbar(page).getByRole('button', { name: '夹进摘抄本 ✦', exact: true });
const copyButton = (page: Page) => toolbar(page).getByRole('button', { name: '复制', exact: true });
const sourceParagraph = (page: Page) => page.locator('.reading__body p').filter({ hasText: '禁用 JavaScript，打开任意文章页' }).first();
const anotherParagraph = (page: Page) => page.locator('.reading__body p').filter({ hasText: '只能有一个权威来源' }).first();
const pocket = (page: Page) => page.getByRole('dialog', { name: '随身口袋', exact: true });
const settings = (page: Page) => page.getByRole('dialog', { name: '设置', exact: true });

type ReaderOptions = { writeError?: boolean; clipboard?: 'success' | 'failure'; fullMotion?: boolean };

const openReader = async (page: Page, options: ReaderOptions = {}) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: options.fullMotion ? 'no-preference' : 'reduce' });
  await page.addInitScript(({ options, storageKey }) => {
    localStorage.removeItem(storageKey);
    localStorage.removeItem('blackstar-reading-trail');
    localStorage.setItem('blackstar-theme', 'light');
    localStorage.setItem('blackstar-motion', options.fullMotion ? 'full' : 'reduced');
    sessionStorage.setItem('mochi-companion-hidden', '1');
    window.__excerptProbe = { copied: [], fallbackCopies: 0, writeFailures: 0 };
    if (options.writeError) {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (this === window.localStorage && key === storageKey) {
          window.__excerptProbe.writeFailures += 1;
          throw new DOMException('The excerpt cache is full', 'QuotaExceededError');
        }
        return write.call(this, key, value);
      };
    }
    if (options.clipboard) {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText: async (value: string) => {
          if (options.clipboard === 'failure') throw new DOMException('Clipboard denied', 'NotAllowedError');
          window.__excerptProbe.copied.push(value);
        },
      } });
      if (options.clipboard === 'failure') {
        const execCommand = document.execCommand.bind(document);
        document.execCommand = (command, ...args) => {
          if (command === 'copy') {
            window.__excerptProbe.fallbackCopies += 1;
            return false;
          }
          return execCommand(command, ...args);
        };
      }
    }
  }, { options, storageKey });
  await page.route('**/api/articles/' + articleSlug + '/comments**', (route) => route.fulfill({
    json: { comments: [], shared: true, nextCursor: null },
  }));
  await page.goto(articlePath);
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  await expect(sourceParagraph(page)).toBeVisible();
};

const storedExcerpts = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) || '[]') as Array<{
  id: string; slug: string; title: string; text: string; at: number; headingId?: string; headingText?: string;
}>, storageKey);

const selectParagraph = async (page: Page, paragraph: Locator, edge: 'top' | 'bottom' | 'center' = 'center') => {
  const text = await paragraph.evaluate(async (element, edge) => {
    const selection = window.getSelection();
    if (!selection) throw new Error('The browser does not expose a text selection');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    selection.removeAllRanges();
    // Let the native collapsed-selection event finish before making a new
    // selection of the same paragraph after Escape or a viewport change.
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const rect = element.getBoundingClientRect();
    const bookmark = document.querySelector<HTMLElement>('.waypoint.is-ready');
    const style = bookmark ? getComputedStyle(bookmark) : null;
    const contentTop = bookmark && style?.position === 'sticky'
      ? Math.max(84, Number.parseFloat(style.top) + bookmark.offsetHeight + 12) : 84;
    // Select text at the first visible content line below both reading bars.
    const desiredTop = edge === 'top' ? contentTop : edge === 'bottom'
      ? Math.max(contentTop, window.innerHeight - rect.height - 12)
      : Math.max(contentTop, (window.innerHeight - rect.height) / 2);
    window.scrollTo({ top: window.scrollY + rect.top - desiredTop + 8, behavior: 'instant' });
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    // A small upward movement reveals the real header after article scrolling.
    window.scrollBy({ top: -8, behavior: 'instant' });
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const range = document.createRange();
    range.selectNodeContents(element);
    selection.addRange(range);
    return selection.toString().replace(/\s+/g, ' ').trim();
  }, edge);
  expect(text.length).toBeGreaterThanOrEqual(6);
  await expect(page.locator('.site-shell__header')).not.toHaveClass(/is-tucked/);
  await expect(toolbar(page)).toBeVisible();
  return text;
};

const expectToolbarFits = async (page: Page) => {
  await expect.poll(() => toolbar(page).evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const header = document.querySelector('.site-shell__header')!.getBoundingClientRect();
    const bookmark = document.querySelector<HTMLElement>('.waypoint.is-ready');
    const paper = bookmark?.getBoundingClientRect();
    const docked = bookmark && paper && getComputedStyle(bookmark).position === 'sticky'
      && Math.abs(paper.top - Number.parseFloat(getComputedStyle(bookmark).top)) <= 1;
    const width = document.documentElement.clientWidth;
    const overlapsHeader = rect.left < header.right && rect.right > header.left && rect.top < header.bottom && rect.bottom > header.top;
    const buttons = Array.from(element.querySelectorAll('button'));
    return {
      inside: rect.left >= 0 && rect.top >= 0 && rect.right <= width + 1 && rect.bottom <= window.innerHeight + 1,
      separated: !overlapsHeader,
      separatedBookmark: !docked || !paper || rect.bottom <= paper.top || rect.top >= paper.bottom,
      hitTargets: buttons.every((button) => {
        const box = button.getBoundingClientRect();
        return button.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
      }),
      documentFits: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) <= width + 1,
    };
  })).toEqual({ inside: true, separated: true, separatedBookmark: true, hitTargets: true, documentFits: true });
};

const openPocket = async (page: Page) => {
  await expect(page.locator('#reading-pocket-excerpts > .excerpt-shelf--pocket')).toHaveCount(1);
  const trigger = page.locator('.reading-pocket-trigger');
  await expect(trigger).toBeVisible();
  await trigger.focus();
  await trigger.press('Enter');
  await expect(pocket(page)).toBeVisible();
};

test.beforeEach(async ({ baseURL }) => {
  expect(new URL(baseURL || 'http://127.0.0.1:4173').hostname, 'these regression tests only target a local preview').toMatch(/^(localhost|127\.0\.0\.1|\[::1\])$/);
});

for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 320 }, { width: 1360, height: 900 }]) {
  test('selection toolbar clears the header and viewport edges at ' + viewport.width + 'x' + viewport.height, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await openReader(page, { fullMotion: true });
    for (const edge of ['top', 'bottom'] as const) {
      await selectParagraph(page, sourceParagraph(page), edge);
      await expectToolbarFits(page);
      await page.screenshot({ path: testInfo.outputPath('toolbar-' + edge + '.png') });
      await page.keyboard.press('Escape');
      await expect(toolbar(page)).toBeHidden();
    }
  });
}

test.describe('desktop keyboard selection', () => {
  test.use({ isMobile: false, hasTouch: false, deviceScaleFactor: 1 });

  test('Tab enters the actions, arrows move between them, and Escape returns to the source paragraph', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 900 });
    await openReader(page);
    const source = sourceParagraph(page);
    expect(await source.getAttribute('tabindex')).toBeNull();
    await selectParagraph(page, source, 'top');
    await page.keyboard.press('Tab');
    await expect(saveButton(page)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(copyButton(page)).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(saveButton(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(toolbar(page)).toBeHidden();
    await expect(source).toBeFocused();
    await page.getByRole('button', { name: '主题与设置', exact: true }).first().focus();
    await expect.poll(() => source.getAttribute('tabindex')).toBeNull();
  });

  test('clicking the save action preserves the selected text while pointer focus changes', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 900 });
    await openReader(page);
    const source = sourceParagraph(page);
    const text = await selectParagraph(page, source);
    await saveButton(page).click();
    await expect(toolbar(page)).toBeHidden();
    await expect.poll(() => storedExcerpts(page)).toEqual([expect.objectContaining({ text, slug: articleSlug })]);
    await expect(page.locator('.reading__excerpt-toast')).toContainText('夹好');
  });

  test('a fresh native double-click can select the same word again after Escape', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 900 });
    await openReader(page);
    const point = await sourceParagraph(page).evaluate(async (paragraph) => {
      const rect = paragraph.getBoundingClientRect();
      window.scrollTo({ top: window.scrollY + rect.top - 240, behavior: 'instant' });
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const start = node.textContent!.indexOf('JavaScript');
        if (start < 0) continue;
        const character = document.createRange();
        character.setStart(node, start + 4);
        character.setEnd(node, start + 5);
        const box = character.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      }
      throw new Error('The source paragraph must contain JavaScript');
    });
    await page.mouse.dblclick(point.x, point.y);
    await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('JavaScript');
    await expect(toolbar(page)).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(saveButton(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(toolbar(page)).toBeHidden();
    // Keep the browser's real collapse/extend sequence: clearing the Selection
    // manually here would conceal the same-range dismissal regression.
    await page.mouse.dblclick(point.x, point.y);
    await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('JavaScript');
    await expect(toolbar(page)).toBeVisible();
  });

  for (const key of ['Tab', 'Shift+Tab']) {
    test(key + ' leaves the toolbar at the source paragraph’s natural tab position', async ({ page }) => {
      await page.setViewportSize({ width: 1360, height: 900 });
      await openReader(page);
      const source = sourceParagraph(page);
      await source.evaluate((element) => { element.setAttribute('tabindex', '-1'); element.focus({ preventScroll: true }); });
      await page.keyboard.press(key);
      const targetTag = await page.evaluate(() => {
        document.activeElement?.setAttribute('data-excerpt-natural-focus', 'true');
        return document.activeElement?.tagName;
      });
      expect(targetTag).not.toBe('BODY');
      await source.evaluate((element) => element.removeAttribute('tabindex'));
      await selectParagraph(page, source);
      await page.keyboard.press('Tab');
      await expect(saveButton(page)).toBeFocused();
      await page.keyboard.press(key);
      await expect(toolbar(page)).toBeHidden();
      await expect(page.locator('[data-excerpt-natural-focus]')).toBeFocused();
      await expect.poll(() => source.getAttribute('tabindex')).toBeNull();
    });
  }

  for (const outcome of ['resolve', 'reject'] as const) {
    test('a delayed clipboard ' + outcome + ' cannot restore actions after leaving the article', async ({ page }) => {
      await page.setViewportSize({ width: 1360, height: 900 });
      await page.addInitScript(() => {
        window.__excerptPendingCopy = null;
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
          writeText: () => new Promise<void>((resolve, reject) => { window.__excerptPendingCopy = { resolve, reject }; }),
        } });
      });
      await openReader(page);
      await selectParagraph(page, sourceParagraph(page));
      await page.keyboard.press('Tab');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Enter');
      await expect(toolbar(page).getByRole('button', { name: '复制中…', exact: true })).toBeFocused();
      const archive = page.locator('.site-shell__header').getByRole('link', { name: '归档', exact: true });
      await archive.focus();
      await Promise.all([page.waitForURL(/\/archive$/), archive.press('Enter')]);
      await expect(page).toHaveURL(/\/archive$/);
      await page.evaluate(async (result) => {
        const pending = window.__excerptPendingCopy;
        if (!pending) throw new Error('The clipboard request must still be pending');
        if (result === 'resolve') pending.resolve();
        else pending.reject(new DOMException('Clipboard denied after navigation', 'NotAllowedError'));
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      }, outcome);
      await expect(toolbar(page)).toHaveCount(0);
      await expect(page.locator('.reading__excerpt-toast')).toHaveCount(0);
      await expect(page.locator('textarea')).toHaveCount(0);
      await expect(page.locator('#main-content')).toBeFocused();
    });
  }

  test('an image finishing inside the selected paragraph updates the toolbar without a scroll event', async ({ page }) => {
    await page.setViewportSize({ width: 1360, height: 900 });
    let releaseImage!: () => void;
    const imageReady = new Promise<void>((resolve) => { releaseImage = resolve; });
    await page.route('**/__excerpt-layout-probe.svg', async (route) => {
      await imageReady;
      await route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#eccfea"/></svg>' });
    });
    try {
      await openReader(page);
      const source = sourceParagraph(page);
      await source.evaluate(async (paragraph) => {
        const image = document.createElement('img');
        image.id = 'excerpt-layout-probe';
        image.style.cssText = 'display:block;max-width:100%';
        image.src = '/__excerpt-layout-probe.svg';
        paragraph.prepend(image);
        const rect = paragraph.getBoundingClientRect();
        window.scrollTo({ top: window.scrollY + rect.top - 220, behavior: 'instant' });
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
          const start = node.textContent!.indexOf('JavaScript');
          if (start < 0) continue;
          const range = document.createRange();
          range.setStart(node, start);
          range.setEnd(node, start + 10);
          window.getSelection()!.removeAllRanges();
          window.getSelection()!.addRange(range);
          return;
        }
        throw new Error('The source paragraph must contain JavaScript');
      });
      await expect(toolbar(page)).toBeVisible();
      const before = await page.evaluate(() => ({ scrollY: window.scrollY, top: window.getSelection()!.getRangeAt(0).getBoundingClientRect().top }));
      releaseImage();
      await expect.poll(() => page.locator('#excerpt-layout-probe').evaluate((element) => (element as HTMLImageElement).naturalHeight)).toBe(180);
      await expect.poll(() => page.evaluate(() => window.getSelection()!.getRangeAt(0).getBoundingClientRect().top)).toBeGreaterThan(before.top + 150);
      expect(await page.evaluate(() => window.scrollY)).toBe(before.scrollY);
      await expect(toolbar(page)).toBeVisible();
      await expect(toolbar(page)).toHaveAttribute('data-side', 'above');
      await expect.poll(() => toolbar(page).evaluate((element) => Math.abs(element.getBoundingClientRect().bottom + 10 - window.getSelection()!.getRangeAt(0).getBoundingClientRect().top))).toBeLessThan(2);
      await expectToolbarFits(page);
    } finally {
      releaseImage();
    }
  });
});

test('keyboard saving keeps the article and section metadata and returns focus to the selected paragraph', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openReader(page);
  const source = sourceParagraph(page);
  const heading = page.locator('.reading__body').getByRole('heading', { name: /初始 HTML 必须自证$/ });
  const headingId = await heading.getAttribute('id');
  expect(headingId).toBeTruthy();
  const title = (await page.locator('.reading > h1').textContent())!.trim();
  const text = await selectParagraph(page, source, 'top');
  await page.keyboard.press('Tab');
  await expect(saveButton(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(toolbar(page)).toBeHidden();
  await expect(source).toBeFocused();
  await expect.poll(() => storedExcerpts(page)).toEqual([expect.objectContaining({
    slug: articleSlug, title, text, headingId, headingText: '初始 HTML 必须自证',
  })]);
  const [saved] = await storedExcerpts(page);
  expect(saved.id).toBeTruthy();
  expect(Number.isFinite(saved.at)).toBe(true);
  await expect(page.locator('.reading__excerpt-toast')).not.toContainText('左下角');
  await openPocket(page);
  await pocket(page).locator('.excerpt-shelf__book').click();
  await expect(page.locator('#excerpt-shelf-panel .excerpt-shelf__quote')).toHaveText(text);
  await expect(page.locator('#excerpt-shelf-panel .excerpt-shelf__source')).toHaveAttribute('href', articlePath + '#' + encodeURIComponent(headingId!));
});

test('a touch tap saves the current selection without losing it on pointer focus', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openReader(page);
  const source = sourceParagraph(page);
  const text = await selectParagraph(page, source, 'top');
  await expectToolbarFits(page);
  await saveButton(page).tap();
  await expect(toolbar(page)).toBeHidden();
  await expect.poll(() => storedExcerpts(page)).toEqual([expect.objectContaining({ text, slug: articleSlug })]);
});

test('opening settings or the reading pocket dismisses the selection toolbar and leaves the active panel usable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openReader(page);
  await selectParagraph(page, sourceParagraph(page), 'top');
  const settingsTrigger = page.getByRole('button', { name: '主题与设置', exact: true }).first();
  await settingsTrigger.focus();
  await settingsTrigger.press('Enter');
  await expect(settings(page)).toBeVisible();
  await expect(toolbar(page)).toBeHidden();
  await expect(settings(page).getByRole('button', { name: '关闭设置', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(settings(page)).toBeHidden();
  await selectParagraph(page, sourceParagraph(page), 'top');
  await openPocket(page);
  await expect(toolbar(page)).toBeHidden();
  await expect.poll(() => pocket(page).evaluate((element) => element.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(pocket(page)).toBeHidden();
  await expect(page.locator('.reading-pocket-trigger')).toBeFocused();
});

test('resizing keeps any visible toolbar inside the viewport and scrolling dismisses stale coordinates', async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 900 });
  await openReader(page);
  await selectParagraph(page, sourceParagraph(page), 'bottom');
  await page.setViewportSize({ width: 320, height: 568 });
  await expect.poll(async () => {
    if (!await toolbar(page).isVisible()) return true;
    return toolbar(page).evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return rect.left >= 0 && rect.top >= 0 && rect.right <= document.documentElement.clientWidth + 1
        && rect.bottom <= window.innerHeight + 1;
    });
  }).toBe(true);
  await selectParagraph(page, sourceParagraph(page), 'top');
  await expectToolbarFits(page);
  await page.evaluate(() => window.scrollBy({ top: 80, behavior: 'instant' }));
  await expect(toolbar(page)).toBeHidden();
  await page.setViewportSize({ width: 844, height: 320 });
  await selectParagraph(page, sourceParagraph(page), 'bottom');
  await expectToolbarFits(page);
});

test('two touch excerpts remain together in the pocket when localStorage rejects every excerpt write', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openReader(page, { writeError: true });
  const texts: string[] = [];
  for (const source of [sourceParagraph(page), anotherParagraph(page)]) {
    texts.push(await selectParagraph(page, source, 'top'));
    await saveButton(page).tap();
    await expect(toolbar(page)).toBeHidden();
    await expect(page.locator('.reading__excerpt-toast')).toContainText('刷新后可能丢失');
  }
  expect(await page.evaluate(() => window.__excerptProbe.writeFailures)).toBe(2);
  expect(await storedExcerpts(page)).toEqual([]);
  await openPocket(page);
  const shelf = pocket(page).locator('.excerpt-shelf__book');
  await expect(shelf).toHaveAccessibleName('摘抄本里有 2 句话，点击查看，保存状态需要确认');
  await shelf.click();
  await expect(page.locator('#excerpt-shelf-panel').getByRole('status')).toContainText('刷新后可能丢失');
  await expect(page.locator('#excerpt-shelf-panel .excerpt-shelf__quote')).toHaveText([...texts].reverse());
  await expect(page.locator('#excerpt-shelf-panel .excerpt-shelf__item')).toHaveCount(2);
});

test('the copy action passes the exact selection to Clipboard API and restores source focus', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openReader(page, { clipboard: 'success' });
  const source = sourceParagraph(page);
  const text = await selectParagraph(page, source);
  await page.keyboard.press('Tab');
  await expect(saveButton(page)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(copyButton(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.__excerptProbe.copied)).toEqual([text]);
  await expect(toolbar(page)).toBeHidden();
  await expect(source).toBeFocused();
  expect(await storedExcerpts(page)).toEqual([]);
});

test('denied clipboard and failed native fallback keep the selected words available for saving', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openReader(page, { clipboard: 'failure' });
  const source = sourceParagraph(page);
  const text = await selectParagraph(page, source);
  await page.keyboard.press('Tab');
  await expect(saveButton(page)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(copyButton(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.__excerptProbe.fallbackCopies)).toBe(1);
  await expect(toolbar(page)).toBeVisible();
  await expect(copyButton(page)).toBeFocused();
  await expect(page.locator('.reading__excerpt-toast')).toContainText(/没能复制|无法复制|复制失败/);
  await expect(page.locator('.reading__excerpt-toast')).not.toContainText(/复制好啦|复制成功/);
  expect(await page.evaluate(() => window.getSelection()?.toString().replace(/\s+/g, ' ').trim())).toBe(text);
  expect(await page.evaluate(() => window.__excerptProbe.copied)).toEqual([]);
  expect(await storedExcerpts(page)).toEqual([]);
  await page.keyboard.press('ArrowLeft');
  await expect(saveButton(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(toolbar(page)).toBeHidden();
  await expect(source).toBeFocused();
  await expect.poll(() => storedExcerpts(page)).toEqual([expect.objectContaining({ text, slug: articleSlug })]);
});
