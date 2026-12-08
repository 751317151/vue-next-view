<script setup lang="ts">
import { readingLeadings, readingSizes, readingTypography } from '../../src/utils/reading-typography';
import type { ReadingFontSize, ReadingLeading } from '../composables/useReadingPrefs';

const { fontSize, leading, persistence, setFontSize, setLeading, init } = useReadingPrefs();
const ready = ref(false);
const paperOpen = ref(false);
const receipt = ref<'idle' | 'saved' | 'session'>('idle');
const impression = ref(0);
const nuxtApp = useNuxtApp();
const sampleStyle = computed(() => readingTypography(fontSize.value, leading.value));
const sizeLabel = computed(() => readingSizes.find((item) => item.value === fontSize.value)?.label || '中');
const leadingLabel = computed(() => readingLeadings.find((item) => item.value === leading.value)?.label || '适中');
onBeforeMount(() => {
  if (nuxtApp.isHydrating) paperOpen.value = document.getElementById('reading-studio-paper')?.hasAttribute('open') || false;
});
onMounted(() => { init(); ready.value = true; });
const record = (saved: boolean) => { receipt.value = saved && persistence.value ? 'saved' : 'session'; impression.value++; };
const changeSize = (value: ReadingFontSize) => record(setFontSize(value));
const changeLeading = (value: ReadingLeading) => record(setLeading(value));
const reset = () => {
  const sizeSaved = setFontSize('md');
  const leadingSaved = setLeading('cozy');
  record(sizeSaved && leadingSaved);
};
const adoptFold = (event: Event) => { paperOpen.value = (event.currentTarget as HTMLDetailsElement).open; };
</script>

<template>
  <section id="reading-studio" class="reading-studio" aria-label="阅读排版" :data-ready="ready">
    <details id="reading-studio-paper" :open="paperOpen" @toggle="adoptFold">
      <summary>
        <span class="reading-studio__mascot" aria-hidden="true"><i>• ᴗ •</i><b class="reading-studio__book"></b></span>
        <span class="reading-studio__title"><strong>阅读调音台</strong><small>让字有呼吸，让故事慢慢来。</small></span>
        <span class="reading-studio__setting">{{ sizeLabel }}字号 · {{ leadingLabel }}行距</span>
        <span class="reading-studio__fold" aria-hidden="true">⌄</span>
      </summary>
      <div class="reading-studio__panel">
        <div class="reading-studio__controls">
          <p class="reading-studio__eyebrow">YOUR LITTLE READING ROOM</p>
          <fieldset :disabled="!ready" aria-describedby="reading-studio-help">
            <legend>正文字号</legend>
            <div class="reading-studio__options reading-studio__options--size">
              <span v-for="option in readingSizes" :key="option.value">
                <input :id="'reading-size-' + option.value" type="radio" name="reading-size" :value="option.value" :checked="fontSize === option.value" @change="changeSize(option.value)">
                <label :for="'reading-size-' + option.value"><i aria-hidden="true" :class="'is-' + option.value">字</i><span>{{ option.label }}</span></label>
              </span>
            </div>
          </fieldset>
          <fieldset :disabled="!ready" aria-describedby="reading-studio-help">
            <legend>正文行距</legend>
            <div class="reading-studio__options">
              <span v-for="option in readingLeadings" :key="option.value">
                <input :id="'reading-leading-' + option.value" type="radio" name="reading-leading" :value="option.value" :checked="leading === option.value" @change="changeLeading(option.value)">
                <label :for="'reading-leading-' + option.value"><i class="reading-studio__lines" :class="'is-' + option.value" aria-hidden="true"><b></b><b></b><b></b></i><span>{{ option.label }}</span></label>
              </span>
            </div>
          </fieldset>
          <p id="reading-studio-help" class="reading-studio__help">{{ ready ? '选好就会同步正文；方向键也能慢慢调。' : '排版调整需要 JavaScript；正文仍可直接阅读。' }}</p>
          <button class="reading-studio__reset" type="button" :disabled="!ready" @click="reset"><span aria-hidden="true">↺</span> 回到初始排版</button>
        </div>
        <div class="reading-studio__sample" :style="sampleStyle">
          <div class="reading-studio__sample-head"><span>一小张阅读纸样</span><span aria-hidden="true">Aa · 字</span></div>
          <p class="reading-studio__sample-text">把字调大一点，给心情多留一点空白。今天也不用急着读完，喜欢的一页，会等你慢慢回来。</p>
          <div class="reading-studio__sample-foot"><span>TAKE YOUR TIME.</span><span :key="impression" class="reading-studio__ink" aria-hidden="true">✦</span></div>
        </div>
        <footer class="reading-studio__foot">
          <span>此设备偏好 · 不会上传</span>
          <p role="status" aria-live="polite" aria-atomic="true"><template v-if="receipt === 'saved'">已记住这次排版，下次接着用。</template><template v-else-if="receipt === 'session'">这次已调整，浏览器没有允许保存。</template></p>
        </footer>
      </div>
    </details>
  </section>
