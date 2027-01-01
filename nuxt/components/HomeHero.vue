<template>
  <section
    ref="heroEl"
    class="home-hero"
    :class="{ 'is-running': running }"
    aria-labelledby="home-title"
    @pointerenter="onPointerEnter"
    @pointerdown.passive="beginTap"
    @pointerup.passive="endTap"
    @pointermove.passive="onPointerMove"
    @pointerleave="onPointerExit"
    @pointercancel="onPointerExit"
    @touchstart.passive="startSwipe"
    @touchmove.passive="moveSwipe"
    @touchend.passive="endSwipe"
    @touchcancel="cancelSwipe"
  >
    <div
      ref="backgroundEl"
      class="home-hero__bg"
      :class="{ 'is-tracking': pointerTracking }"
      aria-hidden="true"
    >
      <!-- Keep the middle image beneath both side layers. Pointer position
           controls each side's opacity and travel, so pausing mid-gesture
           preserves the overlap instead of completing a timed image switch. -->
      <span
        v-for="(image, index) in sources"
        :key="index"
        class="home-hero__bg-layer"
        :class="[`home-hero__bg-layer--${index + 1}`, { 'is-loaded': loaded[index] }]"
        :style="{ '--hero-image': `url('${image}')` }"
      >
        <span class="home-hero__bg-frame"></span>
      </span>
      <span class="home-hero__light-leak"></span>
      <span class="home-hero__veil"></span>
    </div>
    <canvas ref="canvas" class="home-hero__air" aria-hidden="true"></canvas>
    <button v-if="running && sceneReady" class="home-hero__plane" :aria-busy="flying || undefined" type="button" aria-label="放飞纸飞机" title="放飞纸飞机" @click="launch">
      <svg viewBox="0 0 86 68" fill="none" aria-hidden="true">
        <path d="M2 30 81 3 49 64 34 42Z" fill="#fffcee" stroke="#214570" stroke-width="1.4" stroke-linejoin="round" />
        <path d="m34 42 47-39-53 33-2 22 13-9" fill="#85bdd4" stroke="#214570" stroke-width="1.4" stroke-linejoin="round" />
        <path d="m34 42-8 16 13-9" fill="#306481" />
        <path d="m49 64 5-9-13-11-4 4Z" fill="#f9ae65" />
      </svg>
    </button>
    <svg class="home-hero__shore" viewBox="0 0 1440 70" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 32Q180 75 428 35T920 32T1440 14V71H0Z" fill="#88d6dc" opacity=".55" />
      <path d="M0 27Q230 1 445 37T866 40T1440 29V71H0Z" fill="#c9ece8" opacity=".7" />
      <path d="M0 38Q163 14 460 50T922 45T1440 33V71H0Z" fill="currentColor" />
    </svg>

    <div class="home-hero__stage">
      <p class="home-hero__author"><span aria-hidden="true">✦</span> 你好，我是 {{ siteConfig.author }}</p>
      <h1 id="home-title" class="home-hero__title">
        <span class="home-hero__title-text">{{ siteConfig.name }}</span>
        <CoastTitle v-if="siteConfig.name === '生活倒影'" />
      </h1>
      <HomeHitokoto :running="running" />
      <HomeSkyPortal />
      <HomeLatestLetter v-if="latestArticle" :article="latestArticle" />
    </div>

    <div class="home-hero__foot">
      <a href="#home-body" class="home-hero__scroll" aria-label="向下滚动，开始阅读" @click.prevent="scrollToContent">
        <span class="home-hero__scroll-label">开始阅读</span><span aria-hidden="true">↓</span>
      </a>
    </div>
    <small v-if="failed.some(Boolean)" role="status">背景图加载失败，网络恢复后会自动重试。</small>
  </section>
</template>

<script setup lang="ts">
import { siteConfig } from '../../src/config/site';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';
import type { PublicArticleListItem } from '../types/public';

defineProps<{ latestArticle?: PublicArticleListItem }>();

const heroEl = ref<HTMLElement | null>(null);
const backgroundEl = ref<HTMLElement | null>(null);
const { ambientMotion, darkMode } = useAppearance();
const { sources, loaded, failed, load } = useHeroArtwork();
const onScreen = ref(false);
const foreground = ref(true);
const motionReduced = ref(false);
const running = computed(() =>
  onScreen.value && foreground.value && !motionReduced.value && ambientMotion.value !== 'paused',
);
const { canvas, sceneReady, flying, setShift, breeze, leave, splash, launch } = useCoastScene(heroEl, running, darkMode);
let visibilityObserver: IntersectionObserver | undefined;
let stopWatchingMotion: (() => void) | undefined;

