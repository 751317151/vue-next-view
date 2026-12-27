import { expect, test, type Page, type Route } from '@playwright/test';

const slug = 'nuxt4-seo-checklist';
const endpoint = '**/api/articles/' + slug + '/comments';
const tokenKey = (id: string) => 'blackstar-comment-token:' + slug + ':' + id;
const comments = [
  { id: 'comment-root-a', parentId: null, name: '折纸旅人', text: '读完以后想留在这里的一点回声' },
  { id: 'comment-root-b', parentId: null, name: '星笺旅人', text: '第二封独立的小信' },
  { id: 'comment-reply-c', parentId: 'comment-root-a', name: '回信旅人', text: '接住这句温柔的话' },
  { id: 'comment-reply-d', parentId: 'comment-root-a', name: '路过的朋友', text: '别人的回信也值得留下' },
].map((comment) => ({ ...comment, articleSlug: slug, createdAt: '2026-11-28T00:00:00Z', likeCount: 0 }));
const corner = (page: Page) => page.locator('.article-comments');
const note = (page: Page, index: number) => corner(page).locator('.article-comments__list > .comment-note').filter({ hasText: comments[index].text });
const removeButton = (page: Page, index: number) => index < 2
  ? note(page, index).locator('.comment-note__body > footer').getByRole('button', { name: /收回/ })
  : corner(page).locator('.comment-note__replies > li').filter({ hasText: comments[index].text }).getByRole('button', { name: /收回/ });
const draft = (page: Page) => corner(page).getByLabel('评论内容', { exact: true });
const send = (page: Page) => corner(page).locator('button[type="submit"]');
const feedback = (page: Page) => corner(page).getByRole('status');
const readToken = (page: Page, id: string) => page.evaluate((key) => localStorage.getItem(key), tokenKey(id));

interface CommentWindow extends Window {
  __commentProbe: { documentId: string; visualTimers: () => number };
  __commentLeave?: { before: number[]; after?: number[] };
}
const openComments = async (page: Page, options: { holdGet?: boolean } = {}) => {
  await page.addInitScript(({ slug, ids }) => {
    for (const id of ids) localStorage.setItem('blackstar-comment-token:' + slug + ':' + id, 'token-' + id);
    const schedule = window.setTimeout.bind(window);
    const cancel = window.clearTimeout.bind(window);
    const timers = new Set<number>();
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) => {
      if (typeof handler !== 'function') return schedule(handler, delay, ...args);
      let id = 0;
      id = schedule(() => { timers.delete(id); handler(...args); }, delay);
      if (delay === 2600) timers.add(id);
      return id;
    }) as typeof window.setTimeout;
    window.clearTimeout = (id) => { if (id) timers.delete(id); cancel(id); };
    (window as unknown as CommentWindow).__commentProbe = { documentId: Math.random().toString(36), visualTimers: () => timers.size };
  }, { slug, ids: comments.slice(0, 3).map((comment) => comment.id) });
  page.on('dialog', (dialog) => dialog.accept());
  const gets: Route[] = [];
  const posts: Route[] = [];
  const deletes: Route[] = [];
  await page.route(endpoint, (route) => {
    const method = route.request().method();
    if (method === 'POST') { posts.push(route); return; }
    if (method === 'DELETE') { deletes.push(route); return; }
    gets.push(route);
    if (!options.holdGet) return route.fulfill({ json: { comments, shared: true } });
  });
  await page.goto('/article/' + slug);
  // Comments are a near-viewport island; wake them before transaction checks.
  await page.locator('#article-comments').scrollIntoViewIfNeeded();
  await corner(page).waitFor({ state: 'visible' });
  await expect.poll(() => gets.length).toBe(1);
  if (!options.holdGet) await expect(corner(page).locator('.article-comments__list > .comment-note')).toHaveCount(2);
  return { gets, posts, deletes };
};
const publish = (route: Route, overrides: Record<string, unknown> = {}) => {
  const body = route.request().postDataJSON();
  return route.fulfill({ json: {
    comment: { ...comments[0], ...body, id: 'comment-new', ...overrides },
    deleteToken: 'token-new',
  } });
};

