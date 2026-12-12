<script setup lang="ts">
import type { GuestMessage } from '../composables/useMessageBoard';
import { useMessageLetter } from '../composables/useMessageLetter';
import { clearMessageDraft, readMessageDraft, saveMessageDraft } from '../composables/useMessageDraft';

const props = defineProps<{ ready: boolean; shared: boolean; pending: boolean; post: (name: string, text: string) => Promise<GuestMessage | null> }>();
const emit = defineEmits<{ posted: [message: GuestMessage] }>();
const nuxtApp = useNuxtApp();
const { draftName, draftText, busy, canSubmit, canUseStarter, notice, noticeKind, receiptCount,
  startComposition, endComposition, useStarter, submit } = useMessageLetter({
  ready: toRef(props, 'ready'), pending: toRef(props, 'pending'), shared: toRef(props, 'shared'),
  post: (name, text) => props.post(name, text), onPosted: (message) => emit('posted', message),
});
const editor = ref<HTMLTextAreaElement | null>(null);
const interactive = ref(false);
const inspiration = ref('hello');
const turn = ref(0);
const draftVaultReady = ref(false);
const draftSaveState = ref<'idle' | 'saving' | 'saved' | 'cleared' | 'unavailable'>('idle');
const hasDraft = computed(() => Boolean(draftText.value.trim()));
let earlyDraft: { name: string; text: string } | undefined;
let draftSaveTimer = 0;
const starters = [
  { id: 'hello', label: '路过一下', mark: '☁', hint: '路过这里，有哪一处让你想停一停？', opening: '路过这里，想留下一句：' },
  { id: 'little', label: '分享小事', mark: '✿', hint: '今天，有没有一件小事让你轻轻笑了？', opening: '今天遇到的一点小温暖：' },
  { id: 'wish', label: '送句祝福', mark: '✦', hint: '给下一位路过的人，留一点温柔吧。', opening: '送给下一位路过的你：' },
] as const;
const selected = computed(() => starters.find((starter) => starter.id === inspiration.value)!);
const remaining = computed(() => 500 - draftText.value.length);
const previewName = computed(() => draftName.value.trim() || '匿名旅人');
const insertStarter = async () => {
  if (!interactive.value || !useStarter(selected.value.opening)) return;
  await nextTick();
  editor.value?.focus({ preventScroll: true });
  editor.value?.setSelectionRange(draftText.value.length, draftText.value.length);
};
const persistDraft = () => {
  window.clearTimeout(draftSaveTimer);
  if (!draftText.value.trim()) {
    draftSaveState.value = clearMessageDraft() ? 'cleared' : 'unavailable';
    return;
  }
  draftSaveState.value = saveMessageDraft({ name: draftName.value, text: draftText.value }) ? 'saved' : 'unavailable';
};
const queueDraftSave = () => {
  if (!draftVaultReady.value) return;
  window.clearTimeout(draftSaveTimer);
  if (!draftText.value.trim()) {
    persistDraft();
    return;
  }
  draftSaveState.value = 'saving';
  draftSaveTimer = window.setTimeout(persistDraft, 450);
};
const discardDraft = () => {
  draftName.value = '';
  draftText.value = '';
  draftSaveState.value = clearMessageDraft() ? 'cleared' : 'unavailable';
};
const draftHelp = computed(() => {
  if (draftSaveState.value === 'saving') return '正在把草稿收进本机抽屉…';
  if (draftSaveState.value === 'saved') return '草稿已保存在这台设备的浏览器中，不会上传。';
  if (draftSaveState.value === 'cleared') return '草稿匣已清空；投递后的留言不会留在草稿匣。';
  if (draftSaveState.value === 'unavailable') return hasDraft.value
    ? '浏览器未能保存草稿；请先复制文字后再离开。'
    : '未能从本机草稿匣清除副本，可以再试一次。';
  return '写到一半也没关系，内容会自动保存在这台设备，不会上传。';
});
watch([draftName, draftText], queueDraftSave, { flush: 'sync' });
onBeforeMount(() => {
  if (!nuxtApp.isHydrating) return;
  // Capture native writing without changing the client's first render: its
  // preview and counter must still match the server's empty letter.
  earlyDraft = { name: document.querySelector<HTMLInputElement>('#message-name')?.value || '',
    text: document.querySelector<HTMLTextAreaElement>('#message-text')?.value || '' };
});
onMounted(() => {
  const nativeDraft = earlyDraft;
  const hasNativeDraft = Boolean(nativeDraft && (nativeDraft.name || nativeDraft.text));
  if (hasNativeDraft && nativeDraft) {
    draftName.value = nativeDraft.name;
    draftText.value = nativeDraft.text;
  } else {
    const savedDraft = readMessageDraft();
    if (savedDraft) {
      draftName.value = savedDraft.name;
      draftText.value = savedDraft.text;
      draftSaveState.value = 'saved';
    }
  }
  earlyDraft = undefined;
  draftVaultReady.value = true;
  if (hasNativeDraft) persistDraft();
  interactive.value = true;
});
onBeforeUnmount(() => {
  if (!draftVaultReady.value) return;
  window.clearTimeout(draftSaveTimer);
  persistDraft();
});
</script>

