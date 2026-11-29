<script setup lang="ts">
import { siteConfig } from '../../src/config/site';
usePageSeo({
  path: '/message',
  title: `留言板 | ${siteConfig.name}`,
  description: '在这里留下一句话，让路过的人看见一点温柔的光，也把自己的小故事留在留言墙上。',
});

const { messages, ready, shared, pending, removingIds, errorMessage, load, add, remove } = useMessageBoard();

const draftName = ref('');
const draftText = ref('');
const justPostedId = ref('');
const submitNotice = ref('');
const wallNotice = ref('');
const wallHeading = ref<HTMLElement | null>(null);
const maxLength = 500;
let submitNoticeTimer = 0;
let freshNoteTimer = 0;
let wallNoticeTimer = 0;
let disposed = false;

const remaining = computed(() => maxLength - draftText.value.length);
const canSubmit = computed(() => draftText.value.trim().length > 0 && !pending.value);

const timeLabel = (value: string) => {
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return '刚刚';
  const diff = Date.now() - time;
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return '刚刚';
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
  if (diff < day * 7) return `${Math.floor(diff / day)} 天前`;
  const date = new Date(time);
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
};

const submit = async () => {
  if (!canSubmit.value) return;
  window.clearTimeout(submitNoticeTimer);
  submitNotice.value = '正在把这句话贴上留言墙…';
  const created = await add(draftName.value, draftText.value);
  if (disposed) return;
  if (!created) {
    submitNotice.value = '';
    return;
  }
  justPostedId.value = created.id;
  draftText.value = '';
  submitNotice.value = '贴好啦，你的便利贴已经亮在留言墙上。';
  window.clearTimeout(freshNoteTimer);
  freshNoteTimer = window.setTimeout(() => { justPostedId.value = ''; }, 2200);
  submitNoticeTimer = window.setTimeout(() => { submitNotice.value = ''; }, 3600);
};

const removeMessage = async (id: string, event: MouseEvent) => {
  if (removingIds.value.includes(id)) return;
  const trigger = event.currentTarget;
  window.clearTimeout(wallNoticeTimer);
  wallNotice.value = '';
  // 事务立即开始；确认收回之后再由列表过渡把便利贴轻轻带走。
  const removed = await remove(id);
  if (disposed || !removed) return;
  wallNotice.value = '这张便利贴已经收好啦。';
  wallNoticeTimer = window.setTimeout(() => { wallNotice.value = ''; }, 2600);
  // 等待时若读者已去填写表单，就不把焦点拉回来。
  if (document.activeElement === trigger || document.activeElement === document.body) {
    await nextTick();
    if (!disposed) wallHeading.value?.focus({ preventScroll: true });
  }
};

const prepareNoteLeave = (element: Element) => {
  const note = element as HTMLElement;
  // Grid items lose their former row once positioned absolutely. Preserve the
  // border-box before the leave class takes the note out of normal flow.
  const { offsetTop, offsetLeft, offsetWidth } = note;
  note.style.top = `${offsetTop}px`;
  note.style.left = `${offsetLeft}px`;
  note.style.width = `${offsetWidth}px`;
};

onMounted(() => {
  void load();
});

onBeforeUnmount(() => {
  disposed = true;
  window.clearTimeout(submitNoticeTimer);
  window.clearTimeout(freshNoteTimer);
  window.clearTimeout(wallNoticeTimer);
});
</script>

