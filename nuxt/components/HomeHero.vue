<template>
  <section
    ref="heroEl"
    class="home-hero"
    :class="{ 'is-running': running }"
    aria-labelledby="home-title"
    @pointerenter="onPointerEnter"
    @pointermove.passive="onPointerMove"
    @pointerleave="onPointerLeave(); leave()"
    @pointercancel="leave"
    @touchstart.passive="startSwipe"
    @touchmove.passive="moveSwipe"
    @touchend.passive="endSwipe"
    @touchcancel="cancelSwipe"
    @click="splash"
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
        v-for="(image, index) in HERO_IMAGES"
        :key="image"
        class="home-hero__bg-layer"
        :class="[`home-hero__bg-layer--${index + 1}`, { 'is-loaded': loadedScenes.includes(index) }]"
        :style="{ '--hero-image': `url('${image}')` }"
      >
        <CoastHorizon v-if="index === 1 && !baseReady" />
        <span class="home-hero__bg-frame" :style="index === 1 && baseSrc ? { backgroundImage: 'url(' + baseSrc + ')' } : undefined">
          <img
            v-if="index === 1 && (alternateReady || wantsAlternate)"
            :key="alternateSrc"
            class="home-hero__alternate"
            :class="{ 'is-visible': showAlternate }"
            :src="alternateSrc"
            alt=""
            @load="revealCoast"
            @error="alternateFailed = true"
          >
        </span>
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
      <div v-if="quote" class="home-hero__hitokoto">
        <div aria-live="polite" aria-atomic="true">
          <NuxtLink :key="quote.slug" class="home-hero__note" :to="quote.path || `/glints/${encodeURIComponent(quote.slug)}`">
            <span>{{ quote.summary || quote.text }}</span>
            <small>{{ quote.title }} <span aria-hidden="true">↗</span></small>
          </NuxtLink>
        </div>
        <button
          v-if="quoteOptions.length > 1"
          type="button"
          class="home-hero__refresh"
          aria-label="换一则短记"
          :disabled="!ready"
          @click="quoteIndex = (quoteIndex + 1) % quoteOptions.length"
        ><span aria-hidden="true">↻</span></button>
      </div>
      <HomeSkyPortal />
      <HomeLatestLetter v-if="latestArticle" :article="latestArticle" />
    </div>

    <div class="home-hero__foot">
      <div class="home-hero__scenes" role="group" aria-label="首屏风景">
        <button
          v-for="scene in scenes"
          :key="scene.index"
          type="button"
          class="home-hero__scene"
          :aria-label="`风景：${scene.name}${failedScene === scene.index ? '加载失败，点此重试' : ''}`"
          :title="failedScene === scene.index ? '重新加载' + scene.name : undefined"
          :aria-pressed="(manualScene ?? 1) === scene.index"
          :aria-busy="pendingScene === scene.index || undefined"
          :disabled="!ready"
          @click="selectScene(scene.index)"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path v-if="failedScene === scene.index" d="M20 11a8 8 0 1 0-3 7M20 4v7h-7" />
            <path v-else-if="scene.index === 0" d="M3 13 21 3l-6 18-4-7-8-1ZM11 14 21 3M5 18l-2 2m5-1-2 2" />
            <path v-else-if="scene.index === 1" d="M6 13a6 6 0 1 1 12 0M2 15q2.5-2 5 0t5 0 5 0 5 0M4 19q2-1.7 4 0t4 0 4 0 4 0M12 1v2M3 5l1.5 1.5M21 5l-1.5 1.5" />
            <path v-else d="M12 2v20M3.3 7l17.4 10m0-10L3.3 17M9 4l3 2 3-2M9 20l3-2 3 2M4 10l3-1.1-.5-3.4M20 14l-3 1.1.5 3.4M4 14l3 1.1-.5 3.4M20 10l-3-1.1.5-3.4" />
          </svg>{{ failedScene === scene.index ? '重试' + scene.name.slice(0, 2) : scene.name }}
        </button>
        <button v-if="manualScene !== null && pointerAvailable && !motionReduced" type="button" class="home-hero__resume" aria-label="恢复鼠标漫游" @click="resumePointer">恢复漫游</button>
      </div>
      <a href="#home-body" class="home-hero__scroll" aria-label="向下滚动，开始阅读" @click.prevent="scrollToContent">
        <span class="home-hero__scroll-label">开始阅读</span><span aria-hidden="true">↓</span>
      </a>
    </div>
    <small v-if="failedScene !== null" role="status">{{ scenes[failedScene]?.name }}没有加载成功，可点按风景按钮重试。</small>
  </section>
