<script setup lang="ts">
import { writeClipboardText } from '../utils/clipboard';

const props = defineProps<{ feedUrl: string; opml: string }>();
const nuxtApp = useNuxtApp();
const address = ref<HTMLInputElement | null>(null);
const mode = ref<'address' | 'file'>('address');
const ready = ref(false);
const busy = ref(false);
const copied = ref(false);
const message = ref('');
const turn = ref(0);
const contentsTurn = ref(0);
const copyCount = ref(0);
let active = false;
let operation = 0;
let controller: AbortController | undefined;

const cancelCopy = () => {
  operation += 1;
  controller?.abort();
  controller = undefined;
  busy.value = false;
  copied.value = false;
  message.value = '';
};
const changeMode = (event: Event) => {
  const next = (event.target as HTMLInputElement).value;
  if (next !== 'address' && next !== 'file') return;
  cancelCopy();
  mode.value = next;
  turn.value += 1;
};
const selectAddress = () => {
  address.value?.focus({ preventScroll: true });
  address.value?.select();
};
const resetClosedContents = (event: Event) => {
  // Keep the native SSR details, but retire any copy task when it closes.
  if (!(event.target as HTMLDetailsElement).open) contentsTurn.value += 1;
};
const copyAddress = async () => {
  if (!active || busy.value || mode.value !== 'address') return;
  const token = ++operation;
  controller = new AbortController();
  busy.value = true;
  copied.value = false;
  message.value = '';
  const result = await writeClipboardText(props.feedUrl, { signal: controller.signal });
  if (!active || token !== operation || mode.value !== 'address') return;
  controller = undefined;
  busy.value = false;
  if (result === 'copied') {
    copied.value = true;
    copyCount.value += 1;
    message.value = '地址已复制。还差一步：到阅读器中添加并确认订阅。';
  } else if (result !== 'cancelled') {
    await nextTick();
    if (!active || token !== operation) return;
    selectAddress();
    message.value = '未能自动复制，已选中地址。请长按复制，或按 Ctrl+C / ⌘C，再到阅读器中添加。';
  }
};

onBeforeMount(() => {
  if (!nuxtApp.isHydrating) return;
  // Native radios are usable while JS loads. Read their real early choice.
  const choice = document.getElementById('subscribe-delivery-kit')?.querySelector<HTMLInputElement>('input[name="delivery-mode"]:checked')?.value;
  if (choice === 'address' || choice === 'file') mode.value = choice;
});
onMounted(() => { active = true; ready.value = true; });
onBeforeUnmount(() => { active = false; cancelCopy(); });
</script>

