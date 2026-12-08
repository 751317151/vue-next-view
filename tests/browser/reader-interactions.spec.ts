import { expect, test, type Page, type Route } from '@playwright/test';
import type { ExploreMood, ExploreOptions, PublicExplorePage } from '../../src/types/explore';

interface InteractionWindow extends Window {
  __interactionProbe: {
    pendingDraws: () => number;
    releaseDraws: () => void;
    visualTimers: () => number;
    documentId: string;
  };
  __noteLeave?: {
    before: { top: number; left: number; width: number; listTop: number };
    after?: { top: number; left: number; width: number; listTop: number };
  };
}

const installProbe = async (page: Page) => {
  await page.addInitScript(() => {
    const schedule = window.setTimeout.bind(window);
    const cancel = window.clearTimeout.bind(window);
    const held = new Map<number, () => void>();
    const visuals = new Set<number>();
    window.setTimeout = ((handler: TimerHandler, delay?: number, ...args: unknown[]) => {
      if (typeof handler !== 'function') return schedule(handler, delay, ...args);
      let id = 0;
      const run = () => { held.delete(id); visuals.delete(id); handler(...args); };
      // Hold only the decorative beat so a transaction delayed by animation
      // fails deterministically, without measuring a wall-clock threshold.
      id = schedule(run, delay === 260 ? 60_000 : delay);
      if (delay === 260) held.set(id, run);
      if (delay === 2200 || delay === 2600 || delay === 3600) visuals.add(id);
      return id;
    }) as typeof window.setTimeout;
    window.clearTimeout = (id) => { if (id) { held.delete(id); visuals.delete(id); } cancel(id); };
    (window as unknown as InteractionWindow).__interactionProbe = {
      pendingDraws: () => held.size,
      releaseDraws() { for (const [id, run] of [...held]) { cancel(id); run(); } },
      visualTimers: () => visuals.size,
      documentId: Math.random().toString(36),
    };
    Math.random = () => .01;
  });
};
const drawCount = (page: Page) => page.evaluate(() => (window as unknown as InteractionWindow).__interactionProbe.pendingDraws());
const releaseDraws = (page: Page) => page.evaluate(() => (window as unknown as InteractionWindow).__interactionProbe.releaseDraws());
const visualCount = (page: Page) => page.evaluate(() => (window as unknown as InteractionWindow).__interactionProbe.visualTimers());
const documentId = (page: Page) => page.evaluate(() => (window as unknown as InteractionWindow).__interactionProbe.documentId);
const navigate = async (page: Page, name: RegExp) => {
  // A longer writing desk can leave the floating header tucked after the
  // previous control scrolls into view. Reveal it with the same upward
  // movement a reader uses; keep native clicks and client navigation.
  await page.mouse.move(4, 100);
  await page.mouse.wheel(0, -160);
  await expect(page.locator('.site-shell__header')).not.toHaveClass(/is-tucked/);
  await page.getByRole('button', { name: '打开菜单' }).click();
  const link = page.getByRole('navigation', { name: '移动端导航' }).getByRole('link', { name });
  const href = await link.getAttribute('href');
  if (!href) throw new Error('Navigation link has no destination');
  // Client navigation loads a real route chunk before the fixture can render.
  // Wait for both the URL and the old message component to leave. A committed
  // URL can precede Suspense/transition unmounting; late-response assertions
  // must target a disposed writing session, not the still-visible old page.
  await Promise.all([
    page.waitForURL((url) => url.pathname.replace(/\/$/, '') === href.replace(/\/$/, '')),
    link.click(),
  ]);
  await expect(page.locator('.message-page')).toHaveCount(0);
};

