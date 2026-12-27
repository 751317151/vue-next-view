<script setup lang="ts">
import type { PublicArticleListItem } from '../types/public';

defineProps<{ article: PublicArticleListItem }>();
</script>

<template>
  <NuxtLink :to="`/article/${article.slug}`" class="latest-letter">
    <small>新文章 · 约 {{ article.readingMinutes }} 分钟</small>
    <span>{{ article.articleTitle }}</span>
    <svg viewBox="0 0 42 42" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
      <circle cx="21" cy="21" r="19" /><circle cx="21" cy="21" r="16" stroke-dasharray="1 3" />
      <path d="M9 25q4-3 8 0t8 0t8 0M12 29q3-2 6 0t6 0t6 0M14 21a7 7 0 1 1 14 0M10 21h22" />
    </svg>
  </NuxtLink>
</template>

<style scoped>
.latest-letter {
  position: relative; display: grid; align-content: center; gap: .26rem; box-sizing: border-box;
  width: min(100%, 21rem); min-height: 44px; padding: .9rem 1.2rem 1rem 1.55rem;
  color: #203849; text-shadow: none; text-decoration: none; background: #fffae9;
  background-image: linear-gradient(95deg, #f0dbc070, transparent 30%), linear-gradient(-3deg, #ebdabb59, transparent 40%);
  border-radius: 2px 3px 10px 2px; box-shadow: 0 9px 16px #051d3236; rotate: -3deg;
}
.latest-letter::before { content: ''; position: absolute; top: -.48rem; left: 32%; width: 32%; height: 1.2rem; background: repeating-linear-gradient(-50deg, #ebc873c9 0 4px, #ffdfa3d4 4px 8px); rotate: 5deg; clip-path: polygon(0 0, 100% 0, 98% 30%, 100% 65%, 99% 100%, 1% 100%, 2% 50%); }
.latest-letter::after { content: ''; position: absolute; top: .1rem; left: .84rem; bottom: .1rem; border-left: 1px solid #d2634a6e; }
span { overflow-wrap: anywhere; text-wrap: pretty; max-width: 15em; line-height: 1.5; font-size: 1.08rem; }
small { color: #925035; font-size: .83rem; padding-right: 2.2rem; }
svg { position: absolute; top: .25rem; right: .66rem; width: 2.35rem; color: #d16b4b; rotate: 14deg; }
.latest-letter:is(:hover,:focus-visible) span { text-decoration: underline; text-underline-offset: .25em; }
.latest-letter:focus-visible { outline: 2px solid; outline-offset: 4px; }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) .latest-letter { transition: rotate .42s var(--bs-ease-glide), translate .42s var(--bs-ease-glide); }
  html:not(.bs-reduced-motion,.bs-motion-paused) .latest-letter:is(:hover,:focus-visible) { rotate: 1deg; translate: 0 -4px; }
}
@media (max-width: 960px), (max-height: 640px) {
  .latest-letter { width: min(100%, 24rem); padding: .6rem .85rem .65rem 1.2rem; rotate: -1.5deg; }
  .latest-letter::before { left: 49%; top: -.37rem; height: .8rem; }
  .latest-letter::after { left: .62rem; }
  svg { width: 1.9rem; top: -.1rem; }
  span { font-size: .97rem; }
}
@media (max-width: 370px), (max-height: 680px) {
  .latest-letter { gap: .05rem; padding-block: .42rem; rotate: 0deg; }
  span { font-size: .87rem; }
  small { font-size: .78rem; }
  svg { width: 1.55rem; }
}
@media (max-width: 600px) and (min-height: 511px) and (max-height: 775px) {
  span { max-width: none; }
  .latest-letter { padding-block: .46rem; }
}
@media (max-width: 380px) and (max-height: 620px) {
  .latest-letter { padding: .26rem .65rem .36rem 1.1rem; }
  .latest-letter span { font-size: .85rem; line-height: 1.4; }
}
</style>
