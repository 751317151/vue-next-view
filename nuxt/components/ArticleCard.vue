<script setup lang="ts">
import { articleArt, excerptOf, formatDate } from '../utils/article-art';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';

interface CardArticle {
  id: number;
  slug: string;
  articleTitle: string;
  excerpt: string;
  readingMinutes: number;
  category?: string;
  createTime: string;
  /** 由仓库层统一生成的摘要；有值时优先于正文截取。 */
  summary?: string;
  /** 站内搜索的公开链接；微光用它指向自己的详情页。 */
  url?: string;
  kind?: 'article' | 'glint';
}

const props = withDefaults(defineProps<{ article: CardArticle; featured?: boolean; immersive?: boolean }>(), { featured: false, immersive: false });

// 作者写了摘要就用它，保证列表、详情页和 llms.txt 看到的是同一句话。
const blurb = computed(() => props.article.summary?.trim() || excerptOf(props.article.excerpt));
const art = computed(() => articleArt(props.article));
const coverKind = computed(() => props.article.kind === 'glint' ? '短记' : '文章');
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
const canTrack = () => props.immersive && pointerMedia?.matches && !reduced && visible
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
watch(() => props.featured, resetPaper);

onMounted(() => {
  if (!props.immersive) return;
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
  <div ref="paperEl" class="article-card-wrap" :class="{ 'article-card-wrap--featured': featured, 'article-card-wrap--immersive': immersive, 'is-tracking': tracking }" @pointermove.passive="movePaper" @pointerleave="resetPaper" @pointercancel="resetPaper">
    <NuxtLink :to="article.url || `/article/${article.slug}`" class="article-card">
      <span class="article-card__art" :class="`article-card__art--${art.variant}`" :style="art.style" aria-hidden="true">
        <span class="article-card__plate"><span>{{ coverKind }}</span><time :datetime="article.createTime">{{ formatDate(article.createTime) }}</time></span>
        <svg class="article-card__sky" viewBox="0 0 320 200" fill="none">
          <path class="article-card__axis" d="M26 100h268M160 18v164" />
          <g class="article-card__orbits">
            <ellipse cx="160" cy="100" rx="118" ry="49" transform="rotate(-28 160 100)" />
            <ellipse cx="160" cy="100" rx="104" ry="67" transform="rotate(36 160 100)" />
            <circle cx="160" cy="100" r="80" stroke-dasharray="2 6" />
          </g>
          <g class="article-card__stars">
            <circle cx="58" cy="130" r="4" /><circle cx="250" cy="51" r="3" />
            <path d="M252 137v14m-7-7h14M79 55v10m-5-5h10" />
          </g>
          <path class="article-card__trace" d="M58 130C80 178 222 173 252 51" />
          <path class="article-card__finder" d="M14 36V14h22M284 14h22v22M306 164v22h-22M36 186H14v-22" />
          <g v-if="art.variant === 'technical'" class="article-card__motif article-card__motif--technical">
            <path d="M74 151V91M74 91h46M120 91v60M74 121h46M202 60v80M202 60h44M246 60v80M202 100h44" />
            <circle cx="74" cy="91" r="4" /><circle cx="120" cy="91" r="4" /><circle cx="202" cy="60" r="4" /><circle cx="246" cy="140" r="4" />
          </g>
          <g v-else-if="art.variant === 'creative'" class="article-card__motif article-card__motif--creative">
            <path d="M46 142C78 105 89 168 122 125S168 88 186 126s43 43 88-11" />
            <path d="M218 54l5 12 13 5-13 5-5 13-5-13-13-5 13-5z" />
          </g>
          <g v-else-if="art.variant === 'life' || art.variant === 'glint'" class="article-card__motif article-card__motif--life">
            <path d="M55 55h52v55H55zM81 55v55M55 82h52M188 145c10-28 30-37 51-45-4 24-15 43-39 48-8 2-13 1-12-3z" />
            <path d="M201 142c-8-19-17-26-27-33M215 129c11-15 20-21 31-26" />
          </g>
        </svg>
        <span class="article-card__light"></span>
        <b class="article-card__emblem">{{ art.emoji }}</b>
      </span>
      <span class="article-card__body">
        <span v-if="featured" class="article-card__kicker">RECENT / 最近一篇</span>
        <span class="article-card__chip" :class="{ 'is-glint': article.kind === 'glint' }">
          {{ article.kind === 'glint' ? '微光' : article.category || '随笔' }}
        </span>
        <h3>{{ article.articleTitle }}</h3>
        <p>{{ blurb }}</p>
        <small class="article-card__meta">
          <span><time :datetime="article.createTime">{{ formatDate(article.createTime) }}</time> · 约 {{ article.readingMinutes }} 分钟</span>
          <span class="article-card__read" aria-hidden="true"><i>↗</i></span>
        </small>
      </span>
    </NuxtLink>
    <!-- 收藏按钮放在链接外层，避免 button 嵌在 a 里既不合规又会触发跳转。 -->
    <StarToggle
      class="article-card__star"
      v-if="article.kind !== 'glint'"
      :item="{
        slug: article.slug,
        title: article.articleTitle,
        emoji: art.emoji,
        category: article.category,
      }"
    />
  </div>
</template>

<style scoped>
.article-card-wrap { position: relative; display: flex; min-width: 0; }
.article-card-wrap > .article-card { flex: 1; min-width: 0; }
.article-card-wrap--immersive > .article-card { background: var(--bs-paper); }
/* 收藏星浮在卡片右上角，露出在封面图上。 */
.article-card__star { position: absolute; top: .6rem; right: .6rem; z-index: 2; min-width: 44px; min-height: 44px; opacity: 0; transform: translateY(-4px); transition: opacity var(--bs-dur-quick) ease, transform var(--bs-dur-quick) var(--bs-ease-pop); }
.article-card-wrap:hover .article-card__star, .article-card-wrap:focus-within .article-card__star, .article-card__star.is-collected { opacity: 1; transform: none; }
/* 触屏没有 hover，收藏星常驻显示。 */
@media (hover: none) { .article-card__star { opacity: 1; transform: none; } }
.article-card { position: relative; display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--bs-border); border-radius: .4rem 1.2rem 1.2rem .4rem; background: var(--bs-paper-strong); color: var(--bs-ink-body); text-decoration: none; box-shadow: var(--bs-shadow-soft); transition: transform var(--bs-dur-base) var(--bs-ease-pop), box-shadow var(--bs-dur-base) ease, border-color var(--bs-dur-base) ease; }
.article-card:is(:hover, :focus-visible) { border-color: var(--bs-border-accent); transform: translateY(-3px); box-shadow: var(--bs-shadow-hover); }
.article-card:focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 4px; }
.article-card__art { position: relative; display: grid; place-items: center; flex: 0 0 auto; height: 9rem; overflow: hidden; border-bottom: 1px solid rgba(57,45,79,.16); color: #594263; isolation: isolate; }
.article-card__art::before { position: absolute; inset: 0; z-index: -1; background: repeating-linear-gradient(0deg, transparent 0 23px, rgba(57,45,79,.08) 23px 24px), repeating-linear-gradient(90deg, transparent 0 23px, rgba(57,45,79,.08) 23px 24px); content: ''; }
.article-card__plate { position: absolute; top: .75rem; left: .85rem; display: grid; gap: .08rem; font-family: ui-monospace, monospace; font-size: .48rem; font-weight: 700; line-height: 1.6; letter-spacing: .12em; }
.article-card__plate span { color: currentColor; }
.article-card__plate time { color: rgba(57,45,79,.68); font-size: .9em; font-weight: 500; letter-spacing: .04em; }
.article-card__sky { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; stroke: currentColor; stroke-width: .8; }
.article-card__axis { opacity: .2; stroke-dasharray: 2 4; }
.article-card__orbits { opacity: .42; transform-origin: 50% 50%; transition: transform var(--bs-dur-slow) var(--bs-ease-pop); }
.article-card__stars { fill: #fffaf5; stroke-width: 1.2; }
.article-card__trace { stroke: #fffaf5; stroke-width: 1.7; stroke-linecap: round; stroke-dasharray: 280; stroke-dashoffset: 280; opacity: 0; transition: stroke-dashoffset 700ms var(--bs-ease-glide), opacity 300ms ease; }
.article-card__finder { opacity: .28; stroke-width: .8; }
.article-card__motif { fill: none; stroke: #fffaf5; stroke-linecap: round; stroke-linejoin: round; opacity: .76; stroke-width: 1.35; }
.article-card__motif circle { fill: #fffaf5; stroke: none; }
.article-card__motif--technical { opacity: .64; stroke-dasharray: 1 2; }
.article-card__motif--creative { stroke-width: 1.8; stroke-dasharray: 3 3; }
.article-card__motif--life { opacity: .62; stroke-width: 1.5; }
.article-card__light { position: absolute; inset: -60%; pointer-events: none; background: linear-gradient(115deg, transparent 35%, rgba(255,255,255,.4) 47%, rgba(255,255,255,.08) 55%, transparent 66%); opacity: 0; transform: translate3d(calc(var(--paper-x, 0) * 16%), calc(var(--paper-y, 0) * 8%), 0); transition: opacity 420ms ease, transform 420ms var(--bs-ease-glide); }
.article-card-wrap--immersive .article-card__sky { transform: perspective(600px) translate3d(calc(var(--paper-x, 0) * -6px), calc(var(--paper-y, 0) * -4px), 0) rotateX(calc(var(--paper-y, 0) * -4deg)) rotateY(calc(var(--paper-x, 0) * 5deg)); transition: transform 420ms var(--bs-ease-glide); }
.article-card-wrap--immersive.is-tracking :is(.article-card__sky, .article-card__emblem, .article-card__light) { transition-duration: 100ms; }
.article-card__light, .article-card__trace { pointer-events: none; }
.article-card__emblem { position: relative; display: grid; place-items: center; width: 3.6rem; height: 3.6rem; border: 1px solid rgba(57,45,79,.24); border-radius: 42% 58% 54% 46%; background: rgba(255,250,245,.68); font-size: 1.9rem; box-shadow: 3px 4px 0 rgba(57,45,79,.12); transform: rotate(-6deg); transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.article-card:hover .article-card__emblem { transform: rotate(3deg) scale(1.05); }
.article-card:hover .article-card__orbits { transform: rotate(5deg); }
.article-card-wrap--immersive .article-card__emblem { transform: translate3d(calc(var(--paper-x, 0) * 8px), calc(var(--paper-y, 0) * 6px), 0) rotate(calc(-6deg + var(--paper-x, 0) * 7deg)); }
.article-card-wrap--immersive:hover .article-card__emblem { transform: translate3d(calc(var(--paper-x, 0) * 8px), calc(var(--paper-y, 0) * 6px), 0) rotate(calc(3deg + var(--paper-x, 0) * 7deg)) scale(1.05); }
.article-card__body { display: flex; flex-direction: column; flex: 1; min-width: 0; padding: 1.05rem 1.1rem 1rem; }
.article-card__kicker { margin-bottom: .85rem; color: var(--bs-accent-ink); font-size: .59rem; letter-spacing: .14em; }
.article-card__chip { align-self: flex-start; max-width: 100%; box-sizing: border-box; padding: .16rem .55rem; border: 1px solid var(--bs-border-accent); border-radius: .3rem; background: var(--bs-tint-pink); color: var(--bs-accent-ink); font-size: .68rem; letter-spacing: .04em; overflow-wrap: anywhere; }
:root.bs-dark .article-card__chip { color: var(--bs-pink); background: rgba(255,143,179,.16); }
.article-card__chip.is-glint { border-style: dashed; border-color: var(--bs-peach); background: var(--bs-tint-yellow); color: var(--bs-accent-ink); }
.article-card h3 { margin: .65rem 0 .45rem; color: var(--bs-ink); font-size: 1.12rem; line-height: 1.55; overflow-wrap: anywhere; }
.article-card p { display: -webkit-box; overflow: hidden; margin: 0; color: var(--bs-ink-soft); font-size: .9rem; line-height: 1.65; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.article-card__meta { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .4rem .8rem; margin-top: auto; padding-top: .9rem; color: var(--bs-ink-muted); font-size: .68rem; line-height: 1.7; }
.article-card__read { display: inline-flex; align-items: center; gap: .3rem; color: var(--bs-link); white-space: nowrap; }
.article-card__read i { font-size: .9rem; font-style: normal; transition: transform var(--bs-dur-quick) ease; }
.article-card:is(:hover, :focus-visible) .article-card__read i { transform: translate(2px, -2px); }
.article-card-wrap--featured .article-card { border-width: 1.5px; border-color: var(--bs-border-accent); box-shadow: 4px 5px 0 var(--bs-hairline); }
.article-card-wrap--featured .article-card__art { min-height: 13rem; }
.article-card-wrap--featured .article-card__emblem { width: 4.8rem; height: 4.8rem; font-size: 2.5rem; }
.article-card-wrap--featured .article-card__body { padding: 1.3rem; }
.article-card-wrap--featured h3 { font-size: clamp(1.3rem, 2.6vw, 1.65rem); }
.article-card-wrap--featured p { -webkit-line-clamp: 3; }
@media (min-width: 641px) {
  .article-card-wrap--featured .article-card { flex-direction: row; }
  .article-card-wrap--featured .article-card__art { width: 40%; height: auto; border-right: 1px solid rgba(57,45,79,.16); border-bottom: 0; }
  .article-card-wrap--featured .article-card__body { min-height: 16rem; box-sizing: border-box; }
}
@media (any-hover: hover) and (any-pointer: fine) {
  .article-card-wrap--immersive:hover .article-card__light { opacity: .8; }
  .article-card-wrap--immersive:hover .article-card__trace { stroke-dashoffset: 0; opacity: .85; }
}
@media (prefers-reduced-motion: reduce) {
  .article-card-wrap--immersive :is(.article-card__sky, .article-card__emblem), .article-card-wrap--immersive:is(:hover, :focus-within) .article-card__emblem { transform: none; transition: none; }
  .article-card__light { display: none; }
  .article-card__trace { transition: none; }
  .article-card, .article-card__star, .article-card__emblem, .article-card__orbits, .article-card__read i { transition: none; transform: none; }
  .article-card:is(:hover, :focus-visible), .article-card__star:hover, .article-card:is(:hover, :focus-visible) :is(.article-card__emblem, .article-card__orbits, .article-card__read i) { transform: none; }
}
html.bs-reduced-motion .article-card-wrap--immersive :is(.article-card__sky, .article-card__emblem),
html.bs-reduced-motion .article-card-wrap--immersive:is(:hover, :focus-within) .article-card__emblem { transform: none; transition: none; }
html.bs-reduced-motion .article-card__light { display: none; }
html.bs-reduced-motion .article-card__trace { transition: none; }
html.bs-reduced-motion :is(.article-card, .article-card__star, .article-card__emblem, .article-card__orbits, .article-card__read i) { transition: none; transform: none; }
html.bs-reduced-motion .article-card:is(:hover, :focus-visible),
html.bs-reduced-motion .article-card__star:hover,
html.bs-reduced-motion .article-card:is(:hover, :focus-visible) :is(.article-card__emblem, .article-card__orbits, .article-card__read i) { transform: none; }
html.bs-reduced-motion .article-card__star :deep(span) { animation: none; }
</style>
