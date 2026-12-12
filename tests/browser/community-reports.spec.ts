import { expect, test, type Page, type Route } from '@playwright/test';

const slug = 'nuxt4-seo-checklist';
const comment = {
  id: 'community-note-a',
  articleSlug: slug,
  parentId: null,
  name: '折纸旅人',
  text: '想留在这里的一点回声。',
  createdAt: '2026-11-28T00:00:00.000Z',
  likeCount: 0,
};
const message = { id: 'community-message-a', name: '纸飞机旅人', text: '留在共享墙上的一句话', emoji: '✧', createdAt: '2026-11-28T00:00:00.000Z' };
const mockMessages = (page: Page, shared = true) => page.route('**/api/messages', (route) => route.fulfill({
  json: { messages: [message], shared },
}));

test('community guidelines render as an indexable destination with readable answers', async ({ page }) => {
  await page.goto('/community-guidelines');
  await expect(page).toHaveTitle(/社区小约定/);
  await expect(page.getByRole('heading', { level: 1, name: '社区小约定' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '四张放在桌边的小纸条' })).toBeVisible();
  const reportQuestion = page.locator('summary').filter({ hasText: '举报内容会公开吗？' });
  await reportQuestion.click();
  await expect(page.getByText('举报只供站主查看和处理，不会作为公开留言显示。')).toBeVisible();
  await expect(page.getByRole('link', { name: /去留言墙看看/ })).toHaveAttribute('href', '/message');
});

test('comment report sends only its target, selected reason and optional detail, then confirms accessibly', async ({ page }) => {
  const posts: Route[] = [];
  await page.route('**/api/articles/' + slug + '/comments*', (route) => route.fulfill({
    json: { comments: [comment], shared: true, nextCursor: null },
  }));
  await page.route('**/api/community/reports', (route) => {
    posts.push(route);
    return route.fulfill({ json: { ok: true } });
  });

  await page.goto('/article/' + slug);
  await page.locator('#article-comments').scrollIntoViewIfNeeded();
  const card = page.locator('.article-comments__list > .comment-note').filter({ hasText: comment.text });
  await card.getByRole('button', { name: '报告这条' }).click();
  const report = card.locator('.community-report');
  await expect(report.getByRole('group', { name: '这张纸条哪里需要照看？' })).toBeVisible();
  await expect(report.locator('input[type=radio]').first()).toBeFocused();
  await report.locator('input[type=radio][value=privacy]').check();
  await report.locator('textarea').fill('内容中出现了不应公开的联系方式。');
  await expect(report.locator('textarea')).toHaveAttribute('placeholder', /不要填写密码、联系方式/);
  await report.getByRole('button', { name: '悄悄递给站主' }).click();
  await expect.poll(() => posts.length).toBe(1);
  expect(posts[0].request().postDataJSON()).toEqual({
    targetKind: 'comment',
    targetId: comment.id,
    articleSlug: slug,
    reason: 'privacy',
    details: '内容中出现了不应公开的联系方式。',
  });
  await expect(report.locator('.community-report__feedback')).toContainText('谢谢你一起照看这片小角落');
  await expect(report.locator('.community-report__feedback')).toBeFocused();
  await expect(report.getByRole('button', { name: '报告这条' })).toHaveCount(0);
});

test('shared message reports can retry safely, preserving their reason and private draft', async ({ page }) => {
  const posts: Route[] = [];
  await page.setViewportSize({ width: 390, height: 320 });
  await mockMessages(page);
  await page.route('**/api/community/reports', (route) => { posts.push(route); });
  await page.goto('/message');
  const report = page.locator('.board__list > .note').filter({ hasText: message.text }).locator('.community-report');
  await report.getByRole('button', { name: '报告这条' }).click();
  await report.locator('input[value=spam]').check();
  await report.locator('textarea').fill('同一段广告连续出现。');
  const send = report.locator('button[type=submit]');
  await send.click();
  await expect.poll(() => posts.length).toBe(1);
  await expect(send).toBeDisabled();
  await expect(send).toHaveAttribute('aria-busy', 'true');
  await report.locator('form').dispatchEvent('submit');
  expect(posts).toHaveLength(1);
  await posts[0].fulfill({ status: 503, json: { statusMessage: 'try later' } });
  await expect(report.locator('.community-report__feedback')).toContainText('暂时没能递出去');
  await expect(report.locator('textarea')).toHaveValue('同一段广告连续出现。');
  await expect(report.locator('input[value=spam]')).toBeChecked();
  await expect.poll(async () => {
    const box = await report.locator('form').boundingBox();
    return Boolean(box && box.y >= 0 && box.y + box.height <= 320);
  }).toBe(true);
  await send.scrollIntoViewIfNeeded();
  await expect.poll(() => send.evaluate((button) => {
    const box = button.getBoundingClientRect();
    return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === button;
  })).toBe(true);
  await send.click();
  await expect.poll(() => posts.length).toBe(2);
  expect(posts[1].request().postDataJSON()).toEqual({ targetKind: 'message', targetId: message.id, reason: 'spam', details: '同一段广告连续出现。' });
  await posts[1].fulfill({ json: { ok: true } });
  await expect(report.locator('.community-report__feedback')).toContainText('收到啦');
});

