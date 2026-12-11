<script setup lang="ts">
import type { SubscriptionPreviewArticle, SubscriptionPreviewGlint } from '../../src/types/subscription-preview';

defineProps<{
  article: SubscriptionPreviewArticle | null;
  glint: SubscriptionPreviewGlint | null;
  articleUnavailable?: boolean;
  glintUnavailable?: boolean;
}>();
</script>

<template>
  <section class="mailbag-preview" aria-labelledby="mailbag-preview-title">
    <header class="mailbag-preview__head">
      <div>
        <p class="mailbag-preview__eyebrow">OPEN POSTBAG · 最近寄出的两封</p>
        <h2 id="mailbag-preview-title">邮袋里的最新两封信</h2>
        <p class="mailbag-preview__intro">先翻一页看看。文章与微光都会按原样送进你的阅读器。</p>
      </div>
      <span class="mailbag-preview__seal" aria-hidden="true">✦<small>试读</small></span>
    </header>

    <div class="mailbag-preview__letters">
      <NuxtLink v-if="article" :to="'/article/' + article.slug" class="mailbag-letter mailbag-letter--article">
        <span class="mailbag-letter__stamp" aria-hidden="true">长篇<br>来信</span>
        <span class="mailbag-letter__kind">ARTICLE · {{ article.category || '随笔' }}</span>
        <strong>{{ article.articleTitle }}</strong>
        <span class="mailbag-letter__summary">{{ article.summary }}</span>
        <span class="mailbag-letter__foot">约 {{ article.readingMinutes }} 分钟 · 打开原文 <span aria-hidden="true">↗</span></span>
      </NuxtLink>
      <p v-else class="mailbag-preview__empty" role="status">
        {{ articleUnavailable ? '长篇来信暂时没有送达，过一会儿再来看看。' : '邮袋里暂时还没有长篇来信。' }}
      </p>

      <NuxtLink v-if="glint" :to="glint.path" class="mailbag-letter mailbag-letter--glint">
        <span class="mailbag-letter__spark" aria-hidden="true">{{ glint.emoji }}</span>
        <span class="mailbag-letter__kind">GLINT · {{ glint.date }}</span>
        <strong>{{ glint.title }}</strong>
        <span class="mailbag-letter__summary">{{ glint.summary }}</span>
        <span class="mailbag-letter__foot">一束生活微光 · 打开细读 <span aria-hidden="true">↗</span></span>
      </NuxtLink>
      <p v-else class="mailbag-preview__empty" role="status">
        {{ glintUnavailable ? '微光暂时没有送达，过一会儿再来看看。' : '邮袋里暂时还没有新的微光。' }}
      </p>
    </div>
  </section>
</template>

