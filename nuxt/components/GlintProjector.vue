<script setup lang="ts">
import type { PublicGlint } from '../types/public';

const props = defineProps<{ glints: PublicGlint[] }>();
// Keep the contact sheet small; the calendar below retains the whole collection.
const frames = computed(() => [...props.glints]
  .sort((left, right) => right.date.localeCompare(left.date))
  .slice(0, 5));
const nuxtApp = useNuxtApp();
const initialChoice = ref(frames.value[0]?.slug || '');
onBeforeMount(() => {
  if (!nuxtApp.isHydrating) return;
  // A reader can choose a native radio before the entry script arrives.
  // Hydrate its real selection instead of patching it back to the first frame.
  const selected = document.querySelector<HTMLInputElement>('.glint-projector__choice:checked')?.value;
  if (selected && frames.value.some((frame) => frame.slug === selected)) initialChoice.value = selected;
});
const tones = ['var(--bs-yellow)', 'var(--bs-mint)', 'var(--bs-pink)', 'var(--bs-lilac)'];
const number = (index: number) => String(index + 1).padStart(2, '0');
const destination = (glint: PublicGlint) => glint.path || `/glints/${encodeURIComponent(glint.slug)}`;
</script>

<template>
  <section v-if="frames.length" class="glint-projector" aria-labelledby="glint-projector-title">
    <header class="glint-projector__head">
      <div>
        <p class="glint-projector__eyebrow"><span aria-hidden="true">✳</span> BLACKSTAR · MEMORY LAB</p>
        <h2 id="glint-projector-title">把平凡的一瞬，慢慢显影。</h2>
        <p class="glint-projector__lede">选一格胶片，重看一束留住的光。</p>
      </div>
      <p class="glint-projector__roll"><b>{{ String(frames.length).padStart(2, '0') }}</b><span>最近的片刻</span><i aria-hidden="true">⌁</i></p>
    </header>

    <fieldset class="glint-projector__stage" aria-describedby="glint-projector-help">
      <legend class="glint-projector__sr">挑一格微光</legend>
      <div class="glint-projector__film" :style="{ '--frame-count': frames.length }">
        <template v-for="(glint, index) in frames" :key="glint.slug">
          <input :id="`glint-film-${index + 1}`" v-model="initialChoice" class="glint-projector__choice" type="radio" name="glint-film" :value="glint.slug" :aria-label="`第 ${index + 1} 格：${glint.date} · ${glint.title}`">
          <label :for="`glint-film-${index + 1}`" class="glint-projector__thumb">
            <span class="glint-projector__thumb-head"><b>{{ number(index) }}</b><span aria-hidden="true">{{ glint.emoji }}</span></span>
            <span class="glint-projector__thumb-title">{{ glint.title }}</span>
          </label>
          <article class="glint-projector__frame" :aria-labelledby="`glint-film-title-${index + 1}`" :style="{ '--frame-tone': tones[index % tones.length] }">
            <div class="glint-projector__scene" aria-hidden="true">
              <span class="glint-projector__scene-no">FRAME / {{ number(index) }}</span>
              <span class="glint-projector__halo"></span>
              <span class="glint-projector__scene-emoji">{{ glint.emoji }}</span>
              <span class="glint-projector__sight"></span>
              <span class="glint-projector__scene-date">{{ glint.date.replaceAll('-', ' / ') }}</span>
              <span class="glint-projector__scene-star">✧</span>
            </div>
            <div class="glint-projector__story">
              <p class="glint-projector__meta"><time :datetime="glint.date">{{ glint.date }}</time><span>片刻手记 / {{ number(index) }}</span></p>
              <h3 :id="`glint-film-title-${index + 1}`">{{ glint.title }}</h3>
              <p class="glint-projector__excerpt">{{ glint.summary || glint.text }}</p>
              <NuxtLink :to="destination(glint)" class="glint-projector__open">打开这束微光 <span aria-hidden="true">↗</span></NuxtLink>
              <p class="glint-projector__negative" aria-hidden="true">LIGHT HELD, MOMENT KEPT. <span>{{ number(index) }} / {{ String(frames.length).padStart(2, '0') }}</span></p>
            </div>
          </article>
        </template>
      </div>
    </fieldset>
    <footer class="glint-projector__foot">
      <p id="glint-projector-help">轻触胶片选一格；键盘可用方向键切换。</p>
      <span>所有微光，都收在下方年历与纸带里 <span aria-hidden="true">↓</span></span>
    </footer>
  </section>
