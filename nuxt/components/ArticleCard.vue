<script setup lang="ts">
import type { PublicArticleListItem } from '../types/public';
import { articleArt, excerptOf, formatDate } from '../utils/article-art';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';

const props = defineProps<{ article: PublicArticleListItem; featured?: boolean }>();
const blurb = computed(() => props.article.summary?.trim() || excerptOf(props.article.excerpt));
const emoji = computed(() => articleArt(props.article).emoji);
const failedCover = ref('');
const cover = computed(() => props.article.articleCover && props.article.articleCover !== failedCover.value
  ? props.article.articleCover : '');
const paperEl = ref<HTMLElement | null>(null);
const tracking = ref(false);
const { ambientMotion } = useAppearance();
let pointerMedia: MediaQueryList | undefined;
let observer: IntersectionObserver | undefined;
let stopMotion: (() => void) | undefined;
let reduced = false;
let visible = true;
let frame = 0;
let pointerX = 0;
let pointerY = 0;

const resetPaper = () => {
  if (frame) window.cancelAnimationFrame(frame);
  frame = 0;
  tracking.value = false;
  paperEl.value?.style.removeProperty('--paper-x');
  paperEl.value?.style.removeProperty('--paper-y');
};
const canTrack = () => props.featured && cover.value && pointerMedia?.matches && !reduced && visible
  && !document.hidden && ambientMotion.value !== 'paused';
const movePaper = (event: PointerEvent) => {
  if (event.pointerType === 'touch' || !canTrack() || (event.target instanceof Element && event.target.closest('button'))) { resetPaper(); return; }
  pointerX = event.clientX;
  pointerY = event.clientY;
  if (frame) return;
  frame = window.requestAnimationFrame(() => {
    frame = 0;
    if (!canTrack() || !paperEl.value) { resetPaper(); return; }
    const rect = paperEl.value.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const clamp = (value: number) => Math.max(-1, Math.min(1, value));
    paperEl.value.style.setProperty('--paper-x', String(clamp((pointerX - rect.left) / rect.width * 2 - 1)));
    paperEl.value.style.setProperty('--paper-y', String(clamp((pointerY - rect.top) / rect.height * 2 - 1)));
    tracking.value = true;
  });
};
const onCapability = () => { if (!pointerMedia?.matches) resetPaper(); };
const onVisibility = () => { if (document.hidden) resetPaper(); };
watch(ambientMotion, resetPaper, { flush: 'sync' });
watch([() => props.featured, cover], resetPaper);

onMounted(() => {
  if (!cover.value) return;
  reduced = prefersReducedMotion();
  stopMotion = onReducedMotionChange((value) => { reduced = value; if (value) resetPaper(); });
  pointerMedia = window.matchMedia('(any-hover: hover) and (any-pointer: fine)');
  pointerMedia.addEventListener('change', onCapability);
  document.addEventListener('visibilitychange', onVisibility);
  if (paperEl.value && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      if (!visible) resetPaper();
    }, { threshold: .01 });
    observer.observe(paperEl.value);
  }
});
onBeforeUnmount(() => {
  resetPaper();
  observer?.disconnect();
  stopMotion?.();
  pointerMedia?.removeEventListener('change', onCapability);
  document.removeEventListener('visibilitychange', onVisibility);
});
</script>

<template>
  <article
    ref="paperEl"
    class="article-card-wrap"
    :class="{ 'article-card-wrap--featured': featured, 'is-tracking': tracking }"
    @pointermove.passive="movePaper"
    @pointerleave="resetPaper"
    @pointercancel="resetPaper"
  >
    <NuxtLink :to="`/article/${article.slug}`" class="article-card">
      <div v-if="cover" class="article-card__art">
        <div><img :key="cover" :src="cover" loading="lazy" decoding="async" alt="" @error="failedCover = cover" /></div>
      </div>
      <div v-else-if="article.slug === 'css-art' || article.slug === 'vue3-composition-patterns'" class="article-card__drawing">
        <HomeCat v-if="article.slug === 'css-art'" />
        <HomeWorktop v-else />
      </div>
      <div class="article-card__body">
        <div class="article-card__meta">
          <time :datetime="article.createTime">{{ formatDate(article.createTime) }}</time>
          <span>{{ article.category?.trim() || '随笔' }}</span>
          <span>{{ article.readingMinutes }} 分钟</span>
        </div>
        <h3>{{ article.articleTitle }}</h3>
        <p v-if="blurb">{{ blurb }}</p>
        <svg class="article-card__arrow" aria-hidden="true" viewBox="0 0 65 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 12q29-4 57-2l-13-7m13 7-13 6" />
        </svg>
      </div>
    </NuxtLink>
    <StarToggle
      class="article-card__star"
      :item="{ slug: article.slug, title: article.articleTitle, emoji, category: article.category }"
    />
  </article>
</template>