test('the comment corner wakes near the end of the story instead of joining the opening bundle', async ({ page }) => {
  const gets: Route[] = [];
  await page.route(endpoint, (route) => {
    gets.push(route);
    return route.fulfill({ json: { comments, shared: true, nextCursor: null } });
  });
  await page.goto('/article/' + slug, { waitUntil: 'domcontentloaded' });
  const gate = page.locator('#article-comments');
  await expect(gate).toContainText('评论角落的信笺');
  expect(gets).toHaveLength(0);

  await gate.scrollIntoViewIfNeeded();
  await expect(corner(page)).toBeVisible();
  await expect.poll(() => gets.length).toBe(1);
  await expect(corner(page).locator('.article-comments__list > .comment-note')).toHaveCount(2);
});

test('reply composer sends its root, focuses the draft and can cancel without losing text', async ({ page }) => {
  const { posts } = await openComments(page);
  await note(page, 0).getByRole('button', { name: '回复', exact: true }).click();
  await expect(corner(page).locator('.article-comments__reply')).toContainText('回信给 @折纸旅人');
  await expect(draft(page)).toBeFocused();
  await draft(page).fill('这是一封写给原评论的回信');
  await send(page).click();
  await expect.poll(() => posts.length).toBe(1);
  expect(posts[0].request().postDataJSON()).toMatchObject({ parentId: comments[0].id, text: '这是一封写给原评论的回信' });
  await publish(posts[0]);
  await expect(note(page, 0).locator('.comment-note__replies')).toContainText('这是一封写给原评论的回信');
  await expect(draft(page)).toHaveValue('');
  await expect(corner(page).locator('.article-comments__reply')).toHaveCount(0);
  await note(page, 1).getByRole('button', { name: '回复', exact: true }).click();
  await draft(page).fill('取消目标也会保留的草稿');
  await corner(page).getByRole('button', { name: '取消回复' }).click();
  await expect(draft(page)).toBeFocused();
  await expect(draft(page)).toHaveValue('取消目标也会保留的草稿');
  await send(page).click();
  await expect.poll(() => posts.length).toBe(2);
  expect(posts[1].request().postDataJSON().parentId).toBeNull();
  await publish(posts[1], { id: 'comment-new-root' });
});

test('display-promoted replies cannot receive replies and a fresh page reconnects restored roots', async ({ page }) => {
  const { gets } = await openComments(page, { holdGet: true });
  await gets[0].fulfill({ json: { comments: [
    { ...comments[1], canReply: true },
    { ...comments[2], parentId: null, canReply: false },
  ], shared: true } });
  const independentReply = corner(page).locator('.article-comments__list > .comment-note').filter({ hasText: comments[2].text });
  await expect(independentReply).toBeVisible();
  await expect(independentReply.getByRole('button', { name: '回复', exact: true })).toHaveCount(0);
  await expect(independentReply.getByRole('button', { name: '收回', exact: true })).toBeVisible();
  await expect(note(page, 1).getByRole('button', { name: '回复', exact: true })).toBeEnabled();
  await page.reload();
  await page.locator('#article-comments').scrollIntoViewIfNeeded();
  await corner(page).waitFor({ state: 'visible' });
  await expect.poll(() => gets.length).toBe(2);
  await gets[1].fulfill({ json: { comments: comments.map((comment) => ({ ...comment, canReply: comment.parentId === null })), shared: true } });
  await expect(note(page, 0).locator('.comment-note__replies')).toContainText(comments[2].text);
  await expect(note(page, 0).getByRole('button', { name: '回复', exact: true })).toBeEnabled();
  await expect(corner(page).locator('.article-comments__list > .comment-note')).toHaveCount(2);
});