</template>

<style scoped>
.glint-projector { --film-shell: #2b2538; --film-label: #fff1d7; --film-rule: #81738b; --film-link: color-mix(in srgb,var(--bs-link) 60%,var(--bs-ink)); margin: 1.6rem 0 2.4rem; }
.glint-projector *, .glint-projector *::before, .glint-projector *::after { box-sizing: border-box; }
.glint-projector__head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: .2rem .1rem 1.1rem; }
.glint-projector__eyebrow { display: flex; align-items: center; gap: .6rem; margin: 0 0 .5rem; color: var(--bs-accent-ink); font: .58rem/1.6 ui-monospace,monospace; letter-spacing: .1em; }
.glint-projector__eyebrow > span { font-size: 1rem; }
.glint-projector__head h2 { margin: 0; color: var(--bs-ink); font-size: clamp(1.25rem,2.6vw,1.85rem); font-weight: 600; line-height: 1.5; text-wrap: balance; }
.glint-projector__lede { margin: .35rem 0 0; color: var(--bs-ink-soft); font-size: .8rem; line-height: 1.8; }
.glint-projector__roll { position: relative; display: grid; justify-items: center; flex: 0 0 auto; margin: 0 .3rem 0 0; padding: .4rem 1.1rem; border-inline: 1px solid var(--bs-border-accent); color: var(--bs-ink); transform: rotate(4deg); }
.glint-projector__roll b { font: 2.4rem/1.15 ui-monospace,monospace; letter-spacing: -.08em; }
.glint-projector__roll > span { color: var(--bs-ink-soft); font-size: .64rem; white-space: nowrap; }
.glint-projector__roll i { position: absolute; right: -.5rem; bottom: -.5rem; color: var(--bs-accent-ink); font-size: 1.6rem; font-style: normal; }
.glint-projector__stage { position: relative; min-width: 0; margin: 0; padding: 1.7rem 1.1rem; border: 1px solid var(--film-shell); border-radius: .7rem; background: var(--film-shell); box-shadow: 5px 6px 0 var(--bs-tint-lilac); }
.glint-projector__stage::before, .glint-projector__stage::after { position: absolute; right: 1.1rem; left: 1.1rem; height: 7px; border-radius: 1px; background: repeating-linear-gradient(90deg,var(--film-label) 0 7px,transparent 7px 17px); opacity: .55; content: ''; pointer-events: none; }
.glint-projector__stage::before { top: 9px; }
.glint-projector__stage::after { bottom: 9px; }
.glint-projector__film { position: relative; display: grid; grid-template-columns: repeat(var(--frame-count),minmax(0,1fr)); column-gap: .6rem; row-gap: 1rem; min-width: 0; }
.glint-projector__sr, .glint-projector__choice { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.glint-projector__thumb { display: flex; flex-direction: column; gap: .4rem; grid-row: 2; min-width: 0; min-height: 74px; padding: .6rem .75rem; border: 1px solid var(--film-rule); border-radius: .25rem; background: #342c43; color: var(--film-label); cursor: pointer; transition: background .2s ease,border-color .2s ease; }
.glint-projector__thumb-head { display: flex; justify-content: space-between; align-items: center; gap: .25rem; }
.glint-projector__thumb-head b { font: .8rem/1.2 ui-monospace,monospace; letter-spacing: -.05em; }
.glint-projector__thumb-head > span { font-size: 1rem; line-height: 1; }
.glint-projector__thumb-title { overflow: hidden; font-size: .69rem; line-height: 1.6; text-overflow: ellipsis; white-space: nowrap; }
.glint-projector__choice:checked + .glint-projector__thumb { border-color: var(--film-label); background: #f5e5c7; color: #2b2538; box-shadow: inset 0 -3px 0 #c8a974; }
.glint-projector__choice:focus-visible + .glint-projector__thumb { outline: 3px solid var(--bs-mint); outline-offset: 4px; }
.glint-projector__frame { position: relative; display: grid; grid-template-columns: minmax(0,.85fr) minmax(0,1.15fr); grid-column: 1 / -1; grid-row: 1; gap: 1.7rem; min-width: 0; min-height: 20rem; padding: 1.4rem; border: 1px solid var(--bs-border); border-radius: .2rem; background: var(--bs-paper); }
.glint-projector__choice:not(:checked) + .glint-projector__thumb + .glint-projector__frame { display: none; }
.glint-projector__scene { position: relative; isolation: isolate; display: grid; place-items: center; min-width: 0; min-height: 16.5rem; border: 1px solid var(--bs-border-accent); border-radius: 45% 45% .25rem .25rem; background: radial-gradient(ellipse at 50% 48%,color-mix(in srgb,var(--frame-tone) 36%,transparent),transparent 65%),var(--bs-surface-soft); overflow: hidden; animation: glint-develop .55s ease-out both; }
.glint-projector__scene::before { position: absolute; inset: .6rem; border: 1px dashed var(--bs-border-accent); border-radius: inherit; content: ''; }
.glint-projector__scene::after { position: absolute; top: 25%; right: -15%; width: 135%; height: 28%; background: linear-gradient(0deg,transparent,color-mix(in srgb,var(--frame-tone) 30%,transparent),transparent); transform: rotate(-32deg); content: ''; }
.glint-projector__scene-no { position: absolute; top: 1.5rem; left: 1.5rem; color: var(--bs-ink-soft); font: .55rem/1.5 ui-monospace,monospace; letter-spacing: .08em; }
.glint-projector__halo { position: absolute; width: 9rem; height: 9rem; border: 1px solid var(--bs-border-accent); border-radius: 50%; box-shadow: 0 0 0 1rem color-mix(in srgb,var(--frame-tone) 13%,transparent),0 0 0 2.2rem color-mix(in srgb,var(--frame-tone) 8%,transparent); }
.glint-projector__scene-emoji { z-index: 1; font-size: clamp(4rem,7vw,6rem); line-height: 1.2; filter: drop-shadow(0 10px 6px rgba(48,34,48,.12)); transform: rotate(-8deg); }
.glint-projector__sight { position: absolute; z-index: 2; width: 6.9rem; height: 6.9rem; background: linear-gradient(var(--bs-accent-ink),var(--bs-accent-ink)) top left / 14px 1px no-repeat,linear-gradient(var(--bs-accent-ink),var(--bs-accent-ink)) top left / 1px 14px no-repeat,linear-gradient(var(--bs-accent-ink),var(--bs-accent-ink)) bottom right / 14px 1px no-repeat,linear-gradient(var(--bs-accent-ink),var(--bs-accent-ink)) bottom right / 1px 14px no-repeat; }
.glint-projector__scene-date { position: absolute; bottom: 1.3rem; left: 1.5rem; color: var(--bs-ink-body); font: .62rem/1.5 ui-monospace,monospace; letter-spacing: .06em; }
.glint-projector__scene-star { position: absolute; right: 1.3rem; bottom: 1rem; color: var(--bs-accent-ink); font-size: 2rem; line-height: 1; }
.glint-projector__story { display: flex; flex-direction: column; align-items: start; min-width: 0; padding: .3rem .1rem; }
.glint-projector__meta { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .3rem 1rem; width: 100%; margin: 0 0 1.4rem; color: var(--bs-ink-soft); font: .6rem/1.8 ui-monospace,monospace; }
.glint-projector__meta > span { font-family: var(--bs-font-hand-rich); }
.glint-projector__story h3 { margin: 0; color: var(--bs-ink); font-size: clamp(1.3rem,2.3vw,1.8rem); font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; text-wrap: balance; }
.glint-projector__excerpt { margin: .85rem 0 1rem; color: var(--bs-ink-body); font-size: .9rem; line-height: 1.95; overflow-wrap: anywhere; }
.glint-projector__open { display: inline-flex; justify-content: space-between; align-items: center; gap: 1.6rem; min-height: 44px; margin-top: auto; padding: .45rem .7rem; border: 1px solid var(--bs-border-accent); border-radius: .25rem; background: var(--bs-tint-yellow); color: var(--film-link); font-size: .78rem; text-decoration: none; }
.glint-projector__open > span { font-size: 1rem; transition: transform .2s ease; }
.glint-projector__open:focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 4px; }
.glint-projector__open:focus-visible > span { transform: translate(2px,-2px); }
.glint-projector__negative { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .3rem 1rem; width: 100%; margin: 1rem 0 0; padding-top: .6rem; border-top: 1px dashed var(--bs-border-accent); color: var(--bs-ink-soft); font: .5rem/1.6 ui-monospace,monospace; letter-spacing: .06em; }
.glint-projector__foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .3rem 1rem; margin-top: .85rem; color: var(--bs-ink-soft); font-size: .67rem; line-height: 1.8; }
.glint-projector__foot p { margin: 0; }
.glint-projector__foot > span > span { margin-left: .4rem; color: var(--bs-accent-ink); }
@keyframes glint-develop { from { opacity: .3; filter: blur(5px); transform: scale(1.025); } to { opacity: 1; filter: none; transform: none; } }
@media (hover:hover) and (pointer:fine) {
  .glint-projector__thumb:hover { border-color: var(--film-label); }
  .glint-projector__open:hover > span { transform: translate(2px,-2px); }
}
@media (max-width: 640px) {
  .glint-projector__head { align-items: start; }
  .glint-projector__roll { padding-inline: .55rem; }
  .glint-projector__roll b { font-size: 2rem; }
  .glint-projector__roll > span { font-size: .58rem; }
  .glint-projector__frame { grid-template-columns: 1fr; gap: 1rem; padding: 1rem; }
  .glint-projector__scene { min-height: 10rem; border-radius: .3rem; }
  .glint-projector__scene-emoji { font-size: 4rem; }
  .glint-projector__halo { width: 6.5rem; height: 6.5rem; }
  .glint-projector__scene-no { top: 1rem; left: 1rem; }
  .glint-projector__scene-date { left: 1rem; bottom: .8rem; font-size: .55rem; }
  .glint-projector__scene-star { right: .8rem; bottom: .6rem; font-size: 1.5rem; }
  .glint-projector__meta { margin-bottom: .55rem; }
  .glint-projector__excerpt { margin-top: .5rem; font-size: .85rem; }
  .glint-projector__film { column-gap: .35rem; row-gap: .75rem; }
  .glint-projector__thumb { justify-content: center; gap: .25rem; padding: .5rem .25rem; min-height: 62px; }
  .glint-projector__thumb-head { flex-direction: column; gap: .35rem; }
  .glint-projector__thumb-title { display: none; }
}
@media (max-width: 360px) {
  .glint-projector__head { gap: .5rem; }
  .glint-projector__head h2 { font-size: 1.15rem; }
  .glint-projector__roll { display: none; }
  .glint-projector__stage { padding-inline: .6rem; }
  .glint-projector__stage::before, .glint-projector__stage::after { left: .6rem; right: .6rem; }
  .glint-projector__film { column-gap: .25rem; }
  .glint-projector__frame { padding: .8rem; }
}
@media (prefers-reduced-motion: reduce) {
  .glint-projector__scene { animation: none; }
  .glint-projector *, .glint-projector *::before, .glint-projector *::after { transition: none; }
  .glint-projector__open > span { transition: none; }
  .glint-projector__open:is(:hover,:focus-visible) > span { transform: none; }
}
html:is(.bs-reduced-motion,.bs-motion-paused) .glint-projector__scene { animation: none; }
html:is(.bs-reduced-motion,.bs-motion-paused) .glint-projector *,
html:is(.bs-reduced-motion,.bs-motion-paused) .glint-projector *::before,
html:is(.bs-reduced-motion,.bs-motion-paused) .glint-projector *::after { transition: none; }
html:is(.bs-reduced-motion,.bs-motion-paused) .glint-projector__open > span { transform: none; }
</style>
