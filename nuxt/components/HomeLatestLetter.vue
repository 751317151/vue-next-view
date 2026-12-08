<script setup lang="ts">
import type { PublicArticleListItem } from '../types/public';

defineProps<{ article: PublicArticleListItem }>();
</script>

<template>
  <NuxtLink :to="`/article/${article.slug}`" class="latest-letter">
    <span class="latest-letter__stamp" aria-hidden="true"><i>✦</i><small>POST</small></span>
    <span class="latest-letter__body">
      <span class="latest-letter__eyebrow">最近来信 <span aria-hidden="true">·</span> {{ article.category || '随笔' }}</span>
      <strong>{{ article.articleTitle }}</strong>
      <span class="latest-letter__foot"><span>约 {{ article.readingMinutes }} 分钟</span><span class="latest-letter__open">打开来信 <b aria-hidden="true">↗</b></span></span>
    </span>
    <span class="latest-letter__corner" aria-hidden="true"></span>
  </NuxtLink>
</template>

<style scoped>
.latest-letter { position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: .8rem; width: min(100%, 28rem); box-sizing: border-box; margin-top: 1.05rem; padding: .85rem 1.1rem .8rem .8rem; border: 1px solid var(--bs-border-accent); border-radius: .25rem .85rem .85rem .25rem; background: var(--bs-paper-strong); color: var(--bs-ink); text-align: left; text-decoration: none; text-shadow: none; box-shadow: 0 8px 24px rgba(24, 16, 38, .22); transform: rotate(-.6deg); transition: transform var(--bs-dur-base) var(--bs-ease-pop), box-shadow var(--bs-dur-base) ease; }
.latest-letter::before { position: absolute; inset: .4rem auto .4rem .35rem; border-left: 1px dashed var(--bs-border-accent); content: ''; pointer-events: none; }
.latest-letter__stamp { display: grid; align-content: center; justify-items: center; align-self: center; width: 2.4rem; height: 3rem; border: 1px dashed var(--bs-accent-ink); border-radius: .2rem; background: var(--bs-tint-yellow); color: var(--bs-accent-ink); transform: rotate(-7deg); transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.latest-letter__stamp i { font-size: 1.1rem; font-style: normal; }
.latest-letter__stamp small { margin-top: .15rem; font-size: .48rem; letter-spacing: .16em; }
.latest-letter__body { display: grid; gap: .25rem; min-width: 0; }
.latest-letter__eyebrow { color: var(--bs-ink-body); font-size: .68rem; line-height: 1.5; }
.latest-letter__eyebrow > span { margin: 0 .2rem; }
.latest-letter strong { display: -webkit-box; overflow: hidden; color: var(--bs-ink); font-size: .9rem; font-weight: 650; line-height: 1.55; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.latest-letter__foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .15rem .7rem; color: var(--bs-ink-body); font-size: .68rem; line-height: 1.6; }
.latest-letter__open { color: inherit; text-decoration: underline; text-underline-offset: .2em; }
.latest-letter__open b { display: inline-block; margin-left: .15rem; transition: transform var(--bs-dur-quick) ease; }
.latest-letter__corner { position: absolute; top: -1px; right: -1px; width: 1.25rem; height: 1.25rem; border-bottom-left-radius: .25rem; background: linear-gradient(45deg, var(--bs-tint-yellow) 49%, var(--bs-border-accent) 50%, var(--bs-paper-strong) 54%); transform-origin: top right; transition: transform var(--bs-dur-base) var(--bs-ease-pop); pointer-events: none; }
.latest-letter:is(:hover, :focus-visible) { transform: translateY(-3px) rotate(0); box-shadow: 0 12px 28px rgba(24, 16, 38, .3); }
.latest-letter:is(:hover, :focus-visible) .latest-letter__stamp { transform: rotate(3deg); }
.latest-letter:is(:hover, :focus-visible) .latest-letter__corner { transform: scale(1.3); }
.latest-letter:is(:hover, :focus-visible) .latest-letter__open b { transform: translate(2px, -2px); }
.latest-letter:focus-visible { outline: 3px solid var(--bs-yellow); outline-offset: 5px; }
@media (prefers-reduced-motion: reduce) {
  .latest-letter, .latest-letter__stamp, .latest-letter__corner, .latest-letter__open b { transition: none; transform: none; }
  .latest-letter:is(:hover, :focus-visible), .latest-letter:is(:hover, :focus-visible) :is(.latest-letter__stamp, .latest-letter__corner, .latest-letter__open b) { transform: none; }
}
html.bs-reduced-motion .latest-letter,
html.bs-reduced-motion .latest-letter :is(.latest-letter__stamp, .latest-letter__corner, .latest-letter__open b) { transition: none; transform: none; }
</style>