<template>
  <section id="subscribe-delivery-kit" class="delivery-kit post-address" :class="{ 'is-turning': turn > 0 }" :data-ready="ready" aria-labelledby="post-address-title">
    <header class="delivery-kit__header">
      <div>
        <p class="delivery-kit__eyebrow">TAKE A LITTLE LIGHT WITH YOU</p>
        <h2 id="post-address-title">把这条星光线路收好</h2>
        <p class="delivery-kit__intro">一张地址便笺，或一封可以带走的小信。</p>
      </div>
      <span class="delivery-kit__issue" aria-hidden="true">星光邮务<br><b>01</b> 条线路</span>
    </header>

    <fieldset class="delivery-kit__choices">
      <legend>选择订阅方式</legend>
      <label class="delivery-kit__choice">
        <input v-model="mode" type="radio" name="delivery-mode" value="address" aria-label="复制地址" aria-describedby="delivery-address-hint" @change="changeMode" />
        <span class="delivery-kit__choice-number" aria-hidden="true">01</span>
        <span>复制地址<small id="delivery-address-hint">给阅读器一张便笺</small></span>
        <span class="delivery-kit__check" aria-hidden="true">✦</span>
      </label>
      <label class="delivery-kit__choice">
        <input v-model="mode" type="radio" name="delivery-mode" value="file" aria-label="导入文件" aria-describedby="delivery-file-hint" @change="changeMode" />
        <span class="delivery-kit__choice-number" aria-hidden="true">02</span>
        <span>导入文件<small id="delivery-file-hint">把整封小信带走</small></span>
        <span class="delivery-kit__check" aria-hidden="true">✦</span>
      </label>
    </fieldset>

    <div class="delivery-kit__tray">
      <span :key="turn" class="delivery-kit__leaf" aria-hidden="true"></span>
      <div class="delivery-kit__pane delivery-kit__pane--address">
        <div class="delivery-kit__paper-head" aria-hidden="true"><span>给下次见面留个地址</span><span>RSS / 全文</span></div>
        <label for="post-feed-address">生活倒影 · 文章与微光</label>
        <div class="delivery-kit__address-row">
          <input id="post-feed-address" ref="address" :value="feedUrl" readonly type="text" inputmode="url" spellcheck="false" aria-describedby="post-feed-help" @click="selectAddress" />
          <button type="button" :disabled="!ready || busy" :aria-busy="busy" aria-label="复制订阅地址" @click="copyAddress">{{ busy ? '正在复制…' : copied ? '再抄一次 ✦' : '复制订阅地址' }}</button>
        </div>
        <p id="post-feed-help" class="delivery-kit__help">复制后，在阅读器里选择“添加订阅”，粘贴这个地址并确认。复制地址本身不会完成订阅。</p>
        <div class="post-address__receipt">
          <p role="status" aria-live="polite" aria-atomic="true">{{ message }}</p>
          <span v-if="copied" :key="copyCount" class="post-address__stamp" aria-hidden="true">地址<br>收好啦</span>
        </div>
        <a :href="feedUrl" class="delivery-kit__raw">查看原始 RSS 文件 <span aria-hidden="true">↗</span></a>
      </div>

      <div class="delivery-kit__pane delivery-kit__pane--file">
        <div class="delivery-kit__paper-head" aria-hidden="true"><span>一封轻轻的小信</span><span>OPML / 01 FEED</span></div>
        <div class="delivery-kit__file-content">
          <div class="delivery-kit__envelope" aria-hidden="true">
            <span class="delivery-kit__file-sheet"><b>生活倒影</b><i></i><i></i><i></i><small>文章 + 微光</small></span>
            <span class="delivery-kit__envelope-fold"></span>
            <span class="delivery-kit__seal">✦</span>
            <span class="delivery-kit__extension">.opml</span>
          </div>
          <div class="delivery-kit__file-copy">
            <h3>把下次见面，装进阅读器</h3>
            <p>下载这封小信，在阅读器的“导入订阅”里选中它，再确认添加。</p>
            <a class="delivery-kit__download" href="/rss.opml" download="生活倒影.opml">下载订阅文件 <span aria-hidden="true">↓</span></a>
            <p class="delivery-kit__file-note">内含 1 条公开 RSS 地址 · 没有阅读记录<br>下载后，还需要在阅读器里导入。</p>
          </div>
        </div>
        <details class="delivery-kit__contents" @toggle="resetClosedContents">
          <summary>看看文件里装了什么<span aria-hidden="true">＋</span></summary>
          <p>只有本站的名字和订阅地址。支持 OPML 的阅读器可以识别它；也可以用上面的地址方式添加。</p>
          <pre class="delivery-kit__xml" tabindex="0" aria-label="订阅文件的完整 OPML 内容">{{ opml }}</pre>
          <CopyTextAction :key="mode + ':' + contentsTurn" :text="opml" label="复制 OPML 内容" success-label="文件内容已复制" manual-label="手动复制 OPML 内容" compact />
        </details>
      </div>
    </div>
    <footer class="delivery-kit__footer"><span aria-hidden="true">✉</span><p>地址和文件，通向同一条星光线路。<br>新的文章和微光，会一起送到。</p><span aria-hidden="true">慢慢读<br>不着急</span></footer>
  </section>
</template>