<template>
  <div class="message-page">
    <DanmakuLayer :messages="messages" />

    <MigrationPage title="留言板" description="">
      <div class="board">
      <form class="note-form" @submit.prevent="submit">
        <span class="note-form__tape note-form__tape--left" aria-hidden="true"></span>
        <span class="note-form__tape note-form__tape--right" aria-hidden="true"></span>
        <label class="note-form__label" for="message-name">你的称呼</label>
        <input
          id="message-name"
          v-model="draftName"
          class="note-form__name"
          type="text"
          maxlength="20"
          placeholder="匿名旅人"
          autocomplete="nickname"
        />
        <label class="note-form__label" for="message-text">想说的悄悄话</label>
        <textarea
          id="message-text"
          v-model="draftText"
          class="note-form__text"
          :maxlength="maxLength"
          rows="4"
          placeholder="今天遇到了一件小事，想讲给路过的人听……"
        ></textarea>
        <div class="note-form__foot">
          <span class="note-form__count" :class="{ 'is-tight': remaining < 60 }">还能写 {{ remaining }} 字</span>
          <button type="submit" class="note-form__send" :disabled="!canSubmit" :aria-busy="pending">
            <span aria-hidden="true">{{ pending ? '…' : '✉' }}</span>
            {{ pending ? '正在贴上…' : '贴上留言墙' }}
          </button>
        </div>
        <p class="note-form__live" role="status" aria-live="polite" aria-atomic="true">{{ submitNotice }}</p>
        <p v-if="submitNotice" class="note-form__notice" aria-hidden="true">
          <span>{{ pending ? '🫧' : '✦' }}</span> {{ submitNotice }}
        </p>
      </form>

      <div class="board__head">
        <h2 ref="wallHeading" tabindex="-1">留言墙 <small>{{ messages.length }} 张便利贴</small></h2>
        <p v-if="!ready" class="board__loading">正在把便利贴从抽屉里拿出来…</p>
        <p v-if="wallNotice" class="board__notice" role="status">✦ {{ wallNotice }}</p>
      </div>

      <TransitionGroup v-if="ready" name="note" tag="ul" class="board__list" @before-leave="prepareNoteLeave">
        <li
          v-for="(message, index) in messages"
          :key="message.id"
          class="note"
          :class="{
            'is-fresh': message.id === justPostedId,
            'is-removing': removingIds.includes(message.id),
          }"
          :style="{ '--note-tilt': `${((index % 5) - 2) * 0.7}deg`, '--note-delay': `${Math.min(index, 12) * 45}ms` }"
        >
          <span class="note__pin" aria-hidden="true">{{ message.emoji }}</span>
          <div class="note__body">
            <p class="note__text">{{ message.text }}</p>
            <footer class="note__meta">
              <strong>{{ message.name }}</strong>
              <time :datetime="message.createdAt">{{ timeLabel(message.createdAt) }}</time>
              <span v-if="removingIds.includes(message.id)" class="note__status" role="status">正在收回…</span>
            </footer>
            <div v-if="shared" class="note__actions"><CommunityReport target-kind="message" :target-id="message.id" /></div>
          </div>
          <button
            v-if="message.mine"
            type="button"
            class="note__remove"
            :aria-label="`${removingIds.includes(message.id) ? '正在收回' : '收回'} ${message.name} 的留言`"
            :aria-busy="removingIds.includes(message.id)"
            :disabled="removingIds.includes(message.id)"
            @click="removeMessage(message.id, $event)"
          >×</button>
        </li>
      </TransitionGroup>

      <p v-if="ready && !messages.length" class="board__empty">
        墙上还空着，写下第一张便利贴吧 ✧
      </p>

      <p v-if="errorMessage" class="board__error" role="status" aria-live="polite">
        <span aria-hidden="true">⚠</span> {{ errorMessage }}
      </p>

      <p class="board__hint">
        <span aria-hidden="true">{{ shared ? '🌏' : '🫧' }}</span>
        <template v-if="shared">
          留言会挂在大家都能看到的墙上；收回按钮只有你自己能看到。
        </template>
        <template v-else>
          共享留言墙还没连上，现在写的内容只会留在这台浏览器里。
        </template>
        <NuxtLink to="/community-guidelines">看看社区小约定 ✧</NuxtLink>
      </p>
    </div>
    </MigrationPage>
  </div>
</template>

<style scoped>
.board { display: grid; gap: 1.6rem; }

