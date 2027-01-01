<script setup lang="ts">
import { EXPLORE_MOODS, exploreLocation, normalizeExploreOptions } from '../../src/utils/explore';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';

const router = useRouter();
const nuxtApp = useNuxtApp();
const { ambientMotion, init } = useAppearance();
const selected = ref<(typeof EXPLORE_MOODS)[number]['value']>('all');
const ready = ref(false);
const root = ref<HTMLElement | null>(null);
const sweep = ref<SVGRectElement | null>(null);
const currentIndex = computed(() => EXPLORE_MOODS.findIndex((mood) => mood.value === selected.value));
const current = computed(() => EXPLORE_MOODS[currentIndex.value]!);
const channels = EXPLORE_MOODS.map((mood, index) => ({
  ...mood, code: `0${index + 1}`,
  title: ['按时间看全部文章', '生活、随笔与日常记录', 'Vue、Nuxt 和工程实践', '创意、动画与设计实验'][index],
}));
const waves = [
  'M0 65H30L43 55L55 75L72 40L91 90L111 55L127 65H157L174 38L194 93L215 20L239 105L261 46L281 71L297 65H329L342 54L359 77L378 44L399 85L418 58L437 65H480',
  'M0 65H34Q46 65 58 53T82 65T106 65H137Q154 65 171 42T205 65T239 65H275Q292 65 309 53T343 65T377 65H407Q422 65 437 58T467 65H480',
  'M0 65H33L46 65L58 35L76 95L94 65H121L138 15L158 115L178 65H206L222 42L241 88L259 65H291L309 23L329 107L349 65H378L395 42L413 88L431 65H480',
  'M0 65H26C47 65 42 23 65 23S86 107 108 107S129 36 152 36S173 94 196 94S218 9 240 9S261 121 284 121S306 39 328 39S349 91 372 91S394 25 416 25S437 65 459 65H480',
];
let animation: Animation | undefined;
let observer: IntersectionObserver | undefined;
let stopMotion: (() => void) | undefined;
let reduced = false;
let visible = true;
const stopSweep = () => { animation?.cancel(); animation = undefined; };
const playSweep = () => {
  stopSweep();
  if (!ready.value || reduced || !visible || document.hidden || ambientMotion.value === 'paused' || !sweep.value?.animate) return;
  animation = sweep.value.animate([
    { transform: 'translateX(0)', opacity: 0 },
    { opacity: .65, offset: .15 },
    { transform: 'translateX(480px)', opacity: 0 },
  ], { duration: 680, easing: 'cubic-bezier(.22, 1, .36, 1)' });
  animation.id = 'signal-sweep';
};
const tune = (event: Event) => {
  const index = Number((event.target as HTMLInputElement).value);
  if (EXPLORE_MOODS[index]) selected.value = EXPLORE_MOODS[index]!.value;
};
const nextChannel = () => {
  selected.value = channels[(currentIndex.value + 1) % channels.length]!.value;
};
// Use the same four detents as the pointer painted on the knob. The lower
// dead zone keeps the nearest endpoint instead of flipping from 4 to 1.
let drag: { id: number; x: number; y: number; moved: boolean; centerX: number; centerY: number } | undefined;
let dragged = false;
function grab(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0) return;
  dragged = false;
  const knob = event.currentTarget as HTMLElement;
  const box = knob.getBoundingClientRect();
  drag = {
    id: event.pointerId, x: event.clientX, y: event.clientY, moved: false,
    centerX: box.left + box.width / 2, centerY: box.top + box.height / 2,
  };
  knob.setPointerCapture(event.pointerId);
}
function turn(event: PointerEvent) {
  if (!drag || drag.id !== event.pointerId) return;
  if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
  drag.moved = true;
  const x = event.clientX - drag.centerX;
  const y = event.clientY - drag.centerY;
  if (Math.hypot(x, y) < 7) return;
  const angle = Math.atan2(x, -y) * 180 / Math.PI;
  if (Math.abs(angle) > 163) return;
  selected.value = channels[Math.round((Math.max(-135, Math.min(135, angle)) + 135) / 90)]!.value;
}
function release(event: PointerEvent) {
  if (drag?.id !== event.pointerId) return;
  dragged = drag.moved;
  drag = undefined;
}
function dialClick(event: MouseEvent) {
  if (!dragged || event.detail === 0) nextChannel();
  dragged = false;
}
const openSky = (event: SubmitEvent) => {
  // Read the native selection too, including a choice made before hydration.
  const mood = new FormData(event.currentTarget as HTMLFormElement).get('mood');
  void router.push(exploreLocation(normalizeExploreOptions({ mood })));
};
const onVisibility = () => { if (document.hidden) stopSweep(); };
onBeforeMount(() => {
  if (!nuxtApp.isHydrating) return;
  // Native controls already work while the entry module is still loading.
  // Preserve that choice before v-model hydrates the individual radio inputs.
  const choice = document.getElementById('home-signal-station')?.querySelector<HTMLInputElement>('input[name="mood"]:checked')?.value;
  if (choice) selected.value = normalizeExploreOptions({ mood: choice }).mood;
});
watch(selected, playSweep, { flush: 'post' });
watch(ambientMotion, (value) => { if (value === 'paused') stopSweep(); });
onMounted(() => {
  init();
  reduced = prefersReducedMotion();
  ready.value = true;
  stopMotion = onReducedMotionChange((value) => { reduced = value; if (value) stopSweep(); });
  document.addEventListener('visibilitychange', onVisibility);
  if ('IntersectionObserver' in window && root.value) {
    observer = new IntersectionObserver(([entry]) => { visible = Boolean(entry?.isIntersecting); if (!visible) stopSweep(); }, { threshold: .08 });
    observer.observe(root.value);
  }
});
onBeforeUnmount(() => {
  ready.value = false;
  stopSweep();
  observer?.disconnect();
  stopMotion?.();
  document.removeEventListener('visibilitychange', onVisibility);
});
</script>

