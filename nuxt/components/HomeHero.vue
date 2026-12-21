<template>
  <section
    ref="heroEl"
    class="home-hero"
    :class="{ 'home-hero--has-letter': latestArticle, 'is-running': running }"
    aria-label="欢迎来到 BlackStar 的博客"
    @pointerenter="onPointerEnter"
    @pointermove.passive="onPointerMove"
    @pointerleave="onPointerLeave"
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
      ><span class="home-hero__bg-frame"></span></span>
      <span class="home-hero__bg-tint" aria-hidden="true"></span>
      <span class="home-hero__light-leak" aria-hidden="true"></span>
      <span class="home-hero__veil"></span>
      <span class="home-hero__blend"></span>
    </div>

    <div class="home-hero__stage">
    <div class="home-hero__content">
      <p class="home-hero__eyebrow"><span aria-hidden="true">✦</span> BLACKSTAR · 前端与写作</p>
      <h1 class="home-hero__title">
        <span class="home-hero__title-text">{{ siteConfig.author }}</span>
      </h1>
      <p class="home-hero__manifesto">写前端，也记下路上想到的事。<span>希望下一次重来时，少绕一点路。</span></p>
      <div class="home-hero__identity">
        <span class="home-hero__avatar">
          <img src="/luffy.jpg" alt="" width="44" height="44" fetchpriority="high" />
        </span>
        <p class="home-hero__role">前端工程师 · 二次元爱好者 · 夜猫子写作者<small>Vue / Nuxt / TypeScript · 正在把博客迁到 Nuxt 4</small></p>
      </div>
      <div v-if="quoteOptions.length" class="home-hero__hitokoto" :class="{ 'is-ready': hitokotoShown }">
        <span class="home-hero__quote-mark" aria-hidden="true">“</span>
        <div class="home-hero__quote-copy">
          <p class="home-hero__hitokoto-text" aria-live="polite" aria-atomic="true" :aria-busy="hitokotoLoading">{{ typedHitokoto }}</p>
          <small v-if="hitokotoFrom" class="home-hero__hitokoto-from">{{ hitokotoFrom }}</small>
        </div>
        <button
          type="button"
          class="home-hero__hitokoto-refresh"
          aria-label="换一则微光"
          :disabled="hitokotoLoading || !ready"
          :class="{ 'is-busy': hitokotoLoading }"
          @click="refreshHitokoto"
        >
          <span aria-hidden="true">↻</span>
        </button>
      </div>
      <HomeLatestLetter v-if="latestArticle" :article="latestArticle" />
      <div class="home-hero__scene-bar">
        <span class="home-hero__scene-label">风景</span>
        <div class="home-hero__scenes" role="group" aria-label="首屏风景">
          <button v-for="scene in scenes" :key="scene.index" type="button" class="home-hero__scene" :aria-label="`风景：${scene.name}`" :aria-pressed="(manualScene ?? 1) === scene.index" :disabled="!ready" @click="selectScene(scene.index)"><i aria-hidden="true"></i>{{ scene.name }}</button>
        </div>
        <button v-if="manualScene !== null && pointerAvailable && !motionReduced" type="button" class="home-hero__resume" aria-label="恢复鼠标漫游" @click="resumePointer">⤺ <span>鼠标漫游</span></button>
      </div>
    </div>
    <HomeSkyPortal />
    </div>

    <button class="home-hero__scroll" type="button" aria-label="向下滚动，开始阅读" @click="scrollToContent">
      <span class="home-hero__scroll-label">看看最近写的</span><span aria-hidden="true">↓</span>
    </button>
  </section>
</template>

<script setup lang="ts">
import { siteConfig } from '../../src/config/site';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';
import type { PublicArticleListItem, PublicGlint } from '../types/public';

const props = defineProps<{ latestArticle?: PublicArticleListItem; glints?: PublicGlint[] }>();

interface Quote {
  text: string;
  from: string;
}

// Wide coast artwork rests in the centre; the two character scenes remain
// available as deliberate mouse or touch choices.
const HERO_IMAGES = ['/bg2.webp', '/home_bg.webp', '/bg3.webp'];