test('initial loading and retry protect the list from an early publish', async ({ page }) => {
  const { gets, posts } = await openComments(page, { holdGet: true });
  await draft(page).fill('评论连上以后再递出');
  await expect(send(page)).toBeDisabled();
  await corner(page).locator('form').dispatchEvent('submit');
  expect(posts).toHaveLength(0);
  await gets[0].fulfill({ status: 503, json: { statusMessage: 'temporary' } });
  // ofetch retries a transient GET once before exposing its recoverable error.
  await expect.poll(() => gets.length).toBe(2);
  await gets[1].fulfill({ status: 503, json: { statusMessage: 'temporary' } });
  await expect(feedback(page)).toContainText('暂时没有接上');
  await expect(send(page)).toBeDisabled();
  await corner(page).getByRole('button', { name: '重新接通' }).click();
  await expect.poll(() => gets.length).toBe(3);
  await gets[2].fulfill({ json: { comments, shared: true } });
  await expect(send(page)).toBeEnabled();
  await send(page).click();
  await expect.poll(() => posts.length).toBe(1);
  await publish(posts[0]);
  await expect(corner(page).locator('.article-comments__list > .comment-note')).toHaveCount(3);
});

test('publishing is guarded and leaves the next draft and reply target intact', async ({ page }) => {
  const { posts } = await openComments(page);
  await draft(page).fill('先递出的那封信');
  await send(page).click();
  await expect.poll(() => posts.length).toBe(1);
  await expect(send(page)).toBeDisabled();
  await expect(send(page)).toHaveAttribute('aria-busy', 'true');
  await corner(page).locator('form').dispatchEvent('submit');
  await note(page, 1).getByRole('button', { name: '回复', exact: true }).click();
  await draft(page).fill('等待时新写给星笺旅人的回信');
  await publish(posts[0]);
  await expect(send(page)).toBeEnabled();
  expect(posts).toHaveLength(1);
  await expect(draft(page)).toHaveValue('等待时新写给星笺旅人的回信');
  await expect(corner(page).locator('.article-comments__reply')).toContainText('星笺旅人');
  await send(page).click();
  await expect.poll(() => posts.length).toBe(2);
  expect(posts[1].request().postDataJSON().parentId).toBe(comments[1].id);
  await publish(posts[1], { id: 'comment-next' });
});

test('publish failures stay visible after an earlier success and preserve the reply draft', async ({ page }) => {
  const { posts } = await openComments(page);
  await draft(page).fill('先发布成功的一句');
  await send(page).click();
  await expect.poll(() => posts.length).toBe(1);
  await publish(posts[0]);
  await expect(feedback(page)).toContainText('评论已经贴好');
  await note(page, 0).getByRole('button', { name: '回复', exact: true }).click();
  await draft(page).fill('失败后可以继续投递的回信');
  await send(page).click();
  await expect.poll(() => posts.length).toBe(2);
  await posts[1].fulfill({ status: 400, json: { statusMessage: '原评论暂时没有接好，请重试' } });
  await expect(feedback(page)).toContainText('原评论暂时没有接好');
  await expect(feedback(page)).not.toContainText('已经贴好');
  await expect(draft(page)).toHaveValue('失败后可以继续投递的回信');
  await expect(corner(page).locator('.article-comments__reply')).toContainText('折纸旅人');
});

test('root retraction starts immediately, guards duplicates and preserves every reply', async ({ page }) => {
  const { gets, deletes } = await openComments(page, { holdGet: true });
  await gets[0].fulfill({ json: { comments: comments.map((comment) => ({ ...comment, canReply: comment.parentId === null })), shared: true } });
  await expect(note(page, 0)).toBeVisible();
  const button = removeButton(page, 0);
  await button.focus();
  await button.click();
  await expect.poll(() => deletes.length).toBe(1);
  await expect(button).toBeDisabled();
  await expect(button).toHaveAttribute('aria-busy', 'true');
  await expect(note(page, 0)).toHaveCSS('opacity', '1');
  await expect(note(page, 0)).toContainText(comments[3].text);
  await button.dispatchEvent('click');
  expect(deletes[0].request().postDataJSON()).toEqual({ id: comments[0].id, token: 'token-' + comments[0].id });
  await deletes[0].fulfill({ json: { ok: true } });
  await expect(note(page, 0)).toHaveCount(0);
  await expect(corner(page).locator('.article-comments__list > .comment-note')).toHaveCount(3);
  await expect(corner(page).locator('.comment-note__replies > li')).toHaveCount(0);
  await expect(corner(page).locator('.article-comments__list > .comment-note').filter({ hasText: comments[2].text }).getByRole('button', { name: '回复', exact: true })).toBeEnabled();
  await expect(feedback(page)).toContainText('大家的回复留在评论角落');
  await expect(corner(page).getByRole('heading', { name: /评论角落/ })).toBeFocused();
  expect(await readToken(page, comments[0].id)).toBeNull();
  expect(await readToken(page, comments[2].id)).toBe('token-' + comments[2].id);
  expect(deletes).toHaveLength(1);
});

