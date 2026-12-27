<script setup lang="ts">
import { siteConfig } from '../../src/config/site';
import { writeClipboardText } from '../utils/clipboard';
import { drawShareCard, SHARE_CARD_FONT } from '../utils/share-card';

const props = defineProps<{
  title: string; description: string; url: string; slug: string; category?: string; dateLabel: string;
}>();
const ready = ref(false);
const busy = ref<'share' | 'copy' | 'card' | null>(null);
const message = ref('');
const copied = ref(false);
const receipt = ref(0);
const manualText = ref('');
const manual = ref<HTMLTextAreaElement | null>(null);
const manualId = useId();
const previewOpen = ref(false);
const preview = ref('');
const previewButton = ref<HTMLButtonElement | null>(null);
let active = false;
let operation = 0;
let copyController: AbortController | null = null;
let finishFontWait: (() => void) | null = null;

const shareText = computed(() => [`《${props.title}》`, props.description, props.url].join('\n'));
const available = () => active && !busy.value;
const begin = (action: 'share' | 'copy' | 'card') => {
  busy.value = action;
  message.value = '';
  manualText.value = '';
  copied.value = false;
  return ++operation;
};
const current = (token: number) => active && token === operation;

const offerManual = async (value: string, token: number) => {
  if (!current(token)) return;
  manualText.value = value;
  message.value = '未能自动复制，已选中下方内容。请长按复制，或按 Ctrl+C / ⌘C。';
  await nextTick();
  if (!current(token)) return;
  manual.value?.focus({ preventScroll: true });
  manual.value?.select();
};

const copy = async (value: string, action: 'share' | 'copy') => {
  if (!available()) return;
  const token = begin(action);
  copyController = new AbortController();
  const result = await writeClipboardText(value, { signal: copyController.signal });
  if (!current(token)) return;
  if (result === 'copied') {
    copied.value = true;
    receipt.value += 1;
    message.value = action === 'copy' ? '链接已复制，可以贴给朋友啦。' : '标题、摘要和链接已复制，可以贴给朋友啦。';
  } else if (result !== 'cancelled') await offerManual(value, token);
  if (current(token)) { busy.value = null; copyController = null; }
};

const share = async () => {
  if (!available()) return;
  if (!navigator.share) { await copy(shareText.value, 'share'); return; }
  const token = begin('share');
  try {
    await navigator.share({ title: props.title, text: props.description, url: props.url });
    if (current(token)) message.value = '已完成系统分享操作。';
  } catch (error) {
    if (!current(token)) return;
    // Closing a native share sheet is an intentional cancellation. Never write
    // to the clipboard as a hidden side effect of cancellation or refusal.
    message.value = error instanceof Error && error.name === 'AbortError'
      ? '这次先不分享，小笺还在这里。'
      : '系统分享暂时不可用，可以试试「只抄链接」，或收下纸卡。';
  } finally { if (current(token)) busy.value = null; }
};

const waitForCardFonts = () => new Promise<void>((resolve) => {
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    window.clearTimeout(timer);
    finishFontWait = null;
    resolve();
  };
  const timer = window.setTimeout(finish, 2000);
  finishFontWait = finish;
  try {
    const text = [props.title, props.description, props.category, props.dateLabel, siteConfig.author, siteConfig.name].join(' ');
    // Reuse the site's two subsets. A stalled font request can delay the first
    // preview briefly, but cannot trap the action or update a departed page.
    Promise.all([
      document.fonts.load(`700 55px ${SHARE_CARD_FONT}`, text),
      document.fonts.load(`400 29px ${SHARE_CARD_FONT}`, text),
    ]).then(finish, finish);
  } catch { finish(); }
});

const openCard = async () => {
  if (!available()) return;
  if (preview.value) { previewOpen.value = !previewOpen.value; return; }
  const token = begin('card');
  try {
    await waitForCardFonts();
    if (!current(token)) return;
    const canvas = drawShareCard({
      title: props.title, description: props.description, category: props.category,
      dateLabel: props.dateLabel, author: siteConfig.author, siteName: siteConfig.name,
    });
    if (!canvas) throw new Error('Canvas unavailable');
    preview.value = canvas.toDataURL('image/png');
    previewOpen.value = true;
    message.value = '纸卡展开啦。确认后可以下载，也可以长按图片保存。';
  } catch {
    message.value = '暂时没能折好纸卡，请重试，或先复制文章链接。';
  } finally { if (current(token)) busy.value = null; }
};
const download = () => {
  if (!active || !preview.value) return;
  const link = document.createElement('a');
  link.href = preview.value;
  link.download = `${props.slug}-share-card.png`;
  link.click();
  message.value = '已交给浏览器下载，请确认文件已保存；也可以长按图片保存。';
};
const closeCard = async () => {
  previewOpen.value = false;
  await nextTick();
  if (active) previewButton.value?.focus({ preventScroll: true });
};

