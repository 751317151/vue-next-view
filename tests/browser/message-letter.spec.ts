import { devices, expect, test, type Page, type Route } from '@playwright/test';

test.setTimeout(60_000);
const writer = (page: Page) => page.getByRole('region', { name: '折纸写信台', exact: true });
const text = (page: Page) => page.locator('#message-text');
const name = (page: Page) => page.locator('#message-name');
const send = (page: Page) => page.locator('.note-form button[type="submit"]');
const failures = new WeakMap<Page, string[]>();
const note = { id: 'letter-posted', name: '星星旅人', text: '第一张信笺', emoji: '🌸', createdAt: '2026-12-06T08:00:00Z' };

test.beforeEach(async ({ page }) => {
  const errors: string[] = []; failures.set(page, errors);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (/hydration.*mismatch|mismatch.*hydration/i.test(message.text())) errors.push(message.text()); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('blackstar-motion', 'reduced');
    localStorage.setItem('blackstar-theme', 'light');
    sessionStorage.setItem('mochi-companion-hidden', '1');
  });
});
test.afterEach(({ page }) => { expect(failures.get(page)).toEqual([]); });

async function open(page: Page, shared = true) {
  const posts: Route[] = [];
  await page.route('**/api/messages', (route) => {
    if (route.request().method() === 'POST') { posts.push(route); return; }
    return route.fulfill({ json: { messages: [], shared } });
  });
  await page.goto('/message', { waitUntil: 'domcontentloaded' });
  await page.locator('.letter-desk[data-ready="true"]').waitFor({ state: 'attached' });
  await expect(page.locator('.board__empty')).toBeVisible({ timeout: 20_000 });
  return posts;
}
async function finish(route: Route, overrides: Record<string, unknown> = {}) {
  await route.fulfill({ json: { message: { ...note, ...overrides }, deleteToken: 'test-letter-receipt-token' } });
}

test('native writing before hydration is restored without mismatching the server preview', async ({ page }) => {
  let released = false; const scripts: Route[] = [];
  await page.route('**/api/messages', (route) => route.fulfill({ json: { messages: [], shared: true } }));
  await page.route('**/*', (route) => {
    if (!released && route.request().resourceType() === 'script') { scripts.push(route); return; }
    return route.fallback();
  });
  const navigation = page.goto('/message', { waitUntil: 'domcontentloaded' });
  await expect(text(page)).toBeVisible();
  await expect(send(page)).toBeDisabled();
  await name(page).fill('提前路过的旅人');
  await text(page).fill('脚本还没有到，我已经写下这一句。');
  expect(scripts.length).toBeGreaterThan(0);
  released = true; await Promise.all(scripts.map((route) => route.continue())); await navigation;
  await expect(writer(page)).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await expect(text(page)).toHaveValue('脚本还没有到，我已经写下这一句。');
  await expect(name(page)).toHaveValue('提前路过的旅人');
  await expect(writer(page).locator('.letter-preview__text')).toHaveText('脚本还没有到，我已经写下这一句。');
  await expect(writer(page).locator('.letter-preview__paper footer')).toContainText('提前路过的旅人');
  await expect(send(page)).toBeEnabled();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('message-letter-draft-v1') || '{}'))).toEqual({
    name: '提前路过的旅人', text: '脚本还没有到，我已经写下这一句。',
  });
});

test('an unfinished letter returns after refresh and can be deliberately cleared from this device', async ({ page }) => {
  const posts = await open(page);
  await name(page).fill('口袋里的旅人');
  await text(page).fill('这句还没想好怎么寄出去。\n我先把它收起来。');
  await expect(writer(page).locator('.note-form__draft-help')).toContainText('不会上传');
  await expect(writer(page).locator('.note-form__draft-help')).toContainText('保存在这台设备');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('message-letter-draft-v1') || '{}'))).toEqual({
    name: '口袋里的旅人', text: '这句还没想好怎么寄出去。\n我先把它收起来。',
  });
  await page.reload();
  await expect(writer(page)).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });
  await expect(name(page)).toHaveValue('口袋里的旅人');
  await expect(text(page)).toHaveValue('这句还没想好怎么寄出去。\n我先把它收起来。');
  await expect(writer(page).locator('.letter-preview__text')).toHaveText('这句还没想好怎么寄出去。\n我先把它收起来。');
  await expect(writer(page).locator('.note-form__draft-help')).toContainText('不会上传');
  await writer(page).getByRole('button', { name: '清空草稿', exact: true }).click();
  await expect(name(page)).toHaveValue('');
  await expect(text(page)).toHaveValue('');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('message-letter-draft-v1'))).toBeNull();
  expect(posts).toHaveLength(0);
});