</template>

<script setup lang="ts">
import { siteConfig } from '../../src/config/site';
import { DAY_COAST, useCoastArtwork } from '../composables/useCoastArtwork';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';
import type { PublicArticleListItem, PublicGlint } from '../types/public';

const props = defineProps<{ latestArticle?: PublicArticleListItem; glints?: PublicGlint[] }>();

// Wide coast artwork rests in the centre; the two character scenes remain
// available as deliberate mouse or touch choices.
const HERO_IMAGES = ['/bg2.webp', DAY_COAST, '/bg3.webp'];

const heroEl = ref<HTMLElement | null>(null);
const backgroundEl = ref<HTMLElement | null>(null);
const { ambientMotion, darkMode } = useAppearance();
const {
  baseSrc, baseReady, alternateSrc, alternateReady, alternateFailed, wantsAlternate,
  showAlternate, showingDusk, revealCoast, coastFailed, retryCoast,
} = useCoastArtwork(darkMode);
const ready = ref(false);
const onScreen = ref(false);
const foreground = ref(true);
const motionReduced = ref(false);
const pointerAvailable = ref(false);
const running = computed(() =>
  onScreen.value && foreground.value && !motionReduced.value && ambientMotion.value !== 'paused',
);
const { canvas, sceneReady, flying, setShift, breeze, leave, splash, launch } = useCoastScene(heroEl, running, showingDusk);
const scenes = [{ index: 0, name: '远行' }, { index: 1, name: '海边站台' }, { index: 2, name: '飞雪' }];
const manualScene = ref<number | null>(null);
const pendingScene = ref<number | null>(null);
const sceneFailed = ref<number | null>(null);
const failedScene = computed(() => sceneFailed.value ?? (coastFailed.value && (manualScene.value ?? 1) === 1 ? 1 : null));
const loadedScenes = ref<number[]>([]);
let sceneRequest = 0;
let visibilityObserver: IntersectionObserver | undefined;
const quoteOptions = computed(() => (props.glints || []).filter((note) => note.summary || note.text));
const quoteIndex = ref(0);
const quote = computed(() => quoteOptions.value[quoteIndex.value] ?? quoteOptions.value[0]);
let stopWatchingMotion: (() => void) | undefined;

/**
 * 鼠标“从屏幕外落到左侧/右侧”时，第一帧本身不是移动。画面必须先停在中间图，
 * 等指针相对进入点产生一小段横向位移后，才沿着方向和距离逐渐揭开侧图。
 */
const pointerTracking = ref(false);
const MOVE_THRESHOLD = 4;
const POINTER_REVEAL_QUERY = '(any-hover: hover) and (any-pointer: fine)';
let pointerMedia: MediaQueryList | undefined;
let pointerEntryX = 0;
let pointerEntryY = 0;
let pointerArmed = false;
let pointerFrame = 0;
let pendingShift = 0;

const applyShift = (shift: number) => {
  setShift(shift);
  backgroundEl.value?.style.setProperty('--hero-shift', String(shift));
  backgroundEl.value?.style.setProperty('--progress', String(.5 + shift / 2));
};
const restingShift = () => manualScene.value === 0 ? -1 : manualScene.value === 2 ? 1 : 0;
const interactiveTarget = (event: PointerEvent) =>
  event.target instanceof Element && Boolean(event.target.closest('a,button,nav'));
const canTrack = (event: PointerEvent) =>
  event.pointerType !== 'touch' && pointerAvailable.value && running.value && !flying.value && manualScene.value === null && pendingScene.value === null;

const onPointerEnter = (event: PointerEvent) => {
  if (!canTrack(event)) return;
  // 从页面外/导航栏进入时，以进入点为本次手势原点；此时绝不按绝对横坐标换图。
  pointerEntryX = event.clientX;
  pointerEntryY = event.clientY;
  pointerArmed = false;
  pointerTracking.value = false;
  applyShift(0);
};