// Measure from the actual point of entry, never the absolute cursor position.
// Parking the mouse halfway across a picture keeps that exact blend visible.
const pointerTracking = ref(false);
const POINTER_REVEAL_QUERY = '(any-hover: hover) and (any-pointer: fine)';
let pointerMedia: MediaQueryList | undefined;
let pointerEntryX: number | undefined;
let pointerFrame = 0;
let pendingShift = 0;

const applyShift = (shift: number, tracking: boolean) => {
  pointerTracking.value = tracking;
  setShift(shift);
  backgroundEl.value?.style.setProperty('--hero-shift', String(shift));
  backgroundEl.value?.style.setProperty('--progress', String(.5 + shift / 2));
};
const { startSwipe, moveSwipe, endSwipe, cancelSwipe, resetSwipe, restingShift } = useSceneSwipe(running, load, applyShift);
const canTrack = (event: PointerEvent) =>
  event.pointerType !== 'touch' && pointerMedia?.matches && running.value;

// A browser can suppress the first synthetic click after a swipe. Track a
// short, stationary pointer gesture for the canvas, leaving links alone.
let tap: { id: number; x: number; y: number; time: number } | undefined;
const beginTap = (event: PointerEvent) => {
  tap = event.isPrimary && event.button === 0 && !(event.target as Element).closest('a,button,nav')
    ? { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp }
    : undefined;
};
const endTap = (event: PointerEvent) => {
  const start = tap;
  tap = undefined;
  if (start?.id === event.pointerId && event.timeStamp - start.time < 600 &&
    Math.hypot(event.clientX - start.x, event.clientY - start.y) < 10) splash(event);
};
const onPointerEnter = (event: PointerEvent) => {
  if (canTrack(event)) pointerEntryX = event.clientX;
};
const onPointerMove = (event: PointerEvent) => {
  if (event.pointerType !== 'touch') breeze(event);
  if (!canTrack(event)) return;
  if (pointerEntryX === undefined) pointerEntryX = event.clientX;
  const distance = event.clientX - pointerEntryX;
  if (!pointerTracking.value && Math.abs(distance) < 4) return;
  if (!pointerTracking.value) resetSwipe();
  const width = heroEl.value?.clientWidth || window.innerWidth;
  const travel = Math.min(width * .32, 420);
  pendingShift = Math.max(-1, Math.min(1, distance / travel));
  if (pointerFrame) return;
  pointerFrame = window.requestAnimationFrame(() => {
    applyShift(pendingShift, true);
    pointerFrame = 0;
  });
};
const onPointerLeave = () => {
  pointerEntryX = undefined;
  if (pointerFrame) window.cancelAnimationFrame(pointerFrame);
  pointerFrame = 0;
  applyShift(restingShift(), false);
};
const onPointerExit = (event: PointerEvent) => {
  tap = undefined;
  if (event.pointerType !== 'touch') onPointerLeave();
  leave();
};
const onPointerCapabilityChange = () => {
  if (!pointerMedia?.matches) onPointerLeave();
};
const onVisibilityChange = () => { foreground.value = !document.hidden; if (!foreground.value) onPointerLeave(); };
watch(running, (active) => { if (!active) onPointerLeave(); });

const scrollToContent = () => {
  const target = document.getElementById('home-body');
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
};

const applyMotionPreference = (reduced: boolean) => {
  motionReduced.value = reduced;
  if (reduced) onPointerLeave();
};

onMounted(() => {
  pointerMedia = window.matchMedia(POINTER_REVEAL_QUERY);
  pointerMedia.addEventListener('change', onPointerCapabilityChange);
  onPointerCapabilityChange();
  stopWatchingMotion = onReducedMotionChange(applyMotionPreference);
  applyMotionPreference(prefersReducedMotion());
  document.addEventListener('visibilitychange', onVisibilityChange);
  onVisibilityChange();
  if (heroEl.value) {
    if ('IntersectionObserver' in window) {
      visibilityObserver = new IntersectionObserver(([entry]) => {
        onScreen.value = Boolean(entry?.isIntersecting);
        if (!onScreen.value) onPointerLeave();
      }, { threshold: .01 });
      visibilityObserver.observe(heroEl.value);
    } else onScreen.value = true;
  }
});

onBeforeUnmount(() => {
  pointerMedia?.removeEventListener('change', onPointerCapabilityChange);
  visibilityObserver?.disconnect();
  document.removeEventListener('visibilitychange', onVisibilityChange);
  stopWatchingMotion?.();
  if (pointerFrame) window.cancelAnimationFrame(pointerFrame);
});
</script>