// The old article can stay mounted while the next route loads. Release the
// font wait immediately, including its fallback timer, before it can draw.
const cancelPendingCard = () => {
  if (busy.value !== 'card') return;
  operation += 1;
  busy.value = null;
  finishFontWait?.();
};
onBeforeRouteLeave(cancelPendingCard);
onBeforeRouteUpdate((to, from) => {
  if (to.path !== from.path) cancelPendingCard();
});
onMounted(() => { active = true; ready.value = true; });
onBeforeUnmount(() => { active = false; operation += 1; copyController?.abort(); finishFontWait?.(); });
</script>

<template>
  <section class="story-share" aria-label="把这篇小笺带走" :aria-busy="Boolean(busy)">
    <span class="story-share__tape" aria-hidden="true"></span>
    <span class="story-share__fold" aria-hidden="true">✧</span>
    <p class="story-share__kicker">这篇文章 · SHARE</p>
    <h2>把这篇文章分享出去。</h2>
    <p class="story-share__text">复制永久链接，或生成一张带文章标题、摘要和日期的纸卡。</p>
    <a class="story-share__address" :href="url">{{ url }}</a>
    <p v-if="!ready" class="story-share__text">可以直接选中上面的永久链接复制；开启 JavaScript 后还能生成纸卡。</p>
    <div class="story-share__actions">
      <button type="button" class="story-share__primary" :disabled="!ready" :aria-disabled="Boolean(busy)" @click="share">{{ busy === 'share' ? '正在递出…' : '递给朋友 ➤' }}</button>
      <button ref="previewButton" type="button" :disabled="!ready" :aria-disabled="Boolean(busy)" :aria-expanded="previewOpen" @click="openCard">{{ busy === 'card' ? '正在折纸…' : previewOpen ? '合上纸卡 ✧' : '收下纸卡 ↓' }}</button>
      <button type="button" :class="{ 'is-done': copied }" :disabled="!ready" :aria-disabled="Boolean(busy)" @click="copy(url, 'copy')">{{ busy === 'copy' ? '正在抄写…' : '只抄链接 ✂' }}</button>
    </div>
    <div class="story-share__receipt" role="status" aria-live="polite" aria-atomic="true">
      <span v-if="copied" :key="receipt" class="story-share__stamp" aria-hidden="true">抄好啦 ✦</span>
      <span>{{ message }}</span>
    </div>
    <div v-if="manualText" class="story-share__manual">
      <label :for="manualId">手动带走的内容</label>
      <textarea :id="manualId" ref="manual" :value="manualText" readonly rows="4" spellcheck="false" @focus="($event.target as HTMLTextAreaElement).select()"></textarea>
    </div>
    <figure v-if="previewOpen" class="story-share__preview">
      <img :src="preview" :alt="`《${title}》的分享纸卡，含标题、摘要、日期与作者`" width="1200" height="630" />
      <figcaption>1200 × 630 PNG · 在你的设备上绘制，无需上传</figcaption>
      <div class="story-share__actions">
        <button type="button" class="story-share__primary" @click="download">下载 PNG 纸卡 ↓</button>
        <button type="button" @click="closeCard">合上预览</button>
      </div>
    </figure>
  </section>
</template>