const onPointerMove = (event: PointerEvent) => {
  if (event.pointerType !== 'touch') breeze(event);
  if (flying.value) {
    pointerEntryX = event.clientX;
    pointerEntryY = event.clientY;
    return;
  }
  if (!canTrack(event)) return;
  if (interactiveTarget(event)) {
    onPointerLeave();
    pointerEntryX = event.clientX;
    pointerEntryY = event.clientY;
    return;
  }
  const distanceX = event.clientX - pointerEntryX;
  const distanceY = event.clientY - pointerEntryY;
  if (!pointerArmed) {
    if (Math.hypot(distanceX, distanceY) < MOVE_THRESHOLD) return;
    pointerArmed = true;
  }
  const heroWidth = heroEl.value?.getBoundingClientRect().width || window.innerWidth;
  if (heroWidth <= 0) return;
  // Near the title, moving the pointer just stirs the air. A longer sweep
  // deliberately crosses into the adjoining landscape.
  const travel = Math.min(heroWidth * .42, 560);
  const progress = Math.min(1, Math.abs(distanceX) / travel);
  const next = Math.sign(distanceX) * progress ** 3;
  pointerTracking.value = true;
  pendingShift = next;
  // Coalesce pointer updates to one style write per frame. Writing a reactive
  // value on every raw pointermove forces Vue to patch three full-screen
  // layers dozens of times per second, which is what made the hero feel sticky
  // when a scroll started mid-gesture.
  if (pointerFrame) return;
  pointerFrame = window.requestAnimationFrame(() => {
    applyShift(pendingShift);
    pointerFrame = 0;
  });
};

/** Ease back to the middle image when the pointer leaves the hero. */
const onPointerLeave = () => {
  pointerTracking.value = false;
  pointerArmed = false;
  if (pointerFrame) {
    window.cancelAnimationFrame(pointerFrame);
    pointerFrame = 0;
  }
  applyShift(restingShift());
};

const onPointerCapabilityChange = () => {
  pointerAvailable.value = Boolean(pointerMedia?.matches);
  if (!pointerAvailable.value) onPointerLeave();
};
const selectScene = async (index: number) => {
  if (index === pendingScene.value) return;
  const request = ++sceneRequest;
  sceneFailed.value = null;
  pendingScene.value = index;
  if (index === 1) retryCoast();
  // Keep the last scene visible while a mobile connection fetches the next one.
  // A later choice or returning to the coast always wins, even on a slow decode.
  if (index !== 1 && !loadedScenes.value.includes(index)) {
    const image = new Image();
    image.src = HERO_IMAGES[index]!;
    try {
      await image.decode();
    } catch {
      if (request === sceneRequest) {
        pendingScene.value = null;
        sceneFailed.value = index;
      }
      return;
    }
    if (request !== sceneRequest) return;
    loadedScenes.value.push(index);
  }
  pendingScene.value = null;
  manualScene.value = index;
  onPointerLeave();
};
const resumePointer = () => {
  sceneRequest++;
  pendingScene.value = null;
  sceneFailed.value = null;
  manualScene.value = null;
  onPointerLeave();
};
const { startSwipe, moveSwipe, endSwipe, cancelSwipe } = useSceneSwipe(backgroundEl, running, (direction) => {
  if (!ready.value || flying.value) return;
  const current = pendingScene.value ?? manualScene.value ?? 1;
  void selectScene((current + direction + scenes.length) % scenes.length);
});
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
  ready.value = true;
});

