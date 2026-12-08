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
      ></span>
      <span class="home-hero__bg-tint" aria-hidden="true"></span>
      <span class="home-hero__veil"></span>
      <span class="home-hero__blend"></span>
    </div>

    <div class="home-hero__stage">
    <div class="home-hero__content">
      <p class="home-hero__eyebrow"><span aria-hidden="true">✦</span> A PERSONAL OBSERVATORY</p>
      <h1 class="home-hero__title">
        <span class="home-hero__title-text">{{ siteConfig.author }}</span>
      </h1>
      <p class="home-hero__manifesto">把日常写进宇宙。<span>也把宇宙，藏进日常。</span></p>
      <div class="home-hero__identity">
        <span class="home-hero__avatar">
          <img src="/luffy.jpg" alt="" width="44" height="44" fetchpriority="high" />
          <i class="home-hero__avatar-orbit" aria-hidden="true"></i>
        </span>
        <p class="home-hero__role">前端工程师 · 夜猫子写作者<small>技术 / 生活 / 偶尔脱离轨道</small></p>
      </div>
      <div class="home-hero__hitokoto" :class="{ 'is-ready': hitokotoShown }">
        <p class="home-hero__hitokoto-text" aria-live="polite" aria-atomic="true" :aria-busy="hitokotoLoading">
          {{ typedHitokoto }}<span v-if="hitokotoFrom" class="home-hero__hitokoto-from"> ——「{{ hitokotoFrom }}」</span>
        </p>
        <button
          type="button"
          class="home-hero__hitokoto-refresh"
          aria-label="换一句一言"
          :disabled="hitokotoLoading || !ready"
          :class="{ 'is-busy': hitokotoLoading }"
          @click="refreshHitokoto"
        >
          <span aria-hidden="true">↻</span>
        </button>
      </div>
      <HomeLatestLetter v-if="latestArticle" :article="latestArticle" />
      <div class="home-hero__scene-bar">
        <span class="home-hero__scene-label">换一幕风景</span>
        <div class="home-hero__scenes" role="group" aria-label="首屏风景">
          <button v-for="scene in scenes" :key="scene.index" type="button" class="home-hero__scene" :aria-label="`风景：${scene.name}`" :aria-pressed="(manualScene ?? 1) === scene.index" :disabled="!ready" @click="selectScene(scene.index)"><i aria-hidden="true"></i>{{ scene.name }}</button>
        </div>
        <button v-if="manualScene !== null && pointerAvailable && !motionReduced" type="button" class="home-hero__resume" aria-label="恢复鼠标漫游" @click="resumePointer">⤺ <span>鼠标漫游</span></button>
      </div>
    </div>
    <HomeSkyPortal />
    </div>

    <button class="home-hero__scroll" type="button" aria-label="向下滚动，开始阅读" @click="scrollToContent">
      <span class="home-hero__scroll-label">翻开下一页</span><span aria-hidden="true">↓</span>
    </button>
  </section>
</template>

<script setup lang="ts">
import type { Ref } from 'vue';
import { siteConfig } from '../../src/config/site';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';
import type { PublicArticleListItem } from '../types/public';

defineProps<{ latestArticle?: PublicArticleListItem }>();

interface Quote {
  text: string;
  from: string;
}

// Swap or extend the hero backgrounds here (public/ paths, in mouse-zone order: left / middle / right).
const HERO_IMAGES = ['/bg2.webp', '/bg1.webp', '/bg3.webp'];
const FALLBACK_HITOKOTO = [
  { text: '星星发亮是为了让每一个人，有一天都能找到属于自己的星星。', from: '小王子' },
  { text: '慢慢来，比较快。', from: '生活倒影' },
  { text: '把每一个平凡的日子，过成想纪念的样子。', from: '生活倒影' },
  { text: '愿你有前进一寸的勇气，亦有后退一步的从容。', from: '生活倒影' },
  { text: '代码是写给人看的，只是顺便能在机器上运行。', from: 'SICP' },
];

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
const scenes = [{ index: 1, name: '同途' }, { index: 0, name: '远行' }, { index: 2, name: '飞雪' }];
const manualScene = ref<number | null>(null);
const loadedScenes = ref<number[]>([]);
let visibilityObserver: IntersectionObserver | undefined;
const initialQuote = FALLBACK_HITOKOTO[0]!;
const hitokotoShown = ref(true);
const hitokotoLoading = ref(false);
const typedHitokoto = ref(initialQuote.text);
const hitokotoFrom = ref(initialQuote.from);
let stopWatchingMotion: (() => void) | undefined;
let quoteAnimation: AbortController | undefined;
let quoteRequest: AbortController | undefined;
let currentQuote: Quote | undefined = initialQuote;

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

