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
  title: ['把偶然，留给下一颗星。', '把世界的音量，调小一点。', '给好奇心，留一个入口。', '接住一个，闪闪发光的念头。'][index],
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
  <section id="home-signal-station" ref="root" class="signal-station" aria-labelledby="home-signal-title">
    <header class="signal-station__intro">
      <div>
        <p class="signal-station__eyebrow">THE MOOD RECEIVER / 心情调频台</p>
        <h2 id="home-signal-title">今天，想接收哪一种宇宙？</h2>
      </div>
      <span class="signal-station__edition" aria-hidden="true">BS—04<br>STORY RECEIVER</span>
    </header>

    <form action="/explore" method="get" class="signal-station__device" @submit.prevent="openSky">
      <div class="signal-station__screw signal-station__screw--left" aria-hidden="true">+</div>
      <div class="signal-station__screw signal-station__screw--right" aria-hidden="true">+</div>
      <div class="signal-station__instrument">
        <div class="signal-station__screen">
          <div class="signal-station__screen-head" aria-hidden="true"><span><i></i> READING FREQUENCIES</span><span>✦ BLACKSTAR</span></div>
          <div class="signal-station__scope" aria-hidden="true">
            <svg viewBox="0 0 480 130" fill="none" preserveAspectRatio="none">
              <path class="signal-station__scope-grid" d="M0 32.5H480M0 65H480M0 97.5H480M60 0V130M120 0V130M180 0V130M240 0V130M300 0V130M360 0V130M420 0V130" />
              <g v-for="(channel, index) in channels" :key="channel.value" :class="['signal-station__wave', `signal-station__wave--${channel.value}`]">
                <path :d="waves[index]" />
              </g>
              <rect ref="sweep" class="signal-station__sweep" x="0" y="0" width="16" height="130" />
            </svg>
          </div>
          <div v-for="channel in channels" :key="channel.value" :class="['signal-station__panel', `signal-station__panel--${channel.value}`]">
            <p class="signal-station__channel"><span>CH.{{ channel.code }}</span> {{ channel.label }}</p>
            <h3>{{ channel.title }}</h3>
            <p class="signal-station__hint">{{ channel.hint }}</p>
          </div>
          <span class="signal-station__screen-glint" aria-hidden="true"></span>
        </div>

        <div class="signal-station__tuner">
          <div class="signal-station__dial" aria-hidden="true">
            <span class="signal-station__dial-caption">TUNE YOUR ORBIT</span>
            <span class="signal-station__dial-ring"></span>
            <span class="signal-station__dial-number signal-station__dial-number--1">01</span>
            <span class="signal-station__dial-number signal-station__dial-number--2">02</span>
            <span class="signal-station__dial-number signal-station__dial-number--3">03</span>
            <span class="signal-station__dial-number signal-station__dial-number--4">04</span>
            <span class="signal-station__knob"><i></i><b>✦</b></span>
          </div>
          <p class="signal-station__range-label">{{ ready ? '滑动调频，也可以点选下方频道' : '点选下方的心情频道' }}</p>
          <div class="signal-station__range-row">
            <span aria-hidden="true">01</span>
            <input v-if="ready" id="signal-tuning" class="signal-station__range" type="range" min="0" max="3" step="1" :value="currentIndex" :aria-valuetext="current.label" aria-label="调节心情频道" @input="tune" />
            <span v-else class="signal-station__range-rest" aria-hidden="true"></span>
            <span aria-hidden="true">04</span>
          </div>
        </div>
      </div>

      <fieldset class="signal-station__presets">
        <legend>选择一个心情频道</legend>
        <label v-for="channel in channels" :key="channel.value" class="signal-station__preset">
          <input v-model="selected" type="radio" name="mood" :value="channel.value" :aria-label="channel.label" />
          <span class="signal-station__preset-number" aria-hidden="true">{{ channel.code }}</span>
          <span class="signal-station__preset-name">{{ channel.label }} <i aria-hidden="true">{{ channel.emoji }}</i></span>
          <span class="signal-station__preset-light" aria-hidden="true"></span>
        </label>
      </fieldset>
      <p v-if="ready" class="signal-station__status" role="status">已选择{{ current.label }}。{{ current.hint }}。</p>
      <footer class="signal-station__footer">
        <div class="signal-station__actions">
          <button type="submit">接收这束信号 <span aria-hidden="true">→</span></button>
          <NuxtLink to="/explore">去星图漫游 <span aria-hidden="true">↗</span></NuxtLink>
        </div>
        <p>调的是心情，<br>接收的是故事。</p>
      </footer>
    </form>
  </section>