test('a successfully posted letter is removed from the local draft drawer', async ({ page }) => {
  const posts = await open(page);
  await name(page).fill('写完就寄出的旅人');
  await text(page).fill('这张已经准备好投递。');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('message-letter-draft-v1'))).not.toBeNull();
  await send(page).click();
  await expect.poll(() => posts.length).toBe(1);
  await finish(posts[0]!, { name: '写完就寄出的旅人', text: '这张已经准备好投递。' });
  await expect(page.locator('.board__list > .note')).toHaveCount(1);
  await expect(text(page)).toHaveValue('');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('message-letter-draft-v1'))).toBeNull();
  expect(posts).toHaveLength(1);
});

test('wall-note feedback preserves ambient pause but stops for reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const posts = await open(page);
  await page.evaluate(() => document.documentElement.classList.remove('bs-reduced-motion', 'bs-motion-paused'));
  await name(page).fill('收信人');
  await text(page).fill('一张刚刚贴上来的小纸条。');
  await send(page).click();
  await expect.poll(() => posts.length).toBe(1);
  await finish(posts[0]!, { name: '收信人', text: '一张刚刚贴上来的小纸条。' });

  const freshNote = page.locator('.note.is-fresh');
  await expect(freshNote).toHaveCSS('animation-name', /^note-drop/);
  await page.evaluate(() => document.documentElement.classList.add('bs-motion-paused'));
  await expect(freshNote).toHaveCSS('animation-name', /^note-drop/);
  const ambientTransition = await freshNote.evaluate((node) => getComputedStyle(node).transitionDuration);
  expect(ambientTransition.split(',').some((value) => parseFloat(value) > 0)).toBe(true);
  await page.evaluate(() => document.documentElement.classList.remove('bs-motion-paused'));
  await page.evaluate(() => document.documentElement.classList.add('bs-reduced-motion'));
  await expect(freshNote).toHaveCSS('animation-name', 'none');
  await expect(freshNote).toHaveCSS('transition-duration', '0s');
});

test('the waiting-to-be-collected pin keeps working while reduced motion stops its sway', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const posts = await open(page);
  await page.evaluate(() => document.documentElement.classList.remove('bs-reduced-motion', 'bs-motion-paused'));
  await name(page).fill('收信人');
  await text(page).fill('一张正准备收回的小纸条。');
  await send(page).click();
  await expect.poll(() => posts.length).toBe(1);
  await finish(posts[0]!, { name: '收信人', text: '一张正准备收回的小纸条。' });

  let deletion: Route | undefined;
  await page.route('**/api/messages', (route) => {
    if (route.request().method() === 'DELETE') { deletion = route; return; }
    return route.fallback();
  });
  const ownNote = page.locator('.note').filter({ hasText: '一张正准备收回的小纸条。' });
  const remove = ownNote.getByRole('button', { name: '收回 收信人 的留言', exact: true });
  await remove.hover();
  await remove.click();
  const pin = ownNote.locator('.note__pin');
  await expect(pin).toHaveCSS('animation-name', /^note-unpin/);
  await expect.poll(() => Boolean(deletion)).toBe(true);
  await page.evaluate(() => document.documentElement.classList.add('bs-motion-paused'));
  await expect(pin).toHaveCSS('animation-name', /^note-unpin/);
  await page.evaluate(() => document.documentElement.classList.remove('bs-motion-paused'));
  await page.evaluate(() => document.documentElement.classList.add('bs-reduced-motion'));
  await expect(pin).toHaveCSS('animation-name', 'none');
  await deletion!.fulfill({ json: { ok: true } });
  await expect(ownNote).toHaveCount(0);
});