const typeText = async (target: Ref<string>, full: string, speed: number, signal: AbortSignal) => {
  if (signal.aborted) return;
  let partial = '';
  target.value = '';
  for (const character of full) {
    partial += character;
    target.value = partial;
    if (!(await wait(speed, signal)) || signal.aborted) return;
  }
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
    // Fade the previous quote before typing its replacement.
    if (hitokotoShown.value) {
      hitokotoShown.value = false;
      if (!(await wait(240, signal)) || signal.aborted) return;
    }
    hitokotoFrom.value = '';
    hitokotoShown.value = true;
    await typeText(typedHitokoto, quote.text, 70, signal);
    if (!signal.aborted) hitokotoFrom.value = quote.from;
  } finally {
    if (quoteAnimation === animation) quoteAnimation = undefined;
  }
};

const fetchHitokoto = async (request: AbortController): Promise<Quote> => {
  const timer = window.setTimeout(() => request.abort(), 3500);
  try {
    const response = await fetch('https://v1.hitokoto.cn/?c=a&c=b&c=d&c=i&c=k&max_len=36', { signal: request.signal });
    if (response.ok) {
      const data = (await response.json()) as { hitokoto?: string; from?: string };
      if (data.hitokoto) return { text: data.hitokoto, from: data.from || '' };
    }
  } catch {
    // Fall through to a local fallback when the service is unreachable.
  } finally {
    window.clearTimeout(timer);
  }
  const pick = FALLBACK_HITOKOTO[Math.floor(Math.random() * FALLBACK_HITOKOTO.length)]!;
  return { text: pick.text, from: pick.from };
};

const refreshHitokoto = async () => {
  if (hitokotoLoading.value) return;
  hitokotoLoading.value = true;
  const request = new AbortController();
  quoteRequest = request;
  try {
    const quote = await fetchHitokoto(request);
    if (quoteRequest === request) await presentHitokoto(quote);
  } finally {
    if (quoteRequest === request) {
      quoteRequest = undefined;
      hitokotoLoading.value = false;
    }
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
  // The first quote is complete in SSR. Fetching the remote service here made
  // the hero wait for a slow API and typed text grow into a late LCP candidate.
  // Remote quotes now load only after the visitor explicitly asks for another.
});

onBeforeUnmount(() => {
  pointerMedia?.removeEventListener('change', onPointerCapabilityChange);
  visibilityObserver?.disconnect();
  document.removeEventListener('visibilitychange', onVisibilityChange);
  stopWatchingMotion?.();
  quoteAnimation?.abort();
  quoteRequest?.abort();
  quoteRequest = undefined;
  if (pointerFrame) window.cancelAnimationFrame(pointerFrame);
});
</script>

<style scoped>