const stories = [
  ['old-tech', '旧年的技术风铃', '2023-06-01', '前端手记'],
  ['new-tech', '今年的技术星笺', '2026-06-01', '前端手记'],
  ['new-life', '今年的慢生活', '2026-07-01', '生活手记'],
  ['old-life', '旧年的慢生活', '2023-07-01', '生活手记'],
].map(([slug, articleTitle, createTime, category], index) => ({
  id: index + 101, slug, articleTitle, createTime, updateTime: createTime, category,
  articleCover: '', tags: category === '前端手记' ? ['Nuxt'] : ['日常'],
  summary: '只用于本机浏览器回归的故事夹具。', excerpt: '筛选与抽签应指向同一片星空。',
  wordCount: 100, readingMinutes: 1,
}));
const exploreMoods: ExploreMood[] = ['all', 'quiet', 'curious', 'brave'];
const exploreOptions = (url: string): ExploreOptions => {
  const params = new URL(url).searchParams;
  const mood = params.get('mood') as ExploreMood;
  return { mood: exploreMoods.includes(mood) ? mood : 'all', category: params.get('category') || '', year: params.get('year') || '', page: 1 };
};
const matchingStories = (options: ExploreOptions) => stories.filter((story) => {
  const moodMatches = options.mood === 'all' || (options.mood === 'quiet' && story.category === '生活手记')
    || (options.mood === 'curious' && story.category === '前端手记');
  return moodMatches && (!options.category || story.category === options.category) && (!options.year || story.createTime.startsWith(options.year));
});
const exploreFixture = (url: string): PublicExplorePage => {
  const options = exploreOptions(url);
  const items = matchingStories(options);
  return {
    items, total: items.length, totalAll: stories.length, page: 1, pageSize: 12,
    totalPages: items.length ? 1 : 0, options, selectedStar: '',
    facets: {
      moods: exploreMoods.map((mood) => ({ mood, count: matchingStories({ ...options, mood }).length })),
      categories: ['前端手记', '生活手记'].map((name) => ({ name, count: matchingStories({ ...options, category: name }).length })),
      years: ['2026', '2023'].map((year) => ({ year, count: matchingStories({ ...options, year }).length })),
    },
  };
};
const openExplore = async (page: Page) => {
  await installProbe(page);
  await page.route('**/api/messages', (route) => route.fulfill({ json: { messages: [], shared: false } }));
  await page.route(/\/api\/explore(?:\?|$)/, (route) => route.fulfill({ json: exploreFixture(route.request().url()) }));
  await page.route(/\/api\/explore\/draw(?:\?|$)/, (route) => {
    const options = exploreOptions(route.request().url());
    const pool = matchingStories(options);
    return route.fulfill({ json: { item: pool[0] || null, total: pool.length, options } });
  });
  // Real client navigation keeps the interaction fixture separate from SSR.
  await page.goto('/message');
  await page.locator('.letter-desk[data-ready="true"]').waitFor({ state: 'attached' });
  await expect(page.locator('.mochi-companion__orb')).toBeVisible();
  await navigate(page, /灵感漫游/);
  await expect(page).toHaveURL((url) => url.pathname === '/explore');
  await expect(page.locator('.explore__result')).toHaveCount(4);
};
const drawButton = (page: Page) => page.getByRole('button', { name: /替我摇一封|正在听风铃/ });
const yearLink = (page: Page, year: string) => page.getByRole('navigation', { name: '按年份筛选', exact: true }).getByRole('link').filter({ hasText: year });
const techLink = (page: Page) => page.getByRole('navigation', { name: '按分类筛选', exact: true }).getByRole('link', { name: /前端手记/ });
const exploreMoodLink = (page: Page, mood: RegExp) => page.getByRole('navigation', { name: '按心情挑选', exact: true }).getByRole('link', { name: mood });

test('surprise draws use the visible year, category and mood intersection', async ({ page }) => {
  await openExplore(page);
  await yearLink(page, '2026').click();
  await techLink(page).click();
  await exploreMoodLink(page, /想学点东西/).click();
  await expect(page.locator('.explore__result')).toHaveCount(1);
  await drawButton(page).click();
  await releaseDraws(page);
  await expect(page.locator('.atlas__letter h2')).toHaveText('今年的技术星笺');
  await expect(page.locator('.atlas__letter a')).toHaveAttribute('href', '/article/new-tech');
  await expect(yearLink(page, '2026')).toHaveAttribute('aria-current', 'page');
  await expect(techLink(page)).toHaveAttribute('aria-current', 'page');
});

test('changing a year, category or mood cancels the old draw beat', async ({ page }) => {
  await openExplore(page);
  for (const change of [
    () => yearLink(page, '2026').click(),
    () => techLink(page).click(),
    () => exploreMoodLink(page, /想学点东西/).click(),
  ]) {
    const reset = page.getByRole('link', { name: '收起筛选 ↺' });
    if (await reset.count()) {
      await reset.click();
      await expect(page.locator('.explore__result')).toHaveCount(4);
    }
    await drawButton(page).click();
    await expect.poll(() => drawCount(page)).toBe(1);
    await change();
    await expect.poll(() => drawCount(page)).toBe(0);
    await expect(drawButton(page)).toBeEnabled();
    await expect(drawButton(page)).toHaveAttribute('aria-busy', 'false');
    await releaseDraws(page);
    await expect(page.locator('.atlas__letter')).toHaveCount(0);
  }
});