<template>
  <section class="letter-desk" aria-labelledby="letter-desk-title" :data-ready="interactive">
    <header class="letter-desk__head">
      <div><p class="letter-desk__eyebrow">A LITTLE NOTE, A LITTLE WARMTH</p><h2 id="letter-desk-title">折纸写信台</h2><p>把路过的一点心情，折成一张小纸条。</p></div>
      <div class="letter-desk__art" aria-hidden="true">
        <span class="letter-desk__flight"></span>
        <svg :key="turn" class="letter-desk__bird" :class="{ 'is-turning': turn > 0 }" viewBox="0 0 120 88" fill="none">
          <path d="m13 41 94-27-34 59-16-23-44-9Z" class="letter-desk__wing" />
          <path d="m13 41 94-27-50 36m50-36L73 73 57 50l-5 19-10-24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
          <path d="m57 50 16 23m-21-4 12-8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
          <circle cx="81" cy="34" r="2" fill="currentColor" /><path d="M82 42c3 2 5 0 5-2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" />
          <path d="m14 16 2 4 4 1-4 2-1 4-2-4-4-1 4-2 1-4Zm87 48 1 3 4 1-3 1-1 4-2-3-3-1 3-2 1-3Z" fill="var(--bs-pink)" />
        </svg>
        <span>慢慢写 · 不着急</span>
      </div>
    </header>

    <fieldset class="letter-desk__starters">
      <legend>选一枚起笔签 <small>只帮你想开头</small></legend>
      <label v-for="starter in starters" :key="starter.id" class="letter-desk__starter">
        <input v-model="inspiration" type="radio" name="message-inspiration" :value="starter.id" :aria-label="starter.label" :disabled="!interactive" @change="turn++" />
        <span aria-hidden="true">{{ starter.mark }}</span><span>{{ starter.label }}</span><i aria-hidden="true"></i>
      </label>
    </fieldset>
    <div class="letter-desk__inspiration">
      <p>{{ selected.hint }}</p>
      <button type="button" :disabled="!interactive || !canUseStarter" aria-describedby="letter-starter-help" @click="insertStarter">用这句开头 <span aria-hidden="true">↙</span></button>
      <small id="letter-starter-help">{{ draftText.length ? '你已经起笔啦，签上的灵感可以换，写下的话会留着。' : '喜欢这个开头，再把它写进空白纸条。' }}</small>
    </div>

    <div class="letter-desk__workspace">
      <form class="note-form" aria-label="写一张留言" @submit.prevent="submit">
        <span class="note-form__tape" aria-hidden="true"></span>
        <label class="note-form__label" for="message-name">你的称呼</label>
        <input id="message-name" v-model="draftName" class="note-form__name" type="text" maxlength="20" placeholder="匿名旅人" autocomplete="nickname" />
        <label class="note-form__label" for="message-text">想留下的话</label>
        <textarea id="message-text" ref="editor" v-model="draftText" class="note-form__text" maxlength="500" rows="5" placeholder="今天遇到了一件小事，想讲给路过的人听……" aria-describedby="letter-post-scope letter-draft-help" @compositionstart="startComposition" @compositionend="endComposition"></textarea>
        <div id="letter-draft-help" class="note-form__draft-help">
          <span role="status" aria-live="polite">{{ draftHelp }}</span>
          <button v-if="hasDraft || draftSaveState === 'unavailable'" type="button" class="note-form__discard" @click="discardDraft">清空草稿</button>
        </div>
        <p id="letter-post-scope" class="letter-desk__scope"><span aria-hidden="true">{{ ready ? shared ? '◉' : '◌' : '…' }}</span>{{ !ready ? '正在确认留言墙的状态，可以先写，准备好再投递。' : shared ? '投递后会公开出现在留言墙，让所有路过的人看见。' : '当前是本地墙，仅本地可见，不会投递到公开留言墙。' }}</p>
        <div class="note-form__foot">
          <span class="note-form__count" :class="{ 'is-tight': remaining < 60 }">还能写 {{ remaining }} 字</span>
          <button type="submit" class="note-form__send" :disabled="!interactive || !canSubmit" :aria-busy="busy"><span aria-hidden="true">{{ busy ? '…' : '✉' }}</span>{{ busy ? '正在贴上…' : '贴上留言墙' }}</button>
        </div>
        <p class="note-form__live" role="status" aria-live="polite" aria-atomic="true">{{ notice }}</p>
        <div class="letter-desk__receipt" :data-state="noticeKind" aria-hidden="true">
          <p v-if="notice" class="note-form__notice">{{ notice }}</p>
          <span v-if="noticeKind === 'success'" :key="receiptCount" class="letter-desk__stamp">{{ shared ? '贴好啦' : '本页可见' }}<i>✦</i></span>
        </div>
      </form>

      <details class="letter-desk__preview" open>
        <summary>看看这张信笺 <small>预览不会投递</small><span aria-hidden="true">＋</span></summary>
        <div class="letter-preview">
          <div class="letter-preview__heading"><span>给路过这里的你</span><b>未投递</b></div>
          <div class="letter-preview__paper">
            <span class="letter-preview__ornament" aria-hidden="true">✦</span>
            <p v-if="draftText.length" class="letter-preview__text">{{ draftText }}</p>
            <p v-else class="letter-preview__empty">这里还空着，<br>等你写下一点点心情。<span aria-hidden="true">﹏﹏﹏</span></p>
            <footer><span>来自</span><strong>{{ previewName }}</strong></footer>
          </div>
          <div class="letter-preview__fold" aria-hidden="true"><span>✿</span><i></i></div>
          <p class="letter-preview__caption">一张还在写的小纸条<br>只有按下投递，才会贴上墙。</p>
        </div>
      </details>
    </div>
  </section>