<style scoped>
.article-card-wrap { position: relative; min-width: 0; }
.article-card-wrap--featured { grid-column: 1 / -1; }
.article-card { display: grid; grid-template-columns: minmax(0,1fr); align-items: center; gap: 1.25rem; color: inherit; text-decoration: none; overflow-wrap: anywhere; }
.article-card:focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 6px; }
.article-card__art {
  position: relative; aspect-ratio: 1.93; padding: clamp(.4rem, .9vw, .8rem); background: #fffeeF;
  rotate: -2.4deg; box-shadow: 0 2px 3px #22374e14, 0 12px 23px -8px #1c405342;
}
.article-card__art::after {
  content: ''; position: absolute; left: 38%; top: -.6rem; width: 23%; height: clamp(1.2rem, 2.3vw, 1.9rem);
  background: repeating-linear-gradient(50deg, #9acabbcb 0 6px, #bce1cdcf 6px 13px); rotate: 5deg;
  clip-path: polygon(0 0, 100% 0, 98% 30%, 100% 65%, 99% 100%, 1% 100%, 2% 50%);
}
.article-card__art > div { overflow: hidden; width: 100%; height: 100%; }
.article-card__art img { display: block; width: 100%; height: 100%; object-fit: cover; }
.article-card__drawing { display: grid; place-items: center; height: clamp(10rem, 16vw, 12rem); }
.article-card__drawing .cat { float: none; margin: 0; font-size: clamp(1.23rem, 1.7vw, 1.48rem); }
.article-card__body { min-width: 0; }
.article-card__meta { display: flex; align-items: center; flex-wrap: wrap; gap: .15rem 1rem; min-height: 44px; padding-right: 2.75rem; font-size: .9rem; color: var(--bs-ink-muted); line-height: 1.6; }
.article-card__meta time { font-variant-numeric: tabular-nums; }
.article-card__meta span:first-of-type { color: var(--bs-link); }
.article-card h3 { margin: .25rem 0 .9rem; color: var(--bs-ink); font: 600 clamp(1.34rem, 2.05vw, 1.73rem)/1.5 var(--bs-font-hand); text-wrap: pretty; }
.article-card-wrap--featured h3 { font-size: clamp(1.58rem, 2.5vw, 2.18rem); line-height: 1.45; }
.article-card:is(:hover,:focus-visible) h3 { color: var(--bs-link-strong); text-decoration: underline; text-decoration-color: var(--home-pen); text-decoration-thickness: 2px; text-underline-offset: .23em; }
.article-card p { margin: 0; color: var(--bs-ink-body); font-size: 1.0625rem; line-height: 1.9; text-wrap: pretty; }
.article-card__arrow { display: block; width: 3.1rem; margin-top: 1.1rem; color: var(--home-pen); }
.article-card-wrap .article-card__star { position: absolute; top: 0; right: 0; z-index: 1; width: 44px; height: 44px; background: transparent; border: none; color: var(--bs-ink-muted); font-size: 1.55rem; }
.article-card-wrap:has(.article-card__art) .article-card__star { right: .55rem; background: var(--bs-paper); box-shadow: 1px 2px 5px #26334324; }
.article-card-wrap .article-card__star:is(:hover,:focus-visible,.is-collected) { color: var(--home-pen); }
.article-card-wrap .article-card__star:focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 2px; }
@media (min-width: 980px) {
  .article-card-wrap--featured:has(.article-card__art,.article-card__drawing) .article-card { grid-template-columns: 1.16fr 1fr; column-gap: clamp(2rem, 5vw, 4.6rem); }
  .article-card-wrap--featured:has(.article-card__art) .article-card__star { right: 0; background: transparent; box-shadow: none; }
  .article-card-wrap--featured .article-card__art { aspect-ratio: 1.75; }
  .article-card-wrap--featured .article-card__body { align-self: start; }
  .article-card-wrap--featured:has(.article-card__drawing) .article-card__drawing { height: auto; }
  .article-card-wrap--featured .article-card__drawing .cat { font-size: 2rem; }
  .article-card-wrap:nth-child(odd):not(:first-child) { margin-top: 3.4rem; }
  .article-card-wrap:not(:first-child):has(.article-card__art) .article-card__art { rotate: 2deg; }
}
@media (max-width: 480px) {
  .article-card { gap: 1rem; }
  .article-card__meta { column-gap: .65rem; font-size: .83rem; }
  .article-card__art { aspect-ratio: 1.85; }
  .article-card__drawing { height: auto; }
  .article-card__drawing .cat { font-size: 1.12rem; }
  .article-card__drawing .worktop { width: 86%; }
  .article-card p { font-size: 1rem; }
  .article-card__arrow { margin-top: .72rem; }
}
@media (any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) .article-card__art img,
  html:not(.bs-reduced-motion,.bs-motion-paused) .article-card__arrow { transition: transform .55s var(--bs-ease-glide); }
  html:not(.bs-reduced-motion,.bs-motion-paused) .article-card:is(:hover,:focus-visible) img {
    transform: scale(1.075) translate(calc(var(--paper-x, 0) * -2.7%), calc(var(--paper-y, 0) * -2.7%));
  }
  html:not(.bs-reduced-motion,.bs-motion-paused) .article-card:is(:hover,:focus-visible) .article-card__arrow { transform: translateX(.65rem) scaleX(1.25); }
  html:not(.bs-reduced-motion,.bs-motion-paused) .is-tracking .article-card__art img { transition-duration: .18s; }
}
html.bs-reduced-motion .article-card__star:hover { transform: none; }
</style>