test('parallel retractions recover independently and keep tokens, text and new-draft focus', async ({ page }) => {
  const { deletes } = await openComments(page);
  await removeButton(page, 2).click();
  await removeButton(page, 1).click();
  await expect.poll(() => deletes.length).toBe(2);
  await deletes[0].fulfill({ status: 403, json: { statusMessage: '纸条没有收好，请再试一次' } });
  await expect(removeButton(page, 2)).toBeEnabled();
  await expect(feedback(page)).toContainText('纸条没有收好');
  await draft(page).fill('另一封请求等待时的新草稿');
  await deletes[1].fulfill({ json: { ok: true } });
  await expect(note(page, 1)).toHaveCount(0);
  await expect(draft(page)).toBeFocused();
  await expect(feedback(page)).toContainText('纸条没有收好');
  expect(await readToken(page, comments[2].id)).toBe('token-' + comments[2].id);
  expect(await readToken(page, comments[1].id)).toBeNull();
  await removeButton(page, 2).click();
  await expect.poll(() => deletes.length).toBe(3);
  await deletes[2].fulfill({ json: { ok: true } });
  await expect(corner(page).locator('.comment-note__replies')).not.toContainText(comments[2].text);
  await expect(draft(page)).toHaveValue('另一封请求等待时的新草稿');
  expect(await readToken(page, comments[2].id)).toBeNull();
});

test('a lost local token never announces a successful retraction', async ({ page }) => {
  const { deletes } = await openComments(page);
  await page.evaluate((key) => localStorage.removeItem(key), tokenKey(comments[0].id));
  await removeButton(page, 0).click();
  await expect(feedback(page)).toContainText('收回凭证不见了');
  await expect(feedback(page)).not.toContainText('已经收回');
  await expect(note(page, 0)).toContainText(comments[0].text);
  expect(deletes).toHaveLength(0);
});

test('a successful HTTP response without retraction confirmation keeps the paper and token', async ({ page }) => {
  const { deletes } = await openComments(page);
  await removeButton(page, 0).click();
  await expect.poll(() => deletes.length).toBe(1);
  await deletes[0].fulfill({ json: { ok: false } });
  await expect(feedback(page)).toContainText('还收不回来');
  await expect(feedback(page)).not.toContainText('已经收回');
  await expect(note(page, 0)).toContainText(comments[0].text);
  await expect(removeButton(page, 0)).toBeEnabled();
  expect(await readToken(page, comments[0].id)).toBe('token-' + comments[0].id);
});