</template>

<style scoped>
.signal-station { --signal: #b9f1d5; --dial-angle: -135deg; margin-top: 1rem; color: var(--bs-ink); }
.signal-station:has(input[value="quiet"]:checked) { --signal: #bae6e8; --dial-angle: -45deg; }
.signal-station:has(input[value="curious"]:checked) { --signal: #ddc8ff; --dial-angle: 45deg; }
.signal-station:has(input[value="brave"]:checked) { --signal: #ffd58d; --dial-angle: 135deg; }
.signal-station__intro { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1.1rem; }
.signal-station__eyebrow { margin: 0 0 .5rem; color: var(--bs-accent-ink); font: .62rem/1.5 ui-monospace, monospace; letter-spacing: .09em; }
.signal-station__intro h2 { margin: 0; font-size: clamp(1.25rem, 3.2vw, 1.8rem); line-height: 1.5; }
.signal-station__edition { flex: 0 0 auto; padding-left: 1rem; border-left: 1px solid var(--bs-border-accent); color: var(--bs-ink-muted); font: .55rem/1.7 ui-monospace, monospace; letter-spacing: .1em; }
.signal-station__device { position: relative; padding: clamp(1rem, 3vw, 1.6rem); border: 1px solid var(--bs-ink-line); border-radius: .6rem 2rem .7rem 2rem; background: linear-gradient(125deg, rgba(255,255,255,.5), transparent 45%), var(--bs-paper); box-shadow: inset 0 0 0 5px var(--bs-surface), 5px 7px 0 var(--bs-ink-line), 0 18px 40px rgba(57,45,79,.08); }
.signal-station__screw { position: absolute; top: .55rem; color: var(--bs-ink-muted); font: .75rem ui-monospace, monospace; opacity: .6; }
.signal-station__screw--left { left: .75rem; }
.signal-station__screw--right { right: 1rem; }
.signal-station__instrument { display: grid; grid-template-columns: minmax(0, 1fr) 13rem; gap: 1.3rem; align-items: center; margin-top: .6rem; }
.signal-station__screen { position: relative; align-self: stretch; min-width: 0; overflow: hidden; padding: .85rem 1rem 1rem; border: 4px solid #4f465a; border-radius: 1rem .45rem 1rem .45rem; background: #212c2d; color: #eaf5e4; box-shadow: inset 0 3px 18px rgba(0,0,0,.35), 0 2px 0 rgba(255,255,255,.3); isolation: isolate; }
.signal-station__screen-head { display: flex; justify-content: space-between; flex-wrap: wrap; gap: .5rem; color: var(--signal); font: .47rem/1.6 ui-monospace, monospace; letter-spacing: .08em; }
.signal-station__screen-head i { display: inline-block; width: .35rem; height: .35rem; margin-right: .25rem; border-radius: 50%; background: currentColor; box-shadow: 0 0 8px currentColor; }
.signal-station__scope { height: 6.8rem; margin: .9rem 0 .65rem; overflow: hidden; border-block: 1px solid rgba(185,241,213,.13); }
.signal-station__scope svg { display: block; width: 100%; height: 100%; }
.signal-station__scope-grid { stroke: #bbefd2; stroke-width: .5; opacity: .12; }
.signal-station__wave { display: none; stroke: var(--signal); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; filter: drop-shadow(0 0 3px var(--signal)); }
.signal-station__sweep { fill: var(--signal); opacity: 0; }
.signal-station__panel { display: none; position: relative; z-index: 1; min-height: 6.1rem; }
.signal-station:has(input[value="all"]:checked) :is(.signal-station__panel--all,.signal-station__wave--all),
.signal-station:has(input[value="quiet"]:checked) :is(.signal-station__panel--quiet,.signal-station__wave--quiet),
.signal-station:has(input[value="curious"]:checked) :is(.signal-station__panel--curious,.signal-station__wave--curious),
.signal-station:has(input[value="brave"]:checked) :is(.signal-station__panel--brave,.signal-station__wave--brave) { display: block; }
.signal-station__channel { margin: 0 0 .45rem; color: var(--signal); font-size: .72rem; }
.signal-station__channel span { margin-right: .5rem; font: .62rem ui-monospace, monospace; letter-spacing: .06em; }
.signal-station__panel h3 { margin: 0; color: #f2f7e9; font-size: clamp(1rem, 2.6vw, 1.3rem); font-weight: 550; line-height: 1.65; }
.signal-station__hint { margin: .4rem 0 0; color: #bdd0c6; font-size: .74rem; line-height: 1.75; }
.signal-station__screen-glint { position: absolute; inset: 0; z-index: 0; background: linear-gradient(132deg, rgba(255,255,255,.07), transparent 50%); pointer-events: none; }
.signal-station__tuner { min-width: 0; text-align: center; }
.signal-station__dial { position: relative; width: 11.4rem; height: 11.4rem; margin: .2rem auto .3rem; }
.signal-station__dial-caption { position: absolute; top: -.1rem; inset-inline: 0; color: var(--bs-ink-muted); font: .5rem ui-monospace, monospace; letter-spacing: .1em; }
.signal-station__dial-ring { position: absolute; inset: 1.2rem; border: 1px solid var(--bs-border-accent); border-radius: 50%; background: repeating-conic-gradient(from -135deg, var(--bs-ink-muted) 0deg 1deg, transparent 1deg 9deg); opacity: .55; }
.signal-station__dial-ring::after { position: absolute; inset: .55rem; border-radius: 50%; background: var(--bs-paper); content: ''; }
.signal-station__dial-number { position: absolute; color: var(--bs-ink-muted); font: .55rem ui-monospace, monospace; }
.signal-station__dial-number--1 { left: .7rem; bottom: 1.8rem; }
.signal-station__dial-number--2 { left: .7rem; top: 1.9rem; }
.signal-station__dial-number--3 { right: .7rem; top: 1.9rem; }
.signal-station__dial-number--4 { right: .7rem; bottom: 1.8rem; }
.signal-station__knob { position: absolute; inset: 2.15rem; display: grid; place-items: center; border: 1px solid var(--bs-ink-line); border-radius: 50%; background: radial-gradient(circle at 35% 25%, #fffdf4, #e9e1d5 58%, #afa6b5); box-shadow: inset 0 0 0 5px rgba(255,255,255,.45), 3px 5px 0 rgba(57,45,79,.16), 0 8px 16px rgba(57,45,79,.13); }
.signal-station__knob i { position: absolute; inset: .65rem; border-radius: 50%; transform: rotate(var(--dial-angle)); transition: transform .52s cubic-bezier(.22,1,.36,1); }
.signal-station__knob i::before { position: absolute; top: 0; left: calc(50% - 2px); width: 4px; height: 1.1rem; border-radius: 4px; background: #5d506a; content: ''; }
.signal-station__knob b { color: #675870; font-size: 1.6rem; font-weight: 400; }
.signal-station__range-label { display: block; margin: 0; color: var(--bs-ink-soft); font-size: .65rem; line-height: 1.6; }
.signal-station__range-row { display: flex; align-items: center; gap: .6rem; min-height: 44px; color: var(--bs-ink-muted); font: .5rem ui-monospace, monospace; }
.signal-station__range { appearance: none; flex: 1; width: 100%; min-width: 0; height: 44px; margin: 0; border-radius: .35rem; background: transparent; cursor: ew-resize; accent-color: #5d506a; }
.signal-station__range::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; background: var(--bs-border-accent); }
.signal-station__range::-webkit-slider-thumb { appearance: none; width: 24px; height: 24px; margin-top: -10px; border: 1px solid var(--bs-ink-line); border-radius: 50%; background: radial-gradient(circle at 35% 25%, #fffdf4, #c3b7ce); box-shadow: 1px 2px 0 var(--bs-ink-line); }
.signal-station__range::-moz-range-track { height: 4px; border-radius: 2px; background: var(--bs-border-accent); }
.signal-station__range::-moz-range-thumb { width: 24px; height: 24px; border: 1px solid var(--bs-ink-line); border-radius: 50%; background: #e9e1d5; box-shadow: 1px 2px 0 var(--bs-ink-line); }
.signal-station__range:focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 3px; }
.signal-station__range-rest { flex: 1; height: 4px; background: var(--bs-border-accent); }
.signal-station__presets { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: .5rem; min-width: 0; margin: 1.2rem 0 0; padding: 0; border: 0; }
.signal-station__presets legend { margin-bottom: .6rem; color: var(--bs-ink-soft); font-size: .7rem; }
.signal-station__preset { position: relative; display: flex; align-items: center; gap: .45rem; min-width: 0; min-height: 54px; box-sizing: border-box; padding: .45rem .6rem; border: 1px solid var(--bs-border-accent); border-radius: .35rem; background: var(--bs-surface-strong); color: var(--bs-ink-soft); box-shadow: 0 3px 0 var(--bs-ink-line); cursor: pointer; transition: background-color .18s ease, border-color .18s ease; }
.signal-station__preset input { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.signal-station__preset-number { font: .55rem ui-monospace, monospace; opacity: .7; }
.signal-station__preset-name { flex: 1; font-size: .75rem; line-height: 1.6; }
.signal-station__preset-name i { display: inline-block; font-size: .8rem; font-style: normal; }
.signal-station__preset-light { flex: 0 0 auto; width: 5px; height: 5px; border-radius: 50%; background: var(--bs-border-accent); }
.signal-station__preset:has(input:checked) { border-color: var(--bs-ink-line); background: var(--bs-tint-yellow); color: var(--bs-ink); box-shadow: inset 0 2px 4px rgba(57,45,79,.08), 0 1px 0 var(--bs-ink-line); }
.signal-station__preset:has(input:checked) .signal-station__preset-light { background: #548267; box-shadow: 0 0 0 3px rgba(84,130,103,.15); }
.signal-station__preset:has(input:focus-visible) { outline: 3px solid var(--bs-link-strong); outline-offset: 4px; }
.signal-station__preset:hover { border-color: var(--bs-ink-line); }
.signal-station__status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.signal-station__footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .8rem 1rem; margin-top: 1.4rem; padding-top: 1rem; border-top: 1px dashed var(--bs-border-accent); }
.signal-station__footer > p { margin: 0; color: var(--bs-ink-soft); font-size: .75rem; line-height: 1.7; }
.signal-station__actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: end; gap: .5rem .85rem; }
.signal-station__actions a { display: inline-flex; align-items: center; gap: .3rem; min-height: 44px; color: var(--bs-link); font-size: .78rem; text-decoration: none; }
.signal-station__actions button { display: inline-flex; align-items: center; justify-content: center; gap: .8rem; min-height: 46px; padding: .6rem 1rem; border: 1px solid var(--bs-ink-line); border-radius: .4rem; background: var(--bs-yellow); color: var(--bs-ink-on-accent); font: inherit; font-size: .85rem; font-weight: 700; box-shadow: 2px 3px 0 var(--bs-ink-line); cursor: pointer; }
.signal-station__actions button span { transition: transform .24s var(--bs-ease-pop); }
.signal-station__actions button:is(:hover,:focus-visible) span { transform: translateX(4px); }
.signal-station__actions :is(a,button):focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 4px; }
:root.bs-dark .signal-station__device { background: linear-gradient(125deg, rgba(255,255,255,.035), transparent 45%), var(--bs-paper); }
:root.bs-dark .signal-station__screen { border-color: #5c5368; background: #162524; }
:root.bs-dark .signal-station__knob { border-color: #94849c; background: radial-gradient(circle at 35% 25%, #8c7f96, #554b61 58%, #302739); box-shadow: inset 0 0 0 5px rgba(255,255,255,.06), 3px 5px 0 rgba(0,0,0,.3), 0 8px 16px rgba(0,0,0,.2); }
:root.bs-dark .signal-station__knob b { color: #d9c9e3; }
:root.bs-dark .signal-station__knob i::before { background: #f7e8bf; }
:root.bs-dark .signal-station__preset:has(input:checked) .signal-station__preset-light { background: #b9f1d5; box-shadow: 0 0 0 3px rgba(185,241,213,.12); }
@media (max-width: 650px) {
  .signal-station__instrument { grid-template-columns: minmax(0,1fr); gap: .7rem; }
  .signal-station__tuner { display: grid; grid-template-columns: 8rem minmax(0,1fr); align-items: center; gap: 0 1rem; text-align: left; }
  .signal-station__dial { grid-row: span 2; width: 8rem; height: 8rem; margin: 0; }
  .signal-station__dial-caption { top: .1rem; font-size: .4rem; }
  .signal-station__dial-ring { inset: .9rem; }
  .signal-station__knob { inset: 1.6rem; }
  .signal-station__dial-number--1 { left: .15rem; bottom: 1rem; }
  .signal-station__dial-number--2 { left: .15rem; top: 1.25rem; }
  .signal-station__dial-number--3 { right: .15rem; top: 1.25rem; }
  .signal-station__dial-number--4 { right: .15rem; bottom: 1rem; }
  .signal-station__range-label { align-self: end; }
  .signal-station__range-row { align-self: start; }
  .signal-station__presets { grid-template-columns: repeat(2,minmax(0,1fr)); margin-top: .65rem; }
  .signal-station__edition { display: none; }
  .signal-station__footer > p br { display: none; }
}
@media (max-width: 380px) {
  .signal-station__device { padding: 1rem .8rem; }
  .signal-station__screen { padding: .7rem; }
  .signal-station__scope { height: 5.4rem; }
  .signal-station__panel { min-height: 7.1rem; }
  .signal-station__tuner { grid-template-columns: 7rem minmax(0,1fr); gap: 0 .6rem; }
  .signal-station__dial { width: 7rem; height: 7rem; }
  .signal-station__dial-caption { font-size: .35rem; }
  .signal-station__knob { inset: 1.5rem; }
  .signal-station__knob b { font-size: 1.2rem; }
  .signal-station__range-row { gap: .35rem; }
  .signal-station__actions { width: 100%; justify-content: space-between; gap: .5rem; }
  .signal-station__actions button { padding-inline: .6rem; }
}
@media (prefers-reduced-motion: reduce) { .signal-station__knob i, .signal-station__preset, .signal-station__actions button span { transition: none; } .signal-station__actions button:is(:hover,:focus-visible) span { transform: none; } }
html:is(.bs-reduced-motion,.bs-motion-paused) :is(.signal-station__knob i,.signal-station__preset,.signal-station__actions button span) { transition: none; }
html:is(.bs-reduced-motion,.bs-motion-paused) .signal-station__actions button:is(:hover,:focus-visible) span { transform: none; }
</style>