<template>
  <section id="home-signal-station" ref="root" class="signal-station" aria-labelledby="home-signal-title" data-home-scene>
    <div class="broadcast" aria-hidden="true">
      <svg :key="selected" viewBox="0 0 1200 480" preserveAspectRatio="none" fill="none">
        <path v-for="i in 9" :key="i" :d="waves[currentIndex]" :transform="'translate(0 ' + (305 + i * 12) + ') scale(2.5 .82)'" :style="{ '--line': i }" vector-effect="non-scaling-stroke" />
      </svg>
    </div>
    <header class="signal-station__intro">
      <h2 id="home-signal-title">海风电台</h2>
      <p>拖动或轻点旋钮，挑几篇文章来读。</p>
      <NuxtLink to="/explore">查看所有文章 <span aria-hidden="true">→</span></NuxtLink>
      <slot />
    </header>

    <form action="/explore" method="get" class="signal-station__device" @submit.prevent="openSky">
      <div class="aerial" aria-hidden="true">
        <div :key="selected"><i></i><i></i><i></i></div>
      </div>
      <div class="signal-station__speaker" aria-hidden="true">
        <svg viewBox="0 0 84 40" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="3">
          <path d="M8 26q8-8 17 0t17 0 17 0 17 0M17 33q8-7 17 0t17 0 17 0M29 20a13 13 0 0 1 26 0M42 3V1M25 10l-3-3m37 3 3-3" />
        </svg>
      </div>
      <div class="signal-station__screen">
        <div v-for="channel in channels" :key="channel.value" :class="['signal-station__panel', `signal-station__panel--${channel.value}`]">
          <span aria-hidden="true">FM {{ channel.code }}</span>
          <h3>{{ channel.title }}</h3>
        </div>
        <svg viewBox="0 0 480 130" fill="none" preserveAspectRatio="none" aria-hidden="true">
          <path class="signal-station__scope-grid" d="M0 32.5H480M0 65H480M0 97.5H480M60 0V130M120 0V130M180 0V130M240 0V130M300 0V130M360 0V130M420 0V130" />
          <path v-for="(channel, index) in channels" :key="channel.value" :class="['signal-station__wave', `signal-station__wave--${channel.value}`]" :d="waves[index]" />
          <rect ref="sweep" class="signal-station__sweep" x="0" y="0" width="16" height="130" />
        </svg>
      </div>

      <div class="signal-station__dial">
        <button type="button" class="signal-station__knob" aria-label="切换到下一组文章" title="拖动调频，或点按切到下一组" :disabled="!ready"
          @pointerdown="grab" @pointermove="turn" @lostpointercapture="release" @pointerup="release" @pointercancel="release" @click="dialClick">
          <i aria-hidden="true"></i>
        </button>
      </div>

      <div class="signal-station__controls">
        <fieldset class="signal-station__presets">
          <legend>选择文章方向</legend>
          <label v-for="channel in channels" :key="channel.value" class="signal-station__preset">
            <input v-model="selected" type="radio" name="mood" :value="channel.value" />
            <span>{{ channel.label }}</span>
          </label>
        </fieldset>
        <div class="signal-station__actions">
          <input v-if="ready" type="range" min="0" :max="channels.length - 1" step="1" :value="currentIndex" :aria-valuetext="current.label" aria-label="筛选文章方向" @input="tune" />
          <button type="submit">打开这组文章 <span aria-hidden="true">→</span></button>
        </div>
        <p v-if="ready" class="signal-station__status" role="status">已选{{ current.label }}。{{ current.hint }}。</p>
      </div>
    </form>
  </section>