test('a non-first root and an indented reply leave from their own paper bounds', async ({ page }) => {
  const { deletes } = await openComments(page);
  for (const index of [1, 2]) {
    const button = removeButton(page, index);
    await button.click();
    await expect.poll(() => deletes.length).toBe(index === 1 ? 1 : 2);
    // A tap can still be lifting the parent note. Measure the reply's exit
    // only once its containing block has finished that independent transform.
    await expect.poll(() => button.evaluate((element) => element.closest('.comment-note')!
      .getAnimations().some((animation) => animation.pending || animation.playState === 'running'))).toBe(false);
    await button.evaluate((element) => {
      const paper = element.closest('li') as HTMLElement;
      const list = paper.parentElement!;
      const measure = () => [paper.offsetTop, paper.offsetLeft, paper.offsetWidth, list.getBoundingClientRect().top + window.scrollY];
      const state = { before: measure(), after: undefined as number[] | undefined };
      (window as unknown as CommentWindow).__commentLeave = state;
      const observer = new MutationObserver(() => {
        if (!paper.classList.contains('comment-thread-leave-active')) return;
        observer.disconnect();
        requestAnimationFrame(() => { state.after = measure(); });
      });
      observer.observe(paper, { attributes: true, attributeFilter: ['class'] });
    });
    await deletes.at(-1)!.fulfill({ json: { ok: true } });
    await expect.poll(() => page.evaluate(() => Boolean((window as unknown as CommentWindow).__commentLeave?.after))).toBe(true);
    const bounds = await page.evaluate(() => (window as unknown as CommentWindow).__commentLeave!);
    expect(index === 1 ? bounds.before[0] : bounds.before[1]).toBeGreaterThan(0);
    bounds.before.forEach((before, coordinate) => expect(Math.abs(bounds.after![coordinate] - before)).toBeLessThanOrEqual(1));
  }
});

test('comment fields stay inside the paper at phone and desktop widths in both themes', async ({ page }) => {
  await openComments(page);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const fits = await corner(page).locator('form').evaluate((form) => {
        const box = form.getBoundingClientRect();
        const style = getComputedStyle(form);
        return [...form.querySelectorAll('input, textarea')].every((field) => {
          const bounds = field.getBoundingClientRect();
          return bounds.left >= box.left + parseFloat(style.paddingLeft) - 1
            && bounds.right <= box.right - parseFloat(style.paddingRight) + 1;
        });
      });
      expect(fits, colorScheme + ' comment fields at ' + width + 'px').toBe(true);
    }
  }
});

test('a delayed reply stays visible when its original root is retracted', async ({ page }) => {
  const { posts, deletes } = await openComments(page);
  await note(page, 0).getByRole('button', { name: '回复', exact: true }).click();
  await draft(page).fill('已经寄出、稍后抵达的回信');
  await send(page).click();
  await expect.poll(() => posts.length).toBe(1);
  await removeButton(page, 0).click();
  await expect.poll(() => deletes.length).toBe(1);
  await deletes[0].fulfill({ json: { ok: true } });
  await expect(note(page, 0)).toHaveCount(0);
  await publish(posts[0], { canReply: false });
  const arrivingReply = corner(page).locator('.article-comments__list > .comment-note').filter({ hasText: '已经寄出、稍后抵达的回信' });
  await expect(arrivingReply).toHaveCount(1);
  await expect(arrivingReply.getByRole('button', { name: '回复', exact: true })).toBeEnabled();
  expect(await readToken(page, 'comment-new')).toBe('token-new');
});

for (const method of ['POST', 'DELETE']) {
  test('late ' + method + ' response finishes token ownership without old-page visual timers', async ({ page }) => {
    const { posts, deletes } = await openComments(page);
    const initialDocument = await page.evaluate(() => (window as unknown as CommentWindow).__commentProbe.documentId);
    if (method === 'POST') { await draft(page).fill('离开以后也要妥善保存的信'); await send(page).click(); }
    else await removeButton(page, 1).click();
    const pending = method === 'POST' ? posts : deletes;
    await expect.poll(() => pending.length).toBe(1);
    await Promise.all([
      page.waitForURL((url) => url.pathname === '/archive'),
      page.getByRole('navigation', { name: '页脚导航' }).getByRole('link', { name: '归档', exact: true }).click(),
    ]);
    await expect(corner(page)).toHaveCount(0);
    if (method === 'POST') {
      await publish(pending[0]);
      await expect.poll(() => readToken(page, 'comment-new')).toBe('token-new');
    } else {
      await pending[0].fulfill({ json: { ok: true } });
      await expect.poll(() => readToken(page, comments[1].id)).toBeNull();
    }
    const probe = await page.evaluate(() => {
      const probe = (window as unknown as CommentWindow).__commentProbe;
      return { documentId: probe.documentId, visualTimers: probe.visualTimers() };
    });
    expect(probe).toEqual({ documentId: initialDocument, visualTimers: 0 });
  });
}