/* --- Sticky-note composer --- */
.note-form { position: relative; display: grid; gap: .4rem; padding: 1.5rem 1.35rem 1.15rem; border-radius: 1.2rem; background: linear-gradient(160deg, rgba(255, 250, 235, .95), rgba(255, 244, 246, .92)); box-shadow: var(--bs-shadow); transform: rotate(-.35deg); }
:root.bs-dark .note-form { background: linear-gradient(160deg, rgba(48, 38, 74, .94), rgba(38, 30, 60, .92)); }
.note-form__tape { position: absolute; top: -.55rem; width: 4.2rem; height: 1.25rem; background: rgba(255, 228, 138, .72); box-shadow: 0 2px 6px rgba(95, 66, 118, .12); }
.note-form__tape--left { left: 1.4rem; transform: rotate(-6deg); }
.note-form__tape--right { right: 1.4rem; transform: rotate(5deg); }
.note-form__label { color: var(--bs-accent-ink); font-size: .74rem; letter-spacing: .1em; }
.note-form__name, .note-form__text { width: 100%; padding: .6rem .75rem; border: 1px solid rgba(185, 167, 255, .36); border-radius: .8rem; background: var(--bs-surface-solid); color: var(--bs-ink); font-family: inherit; font-size: .92rem; outline: none; transition: border-color var(--bs-dur-quick) ease, box-shadow var(--bs-dur-quick) ease; }
.note-form__text { resize: vertical; line-height: 1.7; }
.note-form__name:focus, .note-form__text:focus { border-color: var(--bs-pink); box-shadow: 0 0 0 4px rgba(255, 143, 179, .13); }
.note-form__foot { display: flex; align-items: center; justify-content: space-between; gap: .8rem; margin-top: .35rem; }
.note-form__count { color: var(--bs-ink-muted); font-size: .78rem; transition: color var(--bs-dur-quick) ease; }
.note-form__count.is-tight { color: var(--bs-accent-strong); }
.note-form__send { display: inline-flex; align-items: center; gap: .35rem; padding: .6rem 1.1rem; border: 0; border-radius: 999px; background: linear-gradient(135deg, var(--bs-yellow), var(--bs-pink)); color: var(--bs-ink-on-accent); font-family: inherit; font-weight: 600; cursor: pointer; box-shadow: 0 10px 24px rgba(255, 143, 179, .26); transition: transform var(--bs-dur-quick) ease, box-shadow var(--bs-dur-quick) ease, opacity var(--bs-dur-quick) ease; }
.note-form__send:hover:not(:disabled) { transform: translateY(-3px) rotate(-1deg); box-shadow: 0 16px 32px rgba(255, 143, 179, .32); }
.note-form__send:disabled { opacity: .5; cursor: not-allowed; }
.note-form__live { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.note-form__notice { display: flex; align-items: center; gap: .4rem; margin: .2rem 0 0; color: var(--bs-accent-ink); font-size: .78rem; line-height: 1.5; animation: note-notice-in var(--bs-dur-quick) var(--bs-ease-pop); }

/* --- Wall --- */
.board__head { position: relative; display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; margin-top: .4rem; }
.board__head h2 { margin: 0; color: var(--bs-ink); font-size: 1.15rem; }
.board__head h2 small { margin-left: .4rem; color: var(--bs-ink-muted); font-size: .8rem; font-weight: 400; }
.board__loading { margin: 0; color: var(--bs-ink-muted); font-size: .84rem; }

.board__list { position: relative; display: grid; gap: .85rem; margin: 0; padding: 0; list-style: none; }

.note { position: relative; display: grid; grid-template-columns: auto 1fr; gap: .8rem; align-items: start; padding: 1.05rem 1.9rem 1rem 1.15rem; border: 1px solid var(--bs-border); border-radius: 1.1rem; background: var(--bs-surface-strong); box-shadow: var(--bs-shadow-soft); transform: rotate(var(--note-tilt)); transition: transform var(--bs-dur-base) var(--bs-ease-pop), box-shadow var(--bs-dur-base) ease, background var(--bs-dur-base) ease; }
.note:hover { transform: rotate(0deg) translateY(-3px); background: var(--bs-surface-solid); box-shadow: var(--bs-shadow); }
.note::after { position: absolute; inset: auto .9rem .55rem; height: 2px; border-radius: 999px; background: linear-gradient(90deg, rgba(255, 143, 179, .5), rgba(185, 167, 255, .3)); content: ""; opacity: 0; transition: opacity var(--bs-dur-base) ease; }
.note:hover::after { opacity: 1; }

.note__pin { display: grid; place-items: center; width: 2.15rem; height: 2.15rem; border-radius: 50%; background: rgba(255, 228, 138, .3); font-size: 1.05rem; line-height: 1; }
.note__body { min-width: 0; }
.note__text { margin: 0; color: var(--bs-ink-body); font-size: .94rem; line-height: 1.8; overflow-wrap: anywhere; }
.note__meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: .55rem; margin-top: .5rem; }
.note__meta strong { color: var(--bs-ink); font-size: .84rem; }
.note__meta time { color: var(--bs-ink-subtle); font-size: .76rem; }
.note__actions { display: flex; align-items: center; justify-content: flex-end; margin-top: .2rem; }
.note:focus-within { z-index: 2; }
.note__status { color: var(--bs-accent-ink); font-size: .76rem; }
.note.is-removing { border-style: dashed; border-color: var(--bs-border-accent); }
.note.is-removing .note__pin { animation: note-unpin 900ms var(--bs-ease-breathe) infinite; }
.note__remove { position: absolute; top: .5rem; right: .5rem; display: grid; place-items: center; width: 1.5rem; height: 1.5rem; padding: 0; border: 0; border-radius: 50%; background: transparent; color: #c3b6d2; font-size: 1rem; cursor: pointer; opacity: 0; transition: var(--bs-dur-quick) ease; }
.note:hover .note__remove, .note__remove:focus-visible { opacity: 1; }
.note__remove:hover:not(:disabled) { background: rgba(255, 143, 179, .2); color: var(--bs-accent-strong); transform: rotate(90deg); }
.note__remove:disabled { opacity: .55; cursor: progress; }

/* Fresh note pops in with a little bounce. */
.note.is-fresh { animation: note-drop var(--bs-dur-slow) var(--bs-ease-pop); background: rgba(255, 228, 138, .22); }
@keyframes note-drop {
  0% { transform: translateY(-14px) scale(.92) rotate(-3deg); opacity: 0; }
  60% { transform: translateY(2px) scale(1.02) rotate(.6deg); opacity: 1; }
  100% { transform: translateY(0) scale(1) rotate(var(--note-tilt)); }
}
@keyframes note-unpin { 0%, 100% { transform: rotate(-5deg); } 50% { transform: translateY(-2px) rotate(7deg); } }
@keyframes note-notice-in { from { opacity: 0; transform: translateY(-3px); } to { opacity: 1; transform: translateY(0); } }

/* List enter/leave/move for TransitionGroup. */
.note-enter-active { transition: opacity var(--bs-dur-mid) ease, transform var(--bs-dur-mid) var(--bs-ease-pop); }
.note-leave-active { position: absolute; box-sizing: border-box; transition: opacity var(--bs-dur-base) ease, transform var(--bs-dur-base) ease; }
.note-move { transition: transform var(--bs-dur-mid) var(--bs-ease-pop); }
.note-enter-from { opacity: 0; transform: translateY(-12px) scale(.94); }
.note-leave-to { opacity: 0; transform: scale(.9) rotate(5deg); }

.board__empty { margin: 0; padding: 2rem 1rem; border: 1.5px dashed rgba(185, 167, 255, .5); border-radius: 1.1rem; color: var(--bs-ink-muted); text-align: center; }

.board__hint { display: flex; align-items: center; gap: .45rem; margin: 0; color: var(--bs-ink-subtle); font-size: .8rem; }
.board__hint a { flex: none; color: var(--bs-link); text-decoration: underline; text-decoration-style: dotted; text-underline-offset: 3px; }
.board__notice { position: absolute; top: calc(100% + .15rem); left: 0; margin: 0; color: var(--bs-accent-ink); font-size: .84rem; line-height: 1.3; }

.board__error { display: flex; align-items: center; gap: .45rem; margin: 0; padding: .6rem .85rem; border: 1px dashed rgba(255, 143, 179, .5); border-radius: .9rem; background: var(--bs-tint-pink); color: var(--bs-accent-strong); font-size: .84rem; }

@media (max-width: 560px) {
  .note-form { transform: none; }
  .note-form__foot { flex-direction: column; align-items: stretch; }
  .note-form__send { justify-content: center; }
  .note { padding-right: 1.4rem; }
  .note__remove { opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .note, .note::after, .note__remove, .note-form__send { transition: none; }
  .note:hover { transform: none; }
  .note.is-fresh, .note.is-removing .note__pin { animation: none; }
  .note-form__notice { animation: none; }
  .note-enter-active, .note-leave-active, .note-move { transition: none; }
}
</style>
