import { expect, test } from '@playwright/test';

const assertNoHorizontalOverflow = async (page: import('@playwright/test').Page) => {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
  }));

  expect(dimensions.document, `document width ${dimensions.document}px exceeds viewport ${dimensions.viewport}px`).toBeLessThanOrEqual(dimensions.viewport);
};

const assertCompactHeaderTargets = async (page: import('@playwright/test').Page, width: number) => {
  const header = page.locator('.site-shell__header');
  const controls = await header.locator('.site-shell__icon-btn:visible').all();

  for (const control of controls) {
    const label = await control.getAttribute('aria-label') || 'header control';
    const bounds = await control.boundingBox();
    expect(bounds, `${label} should have a layout box at ${width}px`).not.toBeNull();
    expect(bounds!.width, `${label} width at ${width}px`).toBeGreaterThanOrEqual(44);
    expect(bounds!.height, `${label} height at ${width}px`).toBeGreaterThanOrEqual(44);
  }

  if (width <= 768) {
    const companion = header.locator('.mochi-companion__orb');
    await expect(companion, `mobile companion should stay reachable at ${width}px`).toBeVisible();
    const bounds = await companion.boundingBox();
    expect(bounds, `mobile companion should have a layout box at ${width}px`).not.toBeNull();
    expect(bounds!.width, `mobile companion width at ${width}px`).toBeGreaterThanOrEqual(44);
    expect(bounds!.height, `mobile companion height at ${width}px`).toBeGreaterThanOrEqual(44);
  }
};

test('mobile companion, drawer, search and route focus stay usable', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(error.message));

  await page.goto('/');
  await assertNoHorizontalOverflow(page);

  await page.locator('.mochi-companion__orb').click();
  await expect(page.locator('.mochi-companion__card')).toBeVisible();

  await page.getByRole('button', { name: '打开菜单' }).click();
  const drawer = page.getByRole('dialog', { name: /生活倒影/ });
  await expect(drawer).toBeVisible();
  const closeButton = drawer.getByRole('button', { name: '关闭菜单' });
  await expect(closeButton).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(drawer.getByRole('button', { name: '主题与设置' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(closeButton).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(page.getByRole('button', { name: '打开菜单' })).toBeFocused();

  await page.getByRole('button', { name: '打开菜单' }).click();
  const reopenedDrawer = page.getByRole('dialog', { name: /生活倒影/ });
  await expect(reopenedDrawer.getByRole('button', { name: '关闭菜单' })).toBeFocused();
  await reopenedDrawer.getByRole('navigation', { name: '移动端导航' }).getByRole('link', { name: /搜索/ }).click();

  await expect(page).toHaveURL(/\/search\/?$/);
  await expect(page.locator('.mochi-companion__card')).toHaveCount(0);
  await expect(page.locator('.search-suggestions')).toBeVisible();
  await expect(page.locator('#main-content')).toBeFocused();

  await page.getByRole('searchbox', { name: '写下一点点线索' }).fill('Nuxt');
  await page.getByRole('button', { name: '出发寻星' }).click();
  await expect(page).toHaveURL(/\/search\?q=Nuxt(?:&|$)/);
  await expect(page.locator('.search-slip').first()).toContainText('Nuxt 4 上线前');
  await expect(page.locator('.search-highlight mark').first()).toContainText('Nuxt');

  const searchFilters = page.getByRole('navigation', { name: '搜索内容类型' });
  const articleFilter = searchFilters.getByRole('link', { name: /长文/ });
  await articleFilter.click();
  await expect(page).toHaveURL(/\/search\?q=Nuxt&kind=article/);
  await expect(articleFilter).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.search-slip')).toHaveCount(1);

  const recentSort = page.getByRole('navigation', { name: '搜索结果排序' }).getByRole('link', { name: '最近写下' });
  await recentSort.click();
  await expect(page).toHaveURL(/\/search\?q=Nuxt&kind=article&sort=recent/);
  await expect(recentSort).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.search-slip')).toHaveCount(1);

  const articleLink = page.locator('.search-slip__link').first();
  await expect(articleLink).toHaveAttribute('href', /\/article\//);
  await articleLink.click();
  await expect(page).toHaveURL(/\/article\/[^/?#]+$/);
  await expect(page.locator('article h1').first()).toBeVisible();
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\/article\//);
  await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article');
  const structuredData = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(structuredData.some((value) => value.includes('BlogPosting'))).toBe(true);
  await expect(page.locator('#main-content')).toBeFocused();
  await assertNoHorizontalOverflow(page);
  expect(consoleErrors).toEqual([]);
});

test('home layout avoids horizontal overflow across responsive widths', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.mochi-companion__orb')).toBeVisible();
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);

  for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await assertNoHorizontalOverflow(page);
    if (width <= 1024) await assertCompactHeaderTargets(page, width);
  }
});

test('mobile navigation remains clear with reduced motion enabled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  await page.locator('.mochi-companion__orb').click();
  await expect(page.locator('.mochi-companion__card')).toBeVisible();
  await page.getByRole('button', { name: '打开菜单' }).click();

  const drawer = page.getByRole('dialog', { name: /生活倒影/ });
  await expect(drawer).toBeVisible();
  await drawer.getByRole('navigation', { name: '移动端导航' }).getByRole('link', { name: /搜索/ }).click();

  await expect(page).toHaveURL(/\/search\/?$/);
  await expect(drawer).toHaveCount(0);
  await expect(page.locator('.mochi-companion__card')).toHaveCount(0);
  await expect(page.locator('.search-suggestions')).toBeVisible();
  await expect(page.locator('#main-content')).toBeFocused();
});

