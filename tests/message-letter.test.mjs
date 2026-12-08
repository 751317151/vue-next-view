import assert from 'node:assert/strict';
import test from 'node:test';
import { effectScope, ref } from 'vue';
import { useMessageLetter } from '../nuxt/composables/useMessageLetter.ts';

const delivered = { id: 'letter-1', name: '旅人', text: '第一张信笺', emoji: '🌸', createdAt: '2026-12-06T00:00:00Z' };
const deferred = () => { let resolve; let reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const setup = (t, post = async () => delivered) => {
  const scope = effectScope();
  const ready = ref(true);
  const pending = ref(false);
  const shared = ref(true);
  const posted = [];
  const calls = [];
  const letter = scope.run(() => useMessageLetter({ ready, pending, shared, post: (...args) => { calls.push(args); return post(...args); }, onPosted: (message) => posted.push(message) }));
  t.after(() => scope.stop());
  return { letter, ready, pending, shared, posted, calls, stop: () => scope.stop() };
};

test('empty, whitespace, over-limit and composing letters cannot submit', async (t) => {
  const { letter, calls } = setup(t);
  for (const text of ['', '   \n', '星'.repeat(501)]) { letter.draftText.value = text; assert.equal(letter.canSubmit.value, false); await letter.submit(); }
  letter.draftText.value = '可以慢慢写';
  letter.draftName.value = '名'.repeat(21);
  assert.equal(letter.canSubmit.value, false);
  letter.draftName.value = '';
  letter.startComposition();
  await letter.submit();
  assert.equal(letter.canSubmit.value, false);
  letter.endComposition();
  assert.equal(letter.canSubmit.value, true);
  assert.deepEqual(calls, []);
});

test('loading and a parent pending request both prevent a local or public send', async (t) => {
  const { letter, ready, pending, calls } = setup(t);
  letter.draftText.value = '等确认墙的状态再投递';
  ready.value = false; await letter.submit();
  assert.equal(letter.canSubmit.value, false);
  ready.value = true; pending.value = true; await letter.submit();
  assert.equal(letter.canSubmit.value, false);
  pending.value = false;
  assert.equal(letter.canSubmit.value, true);
  assert.deepEqual(calls, []);
});

test('one frozen trimmed snapshot is sent and only its untouched body is cleared', async (t) => {
  const request = deferred();
  const { letter, calls, posted } = setup(t, () => request.promise);
  letter.draftName.value = '  旅人  '; letter.draftText.value = ' 第一张信笺 \n';
  const send = letter.submit();
  assert.equal(letter.sending.value, true);
  assert.equal(letter.canSubmit.value, false);
  await letter.submit();
  assert.deepEqual(calls, [['旅人', '第一张信笺']]);
  request.resolve(delivered); await send;
  assert.equal(letter.draftText.value, '');
  assert.equal(letter.draftName.value, '  旅人  ');
  assert.deepEqual(posted, [delivered]);
  assert.equal(letter.sending.value, false);
  assert.equal(letter.noticeKind.value, 'success');
  assert.match(letter.notice.value, /贴好/);
});

test('editing during send keeps the next letter and updated nickname', async (t) => {
  const request = deferred();
  const { letter, calls } = setup(t, () => request.promise);
  letter.draftText.value = '第一张信笺';
  const send = letter.submit();
  letter.draftText.value = '第二张还没有寄出的信'; letter.draftName.value = '新的称呼';
  request.resolve(delivered); await send;
  assert.equal(letter.draftText.value, '第二张还没有寄出的信');
  assert.equal(letter.draftName.value, '新的称呼');
  assert.match(letter.notice.value, /正在写/);
  assert.deepEqual(calls, [['', '第一张信笺']]);
});

test('editing away and back still protects the newer writing revision', async (t) => {
  const request = deferred(); const { letter } = setup(t, () => request.promise);
  letter.draftText.value = '第一张信笺'; const send = letter.submit();
  letter.draftText.value = '改了一下'; letter.draftText.value = '第一张信笺';
  request.resolve(delivered); await send;
  assert.equal(letter.draftText.value, '第一张信笺');
});

test('an active IME composition is protected before v-model commits its text', async (t) => {
  const request = deferred(); const { letter } = setup(t, () => request.promise);
  letter.draftText.value = '第一张信笺'; const send = letter.submit();
  letter.startComposition(); request.resolve(delivered); await send;
  assert.equal(letter.draftText.value, '第一张信笺');
  letter.draftText.value = '正在输入的新一句'; letter.endComposition();
  assert.equal(letter.draftText.value, '正在输入的新一句');
});

test('failed publication retains all writing and allows an explicit retry', async (t) => {
  let attempt = 0; const { letter, calls, posted } = setup(t, async () => ++attempt === 1 ? null : delivered);
  letter.draftText.value = '第一张信笺'; letter.draftName.value = '旅人';
  await letter.submit();
  assert.equal(letter.draftText.value, '第一张信笺');
  assert.equal(letter.draftName.value, '旅人');
  assert.equal(letter.noticeKind.value, 'error');
  assert.equal(letter.sending.value, false);
  assert.deepEqual(posted, []);
  await letter.submit();
  assert.equal(calls.length, 2);
  assert.deepEqual(posted, [delivered]);
});

test('an unexpected rejection gives a safe notice without exposing its payload', async (t) => {
  const { letter } = setup(t, async () => { throw new Error('__private_upstream_detail__'); });
  letter.draftText.value = '留着我的话'; await letter.submit();
  assert.equal(letter.draftText.value, '留着我的话');
  assert.equal(letter.noticeKind.value, 'error');
  assert.doesNotMatch(letter.notice.value, /__private/);
  assert.equal(letter.canSubmit.value, true);
});

test('late completion after disposal does not clear text, emit a receipt or start a new send', async (t) => {
  const request = deferred(); const { letter, stop, posted, calls } = setup(t, () => request.promise);
  letter.draftText.value = '第一张信笺'; const send = letter.submit();
  stop(); request.resolve(delivered); await send; await letter.submit();
  assert.equal(letter.draftText.value, '第一张信笺');
  assert.deepEqual(posted, []);
  assert.equal(calls.length, 1);
  assert.equal(letter.notice.value, '');
});

test('a local receipt distinguishes the visible local note from a public delivery', async (t) => {
  const { letter, shared } = setup(t); shared.value = false;
  letter.draftText.value = '第一张信笺'; await letter.submit();
  assert.match(letter.notice.value, /本页/);
  assert.match(letter.notice.value, /未公开/);
  assert.doesNotMatch(letter.notice.value, /永久|一定|随时/);
});

test('the scope at submission is retained even if the wall state changes later', async (t) => {
  const request = deferred(); const { letter, shared } = setup(t, () => request.promise);
  letter.draftText.value = '第一张信笺'; const send = letter.submit();
  shared.value = false; request.resolve(delivered); await send;
  assert.match(letter.notice.value, /留言墙/);
  assert.doesNotMatch(letter.notice.value, /未公开/);
});

test('starter insertion is explicit, never overwrites even whitespace, and never posts', async (t) => {
  const { letter, calls } = setup(t);
  assert.equal(letter.useStarter('今天的小事是：'), true);
  assert.equal(letter.draftText.value, '今天的小事是：');
  assert.equal(letter.useStarter('另一句'), false);
  letter.draftText.value = ' '; assert.equal(letter.useStarter('另一句'), false);
  letter.draftText.value = ''; letter.startComposition(); assert.equal(letter.useStarter('另一句'), false);
  letter.endComposition(); assert.equal(letter.useStarter('另一句'), true);
  assert.deepEqual(calls, []);
});

test('starter actions cannot alter a sending or disposed letter', async (t) => {
  const request = deferred(); const { letter, pending, stop } = setup(t, () => request.promise);
  pending.value = true; assert.equal(letter.useStarter('等一等'), false); pending.value = false;
  letter.draftText.value = '第一张信笺'; const send = letter.submit();
  letter.draftText.value = ''; assert.equal(letter.useStarter('新开头'), false);
  stop(); request.resolve(null); await send;
  assert.equal(letter.useStarter('新开头'), false);
});

test('successful receipts expire after their finite display period', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { letter } = setup(t);
  letter.draftText.value = '第一张信笺'; await letter.submit();
  t.mock.timers.tick(3600); assert.equal(letter.notice.value, '');
});

test('starting a new send cancels a receipt which has not expired yet', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const request = deferred(); let attempts = 0;
  const { letter } = setup(t, () => ++attempts === 1 ? Promise.resolve(delivered) : request.promise);
  letter.draftText.value = '第一张信笺'; await letter.submit();
  t.mock.timers.tick(1200);
  letter.draftText.value = '第二张'; const send = letter.submit();
  t.mock.timers.tick(10_000); assert.equal(letter.noticeKind.value, 'pending');
  request.resolve(null); await send;
  assert.equal(letter.noticeKind.value, 'error');
});

test('disposal invalidates cached idle actions as well as pending actions', async (t) => {
  const { letter, stop, calls } = setup(t);
  assert.equal(letter.canUseStarter.value, true);
  letter.draftText.value = '留在旧页面的文字'; assert.equal(letter.canSubmit.value, true);
  stop();
  assert.equal(letter.canSubmit.value, false);
  letter.draftText.value = ''; assert.equal(letter.canUseStarter.value, false);
  await letter.submit(); assert.equal(letter.useStarter('不可再写'), false);
  assert.deepEqual(calls, []);
});