test('the wall must finish loading before a typed letter can be submitted', async ({ page }) => {
  let response: Route | undefined; let mutations = 0;
  await page.route('**/api/messages', (route) => {
    if (route.request().method() !== 'GET') { mutations++; return route.fulfill({ status: 500 }); }
    response = route;
  });
  await page.goto('/message', { waitUntil: 'domcontentloaded' });
  await page.locator('.letter-desk[data-ready="true"]').waitFor({ state: 'attached' });
  await expect.poll(() => Boolean(response)).toBe(true);
  await text(page).fill('先写好，等墙准备好再投递');
  await expect(send(page)).toBeDisabled();
  await page.locator('.note-form').dispatchEvent('submit');
  expect(await page.evaluate(() => localStorage.getItem('message-board-v1'))).toBeNull();
  expect(mutations).toBe(0);
  await response!.fulfill({ json: { messages: [], shared: true } });
  await expect(send(page)).toBeEnabled();
  await expect(text(page)).toHaveValue('先写好，等墙准备好再投递');
});

test('a successful pending send preserves a newer body and nickname without stealing its focus', async ({ page }) => {
  const posts = await open(page);
  await name(page).fill('星星旅人'); await text(page).fill('第一张信笺'); await send(page).click();
  await expect.poll(() => posts.length).toBe(1);
  await expect(send(page)).toBeDisabled();
  await text(page).fill('第二张还在写，不要清掉'); await name(page).fill('新称呼'); await text(page).focus();
  expect(posts[0]!.request().postDataJSON()).toEqual({ name: '星星旅人', text: '第一张信笺' });
  await finish(posts[0]!);
  await expect(page.locator('.board__list > .note')).toHaveCount(1);
  await expect(text(page)).toHaveValue('第二张还在写，不要清掉');
  await expect(name(page)).toHaveValue('新称呼');
  await expect(text(page)).toBeFocused();
  await expect(page.locator('.note-form__live')).toContainText('正在写');
  await expect(send(page)).toBeEnabled();
});

test('changing back to the submitted words still counts as newer writing', async ({ page }) => {
  const posts = await open(page);
  await text(page).fill('第一张信笺'); await send(page).click(); await expect.poll(() => posts.length).toBe(1);
  await text(page).fill('改过一句'); await text(page).fill('第一张信笺');
  await finish(posts[0]!);
  await expect(page.locator('.board__list > .note')).toHaveCount(1);
  await expect(text(page)).toHaveValue('第一张信笺');
});

test('an IME composition in progress survives the response before its final input event', async ({ page }) => {
  const posts = await open(page);
  await text(page).fill('第一张信笺'); await send(page).click(); await expect.poll(() => posts.length).toBe(1);
  await text(page).focus(); await text(page).dispatchEvent('compositionstart');
  await expect(send(page)).toBeDisabled();
  await text(page).evaluate((element) => { (element as HTMLTextAreaElement).value = '正在输入的新一句'; });
  await finish(posts[0]!);
  await expect(page.locator('.board__list > .note')).toHaveCount(1);
  await expect(text(page)).toHaveValue('正在输入的新一句');
  await text(page).dispatchEvent('compositionend', { data: '正在输入的新一句' });
  await expect(text(page)).toHaveValue('正在输入的新一句');
  await expect(writer(page).locator('.letter-preview__text')).toHaveText('正在输入的新一句');
  await expect(send(page)).toBeEnabled();
  await send(page).click(); await expect.poll(() => posts.length).toBe(2);
  expect(posts[1]!.request().postDataJSON().text).toBe('正在输入的新一句');
  await finish(posts[1]!, { id: 'ime-letter-2', text: '正在输入的新一句' });
});