<style scoped>
.story-share { position: relative; display: grid; justify-items: center; gap: .3rem; max-width: 36rem; margin: 1.7rem auto .2rem; padding: 1.4rem 1.1rem 1rem; border: 1px solid var(--bs-border-accent); border-radius: .35rem .9rem 1.3rem .35rem; background: var(--bs-paper-strong); box-shadow: var(--bs-shadow-soft); text-align: center; }
.story-share__tape { position: absolute; top: -.48rem; left: 1.8rem; width: 4rem; height: 1rem; background: rgba(255, 228, 138, .68); transform: rotate(-3deg); clip-path: polygon(3% 10%, 97% 0, 100% 88%, 2% 100%); }
.story-share__fold { position: absolute; top: -.65rem; right: .9rem; display: grid; place-items: center; width: 2rem; height: 2.4rem; border: 1px solid var(--bs-border-accent); background: var(--bs-tint-lilac); color: var(--bs-accent-ink); clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%); transform: rotate(7deg); transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.story-share:hover .story-share__fold { transform: rotate(-5deg) translateY(-3px); }
.story-share__kicker { margin: 0; color: var(--bs-accent-ink); font-size: .65rem; letter-spacing: .14em; }
.story-share h2 { margin: .2rem 0; color: var(--bs-ink); font-size: clamp(1.05rem, 3.5vw, 1.28rem); line-height: 1.6; }
.story-share__text { margin: 0; color: var(--bs-ink-soft); font-size: .8rem; line-height: 1.7; }
.story-share__address { max-width: 100%; margin: .2rem 0; color: var(--bs-link-strong); font-size: .72rem; line-height: 1.65; overflow-wrap: anywhere; text-underline-offset: .22em; }
.story-share__actions { display: flex; flex-wrap: wrap; justify-content: center; gap: .5rem; margin-top: .65rem; }
.story-share button { min-height: 2.75rem; padding: .45rem .8rem; border: 1px dashed var(--bs-border-accent); border-radius: 999px; background: var(--bs-surface); color: var(--bs-ink-body); font: inherit; font-size: .8rem; cursor: pointer; transition: transform var(--bs-dur-quick) var(--bs-ease-pop), background-color var(--bs-dur-quick) ease, box-shadow var(--bs-dur-quick) ease; }
.story-share button:hover:not(:disabled):not([aria-disabled="true"]) { transform: translateY(-3px) rotate(-1deg); background: var(--bs-tint-yellow); }
.story-share button.story-share__primary { border-style: solid; border-color: var(--bs-ink-line); background: var(--bs-yellow); color: var(--bs-ink-on-accent); font-weight: 700; box-shadow: 2px 2px 0 var(--bs-ink-line); }
.story-share button.story-share__primary:hover:not(:disabled):not([aria-disabled="true"]) { box-shadow: 4px 5px 0 var(--bs-ink-line); }
.story-share button:disabled, .story-share button[aria-disabled="true"] { cursor: wait; opacity: .65; }
.story-share button.is-done { border-color: var(--bs-pink); background: var(--bs-tint-pink); color: var(--bs-accent-ink); }
.story-share :is(button, a, textarea):focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 3px; }
.story-share__receipt { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: .4rem; min-height: 1.8rem; margin-top: .5rem; color: var(--bs-ink-soft); font-size: .76rem; line-height: 1.7; }
.story-share__stamp { padding: .1rem .5rem; border: 1px dashed currentColor; border-radius: .3rem; color: var(--bs-accent-ink); white-space: nowrap; animation: share-stamp var(--bs-dur-mid) var(--bs-ease-pop); }
.story-share__manual { display: grid; gap: .35rem; width: 100%; margin-top: .5rem; text-align: left; }
.story-share__manual label { color: var(--bs-ink-body); font-size: .8rem; }
.story-share__manual textarea { box-sizing: border-box; width: 100%; min-height: 6rem; padding: .7rem; border: 1px dashed var(--bs-border-accent); border-radius: .7rem; background: var(--bs-surface); color: var(--bs-ink); font: inherit; font-size: .85rem; resize: vertical; }
.story-share__preview { width: 100%; min-width: 0; margin: .8rem 0 0; padding-top: 1rem; border-top: 1px dashed var(--bs-border-accent); animation: share-unfold var(--bs-dur-mid) var(--bs-ease-pop); }
.story-share__preview img { display: block; width: 100%; height: auto; border-radius: .5rem; box-shadow: var(--bs-shadow-soft); }
.story-share__preview figcaption { margin-top: .6rem; color: var(--bs-ink-soft); font-size: .72rem; line-height: 1.7; }
@keyframes share-stamp { from { opacity: 0; transform: scale(1.25) rotate(-9deg); } to { opacity: 1; transform: scale(1) rotate(-3deg); } }
@keyframes share-unfold { from { opacity: 0; transform: translateY(-.5rem) rotate(-1deg); } to { opacity: 1; transform: none; } }
@media (max-width: 480px) { .story-share { padding-inline: .8rem; } .story-share__actions { display: grid; width: 100%; } .story-share button { width: 100%; } }
@media (prefers-reduced-motion: reduce) { .story-share *, .story-share:hover * { animation: none; transition: none; transform: none; } }
html.bs-reduced-motion .story-share *, html.bs-reduced-motion .story-share:hover * { animation: none; transition: none; transform: none; }
</style>