test('empty intersections disable drawing and reset brings the stories back', async ({ page }) => {
  await openExplore(page);
  await techLink(page).click();
  await exploreMoodLink(page, /想安静一点/).click();
  await expect(page.locator('.explore__result')).toHaveCount(0);
  await expect(drawButton(page)).toBeDisabled();
  await expect(page.locator('.atlas__empty')).toContainText('这一片天区，暂时很安静。');
  await page.getByRole('link', { name: '收起筛选 ↺' }).click();
  await expect(page.locator('.explore__result')).toHaveCount(4);
  await expect(drawButton(page)).toBeEnabled();
  await expect(yearLink(page, '所有年份')).toHaveAttribute('aria-current', 'page');
});

for (const preference of ['system', 'site']) {
  test(preference + ' gentle preference reveals the letter without an artificial draw delay', async ({ page }) => {
    if (preference === 'system') await page.emulateMedia({ reducedMotion: 'reduce' });
    else await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'reduced'));
    await openExplore(page);
    await yearLink(page, '2026').click();
    await techLink(page).click();
    await drawButton(page).click();
    await expect(page.locator('.atlas__letter h2')).toHaveText('今年的技术星笺');
    expect(await drawCount(page)).toBe(0);
  });
}

const notes = ['第一张测试便利贴', '第二张测试便利贴', '路过的别人的便利贴'].map((text, index) => ({
  id: 'reader-note-' + index, text, name: ['纸条甲', '纸条乙', '路过的旅人'][index],
  emoji: ['🌸', '🌙', '🍵'][index], createdAt: '2026-11-28T00:00:00Z',
}));
const note = (page: Page, index: number) => page.locator('.note').filter({ hasText: notes[index].text });
const readTokens = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('message-board-tokens-v1') || '{}') as Record<string, string>);
const openSharedWall = async (page: Page) => {
  await installProbe(page);
  await page.addInitScript(() => localStorage.setItem('message-board-tokens-v1', JSON.stringify({
    'reader-note-0': 'test-token-a', 'reader-note-1': 'test-token-b',
  })));
  const deletes: Route[] = [];
  const posts: Route[] = [];
  await page.route('**/api/messages', (route) => {
    if (route.request().method() === 'DELETE') { deletes.push(route); return; }
    if (route.request().method() === 'POST') { posts.push(route); return; }
    return route.fulfill({ json: { messages: notes, shared: true } });
  });
  await page.goto('/message');
  await page.locator('.letter-desk[data-ready="true"]').waitFor({ state: 'attached' });
  await expect(page.locator('.note')).toHaveCount(3);
  return { deletes, posts };
};

test('retraction starts before animation, stays readable and sends one request per note', async ({ page }) => {
  const { deletes } = await openSharedWall(page);
  const row = note(page, 0);
  const remove = row.locator('.note__remove');
  await remove.focus();
  await remove.click();
  await expect.poll(() => deletes.length).toBe(1);
  await expect(remove).toBeDisabled();
  await expect(remove).toHaveAttribute('aria-busy', 'true');
  await expect(row).toHaveCSS('opacity', '1');
  await expect(row).toContainText('正在收回');
  await remove.dispatchEvent('click');
  await remove.dispatchEvent('click');
  expect(await drawCount(page)).toBe(0);
  expect(deletes[0].request().postDataJSON()).toEqual({ id: notes[0].id, token: 'test-token-a' });
  await deletes[0].fulfill({ json: { ok: true } });
  await expect(row).toHaveCount(0);
  await expect(page.locator('.board__head h2')).toBeFocused();
  expect(deletes).toHaveLength(1);
  expect(await readTokens(page)).toEqual({ 'reader-note-1': 'test-token-b' });
  await expect(note(page, 2).locator('.note__remove')).toHaveCount(0);
});

test('a non-first note leaves from its own row without widening or shifting the wall', async ({ page }) => {
  const { deletes } = await openSharedWall(page);
  const row = note(page, 1);
  await row.locator('.note__remove').click();
  await expect.poll(() => deletes.length).toBe(1);
  await row.evaluate((element) => {
    const note = element as HTMLElement;
    const list = note.parentElement!;
    const measure = () => ({
      top: note.offsetTop, left: note.offsetLeft, width: note.offsetWidth,
      listTop: list.getBoundingClientRect().top + window.scrollY,
    });
    const review = { before: measure(), after: undefined as ReturnType<typeof measure> | undefined };
    (window as unknown as InteractionWindow).__noteLeave = review;
    const observer = new MutationObserver(() => {
      if (!note.classList.contains('note-leave-active')) return;
      observer.disconnect();
      requestAnimationFrame(() => { review.after = measure(); });
    });
    observer.observe(note, { attributes: true, attributeFilter: ['class'] });
  });
  await deletes[0].fulfill({ json: { ok: true } });
  await expect.poll(() => page.evaluate(() => Boolean((window as unknown as InteractionWindow).__noteLeave?.after))).toBe(true);
  const geometry = await page.evaluate(() => (window as unknown as InteractionWindow).__noteLeave!);
  expect(geometry.before.top).toBeGreaterThan(0);
  for (const key of ['top', 'left', 'width', 'listTop'] as const) {
    expect(Math.abs(geometry.after![key] - geometry.before[key]), key).toBeLessThanOrEqual(1);
  }
  await expect(row).toHaveCount(0);
});