test('inspiration changes only the hint; explicit insertion focuses the editor and never replaces writing', async ({ page }) => {
  const posts = await open(page);
  const desk = writer(page);
  await desk.getByRole('radio', { name: '分享小事', exact: true }).check();
  await expect(text(page)).toHaveValue('');
  await expect(desk.locator('.letter-desk__inspiration')).toContainText('今天');
  await desk.getByRole('button', { name: '用这句开头', exact: true }).click();
  await expect(text(page)).toBeFocused();
  const start = await text(page).inputValue(); expect(start.length).toBeGreaterThan(0);
  await desk.getByRole('radio', { name: '送句祝福', exact: true }).check();
  await expect(text(page)).toHaveValue(start);
  await expect(desk.getByRole('button', { name: '用这句开头', exact: true })).toBeDisabled();
  await text(page).fill(' ');
  await expect(desk.getByRole('button', { name: '用这句开头', exact: true })).toBeDisabled();
  expect(posts).toHaveLength(0);
  expect(await page.evaluate(() => localStorage.getItem('message-board-v1'))).toBeNull();
});

test('the native preview renders only plain text, keeps line breaks and does not publish on toggle', async ({ page }) => {
  const posts = await open(page);
  await name(page).fill('<img onerror=1>');
  const draft = '<script>window.__letterInjected=1</script>\n这只是预览，不是留言。';
  await text(page).fill(draft);
  const preview = writer(page).locator('.letter-preview');
  await expect(preview).toContainText(draft);
  await expect(preview.locator('script, img')).toHaveCount(0);
  await expect(preview.locator('.letter-preview__text')).toHaveCSS('white-space', 'pre-wrap');
  await expect(preview).toContainText('未投递');
  await writer(page).locator('summary').click(); await expect(preview).not.toBeVisible();
  await writer(page).locator('summary').press('Enter'); await expect(preview).toBeVisible();
  await expect(text(page)).toHaveValue(draft);
  expect(posts).toHaveLength(0);
  expect(await page.evaluate(() => (window as unknown as Record<string, unknown>).__letterInjected)).toBeUndefined();
});

test('native radio arrows move the inspiration and focus without inserting or publishing text', async ({ page }) => {
  const posts = await open(page); const desk = writer(page);
  await desk.getByRole('radio', { name: '路过一下', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(desk.getByRole('radio', { name: '分享小事', exact: true })).toBeChecked();
  await expect(desk.getByRole('radio', { name: '分享小事', exact: true })).toBeFocused();
  await expect(desk.locator('.letter-desk__inspiration')).toContainText('今天');
  await page.keyboard.press('ArrowRight');
  await expect(desk.getByRole('radio', { name: '送句祝福', exact: true })).toBeChecked();
  await expect(desk.locator('.letter-desk__inspiration')).toContainText('下一位');
  await expect(text(page)).toHaveValue('');
  expect(posts).toHaveLength(0);
});

test('failed delivery leaves the current letter editable and retries only on an explicit submit', async ({ page }) => {
  const posts = await open(page);
  await text(page).fill('第一张信笺'); await send(page).click(); await expect.poll(() => posts.length).toBe(1);
  await text(page).fill('失败时也要保留的这一句');
  await posts[0]!.fulfill({ status: 429, json: { statusMessage: '请稍后再把纸条贴上来' } });
  await expect(page.locator('.board__error')).toContainText('请稍后');
  await expect(text(page)).toHaveValue('失败时也要保留的这一句');
  await expect(send(page)).toBeEnabled();
  expect(await page.evaluate(() => localStorage.getItem('message-board-v1'))).toBeNull();
  expect(posts).toHaveLength(1);
  await send(page).click(); await expect.poll(() => posts.length).toBe(2);
  expect(posts[1]!.request().postDataJSON().text).toBe('失败时也要保留的这一句');
  await finish(posts[1]!, { text: '失败时也要保留的这一句' });
  await expect(text(page)).toHaveValue('');
  await expect(page.locator('.board__list > .note')).toHaveCount(1);
});

test('a local note has an explicit local receipt and never sends a mutation request', async ({ page }) => {
  const posts = await open(page, false);
  await expect(writer(page).locator('.letter-desk__scope')).toContainText('本地');
  await text(page).fill('只有本页看见的光'); await send(page).click();
  await expect(page.locator('.board__list > .note')).toHaveCount(1);
  await expect(page.locator('.note-form__live')).toContainText('未公开');
  await expect(text(page)).toHaveValue('');
  expect(posts).toHaveLength(0);
});

test('320px readers can tap a clearly visible 44px own-note return stamp', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const posts = await open(page);
  await name(page).fill('口袋旅人');
  await text(page).fill('谢谢你留在留言墙上的小小温柔。');
  await send(page).click();
  await expect.poll(() => posts.length).toBe(1);
  await finish(posts[0]!, { name: '口袋旅人', text: '谢谢你留在留言墙上的小小温柔。' });

  const ownNote = page.locator('.board__list > .note').filter({ hasText: '谢谢你留在留言墙上的小小温柔。' });
  const returnStamp = ownNote.getByRole('button', { name: '收回 口袋旅人 的留言', exact: true });
  await expect(returnStamp).toBeVisible();
  const target = await returnStamp.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const card = element.closest('.note')!.getBoundingClientRect();
    return { width: rect.width, height: rect.height, top: rect.top, right: rect.right, cardTop: card.top, cardRight: card.right };
  });
  expect(target.width).toBeGreaterThanOrEqual(44);
  expect(target.height).toBeGreaterThanOrEqual(44);
  expect(target.top).toBeGreaterThanOrEqual(target.cardTop);
  expect(target.right).toBeLessThanOrEqual(target.cardRight);

  await returnStamp.tap();
  await expect(ownNote).toHaveCount(0);
  await expect(page.locator('.board__notice')).toContainText('已经收好');
});