<style scoped>
.delivery-kit { --delivery-accent: #8d4a64; position: relative; min-width: 0; padding: clamp(1rem, 3vw, 1.5rem); border: 1px solid var(--bs-border-accent); border-radius: .6rem 1.5rem 1.2rem .6rem; background: repeating-linear-gradient(90deg, transparent 0 2.5rem, color-mix(in srgb, var(--bs-border-accent) 18%, transparent) 2.5rem calc(2.5rem + 1px)), var(--bs-paper); box-shadow: 5px 6px 0 var(--bs-tint-lilac), var(--bs-shadow-soft); }
html.bs-dark .delivery-kit { --delivery-accent: var(--bs-accent-strong); }
.delivery-kit *, .delivery-kit *::before, .delivery-kit *::after { box-sizing: border-box; }
.delivery-kit::before { position: absolute; top: -.45rem; left: 1.5rem; width: 3.6rem; height: .9rem; border: 1px solid var(--bs-border); background: var(--bs-tint-lilac); transform: rotate(-5deg); content: ''; }
.delivery-kit__header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.delivery-kit__eyebrow { margin: 0 0 .45rem; color: var(--delivery-accent); font: .58rem/1.6 ui-monospace, monospace; letter-spacing: .1em; }
.delivery-kit h2 { margin: 0; color: var(--bs-ink); font-size: clamp(1.15rem, 3vw, 1.5rem); line-height: 1.5; }
.delivery-kit__intro { margin: .4rem 0 0; color: var(--bs-ink-soft); font-size: .77rem; line-height: 1.7; }
.delivery-kit__issue { flex: 0 0 auto; padding: .5rem .6rem; border: 1px dashed var(--bs-border-accent); color: var(--delivery-accent); background: var(--bs-paper); font-size: .6rem; line-height: 1.7; text-align: center; }
.delivery-kit__issue b { font: 1.25rem ui-monospace, monospace; }
.delivery-kit__choices { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .6rem; min-width: 0; margin: 1.3rem 0 1.2rem; padding: 0; border: 0; }
.delivery-kit__choices legend { margin-bottom: .5rem; padding: 0; color: var(--bs-ink-soft); font-size: .73rem; }
.delivery-kit__choice { position: relative; display: flex; align-items: center; gap: .6rem; min-width: 0; min-height: 4rem; padding: .6rem .8rem; border: 1px solid var(--bs-ink-line); border-radius: .45rem .8rem .45rem .8rem; background: var(--bs-paper); color: var(--bs-ink); cursor: pointer; }
.delivery-kit__choice input { position: absolute; width: 1px; height: 1px; margin: 0; opacity: 0; }
.delivery-kit__choice-number { align-self: start; padding-top: .1rem; color: var(--bs-ink-soft); font: .6rem/1.5 ui-monospace, monospace; }
.delivery-kit__choice > span:nth-of-type(2) { min-width: 0; font-size: .85rem; }
.delivery-kit__choice small { display: block; margin-top: .2rem; color: var(--bs-ink-soft); font-size: .65rem; line-height: 1.5; }
.delivery-kit__check { flex: 0 0 auto; margin-left: auto; color: var(--delivery-accent); opacity: 0; }
.delivery-kit__choice:has(input:checked) { border-color: var(--bs-border-accent); background: var(--bs-tint-yellow); box-shadow: 2px 3px 0 var(--bs-ink-line); }
.delivery-kit__choice:has(input:checked) .delivery-kit__check { opacity: 1; }
.delivery-kit__choice:has(input:focus-visible) { outline: 3px solid var(--bs-link-strong); outline-offset: 3px; }
.delivery-kit__tray { position: relative; isolation: isolate; min-width: 0; }
.delivery-kit__leaf { position: absolute; z-index: -1; inset: 0; border: 1px solid var(--bs-border-accent); border-radius: .4rem .9rem .5rem .9rem; background: var(--bs-tint-pink); translate: 3px 4px; pointer-events: none; }
.delivery-kit.is-turning .delivery-kit__leaf { animation: delivery-paper-turn 440ms var(--bs-ease-glide) both; }
.delivery-kit__pane { min-width: 0; min-height: 18.25rem; padding: clamp(.9rem, 3vw, 1.3rem); border: 1px solid var(--bs-border-accent); border-radius: .4rem .9rem .5rem .9rem; background: radial-gradient(ellipse at 100% 0, var(--bs-tint-yellow), transparent 65%), var(--bs-paper); }
.delivery-kit__pane--file { display: none; }
.delivery-kit:has(input[value="file"]:checked) .delivery-kit__pane--address { display: none; }
.delivery-kit:has(input[value="file"]:checked) .delivery-kit__pane--file { display: block; }
.delivery-kit__paper-head { display: flex; justify-content: space-between; gap: .5rem; flex-wrap: wrap; margin: 0 0 1.5rem; padding-bottom: .65rem; border-bottom: 1px dashed var(--bs-border-accent); color: var(--delivery-accent); font-size: .64rem; letter-spacing: .04em; }
.delivery-kit__paper-head > span:last-child { font-family: ui-monospace, monospace; }
.delivery-kit__pane--address > label { display: block; margin-bottom: .4rem; color: var(--bs-ink-body); font-size: .78rem; }
.delivery-kit__address-row { display: flex; gap: .6rem; }
.delivery-kit__address-row input { width: 100%; min-width: 0; min-height: 2.8rem; padding: .6rem .7rem; border: 1px dashed var(--bs-border-accent); border-radius: .5rem; background: var(--bs-surface); color: var(--bs-ink); font: .8rem var(--bs-font-hand-rich); }
.delivery-kit__address-row button, .delivery-kit__download { display: inline-flex; align-items: center; justify-content: center; gap: 1rem; flex: 0 0 auto; min-height: 2.8rem; padding: .5rem .9rem; border: 1px solid var(--bs-ink-line); border-radius: .5rem; background: var(--bs-yellow); color: var(--bs-ink-on-accent); font: .78rem var(--bs-font-hand-rich); font-weight: 700; box-shadow: 2px 3px 0 var(--bs-ink-line); cursor: pointer; text-decoration: none; }
.delivery-kit__address-row button:hover:enabled, .delivery-kit__download:hover { background: var(--bs-mint); }
.delivery-kit__address-row button:disabled { cursor: wait; opacity: .65; }
.delivery-kit__help { margin: .65rem 0 0; color: var(--bs-ink-soft); font-size: .72rem; line-height: 1.8; }
.post-address__receipt { display: flex; align-items: center; gap: .6rem; min-height: 3.5rem; }
.post-address__receipt p { flex: 1; min-width: 0; margin: .3rem 0; color: var(--bs-ink-soft); font-size: .73rem; line-height: 1.7; }
.post-address__stamp { display: grid; place-content: center; flex: 0 0 auto; width: 3rem; height: 3rem; border: 2px solid var(--bs-accent-strong); border-radius: 50%; color: var(--delivery-accent); font-size: .63rem; text-align: center; line-height: 1.4; transform: rotate(-12deg); animation: delivery-stamp 440ms var(--bs-ease-pop) both; }
.delivery-kit__raw { display: inline-flex; align-items: center; gap: .35rem; min-height: 2.75rem; color: var(--bs-ink-body); font-size: .74rem; text-decoration: underline dotted; text-underline-offset: 4px; }
.delivery-kit__file-content { display: grid; grid-template-columns: 9rem minmax(0, 1fr); align-items: center; gap: 1.7rem; }
.delivery-kit__envelope { position: relative; width: 9rem; height: 8.25rem; margin-block: .5rem; border: 1px solid var(--bs-border-accent); border-radius: .35rem .35rem .6rem .6rem; background: var(--bs-tint-lilac); box-shadow: 3px 4px 0 var(--bs-ink-line); }
.delivery-kit__file-sheet { position: absolute; top: -1rem; left: 1rem; display: grid; gap: .45rem; width: 7rem; height: 7rem; padding: .75rem .7rem; border: 1px solid var(--bs-border-accent); border-radius: .2rem; background: var(--bs-paper); color: var(--bs-ink); transform: rotate(-5deg); }
.delivery-kit__file-sheet b { font-size: .7rem; font-weight: 500; }
.delivery-kit__file-sheet i { height: 1px; background: var(--bs-border-accent); }
.delivery-kit__file-sheet small { color: var(--bs-ink-soft); font-size: .55rem; }
.delivery-kit__envelope-fold { position: absolute; inset: 2.5rem 0 0; border-radius: 0 0 .5rem .5rem; background: linear-gradient(30deg, var(--bs-tint-pink), transparent), var(--bs-paper); clip-path: polygon(0 0, 50% 45%, 100% 0, 100% 100%, 0 100%); }
.delivery-kit__seal { position: absolute; left: 3.5rem; top: 4.6rem; display: grid; place-items: center; width: 2rem; height: 2rem; border: 1px dashed var(--bs-border-accent); border-radius: 50%; background: var(--bs-tint-yellow); color: var(--delivery-accent); }
.delivery-kit__extension { position: absolute; right: -.5rem; bottom: -.45rem; padding: .25rem .5rem; border: 1px solid var(--bs-ink-line); background: var(--bs-yellow); color: var(--bs-ink-on-accent); font: .65rem ui-monospace, monospace; transform: rotate(-5deg); }
.delivery-kit__file-copy { min-width: 0; }
.delivery-kit__file-copy h3 { margin: 0 0 .45rem; color: var(--bs-ink); font-size: 1.1rem; line-height: 1.5; }
.delivery-kit__file-copy > p { margin: 0 0 .8rem; color: var(--bs-ink-soft); font-size: .75rem; line-height: 1.8; }
.delivery-kit__file-copy > .delivery-kit__file-note { margin: .6rem 0 0; font-size: .65rem; }
.delivery-kit__contents { margin-top: 1.3rem; border-top: 1px dashed var(--bs-border-accent); }
.delivery-kit__contents summary { display: flex; align-items: center; justify-content: space-between; gap: .5rem; min-height: 2.75rem; color: var(--bs-ink-body); font-size: .73rem; cursor: pointer; list-style: none; }
.delivery-kit__contents summary::-webkit-details-marker { display: none; }
.delivery-kit__contents[open] summary > span { rotate: 45deg; }
.delivery-kit__contents > p { margin: .3rem 0 .8rem; color: var(--bs-ink-soft); font-size: .72rem; line-height: 1.8; }
.delivery-kit__xml { max-height: 18rem; max-width: 100%; overflow: auto; margin: 0 0 .75rem; padding: .75rem; border: 1px solid var(--bs-ink-line); border-radius: .5rem; background: var(--bs-code-bg); color: var(--bs-code-ink); font: .66rem/1.8 ui-monospace, monospace; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 2; }
.delivery-kit__footer { display: flex; align-items: center; gap: .7rem; margin-top: 1.1rem; color: var(--bs-ink-soft); }
.delivery-kit__footer > span:first-child { color: var(--delivery-accent); font-size: 1.4rem; }
.delivery-kit__footer p { flex: 1; margin: 0; font-size: .67rem; line-height: 1.8; }
.delivery-kit__footer > span:last-child { flex: 0 0 auto; padding-left: .7rem; border-left: 1px dashed var(--bs-border-accent); font-size: .62rem; line-height: 1.7; }
.delivery-kit :is(button, a, input, summary, pre):focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 3px; }
@keyframes delivery-paper-turn { from { translate: 7px -4px; opacity: .25; } to { translate: 3px 4px; opacity: 1; } }
@keyframes delivery-stamp { from { opacity: 0; transform: rotate(-22deg) scale(1.3); } to { opacity: 1; transform: rotate(-12deg) scale(1); } }
@media (max-width: 620px) {
  .delivery-kit h2 { font-size: 1rem; }
  .delivery-kit__eyebrow { font-size: .5rem; }
  .delivery-kit__issue { padding: .4rem; font-size: .55rem; }
  .delivery-kit__choice { gap: .35rem; padding: .55rem .5rem; }
  .delivery-kit__choice > span:nth-of-type(2) { font-size: .78rem; }
  .delivery-kit__choice small { font-size: .6rem; }
  .delivery-kit__check { display: none; }
  .delivery-kit__address-row { flex-direction: column; }
  .delivery-kit__address-row input { font-size: 16px; }
  .delivery-kit__file-content { grid-template-columns: 1fr; gap: 1.5rem; }
  .delivery-kit__envelope { margin: .75rem auto .25rem; }
  .delivery-kit__file-copy h3 { font-size: 1rem; }
  .delivery-kit__download { width: 100%; }
}
@media (prefers-reduced-motion: reduce) { .delivery-kit .delivery-kit__leaf, .delivery-kit .post-address__stamp { animation: none; } }
html.bs-reduced-motion .delivery-kit .delivery-kit__leaf, html.bs-reduced-motion .delivery-kit .post-address__stamp,
html.bs-motion-paused .delivery-kit .delivery-kit__leaf, html.bs-motion-paused .delivery-kit .post-address__stamp { animation: none; }
</style>
