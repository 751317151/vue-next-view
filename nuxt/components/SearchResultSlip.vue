<script setup lang="ts">
import { computed } from 'vue';
import { articleArt, formatDate } from '../utils/article-art';
import type { PublicSearchResult } from '../types/public';

const props = defineProps<{ result: PublicSearchResult; query: string; index: number; offset?: number }>();
const art = computed(() => articleArt(props.result));
const matchLabel = computed(() => ({
  title: '标题里的线索', tags: '标签里的线索', category: '分类里的线索',
  summary: '摘要里的线索', content: '正文里的线索',
})[props.result.matchField]);
</script>

<template>
  <article class="search-slip" :class="{ 'search-slip--glint': result.kind === 'glint' }" :style="{ '--slip-index': Math.min(index, 5) }">
    <span class="search-slip__number" aria-hidden="true">{{ String((offset || 0) + index + 1).padStart(2, '0') }}</span>
    <span class="search-slip__stamp" :style="art.style" aria-hidden="true">{{ result.emoji || art.emoji }}</span>
    <div class="search-slip__body">
      <div class="search-slip__meta">
        <span class="search-slip__kind">{{ result.kind === 'glint' ? '微光' : '长文' }}</span>
        <span v-if="result.category">{{ result.category }}</span>
        <span class="search-slip__match">{{ matchLabel }}</span>
      </div>
      <NuxtLink :to="result.url" class="search-slip__link">
        <h2><SearchHighlight :text="result.articleTitle" :query="query" /></h2>
        <p class="search-slip__excerpt"><SearchHighlight :text="result.articleContent" :query="query" /></p>
        <span class="search-slip__foot">
          <time :datetime="result.createTime">{{ formatDate(result.createTime) }}</time>
          <span class="search-slip__open">{{ result.kind === 'glint' ? '拾起这束微光' : '翻开这篇故事' }} <b aria-hidden="true">↗</b></span>
        </span>
      </NuxtLink>
    </div>
    <StarToggle v-if="result.kind === 'article'" class="search-slip__star" :item="{ slug: result.slug, title: result.articleTitle, emoji: art.emoji, category: result.category }" />
  </article>
</template>

<style scoped>
.search-slip { position: relative; display: grid; grid-template-columns: 4.25rem minmax(0, 1fr); gap: 1.2rem; padding: 1.45rem 1.55rem 1.2rem; border: 1px solid var(--bs-hairline); border-radius: .4rem 1.15rem 1.15rem .4rem; background: var(--bs-paper-strong); box-shadow: var(--bs-shadow-soft); animation: slip-arrive var(--bs-dur-slow) var(--bs-ease-soft) backwards; animation-delay: calc(var(--slip-index) * 45ms); transition: border-color var(--bs-dur-base), box-shadow var(--bs-dur-base), transform var(--bs-dur-base) var(--bs-ease-soft); }
.search-slip::before { position: absolute; inset: .6rem auto .6rem 0; width: 3px; border-radius: 3px; background: var(--bs-lilac); content: ''; }
.search-slip--glint::before { background: var(--bs-peach); }
.search-slip:hover, .search-slip:focus-within { border-color: var(--bs-border-accent); box-shadow: var(--bs-shadow); transform: translateX(3px); }
.search-slip__number { position: absolute; top: .35rem; left: .6rem; color: var(--bs-ink-soft); font-size: .65rem; font-variant-numeric: tabular-nums; letter-spacing: .08em; }
.search-slip__stamp { display: grid; place-items: center; align-self: start; aspect-ratio: 1; margin-top: .5rem; border: 4px solid var(--bs-surface-strong); outline: 1px dashed var(--bs-ink-muted); outline-offset: 3px; border-radius: .4rem; font-size: 1.85rem; transform: rotate(-5deg); transition: transform var(--bs-dur-mid) var(--bs-ease-pop); }
.search-slip:hover .search-slip__stamp { transform: rotate(4deg) translateY(-2px); }
.search-slip__body { min-width: 0; }
.search-slip__meta { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem .65rem; padding-right: 2.2rem; color: var(--bs-ink-soft); font-size: .75rem; line-height: 1.5; }
.search-slip__kind { padding: .12rem .5rem; border-radius: .3rem; background: var(--bs-tint-lilac); color: var(--bs-ink-body); }
.search-slip--glint .search-slip__kind { background: var(--bs-tint-yellow); }
.search-slip__match { margin-left: auto; }
.search-slip__link { display: block; color: inherit; text-decoration: none; border-radius: .35rem; }
.search-slip__link:focus-visible { outline: 2px solid var(--bs-link); outline-offset: 5px; }
.search-slip h2 { margin: .6rem 0 .5rem; color: var(--bs-ink); font-size: clamp(1.06rem, 2.4vw, 1.24rem); line-height: 1.55; overflow-wrap: anywhere; }
.search-slip__excerpt { margin: 0; color: var(--bs-ink-body); font-size: .9rem; line-height: 1.9; overflow-wrap: anywhere; }
.search-slip__foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem 1rem; margin-top: .9rem; padding-top: .7rem; border-top: 1px dashed var(--bs-ink-faint); color: var(--bs-ink-soft); font-size: .76rem; }
.search-slip__open { color: var(--bs-ink-body); }
.search-slip__open b { display: inline-block; margin-left: .25rem; font-size: 1rem; font-weight: 400; transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.search-slip__link:hover .search-slip__open b { transform: translate(3px, -3px); }
.search-slip__star { position: absolute; top: 1.1rem; right: 1rem; }
@keyframes slip-arrive { from { opacity: 0; transform: translateY(12px) rotate(-.5deg); } to { opacity: 1; transform: none; } }
@media (max-width: 600px) {
  .search-slip { grid-template-columns: 2.6rem minmax(0, 1fr); gap: .8rem; padding: 1.1rem .9rem .9rem; }
  .search-slip__stamp { margin-top: .8rem; border-width: 2px; font-size: 1.2rem; }
  .search-slip__meta { gap: .25rem .45rem; padding-right: 1.8rem; font-size: .68rem; }
  .search-slip__match { display: none; }
  .search-slip__star { top: .8rem; right: .65rem; }
  .search-slip__foot { gap: .3rem; font-size: .7rem; }
}
@media (prefers-reduced-motion: reduce) { .search-slip { animation: none; } .search-slip, .search-slip__stamp, .search-slip__open b { transition: none; } }
html.bs-reduced-motion .search-slip { animation: none; }
</style>