test('device-only messages never expose a report action for a nonexistent server target', async ({ page }) => {
  await page.addInitScript((message) => localStorage.setItem('message-board-v1', JSON.stringify([message])), message);
  await mockMessages(page, false);
  await page.goto('/message');
  await expect(page.locator('.board__hint')).toContainText('只会留在这台浏览器里');
  await expect(page.locator('.board__list')).toContainText(message.text);
  await expect(page.locator('.board__list').getByRole('button', { name: '报告这条' })).toHaveCount(0);
});

test('Escape and cancel return to the paper without dropping a private draft', async ({ page }) => {
  await mockMessages(page);
  await page.goto('/message');
  const report = page.locator('.board__list > .note').filter({ hasText: message.text }).locator('.community-report');
  const trigger = report.getByRole('button', { name: '报告这条' });
  await trigger.click();
  await report.locator('input[value=other]').check();
  await report.locator('textarea').fill('还想继续写的说明');
  await page.keyboard.press('Escape');
  await expect(report.locator('form')).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(report.locator('textarea')).toHaveValue('还想继续写的说明');
  await expect(report.locator('input[value=other]')).toBeChecked();
  await report.getByRole('button', { name: '取消', exact: true }).click();
  await expect(trigger).toBeFocused();
});

test('report papers fit narrow and desktop viewports in dark and reduced motion settings', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('blackstar-theme', 'dark');
    localStorage.setItem('blackstar-motion', 'reduced');
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockMessages(page);
  await page.goto('/message');
  const report = page.locator('.board__list > .note').filter({ hasText: message.text }).locator('.community-report');
  await report.getByRole('button', { name: '报告这条' }).click();
  const panel = report.locator('form');
  await expect(panel).toHaveAttribute('popover', 'manual');
  for (const [width, height] of [[320, 320], [390, 844], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(async () => {
      const box = await panel.boundingBox();
      return Boolean(box && box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= height);
    }).toBe(true);
    await page.evaluate(() => window.scrollBy(0, 120));
    await expect.poll(() => panel.locator('textarea').evaluate((field) => {
      const box = field.getBoundingClientRect();
      return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === field;
    })).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await panel.locator('textarea').evaluate((field) => { field.style.height = '600px'; });
  await expect.poll(async () => {
    const box = await panel.boundingBox();
    return Boolean(box && box.y >= 0 && box.y + box.height <= 844);
  }).toBe(true);
  await panel.locator('textarea').evaluate((field) => { field.style.removeProperty('height'); });
  await expect(page.locator('html')).toHaveClass(/bs-dark/);
  // The shared accessibility rules use 0.01ms rather than literal zero to
  // preserve transition completion events throughout the application.
  await expect.poll(() => panel.evaluate((element) => getComputedStyle(element).transitionDuration.split(',').every((duration) => {
    const seconds = parseFloat(duration) / (duration.trim().endsWith('ms') ? 1000 : 1);
    return seconds <= 0.00001;
  }))).toBe(true);
  await panel.screenshot({ path: 'test-results/community-report-mobile-dark.png' });
  await page.goto('/community-guidelines');
  await expect(page.locator(':popover-open')).toHaveCount(0);
  await expect(page.locator('.guidelines__orbit')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.guidelines__report-mochi')).toHaveCSS('animation-name', 'none');
  await page.screenshot({ path: 'test-results/community-guidelines-mobile-dark.png', fullPage: true });
});