</template>

<style scoped>
.signal-station {
  position: relative; isolation: isolate; --arrival: 1;
  --signal: #ace7ff;
  --dial-angle: -135deg;
  --casing: #73b3b5;
  --edge: #203f50;
  display: grid;
  grid-template-columns: minmax(0, .8fr) minmax(0, 1.2fr);
  gap: clamp(2.25rem, 5.5vw, 5rem);
  align-items: center;
  margin: clamp(7rem, 12vw, 11rem) auto 4.8rem;
}
.signal-station:has(input[value="quiet"]:checked) { --signal: #a9edd9; --dial-angle: -45deg; }
.signal-station:has(input[value="curious"]:checked) { --signal: #c5d2ff; --dial-angle: 45deg; }
.signal-station:has(input[value="brave"]:checked) { --signal: #ffcf88; --dial-angle: 135deg; }
.signal-station__intro h2 { display: inline-block; position: relative; margin: 0; font: 600 clamp(1.8rem, 3.2vw, 2.5rem)/1.4 var(--bs-font-hand); letter-spacing: .08em; }
.signal-station__intro h2::after { content: ''; display: block; position: absolute; width: 102%; height: .22em; bottom: -.12em; border-top: .08em solid var(--home-pen); border-radius: 55%; rotate: -3deg; }
.signal-station__intro p { margin: 1rem 0 .25rem; font-size: 1.14rem; color: var(--bs-ink-body); }
.signal-station__intro > a { display: inline-flex; align-items: center; gap: .4rem; min-height: 46px; color: var(--bs-link); font-size: 1rem; text-decoration: none; }
.signal-station__intro > a:is(:hover,:focus-visible) { text-decoration: underline; text-underline-offset: .3em; }
.signal-station__device {
  position: relative; isolation: isolate; display: grid; grid-template-columns: 18% minmax(0, 1fr) 17%;
  gap: 1.25rem 3%; padding: clamp(1.1rem, 2vw, 1.7rem); align-items: center;
  border: 3px solid var(--edge); border-radius: 2rem 2rem 1.65rem 1.65rem;
  background: linear-gradient(145deg, #b5e6d8 -15%, var(--casing) 54%, #548d99 115%);
  box-shadow: inset 0 5px 0 #ecffeb9c, inset 0 -6px 0 #2c65758c, 0 7px var(--edge), 0 25px 24px -10px #1b37474d;
}
.signal-station__device::before {
  content: ''; position: absolute; z-index: -1; bottom: 100%; left: 19%; width: 58%; height: 2.35rem;
  border: .85rem solid #274959; border-bottom: 0; border-radius: 1.3rem 1.3rem 0 0;
  box-shadow: inset 0 .19rem #173444, 0 -.2rem #396576;
}
.broadcast {
  position: absolute; z-index: -1; pointer-events: none; width: 100vw; left: calc(50% - 50vw); top: -7rem; bottom: -7rem; overflow: hidden;
  background: radial-gradient(ellipse 64% 80% at 75% 53%, color-mix(in srgb,var(--signal) 42%, transparent),transparent),var(--home-wash);
  mask-image: linear-gradient(transparent,#000 23% 77%,transparent);
}
.broadcast svg { width: 100%; height: 100%; stroke: var(--bs-link); opacity: .13; }
.aerial {
  pointer-events: none; position: absolute; bottom: 100%; left: 13%; width: 5px; height: clamp(5rem, 9vw, 8rem);
  transform: rotate(calc(78deg - var(--arrival) * 36deg)); transform-origin: bottom center; border: 2px solid var(--edge);
  border-radius: 5px; background: linear-gradient(#ffb95f 0 7%, var(--edge) 7% 10%, #e1ece7 10% 62%, var(--edge) 62% 65%, #a8c2c4 65% 93%, var(--edge) 93%);
}
.aerial i { position: absolute; left: 50%; top: 0; width: 5rem; height: 5rem; border: 2px solid var(--bs-link); border-radius: 50%; translate: -50% -50%; opacity: 0; }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) .signal-station[data-in-frame] {
    .aerial i { animation: transmit 1.25s ease-out both; }
    .aerial i:nth-child(2) { animation-delay: .17s; }
    .aerial i:nth-child(3) { animation-delay: .34s; }
    .broadcast path { animation: propagate .68s ease-out calc(var(--line) * 60ms) backwards; }
  }
}
@keyframes transmit { from { opacity: .85; transform: scale(.07); } to { opacity: 0; transform: scale(1.85); } }
@keyframes propagate { from { opacity: 0; translate: 0 -35px; } }
.signal-station__speaker { display: grid; align-self: stretch; place-items: center; position: relative; border-radius: 1rem; overflow: hidden; background: repeating-linear-gradient(90deg, #1e4555 0 5%, #377681 5% 7%, #8fcac6 7% 13%, #41828a 13% 16%); box-shadow: inset 0 3px 3px #1c40506e, 0 2px 1px #c6ebd68c; }
.signal-station__speaker svg { width: 65%; padding: 12% 6%; border-radius: 50%; background: #ffdf91; color: #bc5328; border: 2px solid var(--edge); box-shadow: 0 3px #1f4455; rotate: -10deg; }
.signal-station__screen {
  display: grid; align-content: center; gap: .4rem; padding: .78rem 1rem; min-width: 0;
  background: linear-gradient(115deg, #ffffff0a 28%, #ffffff16 28% 39%, transparent 39% 42%, #ffffff16 42% 47%, transparent 47%), linear-gradient(155deg, #1a3d4e, #0e2739);
  color: #fff9d9; border-radius: .85rem; border: 3px solid #213d4b;
  box-shadow: inset 0 4px 5px #051a2a8a, 0 2px #d2f0deab;
}
.signal-station__panel { grid-area: 1 / 1; visibility: hidden; display: grid; gap: .2rem; }
.signal-station__panel span { color: var(--signal); font: .78rem ui-monospace, monospace; letter-spacing: .11em; }
h3 { margin: 0; font-size: 1rem; line-height: 1.45; font-weight: 500; text-wrap: balance; }
.signal-station__screen svg { display: block; width: 100%; min-width: 0; height: 2.4rem; }
.signal-station__scope-grid { stroke: #d1f2ff; stroke-width: .7; opacity: .18; }
.signal-station__wave { visibility: hidden; stroke: var(--signal); stroke-width: 1.6; stroke-linejoin: round; vector-effect: non-scaling-stroke; filter: drop-shadow(0 0 3px var(--signal)); }
.signal-station__sweep { fill: var(--signal); opacity: 0; }
.signal-station:has(input[value="all"]:checked) :is(.signal-station__panel--all,.signal-station__wave--all),
.signal-station:has(input[value="quiet"]:checked) :is(.signal-station__panel--quiet,.signal-station__wave--quiet),
.signal-station:has(input[value="curious"]:checked) :is(.signal-station__panel--curious,.signal-station__wave--curious),
.signal-station:has(input[value="brave"]:checked) :is(.signal-station__panel--brave,.signal-station__wave--brave) { visibility: visible; }
.signal-station__dial { position: relative; min-width: 62px; width: 100%; aspect-ratio: 1; justify-self: center; }
.signal-station__dial::before {
  content: ''; position: absolute; inset: 0; border-radius: 50%;
  background: repeating-conic-gradient(from -135deg, var(--edge) 0deg 1.8deg, transparent 1.8deg 9deg);
  mask-image: radial-gradient(closest-side, transparent 84%, #000 85%);
}
.signal-station__knob {
  touch-action: none; user-select: none;
  position: absolute; inset: 11%; border-radius: 50%; padding: 0; border: 2px solid var(--edge);
  background: linear-gradient(140deg, #fffbe0, #fff4cd 55%, #e9b879); cursor: pointer;
  box-shadow: inset 0 0 0 3px #ffffff8a, 0 3px #b0845c, 0 5px var(--edge), 0 8px 9px #19344855;
}
.signal-station__knob:disabled { cursor: default; }
.signal-station__knob:active i { transition-duration: .12s; }
.signal-station__knob:active { box-shadow: inset 0 2px 3px #1934484d, 0 2px var(--edge); }
.signal-station__knob i { position: absolute; inset: 8%; transform: rotate(var(--dial-angle)); transition: transform .5s cubic-bezier(.22,1,.36,1); }
.signal-station__knob i::before { content: ''; display: block; width: 5px; height: 34%; margin-inline: auto; border-radius: 3px; background: #b24b2e; }
.signal-station__controls { display: grid; grid-column: 1/-1; min-width: 0; gap: 1rem; }
.signal-station__presets { display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: .4rem; min-width: 0; margin: 0; padding: 0; border: 0; }
.signal-station__presets legend, .signal-station__status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.signal-station__preset, .signal-station__actions button {
  position: relative; box-sizing: border-box; min-height: 48px; border: 2px solid var(--edge); border-radius: .35rem .35rem .55rem .55rem;
  background: #fff5d4; color: #193947; font: inherit; font-size: 1rem; box-shadow: inset 0 3px #fffcec, 0 3px #c29263, 0 5px var(--edge);
}
.signal-station__preset { display: grid; place-items: center; }
.signal-station__preset input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.signal-station__preset:hover { background: #ffe9ab; }
.signal-station__preset:has(input:checked), .signal-station__actions button:active { background: #ffce79; box-shadow: inset 0 3px 0 #d7924f, 0 1px var(--edge); translate: 0 4px; font-weight: 700; }
.signal-station__actions { display: flex; gap: 1.4rem; align-items: center; }
.signal-station__actions input {
  appearance: none; min-width: 0; flex: 1; height: 46px; margin: 0; cursor: ew-resize;
  background: linear-gradient(var(--edge), #2c5667) center / 100% 6px no-repeat,
    repeating-linear-gradient(90deg, var(--edge) 0 1px, transparent 1px 5%) center 7px / 100% .35rem no-repeat;
}
.signal-station__actions input::-webkit-slider-thumb { appearance: none; width: 1.2rem; height: 1.85rem; border-radius: .3rem; border: 2px solid var(--edge); background: #ffebac; box-shadow: inset 0 -5px #dfa169, 0 2px var(--edge); }
.signal-station__actions input::-moz-range-thumb { width: 1.2rem; height: 1.85rem; border-radius: .3rem; border: 2px solid var(--edge); background: #ffebac; box-shadow: inset 0 -5px #dfa169, 0 2px var(--edge); }
.signal-station__actions button { display: inline-flex; align-items: center; gap: .6rem; min-height: 46px; margin-left: auto; padding: 0 1rem; font-weight: 600; background: #ffb57e; box-shadow: inset 0 3px #ffcf97, 0 3px #c06f44, 0 5px var(--edge); cursor: pointer; }
.signal-station__actions button span { transition: transform .24s ease-out; }
.signal-station__actions button:is(:hover,:focus-visible) span { transform: translateX(4px); }
.signal-station__intro > a:focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }
.signal-station__preset:has(input:focus-visible), .signal-station :is(button,input[type="range"]):focus-visible { outline: 3px solid #152736; outline-offset: 3px; }
@media (max-width: 1099px) {
  .signal-station { grid-template-columns: minmax(0,1fr); max-width: 35rem; gap: 6.5rem; }
  .signal-station__intro { text-align: center; }
}
@media (max-width: 530px) {
  .signal-station { margin-block: 5.5rem 3.5rem; gap: 5.5rem; }
  .signal-station__intro p { font-size: 1.05rem; }
  .signal-station__device { grid-template-columns: minmax(0, 1fr) 4.25rem; gap: .9rem .6rem; padding: .9rem .85rem 1.25rem; border-radius: 1.45rem; }
  .signal-station__speaker { display: none; }
  .signal-station__screen { padding: .48rem .68rem; gap: .3rem; }
  .signal-station__screen svg { height: 1.9rem; }
  .signal-station__panel span { font-size: .68rem; }
  h3 { font-size: .9rem; }
  .signal-station__presets { gap: .22rem; }
  .signal-station__preset { font-size: clamp(.75rem, 3.4vw, .9rem); }
  .signal-station__actions { gap: .85rem; }
  .signal-station__actions button { font-size: .9rem; padding-inline: .6rem; }
}
@media (max-width: 353px) {
  .signal-station__presets { grid-template-columns: repeat(2, minmax(0,1fr)); gap: .6rem .35rem; }
  .signal-station__preset { font-size: .9rem; }
}
@media (prefers-reduced-motion: reduce) {
  .signal-station__knob i, .signal-station__actions button span { transition: none; }
  .signal-station__actions button:is(:hover,:focus-visible) span { transform: none; }
}
html:is(.bs-reduced-motion,.bs-motion-paused) :is(.signal-station__knob i,.signal-station__actions button span) { transition: none; }
html:is(.bs-reduced-motion,.bs-motion-paused) .signal-station__actions button:is(:hover,:focus-visible) span { transform: none; }
</style>