.home-hero { position: relative; display: grid; place-items: center; width: 100vw; height: 100svh; min-height: 48rem; box-sizing: border-box; padding: 7.5rem 0 6rem; margin-inline: calc(50% - 50vw); overflow: hidden; isolation: isolate; --scene-x: 0px; --scene-y: 0px; }
.home-hero::after { position: absolute; inset: 7.4rem 2rem 4.5rem; z-index: 0; border-inline: 1px solid rgba(255,241,223,.22); content: ''; pointer-events: none; mask-image: linear-gradient(transparent, #000 18%, #000 78%, transparent); }
.home-hero__bg { position: absolute; inset: 0; z-index: -1; --progress: .5; --left-reveal: clamp(0,(.5 - var(--progress)) * 2,1); --right-reveal: clamp(0,(var(--progress) - .5) * 2,1); --hero-shift: 0; --hero-travel: clamp(32px,5vw,72px); }
.home-hero__bg-layer { position: absolute; inset: 0 calc(-1 * var(--hero-travel)); z-index: 1; background-position: center; background-size: cover; transform: translateZ(0); transition: opacity 480ms var(--bs-ease-glide), transform 480ms var(--bs-ease-glide); }
.home-hero__bg.is-tracking .home-hero__bg-layer { transition: none; }
.home-hero__bg-layer--1 { opacity: var(--left-reveal); transform: translateX(calc((var(--left-reveal) - 1) * var(--hero-travel))); }
.home-hero__bg-layer--2 { z-index: 0; background-image: var(--hero-image); opacity: 1; transform: translateX(calc(var(--hero-shift) * var(--hero-travel) * -.64)); }
.home-hero__bg-layer--3 { opacity: var(--right-reveal); transform: translateX(calc((1 - var(--right-reveal)) * var(--hero-travel))); }
/* Side images remain opt-in on touch and gentle-motion visits. A deliberate
   scene choice can reveal them without enabling pointer-driven movement. */
.home-hero__bg-layer.is-loaded { background-image: var(--hero-image); }
@media (any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion) .home-hero__bg-layer--1,
  html:not(.bs-reduced-motion) .home-hero__bg-layer--3 { background-image: var(--hero-image); }
}
.home-hero__bg-tint, .home-hero__veil, .home-hero__blend { position: absolute; z-index: 2; pointer-events: none; }
.home-hero__bg-tint { inset: 0; background: radial-gradient(ellipse at 80% 30%, rgba(255,219,163,.22), transparent 55%), linear-gradient(125deg,rgba(174,199,214,.15),rgba(240,165,184,.15)); mix-blend-mode: soft-light; animation: hero-tint-drift 18s ease-in-out infinite; }
.home-hero__veil { inset: 0; background: linear-gradient(90deg,rgba(21,22,37,.84),rgba(28,25,43,.56) 38%,rgba(28,25,43,.25) 73%,rgba(28,25,43,.4)), linear-gradient(180deg,rgba(26,23,41,.22),transparent 40%,rgba(26,23,41,.35)); }
.home-hero__blend { inset: auto 0 0; height: 7rem; background: linear-gradient(180deg,transparent,var(--bs-blend-fade) 86%,var(--bs-page-bottom)); }
.home-hero__stage { position: relative; z-index: 1; display: grid; grid-template-columns: minmax(0,1.08fr) minmax(0,1fr); align-items: center; gap: clamp(1.5rem,4vw,4rem); width: min(calc(100% - 8rem),74rem); }
.home-hero__content { min-width: 0; color: #fff4df; text-align: left; }
.home-hero__eyebrow { display: flex; align-items: center; gap: .65rem; margin: 0 0 1rem; color: #f1deca; font-family: ui-monospace,monospace; font-size: .65rem; letter-spacing: .2em; }
.home-hero__eyebrow > span { color: #ffe3a7; font-size: 1rem; }
.home-hero__title { margin: 0 0 1rem -.04em; font-size: clamp(4.4rem,8vw,7rem); font-weight: 500; line-height: 1.05; letter-spacing: -.055em; }
.home-hero__title-text { background: linear-gradient(110deg,#fff8e9 12%,#ffe3a7 43%,#f7c1cb 65%,#fff8e9 90%); background-size: 220% 100%; background-clip: text; -webkit-background-clip: text; color: transparent; -webkit-text-fill-color: transparent; filter: drop-shadow(0 3px 12px rgba(16,13,29,.3)); animation: hero-title-flow 24s ease-in-out infinite alternate; }
.home-hero__manifesto { margin: 0; font-size: clamp(1.25rem,2.2vw,1.8rem); line-height: 1.65; letter-spacing: .04em; text-shadow: 0 2px 8px rgba(12,9,24,.3); }
.home-hero__manifesto > span { display: block; color: #e9dce4; font-size: .7em; letter-spacing: .1em; }
.home-hero__identity { display: flex; align-items: center; gap: .8rem; margin-top: 1.4rem; }
.home-hero__avatar { position: relative; display: grid; place-items: center; flex: 0 0 auto; width: 2.6rem; height: 2.6rem; border: 1px solid #fff1dc; border-radius: 50%; background: #30263f; }
.home-hero__avatar img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
.home-hero__avatar-orbit { position: absolute; inset: -.3rem; border: 1px dashed rgba(255,227,167,.65); border-radius: 50%; animation: hero-avatar-orbit 30s linear infinite; }
.home-hero__role { margin: 0; color: #fff4df; font-size: .78rem; line-height: 1.8; }
.home-hero__role small { display: block; color: #e1d2df; font-size: .63rem; letter-spacing: .06em; }
.home-hero__hitokoto { display: flex; align-items: center; gap: .55rem; width: min(100%,29rem); min-height: 4.8rem; box-sizing: border-box; margin: 1.3rem 0 0; padding: .7rem .65rem .7rem 1rem; border: 1px solid rgba(255,241,220,.32); border-left: 2px solid #ffe3a7; border-radius: .2rem .8rem .8rem .2rem; background: rgba(26,22,40,.66); color: #fff4df; opacity: 0; transform: translateY(5px); transition: opacity var(--bs-dur-mid) ease, transform var(--bs-dur-mid) ease; }
.home-hero__hitokoto.is-ready { opacity: 1; transform: none; }
.home-hero__hitokoto-text { flex: 1; min-width: 0; margin: 0; font-size: .82rem; line-height: 1.85; }
.home-hero__hitokoto-from { margin-left: .4em; color: #e4d1dd; font-size: .88em; }
.home-hero__hitokoto-refresh { display: grid; place-items: center; flex: 0 0 auto; width: 44px; height: 44px; padding: 0; border: 1px solid rgba(255,241,220,.4); border-radius: 50%; background: rgba(255,241,220,.08); color: #fff4df; font-size: 1.2rem; cursor: pointer; transition: background-color var(--bs-dur-quick) ease, transform var(--bs-dur-mid) var(--bs-ease-soft); }
.home-hero__hitokoto-refresh:hover:not(:disabled) { background: rgba(255,227,167,.2); transform: rotate(90deg); }
.home-hero__hitokoto-refresh:disabled { cursor: default; }
.home-hero__hitokoto-refresh.is-busy { opacity: .6; cursor: wait; }
.home-hero__hitokoto-refresh.is-busy span { animation: hero-avatar-orbit 1s linear infinite; }
.home-hero__content :deep(.latest-letter) { width: min(100%,29rem); margin-top: 1.15rem; background: rgba(255,248,231,.95); color: #392d4f; --bs-ink: #392d4f; --bs-ink-body: #4b3d60; --bs-accent-ink: #9b536e; --bs-paper-strong: #fff8e7; --bs-tint-yellow: #f4e4ba; --bs-border-accent: #d3bda2; }
.home-hero__scene-bar { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem .75rem; margin-top: 1.35rem; }
.home-hero__scene-label { color: #eadbcf; font-size: .65rem; white-space: nowrap; }
.home-hero__scenes { display: inline-flex; gap: .3rem; }
.home-hero__scene { display: inline-flex; align-items: center; justify-content: center; gap: .35rem; min-width: 3.6rem; min-height: 44px; box-sizing: border-box; padding: .35rem .55rem; border: 1px solid rgba(255,241,220,.3); border-radius: .2rem .5rem .2rem .2rem; background: rgba(26,22,40,.5); color: #ede0dd; font: inherit; font-size: .7rem; cursor: pointer; transition: border-color var(--bs-dur-quick) ease, background-color var(--bs-dur-quick) ease; }
.home-hero__scene i { width: .3rem; height: .3rem; border: 1px solid currentColor; border-radius: 50%; }
.home-hero__scene[aria-pressed='true'] { border-color: #ffe3a7; background: rgba(255,227,167,.15); color: #ffe3a7; }
.home-hero__scene[aria-pressed='true'] i { background: currentColor; }
.home-hero__scene:hover:not(:disabled) { border-color: #fff4df; background: rgba(255,241,220,.16); }
.home-hero__scene:disabled { cursor: default; }
.home-hero__resume { display: inline-flex; align-items: center; justify-content: center; gap: .3rem; min-height: 44px; padding: .3rem .4rem; border: 0; background: transparent; color: #f1deca; font: inherit; font-size: .7rem; cursor: pointer; }
.home-hero__resume span { text-decoration: underline; text-underline-offset: .25em; }
.home-hero__content :is(button):focus-visible { outline: 3px solid #ffe3a7; outline-offset: 4px; }
.home-hero__stage > :deep(.sky-portal) { transform: translate3d(var(--scene-x),var(--scene-y),0); transition: transform 500ms var(--bs-ease-glide); }
.home-hero__scroll { position: absolute; bottom: 1.4rem; left: 50%; z-index: 2; display: inline-flex; align-items: center; justify-content: center; gap: .8rem; min-height: 44px; padding: .4rem .8rem .4rem 1rem; border: 1px solid rgba(255,241,220,.58); border-radius: 999px; background: rgba(32,26,45,.86); color: #fff4df; font: inherit; cursor: pointer; transform: translateX(-50%); transition: background-color var(--bs-dur-quick) ease; }
.home-hero__scroll:hover { background: rgba(62,43,62,.96); }
.home-hero__scroll:focus-visible { outline: 3px solid #ffe3a7; outline-offset: 4px; }
.home-hero__scroll-label { font-size: .7rem; letter-spacing: .08em; }
.home-hero__scroll > span:last-child { display: inline-block; animation: hero-arrow-bounce 2.5s ease-in-out infinite; }
.home-hero:not(.is-running) :is(.home-hero__bg-tint,.home-hero__title-text,.home-hero__avatar-orbit,.home-hero__scroll > span:last-child) { animation-play-state: paused; }
@keyframes hero-tint-drift { 0%,100% { opacity: .6; } 50% { opacity: 1; } }
@keyframes hero-title-flow { from { background-position: 0% 50%; } to { background-position: 100% 50%; } }
@keyframes hero-avatar-orbit { to { transform: rotate(360deg); } }
@keyframes hero-arrow-bounce { 0%,100% { transform: translateY(-2px); } 50% { transform: translateY(3px); } }
@media (max-width: 1100px) and (min-width: 901px) {
  .home-hero__stage { gap: 1rem; width: calc(100% - 5rem); }
  .home-hero__title { font-size: 7.8vw; }
}
@media (max-width: 900px) {
  .home-hero { height: auto; min-height: 100svh; padding: 6.7rem 0 6.2rem; }
  .home-hero::after { inset-inline: 1rem; }
  .home-hero__stage { grid-template-columns: minmax(0,1fr); gap: 1.4rem; width: min(calc(100% - 3rem),36rem); }
  .home-hero__title { margin-bottom: .65rem; font-size: clamp(3rem,15vw,5.4rem); }
  .home-hero__manifesto { font-size: 1.25rem; line-height: 1.55; }
  .home-hero__identity { margin-top: 1rem; }
  .home-hero__hitokoto { width: 100%; margin-top: 1rem; }
  .home-hero__content :deep(.latest-letter) { width: 100%; margin-top: 1rem; }
  .home-hero__scene-bar { margin-top: .9rem; }
  .home-hero__veil { background: linear-gradient(90deg,rgba(21,22,37,.76),rgba(28,25,43,.48)), linear-gradient(180deg,rgba(26,23,41,.12),transparent 40%,rgba(26,23,41,.3)); }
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
  .home-hero__bg-tint, .home-hero__title-text, .home-hero__avatar-orbit, .home-hero__hitokoto-refresh span, .home-hero__scroll > span { animation: none; }
  .home-hero__hitokoto, .home-hero__hitokoto-refresh { transition: none; transform: none; }
  .home-hero__hitokoto-refresh:hover:not(:disabled), .home-hero__stage > :deep(.sky-portal) { transform: none; }
}
html.bs-reduced-motion .home-hero__bg-layer { transition: none; transform: none; }
html.bs-reduced-motion :is(.home-hero__bg-tint,.home-hero__title-text,.home-hero__avatar-orbit,.home-hero__hitokoto-refresh span,.home-hero__scroll > span) { animation: none; }
html.bs-reduced-motion :is(.home-hero__hitokoto,.home-hero__hitokoto-refresh),
html.bs-reduced-motion .home-hero__hitokoto-refresh:hover:not(:disabled),
html.bs-reduced-motion .home-hero__stage > :deep(.sky-portal) { transition: none; transform: none; }

</style>