<style scoped>

.home-hero {
  position: relative; display: grid; grid-template-rows: 1fr auto; align-items: center; justify-items: center;
  width: 100vw; min-height: 100svh; margin-inline: calc(50% - 50vw); padding: 5.75rem 0 1.5rem;
  box-sizing: border-box; overflow: hidden; isolation: isolate; background: linear-gradient(152deg, #365d96, #8988aa 52%, #403458); color: #fffdf5;
  text-shadow: 0 1px 6px rgba(4,26,42,.45);
}
.home-hero__bg { position: absolute; inset: 0; z-index: -1; --progress: .5; --left-reveal: clamp(0,(.5 - var(--progress)) * 2,1); --right-reveal: clamp(0,(var(--progress) - .5) * 2,1); --hero-shift: 0; --hero-travel: clamp(32px,5vw,72px); }
.home-hero__bg-layer { position: absolute; inset: 0 calc(-1 * var(--hero-travel)); z-index: 1; overflow: hidden; transform: translateZ(0); transition: opacity 680ms cubic-bezier(.2,.72,.24,1), transform 780ms cubic-bezier(.2,.72,.24,1); }
.home-hero__bg-frame { position: absolute; inset: -1%; background-position: center; background-repeat: no-repeat; background-size: cover; transform: scale(1.035); }
.home-hero__bg.is-tracking .home-hero__bg-layer { transition: none; }
.home-hero__bg-layer--1 { opacity: var(--left-reveal); transform: translateX(calc((var(--left-reveal) - 1) * var(--hero-travel))); }
.home-hero__bg-layer--2 { z-index: 0; opacity: 1; transform: translateX(calc(var(--hero-shift) * var(--hero-travel) * -.64)); }
.home-hero__bg-layer--2 .home-hero__bg-frame { background-image: var(--hero-image); background-position: 39% 28%; }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion) .home-hero__bg-layer--2 .home-hero__bg-frame { animation: hero-camera-push 54s ease-in-out infinite alternate paused; }
}
html:not(.bs-reduced-motion) .home-hero.is-running .home-hero__bg-layer--2 .home-hero__bg-frame { animation-play-state: running; }
.home-hero__bg-layer--3 { opacity: var(--right-reveal); transform: translateX(calc((1 - var(--right-reveal)) * var(--hero-travel))); }
/* Touch screens load an illustration only when swiping towards it. */
.home-hero__bg-layer.is-loaded .home-hero__bg-frame { background-image: var(--hero-image); }
@media (any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion) .home-hero__bg-layer--1 .home-hero__bg-frame,
  html:not(.bs-reduced-motion) .home-hero__bg-layer--3 .home-hero__bg-frame { background-image: var(--hero-image); }
}
.home-hero__light-leak, .home-hero__veil { position: absolute; z-index: 2; pointer-events: none; }
.home-hero__light-leak { inset: -20% -35%; background: linear-gradient(116deg,transparent 39%,rgba(255,239,205,.035) 47%,rgba(255,230,174,.13) 50%,rgba(255,239,205,.035) 53%,transparent 62%); mix-blend-mode: screen; opacity: 0; transform: translate3d(-18%,0,0) rotate(-8deg); animation: hero-light-leak 26s ease-in-out infinite; animation-play-state: paused; }
.home-hero.is-running .home-hero__light-leak { animation-play-state: running; }
.home-hero__veil {
  inset: 0;
  background: radial-gradient(ellipse 53% 52% at 15% 63%, #131939be, #20244865 55%, transparent 90%),
              linear-gradient(#141735a6, transparent 19%, transparent 54%, #15163596);
}
.home-hero__bg { translate: 0 var(--coast-depth, 0px); }
html.bs-dark .home-hero__veil { background: radial-gradient(ellipse 56% 57% at 15% 58%, #171536b8, transparent), linear-gradient(#171431c2, #201b393d 28%, #13152c91 98%); }
.home-hero__air { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0; translate: 0 var(--coast-depth, 0px); }
.home-hero__shore { position: absolute; z-index: 2; width: 101%; height: clamp(2rem, 6svh, 5rem); bottom: -2px; pointer-events: none; color: var(--bs-page-bottom); }
.home-hero__stage, .home-hero__foot { width: min(calc(100% - 7rem), 68rem); min-width: 0; }
.home-hero__stage { padding: clamp(6rem, 19svh, 16rem) 0 2.5rem; pointer-events: none; }
.home-hero__stage > * { position: relative; }
.home-hero__stage :deep(:is(a,button)) { pointer-events: auto; }
.home-hero__author { display: flex; align-items: center; gap: .6rem; width: fit-content; margin: 0 0 .25rem .27em; font-size: 1.03rem; letter-spacing: .09em; }
.home-hero__author span { color: #ffdc83; font-size: 1.24rem; }
.home-hero__title { font: 500 5rem/1.25 var(--home-serif); width: min(43vw, 32rem); margin: .7rem 0 1.9rem -.08em; }
.home-hero__title:has(svg) .home-hero__title-text { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.home-hero button, .home-hero__scroll { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; padding: 0; border: 0; background: none; font: inherit; text-shadow: inherit; color: inherit; cursor: pointer; }
.home-hero__stage .latest-letter { position: absolute; right: max(calc((100% - 68rem) / 2 + 1rem), var(--home-gutter, 5rem)); bottom: clamp(7.25rem, 16svh, 11rem); }
.home-hero__foot { position: relative; display: flex; align-items: center; justify-content: flex-end; min-height: 44px; margin-bottom: clamp(1.1rem, 3.5svh, 3rem); }
.home-hero__scroll { gap: .45rem; font-size: .9rem; }
.home-hero__scroll:hover .home-hero__scroll-label { text-decoration: underline; text-underline-offset: .35em; }
.home-hero__scroll { flex: none; text-decoration: none; }
.home-hero__scroll > span:last-child { font-size: 1.3rem; animation: hero-arrow-bounce 2.5s ease-in-out infinite; }
.home-hero :is(a,button):focus-visible { outline: 2px solid #fff5da; outline-offset: 3px; }
.home-hero .home-hero__plane { position: absolute; top: 23%; right: 14%; width: clamp(3.25rem, 5.8vw, 6.5rem); z-index: 1; }
.home-hero__plane svg { width: 100%; overflow: visible; filter: drop-shadow(0 5px 8px #13365035); animation: coast-flight 5.5s ease-in-out infinite; }
.home-hero__plane::before { content: ''; position: absolute; right: 66%; top: 45%; width: 230%; aspect-ratio: 2.4; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 100'%3E%3Cpath d='M1 86C62 94 128 61 102 33S52 105 158 57Q198 40 235 9' fill='none' stroke='white' stroke-width='2' stroke-dasharray='6 6'/%3E%3C/svg%3E") no-repeat center/contain; opacity: .8; pointer-events: none; }
.home-hero__plane:is(:hover,:focus-visible) svg { scale: 1.16; }
.home-hero__plane:active svg { scale: .8; }
.home-hero__plane { transition: opacity .5s ease-out; }
.home-hero__plane[aria-busy="true"] { opacity: 0; pointer-events: none; transition-duration: .12s; }
.home-hero__plane[aria-busy="true"]:focus-visible { opacity: 1; }
.home-hero__plane[aria-busy="true"]:focus-visible svg, .home-hero__plane[aria-busy="true"]::before { opacity: 0; }
.home-hero > small { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@keyframes coast-flight { 0%,100% { transform: translateY(-5px) rotate(-6deg); } 50% { transform: translateY(6px) rotate(6deg); } }
@keyframes hero-camera-push { from { transform: scale(1.035) translate3d(0,0,0); } to { transform: scale(1.075) translate3d(-.65%, -.35%, 0); } }
@keyframes hero-light-leak { 0%, 62% { opacity: 0; transform: translate3d(-18%,0,0) rotate(-8deg); } 68% { opacity: .75; } 82%, 100% { opacity: 0; transform: translate3d(18%,0,0) rotate(-8deg); } }
@keyframes hero-arrow-bounce { 0%,100% { transform: translateY(-2px); } 50% { transform: translateY(3px); } }
.home-hero:not(.is-running) :is(.home-hero__bg-frame,.home-hero__light-leak,.home-hero__scroll > span:last-child) { animation-play-state: paused; }
@media (min-width: 769px) {
  .home-hero__stage, .home-hero__foot { max-width: calc(100% - 2 * var(--home-gutter)); }
}
@media (max-width: 960px), (max-height: 640px) {
  .home-hero__stage .latest-letter { position: relative; right: auto; bottom: auto; margin-top: 1.15rem; }
  .home-hero__title { width: min(65vw, 26rem); }
  .home-hero__stage { padding: 5rem 0 1.5rem; }
  .home-hero__veil { background: linear-gradient(#151732a6, #1919360d 20%, #1c1b3ca3 53%, #201d3944 83%, #181931ac); }
  html.bs-dark .home-hero__veil { background: linear-gradient(#16152cbf, #201b393d 20%, #12122ddb 55%, #16132a8c); }
}
@media (max-width: 768px) {
  .home-hero__stage, .home-hero__foot { width: min(calc(100% - 3.3rem), 36rem); }
  .home-hero .home-hero__plane { top: 13%; right: 10%; }
}
@media (max-width: 600px) {
  .home-hero { padding-bottom: max(.5rem, env(safe-area-inset-bottom)); }
  .home-hero__stage { padding: clamp(2rem, 30svh - 5rem, 14rem) 0 1rem; }
  .home-hero__title { width: min(80vw, 23rem); margin: .7rem 0 1.4rem; }
  .home-hero__author { font-size: .95rem; }
  .home-hero__scroll-label { display: none; }
  .home-hero .home-hero__plane { top: max(5.25rem, 12svh); right: 12%; }
}
@media (max-height: 680px) {
  .home-hero { padding-block: 4.75rem .5rem; }
  .home-hero__stage { padding: .6rem 0 1rem; }
  .home-hero__title { width: min(72vw, 19.5rem); margin: .2rem 0 .9rem; }
  .home-hero__stage .latest-letter { margin-top: .45rem; }
  .home-hero__foot { margin-bottom: 1rem; }
  .home-hero .home-hero__plane { top: 5.05rem; right: 9%; width: 2.7rem; }
  .home-hero__plane::before { width: 140%; }
}
@media (max-width: 380px) {
  .home-hero__stage, .home-hero__foot { width: calc(100% - 2.5rem); }
}
@media (max-width: 600px) and (min-height: 511px) and (max-height: 775px) {
  /* Leave the faces in the upper third of the illustration clear of the title. */
  .home-hero__stage { align-self: end; padding-block: .2rem clamp(.75rem, 12svh - 4rem, 3rem); }
  .home-hero__plane::before { width: 155%; }
}
@media (max-width: 600px) and (min-height: 681px) and (max-height: 775px) {
  .home-hero__stage .latest-letter { margin-top: .7rem; }
  .home-hero__stage .sky-portal { margin-top: .55rem; }
  .home-hero__title { margin-bottom: 1rem; }
}
@media (max-width: 380px) and (max-height: 620px) {
  .home-hero__title { margin-bottom: .6rem; }
  .home-hero .home-hero__plane { right: 5%; }
  .home-hero__plane::before { display: none; }
}
@media (min-width: 520px) and (max-height: 510px) {
  .home-hero__stage { display: grid; grid-template-columns: minmax(0, .8fr) minmax(0,1.2fr); gap: .2rem 1.45rem; width: min(48rem, calc(100% - 4rem)); padding: .2rem 0 .65rem; }
  .home-hero__author { margin: 0; align-self: end; font-size: .95rem; }
  .home-hero__title { grid-row: 2; margin: 0; width: min(100%, 13rem); }
  .home-hero__hitokoto { grid-column: 2; grid-row: 1 / 3; margin: 0; align-self: center; }
  .home-hero__stage .latest-letter { grid-column: 2; align-self: center; margin: .35rem 0 0; }
  .home-hero__stage .sky-portal { grid-column: 1; margin-top: .3rem; align-self: center; }
  .home-hero__veil { background: linear-gradient(#03213bba, #092d44a8 60%, #0a2a3ead); }
  .home-hero .home-hero__plane { display: none; }
}
@media (min-width: 520px) and (max-width: 639px) and (max-height: 510px) {
  .home-hero { padding-block: 4.3rem .22rem; }
  .home-hero__stage { width: calc(100% - 2.6rem); grid-template-columns: minmax(0, .9fr) minmax(0,1.17fr); gap: .15rem .9rem; padding-bottom: .2rem; }
  .home-hero__author { font-size: .82rem; letter-spacing: .04em; }
  .home-hero__stage .latest-letter { margin-top: .3rem; }
  .home-hero__foot { margin-bottom: .78rem; }
}
@media (prefers-reduced-motion: reduce) {
  .home-hero__bg-layer { transition: none; transform: none; }
  .home-hero__bg-frame, .home-hero__light-leak, .home-hero__scroll > span { animation: none; transform: none; }
}
html.bs-reduced-motion .home-hero__bg-layer { transition: none; transform: none; }
html.bs-reduced-motion .home-hero__bg-frame,
html.bs-reduced-motion .home-hero__light-leak,
html.bs-reduced-motion .home-hero__scroll > span { animation: none; transform: none; }
</style>