const heroEl = ref<HTMLElement | null>(null);
const backgroundEl = ref<HTMLElement | null>(null);
const { ambientMotion } = useAppearance();
const ready = ref(false);
const onScreen = ref(false);
const foreground = ref(true);
const motionReduced = ref(false);
const pointerAvailable = ref(false);
const running = computed(() =>
  onScreen.value && foreground.value && !motionReduced.value && ambientMotion.value !== 'paused',
);
const scenes = [{ index: 1, name: '海边站台' }, { index: 0, name: '远行' }, { index: 2, name: '飞雪' }];
const manualScene = ref<number | null>(null);
const loadedScenes = ref<number[]>([]);
let visibilityObserver: IntersectionObserver | undefined;
const quoteOptions = computed<Quote[]>(() => (props.glints || []).slice(0, 5).flatMap((glint) => {
  const text = (glint.summary || glint.text || '').trim();
  if (!text) return [];
  const month = Number(glint.date.slice(5, 7));
  const day = Number(glint.date.slice(8, 10));
  return [{ text, from: `${month}月${day}日 · 微光` }];
}));
const initialQuote = quoteOptions.value[0];
const hitokotoShown = ref(Boolean(initialQuote));
const hitokotoLoading = ref(false);
const typedHitokoto = ref(initialQuote?.text || '');
const hitokotoFrom = ref(initialQuote?.from || '');
let stopWatchingMotion: (() => void) | undefined;
let quoteAnimation: AbortController | undefined;
let currentQuote: Quote | undefined = initialQuote;
let quoteIndex = 0;

const wait = (ms: number, signal: AbortSignal) => {
  if (signal.aborted) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    const stop = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve(true);
    }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
};

const showFullQuote = (quote: Quote) => {
  typedHitokoto.value = quote.text;
  hitokotoFrom.value = quote.from;
  hitokotoShown.value = true;
};

const presentHitokoto = async (quote: Quote) => {
  currentQuote = quote;
  if (prefersReducedMotion()) {
    showFullQuote(quote);
    return;
  }

  const animation = new AbortController();
  quoteAnimation = animation;
  const { signal } = animation;
  try {
    // Let each real short note settle in as one readable sentence.
    if (hitokotoShown.value) {
      hitokotoShown.value = false;
      if (!(await wait(180, signal)) || signal.aborted) return;
    }
    typedHitokoto.value = quote.text;
    hitokotoFrom.value = quote.from;
    hitokotoShown.value = true;
  } finally {
    if (quoteAnimation === animation) quoteAnimation = undefined;
  }
};

const refreshHitokoto = async () => {
  if (hitokotoLoading.value || !quoteOptions.value.length) return;
  hitokotoLoading.value = true;
  try {
    quoteIndex = (quoteIndex + 1) % quoteOptions.value.length;
    await presentHitokoto(quoteOptions.value[quoteIndex]!);
  } finally {
    hitokotoLoading.value = false;
  }
};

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
let pendingY = 0;

const applyShift = (shift: number) => {
  // Frame updates touch only CSS variables, without rerendering the quote,
  // article link or navigation. There is no continuously running JS loop.
  backgroundEl.value?.style.setProperty('--hero-shift', String(shift));
  backgroundEl.value?.style.setProperty('--progress', String(.5 + shift / 2));
};
const restingShift = () => manualScene.value === 0 ? -1 : manualScene.value === 2 ? 1 : 0;
const interactiveTarget = (event: PointerEvent) =>
  event.target instanceof Element && Boolean(event.target.closest('a,button,nav'));
