import { expect, test, type Page, type Route } from '@playwright/test';

const slug = 'nuxt4-seo-checklist';
const corner = (page: Page) => page.locator('.article-comments');
const pages = (page: Page) => corner(page).locator('.comment-pages');
const turn = (page: Page) => pages(page).getByRole('button');
const draft = (page: Page) => corner(page).getByLabel('评论内容', { exact: true });
const roots = (page: Page) => corner(page).locator('.article-comments__list > .comment-note');
const tokenKey = (id: string) => 'blackstar-comment-token:' + slug + ':' + id;
const paper = (id: string, minute: number, parentId: string | null = null) => ({
  id, articleSlug: slug, parentId, name: '折纸旅人', text: '纸条 ' + id,
  createdAt: `2026-11-28T00:${String(minute).padStart(2, '0')}:00.000Z`, likeCount: 0,
});
const context = paper('paper-context', 1);
const recent = paper('paper-recent', 20);
const reply = paper('paper-reply', 21, context.id);
const older = paper('paper-older', 10);
const incoming = paper('paper-incoming', 22);
const cursor = 'opaque-cursor-for-older-papers';

const open = async (page: Page, initial = [context, recent, reply]) => {
  const gets: Route[] = [];
  const posts: Route[] = [];
  const deletes: Route[] = [];
  await page.addInitScript(({ key }) => localStorage.setItem(key, 'context-delete-token'), { key: tokenKey(context.id) });
  page.on('dialog', (dialog) => dialog.accept());
  await page.route('**/api/articles/' + slug + '/comments*', (route) => {
    const method = route.request().method();
    if (method === 'POST') { posts.push(route); return; }
    if (method === 'DELETE') { deletes.push(route); return; }
    if (new URL(route.request().url()).searchParams.has('before')) { gets.push(route); return; }
    return route.fulfill({ json: { comments: initial, shared: true, nextCursor: cursor } });
  });
  await page.goto('/article/' + slug);
  await page.locator('#article-comments').scrollIntoViewIfNeeded();
  await corner(page).waitFor({ state: 'visible' });
  await expect(roots(page)).toHaveCount(initial.filter((comment) => !comment.parentId).length);
  return { gets, posts, deletes };
};