<style scoped>
.mailbag-preview { --mailbag-accent: #8d4a64; position: relative; isolation: isolate; padding: clamp(1rem, 3vw, 1.4rem); overflow: hidden; border: 1px dashed var(--bs-border-accent); border-radius: 1.1rem .7rem 1.2rem .6rem; background: radial-gradient(circle at 92% 8%, var(--bs-tint-lilac), transparent 13rem), var(--bs-paper); box-shadow: var(--bs-shadow-soft); }
html.bs-dark .mailbag-preview { --mailbag-accent: var(--bs-accent-strong); }
.mailbag-preview::after { position: absolute; z-index: -1; right: -3rem; bottom: -4rem; width: 10rem; aspect-ratio: 1; border: 1px dashed var(--bs-border-accent); border-radius: 50%; content: ''; pointer-events: none; }
.mailbag-preview *, .mailbag-preview *::before, .mailbag-preview *::after { box-sizing: border-box; }
.mailbag-preview__head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1rem; }
.mailbag-preview__head > div { min-width: 0; }
.mailbag-preview__eyebrow { margin: 0 0 .3rem; color: var(--mailbag-accent); font: .58rem/1.6 ui-monospace, monospace; letter-spacing: .12em; }
.mailbag-preview h2 { margin: 0; color: var(--bs-ink); font-size: clamp(1rem, 2.4vw, 1.25rem); line-height: 1.5; }
.mailbag-preview__intro { margin: .25rem 0 0; color: var(--bs-ink-soft); font-size: .72rem; line-height: 1.7; }
.mailbag-preview__seal { display: grid; flex: 0 0 auto; place-content: center; width: 3.1rem; aspect-ratio: 1; border: 1px double var(--bs-border-accent); border-radius: 50%; color: var(--mailbag-accent); font-size: 1.15rem; line-height: 1; text-align: center; transform: rotate(9deg); }
.mailbag-preview__seal small { margin-top: .18rem; font-size: .54rem; }
.mailbag-preview__letters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .85rem; }
.mailbag-letter { position: relative; display: grid; grid-template-rows: auto auto minmax(2.6em, auto) auto; gap: .35rem; min-width: 0; min-height: 10rem; padding: 1rem 1.05rem .9rem; overflow: hidden; border: 1px solid var(--bs-border); border-radius: .35rem .85rem .45rem .75rem; background: var(--bs-surface-strong); box-shadow: 3px 4px 0 var(--bs-tint-lilac); color: var(--bs-ink-body); text-decoration: none; transition: transform var(--bs-dur-base) var(--bs-ease-pop), box-shadow var(--bs-dur-base) ease, border-color var(--bs-dur-base) ease; animation: mailbag-arrive var(--bs-dur-base) var(--bs-ease-pop) both; }
.mailbag-letter--glint { border-radius: .9rem .35rem .75rem .45rem; background: linear-gradient(140deg, var(--bs-surface-strong), var(--bs-tint-yellow)); box-shadow: -3px 4px 0 var(--bs-tint-pink); animation-delay: 90ms; }
.mailbag-letter:hover { border-color: var(--bs-border-accent); transform: translateY(-3px) rotate(-.4deg); box-shadow: 4px 8px 0 var(--bs-tint-lilac); }
.mailbag-letter--glint:hover { transform: translateY(-3px) rotate(.4deg); }
.mailbag-letter:focus-visible { outline: 3px solid var(--bs-accent-strong); outline-offset: 4px; }
.mailbag-letter__kind { color: var(--mailbag-accent); font: .57rem/1.5 ui-monospace, monospace; letter-spacing: .08em; }
.mailbag-letter strong { display: -webkit-box; overflow: hidden; color: var(--bs-ink); font-size: .86rem; line-height: 1.6; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.mailbag-letter__summary { display: -webkit-box; overflow: hidden; color: var(--bs-ink-soft); font-size: .7rem; line-height: 1.75; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.mailbag-letter__foot { display: flex; align-items: center; justify-content: space-between; gap: .5rem; align-self: end; padding-top: .3rem; border-top: 1px dashed var(--bs-border); color: var(--bs-ink-muted); font-size: .61rem; }
.mailbag-letter__foot span { color: var(--mailbag-accent); font-size: .9rem; }
.mailbag-letter__stamp { position: absolute; top: .7rem; right: .7rem; padding: .18rem .32rem; border: 1px double var(--bs-border-accent); border-radius: 50%; color: var(--mailbag-accent); font-size: .52rem; line-height: 1.5; text-align: center; transform: rotate(8deg); }
.mailbag-letter__spark { position: absolute; top: .62rem; right: .8rem; color: var(--mailbag-accent); font-size: 1.1rem; }
.mailbag-preview__empty { display: flex; align-items: center; min-height: 10rem; margin: 0; padding: 1rem; border: 1px dashed var(--bs-border-accent); border-radius: .7rem; background: color-mix(in srgb, var(--bs-paper) 75%, transparent); color: var(--bs-ink-soft); font-size: .72rem; line-height: 1.8; }
@keyframes mailbag-arrive { from { opacity: .35; translate: 0 .45rem; } to { opacity: 1; translate: 0 0; } }
@media (max-width: 620px) { .mailbag-preview__letters { grid-template-columns: minmax(0, 1fr); } .mailbag-letter { min-height: 9rem; } }
@media (prefers-reduced-motion: reduce) { .mailbag-letter { animation: none; transition: none; } .mailbag-letter:hover { transform: none; } }
html.bs-reduced-motion .mailbag-letter, html.bs-motion-paused .mailbag-letter { animation: none; transition: none; }
html.bs-reduced-motion .mailbag-letter:hover, html.bs-motion-paused .mailbag-letter:hover { transform: none; }
</style>