const canTrack = (event: PointerEvent) =>
  event.pointerType !== 'touch' && pointerAvailable.value && running.value && manualScene.value === null;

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
  if (!canTrack(event)) return;
  if (interactiveTarget(event)) { onPointerLeave(); return; }
  const distanceX = event.clientX - pointerEntryX;
  const distanceY = event.clientY - pointerEntryY;
  if (!pointerArmed) {
    if (Math.hypot(distanceX, distanceY) < MOVE_THRESHOLD) return;
    pointerArmed = true;
  }
  const heroWidth = heroEl.value?.getBoundingClientRect().width || window.innerWidth;
  if (heroWidth <= 0) return;
  const travel = Math.min(heroWidth * 0.32, 420);
  // 相对进入点计算位移，鼠标停住时画面也停住；越过阈值后从极轻的偏移开始过渡。
  const next = Math.min(1, Math.max(-1, distanceX / travel));
  pointerTracking.value = true;
  pendingShift = next;
  pendingY = Math.min(1, Math.max(-1, distanceY / 360));
  // Coalesce pointer updates to one style write per frame. Writing a reactive
  // value on every raw pointermove forces Vue to patch three full-screen
  // layers dozens of times per second, which is what made the hero feel sticky
  // when a scroll started mid-gesture.
  if (pointerFrame) return;
  pointerFrame = window.requestAnimationFrame(() => {
    applyShift(pendingShift);
    heroEl.value?.style.setProperty('--scene-x', `${pendingShift * 6}px`);
    heroEl.value?.style.setProperty('--scene-y', `${pendingY * 4}px`);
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
  heroEl.value?.style.setProperty('--scene-x', '0px');
  heroEl.value?.style.setProperty('--scene-y', '0px');
};

const onPointerCapabilityChange = () => {
  pointerAvailable.value = Boolean(pointerMedia?.matches);
  if (!pointerAvailable.value) onPointerLeave();
};
const selectScene = (index: number) => {
  // Keep deliberately loaded artwork in place while its opacity fades out.
  // Removing background-image at selection time would snap back on touch.
  if (!loadedScenes.value.includes(index)) loadedScenes.value.push(index);
  manualScene.value = index;
  onPointerLeave();
};
const resumePointer = () => { manualScene.value = null; onPointerLeave(); };
const onVisibilityChange = () => { foreground.value = !document.hidden; if (!foreground.value) onPointerLeave(); };
watch(running, (active) => { if (!active) onPointerLeave(); });

const scrollToContent = () => {
  document.getElementById('home-body')?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
};

const applyMotionPreference = (reduced: boolean) => {
  motionReduced.value = reduced;
  if (reduced) {
    onPointerLeave();
    quoteAnimation?.abort();
    if (currentQuote) showFullQuote(currentQuote);
  }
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
  // The first note is complete in SSR. The refresh button cycles through the
  // editable local list above, so the hero never waits on a quote service.
});

onBeforeUnmount(() => {
  pointerMedia?.removeEventListener('change', onPointerCapabilityChange);
  visibilityObserver?.disconnect();
  document.removeEventListener('visibilitychange', onVisibilityChange);
  stopWatchingMotion?.();
  quoteAnimation?.abort();
  if (pointerFrame) window.cancelAnimationFrame(pointerFrame);
});
</script>

<style scoped>