</template>

<style scoped>
.reading-studio { margin: 1.4rem 0 1rem; color: var(--bs-ink-body); scroll-margin-top: 7rem; }
.reading-studio *, .reading-studio *::before, .reading-studio *::after { box-sizing: border-box; }
.reading-studio details { border: 1px solid var(--bs-border-accent); border-radius: .6rem 1.25rem .6rem .6rem; background: var(--bs-paper); box-shadow: 3px 3px 0 var(--bs-tint-lilac); }
.reading-studio summary { display: flex; align-items: center; gap: .7rem; min-height: 76px; padding: .65rem 1rem; list-style: none; cursor: pointer; }
.reading-studio summary::-webkit-details-marker { display: none; }
.reading-studio__mascot { position: relative; display: grid; place-items: center; flex: 0 0 2.7rem; height: 2.8rem; }
.reading-studio__mascot > i { display: grid; place-items: center; width: 2.4rem; height: 2rem; padding-bottom: .35rem; border: 1px solid var(--bs-ink-line); border-radius: 55% 55% 40% 40%; background: var(--bs-tint-pink); color: var(--bs-ink); font: .8rem/1 sans-serif; }
.reading-studio__book { position: absolute; bottom: .1rem; left: .3rem; width: 2.1rem; height: 1rem; border: 1px solid var(--bs-ink-line); border-radius: 2px 2px 5px 5px; background: linear-gradient(90deg,var(--bs-yellow) 49%,var(--bs-ink-line) 49%,var(--bs-ink-line) 51%,var(--bs-yellow) 51%); transform: rotate(-6deg); }
.reading-studio__book::before, .reading-studio__book::after { position: absolute; top: .25rem; left: .2rem; width: .55rem; height: .28rem; border-block: 1px solid var(--bs-ink-faint); content: ''; }
.reading-studio__book::after { left: auto; right: .2rem; }
.reading-studio__title { display: grid; gap: .2rem; min-width: 0; }
.reading-studio__title strong { color: var(--bs-ink); font-size: .94rem; font-weight: 500; }
.reading-studio__title small { color: var(--bs-ink-soft); font-size: .72rem; line-height: 1.5; }
.reading-studio__setting { margin-left: auto; color: var(--bs-accent-ink); font-size: .7rem; white-space: nowrap; }
.reading-studio__fold { color: var(--bs-ink-soft); font-size: 1.2rem; line-height: 1; }
details[open] .reading-studio__fold { transform: rotate(180deg); }
.reading-studio__panel { display: grid; grid-template-columns: minmax(0,.9fr) minmax(0,1.1fr); gap: 1rem 1.4rem; padding: 1.1rem; border-top: 1px dashed var(--bs-border-accent); animation: studio-unfold .28s ease-out; }
.reading-studio__controls { min-width: 0; }
.reading-studio__eyebrow { margin: 0 0 .9rem; color: var(--bs-accent-ink); font: .52rem/1.6 ui-monospace,monospace; letter-spacing: .1em; }
.reading-studio fieldset { min-width: 0; margin: 0 0 .9rem; padding: 0; border: 0; }
.reading-studio legend { margin-bottom: .4rem; padding: 0; color: var(--bs-ink-body); font-size: .76rem; }
.reading-studio__options { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: .4rem; }
.reading-studio__options > span { position: relative; min-width: 0; }
.reading-studio input { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.reading-studio label { display: flex; align-items: center; justify-content: center; gap: .4rem; min-height: 48px; padding: .35rem .2rem; border: 1px solid var(--bs-border-accent); border-radius: .35rem; background: var(--bs-surface-soft); color: var(--bs-ink-body); font-size: .74rem; cursor: pointer; transition: background-color .15s ease,box-shadow .15s ease; }
.reading-studio label > i { font-style: normal; line-height: 1; }
.reading-studio label > .is-sm { font-size: .8rem; }
.reading-studio label > .is-md { font-size: 1rem; }
.reading-studio label > .is-lg { font-size: 1.2rem; }
.reading-studio input:checked + label { border-color: var(--bs-accent-ink); background: var(--bs-tint-yellow); color: var(--bs-ink); box-shadow: 0 2px 0 var(--bs-accent-ink); }
.reading-studio input:disabled + label { opacity: .55; cursor: default; }
.reading-studio input:focus-visible + label, .reading-studio summary:focus-visible, .reading-studio button:focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 4px; }
.reading-studio__lines { display: grid; gap: 3px; width: .85rem; }
.reading-studio__lines.is-snug { gap: 2px; }
.reading-studio__lines.is-loose { gap: 5px; }
.reading-studio__lines b { height: 1px; background: currentColor; }
.reading-studio__lines b:last-child { width: 65%; }
.reading-studio__help { margin: -.1rem 0 .6rem; color: var(--bs-ink-soft); font-size: .68rem; line-height: 1.7; }
.reading-studio__reset { display: inline-flex; align-items: center; gap: .45rem; min-height: 44px; padding: .3rem .1rem; border: 0; background: transparent; color: var(--bs-link-strong); font: inherit; font-size: .74rem; text-decoration: underline dotted; text-underline-offset: .25em; cursor: pointer; }
.reading-studio__reset:disabled { opacity: .55; cursor: default; }
.reading-studio__sample { position: relative; display: flex; flex-direction: column; align-self: stretch; min-width: 0; padding: 1rem 1.1rem; border: 1px solid var(--bs-border-accent); border-radius: .2rem .2rem 1.2rem .2rem; background: var(--bs-surface-soft); box-shadow: 3px 3px 0 var(--bs-tint-pink); }
.reading-studio__sample::before { position: absolute; top: -.38rem; left: 35%; width: 30%; height: .75rem; border-inline: 1px dashed var(--bs-border-accent); background: var(--bs-tint-mint,rgba(158,230,208,.25)); transform: rotate(-3deg); content: ''; }
.reading-studio__sample-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; padding-bottom: .65rem; border-bottom: 1px dashed var(--bs-border-accent); color: var(--bs-ink-soft); font-size: .65rem; }
.reading-studio__sample-head > span:last-child { color: var(--bs-accent-ink); font-size: .85rem; }
.reading-studio__sample-text { margin: .9rem 0; color: var(--bs-ink-body); font-size: var(--bs-read-size,1rem); line-height: var(--bs-read-leading,1.9); overflow-wrap: anywhere; }
.reading-studio__sample-foot { display: flex; align-items: center; justify-content: space-between; gap: .5rem; margin-top: auto; color: var(--bs-ink-soft); font: .5rem/1.5 ui-monospace,monospace; letter-spacing: .08em; }
.reading-studio__ink { color: var(--bs-accent-ink); font-size: 1.4rem; animation: studio-print .4s ease-out; }
details[open] .reading-studio__book { animation: studio-book .55s ease-out; }
.reading-studio__foot { display: flex; flex-wrap: wrap; grid-column: 1 / -1; align-items: baseline; justify-content: space-between; gap: .3rem .7rem; padding-top: .7rem; border-top: 1px dashed var(--bs-border-accent); color: var(--bs-ink-soft); font-size: .67rem; line-height: 1.6; }
.reading-studio__foot p { min-height: 1.6em; margin: 0; color: var(--bs-accent-ink); }
@keyframes studio-unfold { from { opacity: .4; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
@keyframes studio-print { from { opacity: .3; transform: rotate(-22deg) scale(1.4); } to { opacity: 1; transform: none; } }
@keyframes studio-book { 0%,100% { transform: rotate(-6deg); } 45% { transform: rotate(5deg); } }
@media (max-width: 560px) { .reading-studio summary { flex-wrap: wrap; gap: .4rem .6rem; padding: .65rem .8rem; } .reading-studio__title { flex: 1; } .reading-studio__setting { width: calc(100% - 3.3rem); margin-left: 3.3rem; margin-top: -.2rem; } .reading-studio__fold { position: absolute; right: 1rem; } .reading-studio summary { position: relative; padding-right: 2rem; } .reading-studio__panel { grid-template-columns: minmax(0,1fr); gap: 1rem; padding: .9rem .8rem; } .reading-studio__sample { padding: .9rem; } }
@media (prefers-reduced-motion: reduce) { .reading-studio *, .reading-studio *::before, .reading-studio *::after { animation: none !important; transition: none !important; } }
:global(html.bs-reduced-motion .reading-studio *), :global(html.bs-motion-paused .reading-studio *) { animation: none !important; transition: none !important; }
@media print { .reading-studio { display: none; } }
</style>