for (const dark of [false, true]) {
  test(`320px ${dark ? 'dark' : 'light'} long letter and keyboard preview remain readable without overflow`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.addInitScript((dark) => localStorage.setItem('blackstar-theme', dark ? 'dark' : 'light'), dark);
    await open(page);
    await name(page).fill('长长的名字'.repeat(4));
    await text(page).fill('星'.repeat(500));
    await expect(page.locator('.note-form__count')).toContainText('0');
    await expect(send(page)).toBeEnabled();
    await expect(writer(page).locator('.letter-preview__text')).toHaveText('星'.repeat(500));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await writer(page).locator('summary').focus();
    await writer(page).locator('summary').press('Space');
    await expect(writer(page).locator('.letter-preview')).not.toBeVisible();
    await expect(writer(page).locator('summary')).toBeFocused();
    await expect(text(page)).toHaveValue('星'.repeat(500));
  });
}

test.describe('letter motion', () => {
  test.use({ userAgent: devices['Desktop Chrome'].userAgent, isMobile: false, hasTouch: false, deviceScaleFactor: 1, viewport: { width: 1280, height: 900 } });
  test('paper-bird motion is finite and system, site and ambient preferences stop it live', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.addInitScript(() => localStorage.setItem('blackstar-motion', 'full'));
    await open(page);
    const choose = async (label: string) => { await writer(page).getByRole('radio', { name: label, exact: true }).check(); return writer(page).locator('.letter-desk__bird'); };
    const bird = await choose('分享小事');
    await expect(bird).not.toHaveCSS('animation-name', 'none');
    await expect(bird).toHaveCSS('animation-iteration-count', '1');
    await page.emulateMedia({ reducedMotion: 'reduce' }); await expect(bird).toHaveCSS('animation-name', 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.getByRole('button', { name: '主题与设置', exact: true }).first().click();
    const settings = page.getByRole('dialog', { name: '设置', exact: true });
    await settings.getByRole('radio', { name: '柔和', exact: true }).click();
    await expect(bird).toHaveCSS('animation-name', 'none');
    await settings.getByRole('radio', { name: '完整', exact: true }).click();
    await settings.getByRole('button', { name: '关闭设置', exact: true }).click();
    await page.getByRole('button', { name: /暂停环境动效/ }).click();
    await choose('送句祝福'); await expect(writer(page).locator('.letter-desk__bird')).toHaveCSS('animation-name', 'none');
    await text(page).fill('安静地写一句');
    await expect(text(page)).toHaveValue('安静地写一句');
  });
});