onBeforeUnmount(() => {
  sceneRequest++;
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
  box-sizing: border-box; overflow: hidden; isolation: isolate; background: #1d4a64; color: #fffdf5;
  text-shadow: 0 1px 6px rgba(4,26,42,.45);
}
.home-hero__bg { position: absolute; inset: 0; z-index: -1; --progress: .5; --left-reveal: clamp(0,(.5 - var(--progress)) * 2,1); --right-reveal: clamp(0,(var(--progress) - .5) * 2,1); --hero-shift: 0; --hero-travel: clamp(32px,5vw,72px); }
.home-hero__bg-layer { position: absolute; inset: 0 calc(-1 * var(--hero-travel)); z-index: 1; overflow: hidden; transform: translateZ(0); transition: opacity 680ms cubic-bezier(.2,.72,.24,1), transform 780ms cubic-bezier(.2,.72,.24,1); }
.home-hero__bg-frame { position: absolute; inset: -1%; background-position: center 54%; background-repeat: no-repeat; background-size: cover; transform: scale(1.035); }
.home-hero__bg.is-tracking .home-hero__bg-layer { transition: none; }
.home-hero__bg-layer--1 { opacity: var(--left-reveal); transform: translateX(calc((var(--left-reveal) - 1) * var(--hero-travel))); }
.home-hero__bg-layer--2 { z-index: 0; opacity: 1; transform: translateX(calc(var(--hero-shift) * var(--hero-travel) * -.64)); }
.home-hero__bg-layer--2 .home-hero__bg-frame { background-image: var(--hero-image); }
.home-hero__alternate { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 54%; opacity: 0; pointer-events: none; }
.home-hero__alternate.is-visible { opacity: 1; }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) .home-hero.is-running .home-hero__alternate { transition: opacity .78s ease-in-out; }
  html:not(.bs-reduced-motion) .home-hero__bg-layer--2 .home-hero__bg-frame { animation: hero-camera-push 54s ease-in-out infinite alternate paused; }
}
html:not(.bs-reduced-motion) .home-hero.is-running .home-hero__bg-layer--2 .home-hero__bg-frame { animation-play-state: running; }
.home-hero__bg-layer--3 { opacity: var(--right-reveal); transform: translateX(calc((1 - var(--right-reveal)) * var(--hero-travel))); }
/* Side images remain opt-in on touch and gentle-motion visits. A deliberate
   scene choice can reveal them without enabling pointer-driven movement. */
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
  background: radial-gradient(ellipse 55% 62% at 17% 48%, #053452b3, #083d5b63 52%, transparent 86%),
              linear-gradient(#001d3880, transparent 24%, transparent 67%, #042238bf);
}
.home-hero__bg { translate: 0 var(--coast-depth, 0px); transform: translateX(var(--hero-drag, 0px)); }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion) .home-hero.is-running .home-hero__bg:not(.is-dragging) { transition: transform .42s cubic-bezier(.22,1,.36,1); }
}
html.bs-dark .home-hero__bg-layer--2 .home-hero__bg-frame { background-image: url('/dark_mode.webp'); }
html.bs-dark .home-hero__veil { background: radial-gradient(ellipse 54% 60% at 20% 43%, #171536a6, transparent), linear-gradient(#1b173d94, #4228531c 45%, #13193596); }
.home-hero__air { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0; translate: 0 var(--coast-depth, 0px); }
.home-hero__shore { position: absolute; z-index: 2; width: 101%; height: clamp(2rem, 6svh, 5rem); bottom: -2px; pointer-events: none; color: var(--bs-page-bottom); }
.home-hero__stage, .home-hero__foot { width: min(calc(100% - 7rem), 68rem); min-width: 0; }
.home-hero__stage { padding: 1.5rem 0 4rem; pointer-events: none; }
.home-hero__stage > * { position: relative; }
.home-hero__stage :deep(:is(a,button)) { pointer-events: auto; }
.home-hero__author { display: flex; align-items: center; gap: .6rem; width: fit-content; margin: 0 0 .25rem .27em; font-size: 1.03rem; letter-spacing: .09em; }
.home-hero__author span { color: #ffdc83; font-size: 1.24rem; }
.home-hero__title { font: 500 5rem/1.25 var(--home-serif); width: min(43vw, 32rem); margin: .7rem 0 1.9rem -.08em; }
.home-hero__title:has(svg) .home-hero__title-text { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.home-hero__hitokoto { display: grid; grid-template-columns: minmax(0,1fr) auto; align-items: start; gap: .55rem; max-width: 27rem; text-shadow: 0 1px 5px #0a3147; }
.home-hero__note { display: grid; gap: .4rem; color: inherit; text-decoration: none; overflow-wrap: anywhere; }
.home-hero__note > span { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 3; min-height: 3.6em; font-size: 1.16rem; line-height: 1.8; text-wrap: balance; letter-spacing: .025em; }
.home-hero__note small { color: #fff2c6; font-size: .88rem; line-height: 1.5; }
.home-hero__note small::before { content: '—— '; }
.home-hero__note:is(:hover,:focus-visible) small { text-decoration: underline; text-underline-offset: .25em; }
.home-hero button, .home-hero__scroll { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; padding: 0; border: 0; background: none; font: inherit; text-shadow: inherit; color: inherit; cursor: pointer; }
.home-hero button:disabled { visibility: hidden; }
.home-hero button.home-hero__refresh { margin-top: -.35rem; font-size: 1.4rem; }
.home-hero__refresh span { transition: transform .4s ease; }
.home-hero__refresh:hover span { transform: rotate(.4turn); }
.home-hero__stage .latest-letter { position: absolute; right: max(calc((100% - 68rem) / 2 + 1rem), var(--home-gutter, 5rem)); bottom: clamp(7.25rem, 16svh, 11rem); }
.home-hero__foot { position: relative; display: flex; align-items: center; justify-content: space-between; gap: .5rem; min-height: 44px; margin-bottom: clamp(1.1rem, 3.5svh, 3rem); }
.home-hero__scenes { display: flex; flex-wrap: wrap; gap: .15rem 1.1rem; }
.home-hero__foot button, .home-hero__scroll { gap: .45rem; font-size: .9rem; }
.home-hero__scene { position: relative; }
.home-hero__scene svg { width: 1.28em; filter: drop-shadow(0 1px 3px #09263c88); }
.home-hero__scene::after { content: ''; position: absolute; bottom: .32rem; inset-inline: .15rem; height: .24rem; background: currentColor; clip-path: polygon(0 74%, 25% 23%, 57% 4%, 100% 30%, 64% 47%, 18% 90%); transform: scaleX(0); transform-origin: left; }
.home-hero__scene[aria-pressed='true'] { color: #ffe4a4; }
.home-hero__scene[aria-pressed='true']::after { transform: scaleX(1); }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) .home-hero__scene::after { transition: transform .38s ease-out; }
  html:not(.bs-reduced-motion,.bs-motion-paused) .home-hero__scene svg { transition: transform .46s cubic-bezier(.2,1.8,.45,1); }
  .home-hero__scene[aria-pressed='true'] svg { transform: scale(1.18) rotate(-9deg); }
}
.home-hero__scene[aria-busy='true'] { cursor: progress; text-decoration: underline dotted; text-underline-offset: .35em; }
.home-hero__foot button:hover { color: #ffe4a4; }
.home-hero__resume, .home-hero__scroll:hover .home-hero__scroll-label { text-decoration: underline; text-underline-offset: .35em; }
.home-hero__scroll { flex: none; text-decoration: none; }
.home-hero__scroll > span:last-child { font-size: 1.3rem; animation: hero-arrow-bounce 2.5s ease-in-out infinite; }
.home-hero :is(a,button):focus-visible { outline: 2px solid #fff5da; outline-offset: 3px; }
.home-hero .home-hero__plane { position: absolute; top: 23%; right: 18%; width: clamp(3.25rem, 5.8vw, 6.5rem); z-index: 1; }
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
  .home-hero__veil { background: linear-gradient(#042f4a99, #00355455 21%, #032e478c 59%, #09223624 80%, #062338bf); }
}
@media (max-width: 768px) {
  .home-hero__stage, .home-hero__foot { width: min(calc(100% - 3.3rem), 36rem); }
  .home-hero .home-hero__plane { top: 13%; right: 10%; }
}
@media (max-width: 600px) {
  .home-hero { padding-bottom: max(.5rem, env(safe-area-inset-bottom)); }
  .home-hero__stage { padding: 1rem 0 clamp(3rem, 13svh, 8rem); }
  .home-hero__title { width: min(80vw, 23rem); margin: .7rem 0 1.4rem; }
  .home-hero__author { font-size: .95rem; }
  .home-hero__note > span { font-size: 1.04rem; }
  .home-hero__hitokoto { gap: .2rem; }
  .home-hero__scroll-label { display: none; }
  .home-hero__scenes { column-gap: .95rem; }
  .home-hero__foot button { font-size: .83rem; }
  .home-hero .home-hero__plane { top: max(5.25rem, 12svh); right: 12%; }
}
@media (max-height: 680px) {
  .home-hero { padding-block: 4.75rem .5rem; }
  .home-hero__stage { padding: .6rem 0 1rem; }
  .home-hero__title { width: min(72vw, 19.5rem); margin: .2rem 0 .9rem; }
  .home-hero__note > span { font-size: .98rem; line-height: 1.65; min-height: 3.3em; }
  .home-hero__stage .latest-letter { margin-top: .45rem; }
  .home-hero__foot { margin-bottom: 1rem; }
  .home-hero .home-hero__plane { top: 5.05rem; right: 9%; width: 2.7rem; }
  .home-hero__plane::before { width: 140%; }
}
@media (max-width: 380px) {
  .home-hero__stage, .home-hero__foot { width: calc(100% - 2.5rem); }
  .home-hero__scenes { column-gap: .55rem; }
  .home-hero__foot button { gap: .24rem; }
}
@media (max-width: 600px) and (min-height: 511px) and (max-height: 735px) {
  .home-hero__stage { align-self: start; padding-block: clamp(.2rem, 17svh - 5.7rem, 1.25rem) .5rem; }
  .home-hero__plane::before { width: 155%; }
}
@media (max-width: 600px) and (min-height: 681px) and (max-height: 775px) {
  .home-hero__stage .latest-letter { margin-top: .7rem; }
  .home-hero__stage .sky-portal { margin-top: .55rem; }
  .home-hero__title { margin-bottom: 1rem; }
}
@media (max-width: 380px) and (max-height: 620px) {
  .home-hero__stage { padding: .15rem 0 2.85rem; }
  .home-hero__note > span { font-size: .92rem; min-height: 3.3em; }
  .home-hero__title { margin-bottom: .6rem; }
  .home-hero .home-hero__plane { top: 4.4rem; }
}
@media (min-width: 520px) and (max-height: 510px) {
  .home-hero__stage { display: grid; grid-template-columns: minmax(0, .8fr) minmax(0,1.2fr); gap: .2rem 1.45rem; width: min(48rem, calc(100% - 4rem)); padding: .2rem 0 .65rem; }
  .home-hero__author { margin: 0; align-self: end; font-size: .95rem; }
  .home-hero__title { grid-row: 2; margin: 0; width: min(100%, 13rem); }
  .home-hero__hitokoto { grid-column: 2; grid-row: 1 / 3; margin: 0; align-self: center; }
  .home-hero__note > span { font-size: .95rem; line-height: 1.6; min-height: 0; }
  .home-hero__stage .latest-letter { grid-column: 2; align-self: center; margin: .35rem 0 0; }
  .home-hero__stage .sky-portal { grid-column: 1; margin-top: .3rem; align-self: center; }
  .home-hero__veil { background: linear-gradient(#03213bba, #092d44a8 60%, #0a2a3ead); }
  .home-hero .home-hero__plane { display: none; }
}
@media (min-width: 520px) and (max-width: 639px) and (max-height: 510px) {
  .home-hero { padding-block: 4.3rem .22rem; }
  .home-hero__stage { width: calc(100% - 2.6rem); grid-template-columns: minmax(0, .9fr) minmax(0,1.17fr); gap: .15rem .9rem; padding-bottom: .2rem; }
  .home-hero__author { font-size: .82rem; letter-spacing: .04em; }
  .home-hero__note > span { font-size: .86rem; line-height: 1.4; }
  .home-hero__note small { font-size: .78rem; }
  .home-hero__note { gap: .16rem; }
  .home-hero__stage .latest-letter { margin-top: .3rem; }
  .home-hero__foot { margin-bottom: .78rem; }
}
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) .home-hero__note { animation: note-in .5s ease-out; }
}
@keyframes note-in { from { opacity: .35; transform: translateY(6px); } }
@media (prefers-reduced-motion: reduce) {
  .home-hero__bg-layer, .home-hero__refresh:hover span { transition: none; transform: none; }
  .home-hero__bg-frame, .home-hero__light-leak, .home-hero__scroll > span { animation: none; transform: none; }
}
html.bs-reduced-motion .home-hero__bg-layer,
html.bs-reduced-motion .home-hero__refresh:hover span { transition: none; transform: none; }
html.bs-reduced-motion .home-hero__bg-frame,
html.bs-reduced-motion .home-hero__light-leak,
html.bs-reduced-motion .home-hero__scroll > span { animation: none; transform: none; }
</style>