test('settings handoff keeps scroll locked and restores the settings trigger focus', async ({ page }) => {
  await page.goto('/');

  const body = page.locator('body');
  const settingsTrigger = page.getByRole('button', { name: '主题与设置' }).first();
  const companionCard = page.locator('.mochi-companion__card');
  await page.locator('.mochi-companion__orb').click();
  await expect(companionCard).toBeVisible();

  await page.getByRole('button', { name: '打开菜单' }).click();
  const drawer = page.getByRole('dialog', { name: /生活倒影/ });
  await expect(drawer).toBeVisible();
  await expect.poll(() => body.evaluate((element) => (element as HTMLElement).style.overflow)).toBe('hidden');

  await drawer.getByRole('button', { name: '主题与设置' }).click();
  const settings = page.getByRole('dialog', { name: '设置' });
  await expect(settings).toBeVisible();
  await expect(drawer).toHaveCount(0);
  await expect.poll(() => body.evaluate((element) => (element as HTMLElement).style.overflow)).toBe('hidden');

  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);
  await expect.poll(() => body.evaluate((element) => (element as HTMLElement).style.overflow)).toBe('');
  await expect(settingsTrigger).toBeFocused();
});


test('article bookmark stays readable across mobile and desktop widths', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/article/nuxt4-seo-checklist');

  const bookmark = page.locator('.waypoint');
  const disclosure = bookmark.locator('details');
  const summary = bookmark.locator('summary');
  await expect(bookmark).toBeVisible();
  await expect(bookmark).toHaveClass(/is-ready/);

  await summary.click();
  await expect(disclosure).toHaveAttribute('open', '');
  const chapter = bookmark.getByRole('navigation', { name: '文章章节', exact: true }).locator('a').nth(1);
  const headingId = await chapter.getAttribute('href');
  expect(headingId).toMatch(/^#.+/);
  await chapter.click();
  await expect.poll(() => page.evaluate(() => decodeURIComponent(location.hash))).toBe(decodeURIComponent(headingId!));
  await expect(page.locator(decodeURIComponent(headingId!))).toBeFocused();
  await expect(disclosure).not.toHaveAttribute('open', '');

  await page.setViewportSize({ width: 1360, height: 900 });
  await expect(bookmark).toBeVisible();
  const bounds = await page.evaluate(() => {
    const article = document.querySelector('.reading')?.getBoundingClientRect();
    const toc = document.querySelector('.waypoint')?.getBoundingClientRect();
    return article && toc ? { articleLeft: article.left, articleRight: article.right, tocLeft: toc.left, tocRight: toc.right } : null;
  });
  expect(bounds).not.toBeNull();
  expect(bounds!.tocLeft).toBeGreaterThanOrEqual(bounds!.articleLeft);
  expect(bounds!.tocRight).toBeLessThanOrEqual(bounds!.articleRight + 1);
  await assertNoHorizontalOverflow(page);
});