test('parallel retractions recover a failure without losing text, tokens or form focus', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { deletes } = await openSharedWall(page);
  await note(page, 0).locator('.note__remove').click();
  await note(page, 1).locator('.note__remove').click();
  await expect.poll(() => deletes.length).toBe(2);
  await expect(page.locator('.note.is-removing')).toHaveCount(2);
  await deletes[0].fulfill({ status: 403, json: { statusMessage: '暂时没有收好，请再试一次' } });
  await expect(note(page, 0).locator('.note__remove')).toBeEnabled();
  await expect(note(page, 0)).toHaveCSS('opacity', '1');
  await expect(page.locator('.board__error')).toContainText('暂时没有收好');
  const draft = page.getByLabel('想留下的话', { exact: true });
  await draft.fill('请求等待时也能接着写。');
  await deletes[1].fulfill({ json: { ok: true } });
  await expect(note(page, 1)).toHaveCount(0);
  await expect(draft).toBeFocused();
  expect(await readTokens(page)).toEqual({ 'reader-note-0': 'test-token-a' });
  await note(page, 0).locator('.note__remove').click();
  await expect.poll(() => deletes.length).toBe(3);
  await deletes[2].fulfill({ json: { ok: true } });
  await expect(note(page, 0)).toHaveCount(0);
  expect(await readTokens(page)).toEqual({});
  await expect(page.locator('.board__error')).toHaveCount(0);
  await expect(draft).toHaveValue('请求等待时也能接着写。');
});

test('local notes keep their retraction action after reload and update local storage', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'reduced'));
  const mutations: string[] = [];
  await page.route('**/api/messages', (route) => {
    if (route.request().method() !== 'GET') mutations.push(route.request().method());
    return route.fulfill({ json: { messages: [], shared: false } });
  });
  await page.goto('/message');
  await page.locator('.letter-desk[data-ready="true"]').waitFor({ state: 'attached' });
  await expect(page.locator('.board__empty')).toBeVisible();
  await page.getByLabel('你的称呼', { exact: true }).fill('本机旅人');
  await page.getByLabel('想留下的话', { exact: true }).fill('刷新以后也能收回的小纸条');
  await page.getByRole('button', { name: /贴上留言墙/ }).click();
  await expect(page.locator('.note')).toHaveCount(1);
  await page.reload();
  await page.locator('.letter-desk[data-ready="true"]').waitFor({ state: 'attached' });
  await expect(page.locator('.note')).toHaveCount(1);
  await page.locator('.note__remove').click();
  await expect(page.locator('.board__empty')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('message-board-v1') || '[]'))).toEqual([]);
  expect(mutations).toEqual([]);
});

test('an already started retraction completes after route leave without a leftover visual timer', async ({ page }) => {
  const { deletes } = await openSharedWall(page);
  const initialDocument = await documentId(page);
  await note(page, 0).locator('.note__remove').click();
  await expect.poll(() => deletes.length).toBe(1);
  await navigate(page, /归档/);
  await expect(page).toHaveURL((url) => url.pathname === '/archive');
  await deletes[0].fulfill({ json: { ok: true } });
  await expect.poll(async () => Object.keys(await readTokens(page)).includes(notes[0].id)).toBe(false);
  expect(await visualCount(page)).toBe(0);
  expect(await drawCount(page)).toBe(0);
  expect(await documentId(page)).toBe(initialDocument);
});

test('a late publish response keeps its token but cannot start visual timers on the old page', async ({ page }) => {
  const { posts } = await openSharedWall(page);
  const initialDocument = await documentId(page);
  await page.getByLabel('想留下的话', { exact: true }).fill('已经递出的纸条会好好送达');
  await page.getByRole('button', { name: /贴上留言墙/ }).click();
  await expect.poll(() => posts.length).toBe(1);
  await navigate(page, /归档/);
  await expect(page).toHaveURL((url) => url.pathname === '/archive');
  await posts[0].fulfill({ json: { message: { ...notes[0], id: 'reader-note-late' }, deleteToken: 'test-token-late' } });
  await expect.poll(async () => (await readTokens(page))['reader-note-late']).toBe('test-token-late');
  expect(await visualCount(page)).toBe(0);
  expect(await documentId(page)).toBe(initialDocument);
});