</template>

<style scoped>
.letter-desk { min-width: 0; color: var(--bs-ink); }
.letter-desk__head { display: flex; align-items: center; justify-content: space-between; gap: .8rem; padding-bottom: .8rem; }
.letter-desk__head > div:first-child { min-width: 0; }
.letter-desk__eyebrow { margin: 0 0 .3rem; color: var(--bs-accent-ink); font: .54rem/1.6 ui-monospace, monospace; letter-spacing: .12em; }
.letter-desk__head h2 { margin: 0; font-size: clamp(1.25rem, 3vw, 1.6rem); font-weight: 600; letter-spacing: .04em; }
.letter-desk__head p:last-child { margin: .3rem 0 0; color: var(--bs-ink-soft); font-size: .8rem; line-height: 1.8; }
.letter-desk__art { position: relative; flex: 0 0 7rem; color: var(--bs-ink-on-accent); text-align: center; }
.letter-desk__art svg { position: relative; display: block; width: 7rem; overflow: visible; }
.letter-desk__wing { fill: var(--bs-yellow); }
.letter-desk__art > span:last-child { color: var(--bs-accent-ink); font-size: .56rem; letter-spacing: .12em; }
.letter-desk__flight { position: absolute; left: -.5rem; top: 2.5rem; width: 3.5rem; height: 2rem; border: 1px dashed var(--bs-border-accent); border-right: 0; border-bottom: 0; border-radius: 65% 30%; transform: rotate(-28deg); }
.letter-desk__starters { display: flex; flex-wrap: wrap; gap: .5rem; min-width: 0; margin: 0; padding: .7rem 0 0; border: 0; }
.letter-desk__starters legend { padding: 0; color: var(--bs-ink-body); font-size: .78rem; }
.letter-desk__starters legend small { margin-left: .4rem; color: var(--bs-ink-soft); font-size: .65rem; }
.letter-desk__starter { position: relative; display: inline-flex; align-items: center; gap: .4rem; min-height: 44px; padding: .4rem .8rem; border: 1px dashed var(--bs-border-accent); border-radius: .35rem .8rem .45rem .65rem; background: var(--bs-paper-strong); color: var(--bs-ink-body); font-size: .76rem; cursor: pointer; transition: background var(--bs-dur-quick) ease, transform var(--bs-dur-quick) var(--bs-ease-pop); }
.letter-desk__starter input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.letter-desk__starter > span:first-of-type { color: var(--bs-accent-ink); font-size: 1rem; }
.letter-desk__starter i { width: .3rem; height: .3rem; border: 1px solid var(--bs-border-accent); border-radius: 50%; }
.letter-desk__starter:has(input:checked) { background: var(--bs-tint-yellow); border-style: solid; }
.letter-desk__starter:has(input:checked) i { background: var(--bs-accent-ink); border-color: var(--bs-accent-ink); }
.letter-desk__starter:has(input:focus-visible) { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }
.letter-desk__starter:hover { transform: translateY(-2px); }
.letter-desk__inspiration { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: .15rem .6rem; margin: .65rem 0 1.2rem; padding: .65rem .8rem; border-left: 2px solid var(--bs-lilac); border-radius: 0 .7rem .7rem 0; background: var(--bs-tint-lilac); }
.letter-desk__inspiration p { margin: 0; color: var(--bs-ink-body); font-size: .78rem; line-height: 1.8; }
.letter-desk__inspiration > small { grid-column: 1 / -1; color: var(--bs-ink-soft); font-size: .64rem; line-height: 1.8; }
.letter-desk__inspiration button { min-height: 44px; padding: .2rem .5rem; border: 1px solid var(--bs-border-accent); border-radius: .4rem; background: var(--bs-paper-strong); color: var(--bs-link-strong); font: inherit; font-size: .7rem; cursor: pointer; }
.letter-desk__inspiration button:disabled { color: var(--bs-ink-soft); opacity: .65; cursor: default; }
.letter-desk__workspace { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 1.1rem; align-items: start; }
.note-form { position: relative; display: grid; gap: .45rem; min-width: 0; padding: 1.2rem 1rem 1rem; border: 1px solid var(--bs-border-accent); border-radius: .6rem 1rem 1rem .6rem; background: var(--bs-paper-strong); box-shadow: 0 4px 0 -1px var(--bs-tint-pink); }
.note-form__tape { position: absolute; top: -.4rem; left: 1.1rem; width: 3.8rem; height: .8rem; border: 1px solid var(--bs-border); background: var(--bs-tint-yellow); transform: rotate(-5deg); pointer-events: none; }
.note-form__label { color: var(--bs-ink-body); font-size: .73rem; letter-spacing: .08em; }
.note-form__name, .note-form__text { box-sizing: border-box; width: 100%; min-width: 0; margin: 0 0 .3rem; padding: .6rem .7rem; border: 1px solid var(--bs-border-accent); border-radius: .6rem; background: var(--bs-surface-solid); color: var(--bs-ink); font: inherit; font-size: .88rem; line-height: 1.8; transition: border-color var(--bs-dur-quick) ease, box-shadow var(--bs-dur-quick) ease; }
.note-form__text { min-height: 10.2rem; resize: vertical; }
.note-form__name:focus, .note-form__text:focus { outline: 2px solid var(--bs-link-strong); outline-offset: 2px; border-color: var(--bs-lilac); }
.note-form__draft-help { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: .15rem .5rem; margin: -.15rem 0 .3rem; color: var(--bs-ink-soft); font-size: .64rem; line-height: 1.75; }
.note-form__discard { min-height: 32px; padding: .15rem .4rem; border: 1px dashed var(--bs-border-accent); border-radius: .4rem; background: transparent; color: var(--bs-link-strong); font: inherit; font-size: .64rem; cursor: pointer; }
.note-form__discard:hover { background: var(--bs-tint-pink); }
.letter-desk__scope { display: flex; align-items: baseline; gap: .35rem; margin: .1rem 0 .25rem; padding: .45rem .55rem; border: 1px dashed var(--bs-border-accent); border-radius: .4rem; color: var(--bs-ink-body); background: var(--bs-tint-yellow); font-size: .69rem; line-height: 1.75; }
.letter-desk__scope > span { flex: none; color: var(--bs-accent-ink); }
.note-form__foot { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .6rem; margin-top: .3rem; }
.note-form__count { color: var(--bs-ink-soft); font-size: .69rem; font-variant-numeric: tabular-nums; }
.note-form__count.is-tight { color: var(--bs-accent-strong); }
.note-form__send { display: inline-flex; align-items: center; justify-content: center; gap: .35rem; min-height: 44px; padding: .55rem .85rem; border: 1px solid var(--bs-ink-line, var(--bs-border-accent)); border-radius: .6rem 1rem .65rem .8rem; background: var(--bs-yellow); color: var(--bs-ink-on-accent); font: inherit; font-size: .76rem; font-weight: 600; cursor: pointer; box-shadow: 2px 3px 0 var(--bs-tint-pink); transition: transform var(--bs-dur-quick) var(--bs-ease-pop), box-shadow var(--bs-dur-quick) ease; }
.note-form__send:hover:not(:disabled) { transform: translateY(-2px) rotate(-1deg); box-shadow: 3px 5px 0 var(--bs-tint-pink); }
.note-form__send:disabled { opacity: .55; cursor: not-allowed; }
.note-form__live { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.letter-desk__receipt { position: relative; min-width: 0; }
.note-form__notice { margin: .25rem 0 0; color: var(--bs-ink-body); font-size: .71rem; line-height: 1.8; overflow-wrap: anywhere; }
.letter-desk__receipt[data-state='success'] { padding-right: 3.2rem; min-height: 2.8rem; }
.letter-desk__stamp { position: absolute; right: -.1rem; top: .2rem; display: grid; place-content: center; width: 2.9rem; height: 2.6rem; border: 2px double var(--bs-accent-ink); border-radius: 50%; color: var(--bs-accent-ink); font-size: .58rem; text-align: center; line-height: 1.4; transform: rotate(-12deg); animation: letter-receipt var(--bs-dur-slow) var(--bs-ease-pop) both; }
.letter-desk__stamp i { font-style: normal; font-size: .7rem; }
.letter-desk__preview { min-width: 0; border-top: 1px dashed var(--bs-border-accent); }
.letter-desk__preview summary { display: flex; align-items: center; flex-wrap: wrap; gap: .3rem .5rem; min-height: 44px; padding: .45rem .2rem; color: var(--bs-ink-body); font-size: .73rem; cursor: pointer; list-style: none; }
.letter-desk__preview summary::-webkit-details-marker { display: none; }
.letter-desk__preview summary small { color: var(--bs-ink-soft); font-size: .6rem; }
.letter-desk__preview summary > span { margin-left: auto; color: var(--bs-accent-ink); }
.letter-desk__preview[open] summary > span { transform: rotate(45deg); }
.letter-preview { position: relative; min-width: 0; padding: .6rem .2rem 0; }
.letter-preview__heading { position: relative; z-index: 1; display: flex; justify-content: space-between; flex-wrap: wrap; gap: .4rem; margin-bottom: .6rem; padding: 0 .3rem; color: var(--bs-ink-soft); font-size: .62rem; }
.letter-preview__heading b { padding: .05rem .3rem; border: 1px dashed var(--bs-border-accent); border-radius: .2rem; color: var(--bs-accent-ink); font-weight: 400; }
.letter-preview__paper { position: relative; z-index: 1; min-height: 13rem; padding: 2rem 1rem 1.6rem; border: 1px solid var(--bs-border-accent); border-radius: .3rem .4rem .6rem .3rem; background: repeating-linear-gradient(transparent 0 1.95rem, var(--bs-tint-lilac) 1.95rem 2rem), var(--bs-paper); box-shadow: 3px 4px 0 var(--bs-tint-yellow); }
.letter-preview__ornament { position: absolute; top: .35rem; right: .6rem; color: var(--bs-accent-ink); font-size: .95rem; }
.letter-preview__text { margin: 0; color: var(--bs-ink-body); font-size: .87rem; line-height: 2rem; overflow-wrap: anywhere; white-space: pre-wrap; }
.letter-preview__empty { margin: .8rem 0 2rem; color: var(--bs-ink-soft); font-size: .85rem; line-height: 2; text-align: center; }
.letter-preview__empty > span { display: block; margin-top: .8rem; color: var(--bs-accent-ink); font-size: 1.1rem; letter-spacing: .2rem; }
.letter-preview__paper footer { display: flex; justify-content: flex-end; align-items: baseline; gap: .4rem; margin-top: 1rem; color: var(--bs-ink-soft); font-size: .65rem; }
.letter-preview__paper footer strong { max-width: 80%; color: var(--bs-ink); font-size: .78rem; font-weight: 500; overflow-wrap: anywhere; }
.letter-preview__fold { position: relative; height: 2.3rem; margin: -.25rem -.15rem 0; border: 1px solid var(--bs-border-accent); border-radius: 0 0 .6rem .6rem; background: var(--bs-tint-pink); }
.letter-preview__fold i { position: absolute; inset: 0; background: var(--bs-tint-yellow); clip-path: polygon(0 0, 50% 88%, 100% 0); }
.letter-preview__fold > span { position: absolute; z-index: 2; top: .45rem; left: calc(50% - .7rem); display: grid; place-items: center; width: 1.4rem; height: 1.4rem; border: 1px solid var(--bs-border-accent); border-radius: 50%; background: var(--bs-paper); color: var(--bs-accent-ink); font-size: .8rem; }
.letter-preview__caption { margin: .65rem 0 0; color: var(--bs-ink-soft); text-align: center; font-size: .62rem; line-height: 1.8; }
.letter-desk button:focus-visible, .letter-desk summary:focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }
.letter-desk__bird.is-turning { transform-origin: 50% 55%; animation: letter-bird var(--bs-dur-slow) var(--bs-ease-soft) both; }
@keyframes letter-bird { from { transform: translate(-7px, 4px) rotate(-9deg); } 65% { transform: translate(3px, -3px) rotate(4deg); } to { transform: none; } }
@keyframes letter-receipt { from { opacity: 0; transform: scale(1.25) rotate(-20deg); } 65% { opacity: 1; transform: scale(.94) rotate(-9deg); } to { opacity: 1; transform: scale(1) rotate(-12deg); } }
@media (max-width: 680px) { .letter-desk__workspace { grid-template-columns: minmax(0, 1fr); gap: 1.4rem; } .letter-desk__art { flex-basis: 5rem; } .letter-desk__art svg { width: 5rem; } .letter-desk__eyebrow { font-size: .47rem; letter-spacing: .06em; } .letter-desk__head h2 { font-size: 1.25rem; } .letter-desk__head p:last-child { font-size: .72rem; } .letter-desk__flight { width: 2rem; top: 2rem; } .letter-preview__paper { min-height: 10rem; } }
@media (max-width: 380px) { .letter-desk__art { display: none; } .letter-desk__starters { gap: .35rem; } .letter-desk__starter { gap: .25rem; padding-inline: .45rem; font-size: .69rem; } .letter-desk__starters legend small { display: inline-block; } .letter-desk__inspiration { grid-template-columns: minmax(0, 1fr); } .letter-desk__inspiration button { justify-self: start; } .note-form { padding-inline: .75rem; } .note-form__foot { align-items: stretch; flex-direction: column; } .note-form__send { width: 100%; } }
@media (prefers-reduced-motion: reduce) { .letter-desk__bird.is-turning, .letter-desk__stamp { animation: none; } .letter-desk__starter, .note-form__name, .note-form__text, .note-form__send { transition: none; } .letter-desk__starter:hover, .note-form__send:hover:not(:disabled) { transform: none; } }
:global(html.bs-reduced-motion .letter-desk__bird.is-turning), :global(html.bs-reduced-motion .letter-desk__stamp), :global(html.bs-motion-paused .letter-desk__bird.is-turning), :global(html.bs-motion-paused .letter-desk__stamp) { animation: none !important; }
</style>