.home-hero { position: relative; display: grid; place-items: center; width: 100vw; height: 100svh; min-height: 40rem; box-sizing: border-box; padding: 6rem 0 4.5rem; margin-inline: calc(50% - 50vw); overflow: hidden; isolation: isolate; --scene-x: 0px; --scene-y: 0px; }
.home-hero::after { position: absolute; inset: 7.4rem 2rem 4.5rem; z-index: 0; border-inline: 1px solid rgba(255,241,223,.22); content: ''; pointer-events: none; mask-image: linear-gradient(transparent, #000 18%, #000 78%, transparent); }
.home-hero__bg { position: absolute; inset: 0; z-index: -1; --progress: .5; --left-reveal: clamp(0,(.5 - var(--progress)) * 2,1); --right-reveal: clamp(0,(var(--progress) - .5) * 2,1); --hero-shift: 0; --hero-travel: clamp(32px,5vw,72px); }
.home-hero__bg-layer { position: absolute; inset: 0 calc(-1 * var(--hero-travel)); z-index: 1; overflow: hidden; transform: translateZ(0); transition: opacity 680ms cubic-bezier(.2,.72,.24,1), transform 780ms cubic-bezier(.2,.72,.24,1); }
.home-hero__bg-frame { position: absolute; inset: -3%; background-position: center 54%; background-repeat: no-repeat; background-size: cover; transform: scale(1.035); }
.home-hero__bg.is-tracking .home-hero__bg-layer { transition: none; }
.home-hero__bg-layer--1 { opacity: var(--left-reveal); transform: translateX(calc((var(--left-reveal) - 1) * var(--hero-travel))); }
.home-hero__bg-layer--2 { z-index: 0; opacity: 1; transform: translateX(calc(var(--hero-shift) * var(--hero-travel) * -.64)); }
.home-hero__bg-layer--2 .home-hero__bg-frame { background-image: var(--hero-image); animation: hero-camera-push 54s ease-in-out infinite alternate; animation-play-state: paused; }
.home-hero.is-running .home-hero__bg-layer--2 .home-hero__bg-frame { animation-play-state: running; }
.home-hero__bg-layer--3 { opacity: var(--right-reveal); transform: translateX(calc((1 - var(--right-reveal)) * var(--hero-travel))); }
/* Side images remain opt-in on touch and gentle-motion visits. A deliberate
   scene choice can reveal them without enabling pointer-driven movement. */
.home-hero__bg-layer.is-loaded .home-hero__bg-frame { background-image: var(--hero-image); }
@media (any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion) .home-hero__bg-layer--1 .home-hero__bg-frame,
  html:not(.bs-reduced-motion) .home-hero__bg-layer--3 .home-hero__bg-frame { background-image: var(--hero-image); }
}
.home-hero__bg-tint, .home-hero__light-leak, .home-hero__veil, .home-hero__blend { position: absolute; z-index: 2; pointer-events: none; }
.home-hero__bg-tint { inset: 0; background: linear-gradient(180deg,rgba(20,33,38,.22),rgba(17,30,35,.12) 48%,rgba(17,30,35,.25)); }
.home-hero__light-leak { inset: -20% -35%; background: linear-gradient(116deg,transparent 39%,rgba(255,239,205,.035) 47%,rgba(255,230,174,.13) 50%,rgba(255,239,205,.035) 53%,transparent 62%); mix-blend-mode: screen; opacity: 0; transform: translate3d(-18%,0,0) rotate(-8deg); animation: hero-light-leak 26s ease-in-out infinite; animation-play-state: paused; }
.home-hero.is-running .home-hero__light-leak { animation-play-state: running; }
.home-hero__veil { inset: 0; background: linear-gradient(90deg,rgba(14,26,31,.74),rgba(19,31,34,.5) 38%,rgba(20,32,34,.16) 72%,rgba(14,26,31,.22)), linear-gradient(180deg,rgba(14,26,31,.16),transparent 38%,rgba(14,26,31,.18)); }
.home-hero__blend { inset: auto 0 0; height: 7rem; background: linear-gradient(180deg,transparent,var(--bs-blend-fade) 86%,var(--bs-page-bottom)); }
.home-hero__stage { position: relative; z-index: 1; display: grid; grid-template-columns: minmax(0,1.12fr) minmax(0,.88fr); align-items: center; gap: clamp(1.5rem,5vw,5rem); width: min(calc(100% - 7rem),78rem); }
.home-hero__content { min-width: 0; color: #fff4df; text-align: left; }
.home-hero__eyebrow { display: flex; align-items: center; gap: .55rem; margin: 0 0 .85rem; color: #efe3ca; font-family: ui-monospace,monospace; font-size: .63rem; letter-spacing: .12em; }
.home-hero__eyebrow > span { color: #e9d0a1; font-size: .85rem; }
.home-hero__title { margin: 0 0 .7rem -.045em; font-size: clamp(4.5rem,8.4vw,7.3rem); font-weight: 500; line-height: 1; letter-spacing: -.065em; }
.home-hero__title-text { color: #fff8e9; text-shadow: 0 4px 24px rgba(10,20,23,.4); }
.home-hero__manifesto { margin: 0; font-size: clamp(1.18rem,2vw,1.55rem); line-height: 1.6; letter-spacing: .025em; text-shadow: 0 2px 10px rgba(12,22,25,.38); }
.home-hero__manifesto > span { display: block; margin-top: .1rem; color: rgba(247,240,226,.82); font-size: .72em; letter-spacing: .045em; }
.home-hero__identity { display: flex; align-items: center; gap: .8rem; margin-top: 1.05rem; }
.home-hero__avatar { position: relative; display: grid; place-items: center; flex: 0 0 auto; width: 2.6rem; height: 2.6rem; border: 1px solid rgba(255,248,233,.72); border-radius: 50%; background: #304047; box-shadow: 0 0 0 3px rgba(255,248,233,.08); }
.home-hero__avatar img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
.home-hero__role { margin: 0; color: #fff8e9; font-size: .76rem; line-height: 1.75; }
.home-hero__role small { display: block; color: rgba(247,240,226,.78); font-size: .62rem; letter-spacing: .025em; }
.home-hero__hitokoto { display: grid; grid-template-columns: auto minmax(0,1fr) auto; align-items: start; gap: .55rem; width: min(100%,29rem); min-height: 3.75rem; box-sizing: border-box; margin: .95rem 0 0; padding: .35rem 0 .45rem; color: #fff8e9; opacity: 0; transform: translateY(5px); transition: opacity 320ms ease, transform 420ms cubic-bezier(.2,.72,.24,1); }
.home-hero__hitokoto.is-ready { opacity: 1; transform: none; }
.home-hero__quote-mark { margin-top: -.12rem; color: #e6d3ad; font: 2.2rem/.8 Georgia,serif; opacity: .8; }
.home-hero__quote-copy { display: grid; gap: .2rem; min-width: 0; }
.home-hero__hitokoto-text { min-width: 0; margin: 0; font-size: .77rem; line-height: 1.75; text-wrap: pretty; }
.home-hero__hitokoto-from { color: #e6d3ad; font-size: .62rem; letter-spacing: .025em; }
.home-hero__hitokoto-refresh { display: grid; place-items: center; flex: 0 0 auto; width: 40px; height: 40px; margin-top: -.25rem; padding: 0; border: 1px solid rgba(255,248,233,.3); border-radius: 50%; background: rgba(20,34,38,.22); color: #fff8e9; font-size: 1.1rem; cursor: pointer; transition: background-color 240ms ease, transform 360ms cubic-bezier(.2,.8,.25,1); }
.home-hero__hitokoto-refresh:hover:not(:disabled) { background: rgba(255,227,167,.2); transform: rotate(90deg); }
.home-hero__hitokoto-refresh:disabled { cursor: default; }
.home-hero__hitokoto-refresh.is-busy { opacity: .6; cursor: wait; }
.home-hero__hitokoto-refresh.is-busy span { animation: hero-refresh 700ms cubic-bezier(.2,.72,.24,1) infinite; }
.home-hero__content :deep(.latest-letter) { width: min(100%,29rem); margin-top: 1.15rem; background: rgba(255,248,231,.95); color: #392d4f; --bs-ink: #392d4f; --bs-ink-body: #4b3d60; --bs-accent-ink: #9b536e; --bs-paper-strong: #fff8e7; --bs-tint-yellow: #f4e4ba; --bs-border-accent: #d3bda2; }
.home-hero__scene-bar { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem .65rem; margin-top: 1rem; }
.home-hero__scene-label { color: #e9dec8; font-size: .65rem; white-space: nowrap; }
.home-hero__scenes { display: inline-flex; gap: .3rem; }
.home-hero__scene { display: inline-flex; align-items: center; justify-content: center; gap: .35rem; min-width: 3.6rem; min-height: 44px; box-sizing: border-box; padding: .35rem .6rem; border: 1px solid rgba(255,248,233,.27); border-radius: .2rem .55rem .25rem .4rem; background: rgba(19,34,38,.32); color: rgba(255,248,233,.84); font: inherit; font-size: .68rem; cursor: pointer; transition: border-color 240ms ease, background-color 240ms ease, color 240ms ease, transform 360ms cubic-bezier(.2,.8,.25,1); }
.home-hero__scene i { width: .3rem; height: .3rem; border: 1px solid currentColor; border-radius: 50%; }
.home-hero__scene[aria-pressed='true'] { border-color: rgba(241,223,184,.8); background: rgba(241,223,184,.13); color: #fff4dc; }
.home-hero__scene[aria-pressed='true'] i { background: currentColor; }
.home-hero__scene:hover:not(:disabled) { border-color: #fff4df; background: rgba(255,241,220,.12); transform: translateY(-2px); }
.home-hero__scene:disabled { cursor: default; }
.home-hero__resume { display: inline-flex; align-items: center; justify-content: center; gap: .3rem; min-height: 44px; padding: .3rem .4rem; border: 0; background: transparent; color: #f1deca; font: inherit; font-size: .7rem; cursor: pointer; }
.home-hero__resume span { text-decoration: underline; text-underline-offset: .25em; }
.home-hero__content :is(button):focus-visible { outline: 3px solid #ffe3a7; outline-offset: 4px; }
.home-hero__stage > :deep(.sky-portal) { transform: translate3d(var(--scene-x),var(--scene-y),0); transition: transform 620ms cubic-bezier(.2,.72,.24,1); }
.home-hero__scroll { position: absolute; bottom: 1.4rem; left: 50%; z-index: 2; display: inline-flex; align-items: center; justify-content: center; gap: .8rem; min-height: 44px; padding: .4rem .8rem .4rem 1rem; border: 1px solid rgba(255,241,220,.58); border-radius: 999px; background: rgba(32,26,45,.86); color: #fff4df; font: inherit; cursor: pointer; transform: translateX(-50%); transition: background-color var(--bs-dur-quick) ease; }
.home-hero__scroll:hover { background: rgba(62,43,62,.96); }
.home-hero__scroll:focus-visible { outline: 3px solid #ffe3a7; outline-offset: 4px; }
.home-hero__scroll-label { font-size: .7rem; letter-spacing: .08em; }
.home-hero__scroll > span:last-child { display: inline-block; animation: hero-arrow-bounce 2.5s ease-in-out infinite; }
@keyframes hero-camera-push { from { transform: scale(1.035) translate3d(0,0,0); } to { transform: scale(1.105) translate3d(-.65%, -.35%, 0); } }
@keyframes hero-light-leak { 0%, 62% { opacity: 0; transform: translate3d(-18%,0,0) rotate(-8deg); } 68% { opacity: .75; } 82%, 100% { opacity: 0; transform: translate3d(18%,0,0) rotate(-8deg); } }
@keyframes hero-refresh { to { transform: rotate(360deg); } }
@keyframes hero-arrow-bounce { 0%,100% { transform: translateY(-2px); } 50% { transform: translateY(3px); } }
.home-hero:not(.is-running) :is(.home-hero__bg-frame,.home-hero__light-leak,.home-hero__scroll > span:last-child) { animation-play-state: paused; }
@media (max-width: 1100px) and (min-width: 901px) {
  .home-hero__stage { gap: 1rem; width: calc(100% - 5rem); }
  .home-hero__title { font-size: 7.8vw; }
}
@media (max-width: 900px) {
  .home-hero { height: auto; min-height: 100svh; padding: 6.1rem 0 5.2rem; }
  .home-hero::after { inset-inline: 1rem; }
  .home-hero__stage { grid-template-columns: minmax(0,1fr); gap: 1.4rem; width: min(calc(100% - 3rem),36rem); }
  .home-hero__title { margin-bottom: .65rem; font-size: clamp(3rem,15vw,5.4rem); }
  .home-hero__manifesto { font-size: 1.25rem; line-height: 1.55; }
  .home-hero__identity { margin-top: 1rem; }
  .home-hero__hitokoto { width: 100%; margin-top: 1rem; }
  .home-hero__content :deep(.latest-letter) { width: 100%; margin-top: 1rem; }
  .home-hero__scene-bar { margin-top: .9rem; }
  .home-hero__veil { background: linear-gradient(90deg,rgba(14,26,31,.64),rgba(19,31,34,.34) 56%,rgba(14,26,31,.16)), linear-gradient(180deg,rgba(14,26,31,.13),transparent 42%,rgba(14,26,31,.22)); }
  .home-hero__stage > :deep(.sky-portal) { transform: none; }
}
@media (max-width: 400px) {
  .home-hero__stage { width: calc(100% - 2.5rem); }
  .home-hero__eyebrow { font-size: .55rem; letter-spacing: .12em; margin-bottom: .8rem; }
  .home-hero__hitokoto { padding-left: .8rem; gap: .4rem; }
  .home-hero__hitokoto-text { font-size: .78rem; }
  .home-hero__scene-bar { column-gap: .5rem; }
  .home-hero__scene-label { font-size: .6rem; }
  .home-hero__scene { min-width: 3.4rem; padding-inline: .4rem; }
}
@media (prefers-reduced-motion: reduce) {
  .home-hero__bg-layer { transition: none; transform: none; }
  .home-hero__bg-frame, .home-hero__light-leak, .home-hero__hitokoto-refresh span, .home-hero__scroll > span { animation: none; }
  .home-hero__bg-frame { transform: none; }
  .home-hero__hitokoto, .home-hero__hitokoto-refresh { transition: none; transform: none; }
  .home-hero__hitokoto-refresh:hover:not(:disabled), .home-hero__stage > :deep(.sky-portal) { transform: none; }
}
html.bs-reduced-motion .home-hero__bg-layer { transition: none; transform: none; }
html.bs-reduced-motion :is(.home-hero__bg-frame,.home-hero__light-leak,.home-hero__hitokoto-refresh span,.home-hero__scroll > span) { animation: none; }
html.bs-reduced-motion .home-hero__bg-frame { transform: none; }
html.bs-reduced-motion :is(.home-hero__hitokoto,.home-hero__hitokoto-refresh),
html.bs-reduced-motion .home-hero__hitokoto-refresh:hover:not(:disabled),
html.bs-reduced-motion .home-hero__stage > :deep(.sky-portal) { transition: none; transform: none; }

</style>