test('older papers preserve their root context, draft and keyboard anchor with one bounded request', async ({ page }) => {
  const { gets } = await open(page);
  await expect(roots(page).filter({ hasText: context.text }).locator('.comment-note__replies')).toContainText(reply.text);
  await expect(corner(page).getByRole('heading', { name: /评论角落/ })).toContainText('已展开 3');
  await draft(page).fill('翻页时也要留着的草稿');
  await turn(page).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => gets.length).toBe(1);
  expect(new URL(gets[0].request().url()).searchParams.get('before')).toBe(cursor);
  await expect(turn(page)).toHaveAttribute('aria-busy', 'true');
  await expect(turn(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(turn(page)).toBeFocused();
  await turn(page).dispatchEvent('click');
  expect(gets).toHaveLength(1);
  await expect(corner(page).locator('button[type=submit]')).toBeEnabled();
  await gets[0].fulfill({ json: { comments: [context, older], shared: true, nextCursor: null } });
  await expect(roots(page)).toHaveCount(3);
  await expect(roots(page).locator('.comment-note__body > p')).toHaveText([context.text, older.text, recent.text]);
  await expect(draft(page)).toHaveValue('翻页时也要留着的草稿');
  await expect(turn(page)).toBeFocused();
  await expect(turn(page)).toHaveText(/已经翻到第一张/);
  await turn(page).dispatchEvent('click');
  expect(gets).toHaveLength(1);
  await expect(corner(page).getByRole('heading', { name: /评论角落/ })).toContainText('已展开 4');
});

test('failed or unavailable pages keep the cursor, reply target and existing papers for retry', async ({ page }) => {
  const { gets } = await open(page);
  await roots(page).filter({ hasText: recent.text }).getByRole('button', { name: '回复', exact: true }).click();
  await draft(page).fill('已经选好收信人的回信');
  await turn(page).click();
  await expect.poll(() => gets.length).toBe(1);
  await gets[0].fulfill({ status: 400, json: { statusMessage: 'page unavailable' } });
  await expect(pages(page)).toContainText('前面的纸条暂时没有接上');
  await expect(roots(page)).toHaveCount(2);
  await expect(draft(page)).toHaveValue('已经选好收信人的回信');
  await expect(corner(page).locator('.article-comments__reply')).toContainText(recent.text);
  await turn(page).click();
  await expect.poll(() => gets.length).toBe(2);
  await gets[1].fulfill({ json: { comments: [], shared: false, nextCursor: null } });
  await expect(pages(page)).toContainText('前面的纸条暂时没有接上');
  await expect(corner(page).locator('button[type=submit]')).toBeEnabled();
  await turn(page).click();
  await expect.poll(() => gets.length).toBe(3);
  expect(gets.every((route) => new URL(route.request().url()).searchParams.get('before') === cursor)).toBe(true);
  await gets[2].fulfill({ json: { comments: [context, older], shared: true, nextCursor: 'next-older-cursor' } });
  await expect(roots(page)).toHaveCount(3);
  await expect(pages(page)).not.toContainText('暂时没有接上');
  await expect(draft(page)).toHaveValue('已经选好收信人的回信');
  await turn(page).click();
  await expect.poll(() => gets.length).toBe(4);
  expect(new URL(gets[3].request().url()).searchParams.get('before')).toBe('next-older-cursor');
  await gets[3].fulfill({ json: { comments: [], shared: true, nextCursor: null } });
  await expect(turn(page)).toHaveText(/已经翻到第一张/);
});

test('a late page cannot restore a retracted root or hide its newly arrived replies', async ({ page }) => {
  const { gets, deletes } = await open(page);
  await turn(page).click();
  await expect.poll(() => gets.length).toBe(1);
  await roots(page).filter({ hasText: context.text }).getByRole('button', { name: '收回', exact: true }).click();
  await expect.poll(() => deletes.length).toBe(1);
  await deletes[0].fulfill({ json: { ok: true } });
  await expect(roots(page).filter({ hasText: context.text })).toHaveCount(0);
  const arrivingReply = paper('paper-arriving-reply', 11, context.id);
  await gets[0].fulfill({ json: { comments: [context, older, { ...arrivingReply, canReply: false }, { ...reply, canReply: false }], shared: true, nextCursor: null } });
  await expect(roots(page)).toHaveCount(4);
  await expect(roots(page).filter({ hasText: context.text })).toHaveCount(0);
  await expect(roots(page).locator('.comment-note__body > p')).toHaveText([older.text, arrivingReply.text, recent.text, reply.text]);
  await expect(corner(page).locator('.comment-note__replies > li')).toHaveCount(0);
  await expect(roots(page).filter({ hasText: arrivingReply.text }).getByRole('button', { name: '回复', exact: true })).toBeEnabled();
  await expect(roots(page).filter({ hasText: reply.text }).getByRole('button', { name: '回复', exact: true })).toBeEnabled();
  expect(await page.evaluate((key) => localStorage.getItem(key), tokenKey(context.id))).toBeNull();
});

test('retracting the last expanded paper still invites readers to the older pages', async ({ page }) => {
  const { gets, deletes } = await open(page, [context]);
  await roots(page).getByRole('button', { name: '收回', exact: true }).click();
  await expect.poll(() => deletes.length).toBe(1);
  await deletes[0].fulfill({ json: { ok: true } });
  await expect(roots(page)).toHaveCount(0);
  await expect(corner(page).locator('.article-comments__empty')).toContainText('还有更早的小纸条');
  await expect(corner(page).locator('.article-comments__empty')).not.toContainText('还没有回声');
  await turn(page).click();
  await expect.poll(() => gets.length).toBe(1);
  await gets[0].fulfill({ json: { comments: [older], shared: true, nextCursor: null } });
  await expect(roots(page)).toHaveCount(1);
  await expect(roots(page)).toContainText(older.text);
  await expect(corner(page).locator('.article-comments__empty')).toHaveCount(0);
});

for (const first of ['page', 'post']) {
  test('overlapping page and publish responses deduplicate one paper when ' + first + ' finishes first', async ({ page }) => {
    const { gets, posts } = await open(page);
    await turn(page).click();
    await expect.poll(() => gets.length).toBe(1);
    await draft(page).fill(incoming.text);
    await corner(page).locator('button[type=submit]').click();
    await expect.poll(() => posts.length).toBe(1);
    await draft(page).fill('继续写下一封');
    const finishPage = () => gets[0].fulfill({ json: { comments: [context, older, incoming], shared: true, nextCursor: null } });
    const finishPost = () => posts[0].fulfill({ json: { comment: incoming, deleteToken: 'incoming-delete-token' } });
    if (first === 'page') {
      await finishPage();
      await expect(roots(page).filter({ hasText: incoming.text })).toHaveCount(1);
      await finishPost();
    } else {
      await finishPost();
      await expect(roots(page).filter({ hasText: incoming.text })).toHaveCount(1);
      await finishPage();
    }
    await expect(turn(page)).toHaveAttribute('aria-busy', 'false');
    await expect(corner(page).locator('button[type=submit]')).toBeEnabled();
    await expect(roots(page)).toHaveCount(4);
    await expect(roots(page).filter({ hasText: incoming.text })).toHaveCount(1);
    await expect(draft(page)).toHaveValue('继续写下一封');
    await expect(draft(page)).toBeFocused();
    await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), tokenKey(incoming.id))).toBe('incoming-delete-token');
  });
}

test('page controls fit both themes, and gentle motion keeps the busy paper still', async ({ page }) => {
  const { gets } = await open(page);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await pages(page).evaluate((element) => {
        const box = element.getBoundingClientRect();
        return box.left >= 0 && box.right <= document.documentElement.clientWidth
          && [...element.children].every((child) => { const bounds = child.getBoundingClientRect(); return bounds.left >= box.left && bounds.right <= box.right; });
      })).toBe(true);
    }
  }
  await turn(page).click();
  await expect.poll(() => gets.length).toBe(1);
  const sheet = turn(page).locator('i').last();
  await expect(sheet).toHaveCSS('animation-name', /^comment-page-turn(?:-|$)/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(sheet).toHaveCSS('animation-name', 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => { document.documentElement.classList.add('bs-reduced-motion'); });
  expect(await sheet.evaluate((element) => [...element.getAnimations()].every((animation) => animation.effect?.getTiming().iterations !== Infinity))).toBe(true);
  await gets[0].fulfill({ json: { comments: [context, older], shared: true, nextCursor: null } });
});