test('article revision star note is visible, linked and mobile-safe', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/article/nuxt4-seo-checklist');

  const revisionNote = page.locator('.reading__revisions');
  await expect(revisionNote).toBeVisible();
  await expect(revisionNote.getByRole('heading', { name: '这篇文章最近这样长大' })).toBeVisible();
  await expect(revisionNote).toContainText('补充 AI 搜索抓取');

  // A revision jump stays in this story; it must not discard an unfinished reply.
  await expect(page.locator('.site-shell')).toHaveClass(/site-shell--tools-ready/);
  await page.locator('#article-comments').scrollIntoViewIfNeeded();
  const commentDraft = page.locator('.article-comments').getByLabel('评论内容', { exact: true });
  const draftText = '去看看修订记录，回来还要接着写这封回信。';
  await commentDraft.fill(draftText);
  await expect(commentDraft).toHaveValue(draftText);

  const revisionLink = page.locator('.reading__revision-jump');
  await expect(revisionLink).toContainText('有修订');
  const href = await revisionLink.getAttribute('href');
  expect(href).toMatch(/^#revision-\d{4}-\d{2}-\d{2}$/);
  await revisionLink.click();
  await expect.poll(() => page.evaluate(() => decodeURIComponent(location.hash))).toBe(href);
  await expect(page.locator(href!)).toBeVisible();
  await expect(page.locator(href!)).toHaveCSS('outline-style', 'dashed');

  await assertNoHorizontalOverflow(page);
  const layout = await page.evaluate(() => {
    const note = document.querySelector('.reading__revisions')?.getBoundingClientRect();
    const body = document.querySelector('.reading__body')?.getBoundingClientRect();
    return note && body ? { noteBottom: note.bottom, bodyTop: body.top } : null;
  });
  expect(layout).not.toBeNull();
  expect(layout!.bodyTop).toBeGreaterThan(layout!.noteBottom);

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    if (colorScheme === 'dark') {
      await expect(page.locator('html')).toHaveClass(/bs-dark/);
    } else {
      await expect(page.locator('html')).not.toHaveClass(/bs-dark/);
    }
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await assertNoHorizontalOverflow(page);
      const dateFits = await revisionNote.locator('time').first().evaluate((date) => {
        const row = date.closest('li')!.getBoundingClientRect();
        const bounds = date.getBoundingClientRect();
        return bounds.left >= row.left && bounds.right <= row.right
          && bounds.height <= parseFloat(getComputedStyle(date).lineHeight) + 1;
      });
      expect(dateFits, `${colorScheme} revision date at ${width}px`).toBe(true);
      await expect(page.locator(href!)).toHaveCSS('outline-style', 'dashed');
      await expect(commentDraft).toHaveValue(draftText);
    }
  }
  await expect(commentDraft).toHaveValue(draftText);
});

test('older revision permalinks survive a newer note and match structured data', async ({ page, request }) => {
  const response = await request.get('/api/articles/nuxt4-seo-checklist');
  expect(response.ok()).toBe(true);
  const article = await response.json();
  const olderRevision = article.revisions[0];
  const newerRevision = { date: '2026-11-27', note: '用于验证历史修订链接的测试记录' };

  await page.route('**/api/articles/nuxt4-seo-checklist', (route) => route.fulfill({
    json: { ...article, updateTime: newerRevision.date, revisions: [newerRevision, olderRevision] },
  }));
  // Skip the optional server-extracted payload so client navigation loads the
  // API fixture above rather than the real article bundled in that payload.
  await page.route('**/article/nuxt4-seo-checklist/_payload.json*', (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/search?q=Nuxt');
  // This fixture exercises client navigation. Wait for a ClientOnly control,
  // otherwise an early click on the SSR link can load an unmocked HTML page.
  await expect(page.locator('.mochi-companion__orb')).toBeVisible();
  await page.locator('.search-slip__link').first().click();
  await expect(page).toHaveURL(/\/article\/nuxt4-seo-checklist$/);

  const revisionNote = page.locator('#article-revisions');
  await expect(revisionNote.locator('li')).toHaveCount(2);
  await expect(page.locator('.reading__revision-jump')).toHaveAttribute('href', '#revision-' + newerRevision.date);

  const olderAnchor = '#revision-' + olderRevision.date;
  await revisionNote.locator('a[href="' + olderAnchor + '"]').click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(olderAnchor);
  await expect(page.locator(olderAnchor)).toContainText(olderRevision.note);
  await expect(page.locator(olderAnchor)).toBeInViewport();
  await expect(page.locator(olderAnchor)).toHaveCSS('outline-style', 'dashed');

  const parts = await page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
    scripts.flatMap((script) => {
      const data = JSON.parse(script.textContent || '{}');
      const nodes = Array.isArray(data) ? data : data['@graph'] || [data];
      return nodes.filter((node: { '@type'?: string }) => node['@type'] === 'BlogPosting')
        .flatMap((node: { hasPart?: Array<{ url: string; '@id': string }> }) => node.hasPart || []);
    }),
  );
  expect(parts).toHaveLength(2);
  expect(parts[1].url).toBe(parts[1]['@id']);
  expect(new URL(parts[1].url).hash).toBe(olderAnchor);
  await assertNoHorizontalOverflow(page);
});
