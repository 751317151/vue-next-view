<script setup lang="ts">
import type { PublicGlint } from '../types/public';
import { linkedGlintSlug } from '../utils/glint-hash';
import { prefersReducedMotion } from '../utils/motion';

const props = defineProps<{ glints: PublicGlint[] }>();
const route = useRoute();
const openLinkedNote = () => {
  const slug = linkedGlintSlug(window.location.hash, props.glints);
  if (!slug) return;
  const note = document.getElementById(slug);
  const details = note?.querySelector('details');
  if (details) {
    details.open = true;
    note?.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }
};

onMounted(openLinkedNote);
watch([() => route.hash, () => props.glints], openLinkedNote, { flush: 'post' });
</script>

<template>
  <div class="home-notes">
    <article v-for="glint in glints" :id="glint.slug" :key="glint.slug" class="home-note" :class="{ 'home-note--film': glint.video, 'home-note--print': glint.illustration }">
      <div class="home-note__page">
        <NuxtLink
          class="home-note__link"
          :to="glint.path || `/glints/${encodeURIComponent(glint.slug)}`"
          :aria-label="`单独阅读《${glint.title}》`"
        >
          <time :datetime="glint.date">{{ glint.date.replaceAll('-', '.') }}</time>
          <span aria-hidden="true">↗</span>
          <span v-if="glint.illustration" class="home-note__print" aria-hidden="true">
            <img :src="'/glints-media/' + glint.illustration + '.webp'" width="400" height="225" alt="" loading="lazy" decoding="async" fetchpriority="low" />
          </span>
        </NuxtLink>
        <details name="home-glints">
          <summary>
            <strong>{{ glint.title }}</strong>
            <span class="home-note__summary">{{ glint.summary || glint.text }}</span>
          </summary>
          <div class="home-note__body" v-html="glint.html"></div>
        </details>
      </div>
      <div v-if="glint.video" class="home-note__reel" data-home-scene>
        <div class="home-note__film">
          <GlintVideo :video="glint.video" />
        </div>
      </div>
    </article>
  </div>
</template>

<style scoped>
.home-notes { display: grid; grid-template-columns: minmax(0,1fr); align-items: start; gap: clamp(2rem, 4.5vw, 3.6rem); }
.home-note { position: relative; min-width: 0; scroll-margin-top: 5rem; overflow-wrap: anywhere; }
.home-note--film { display: grid; grid-column: 1 / -1; grid-template-columns: minmax(0,1fr); align-items: center; gap: 1.45rem; }
/* Measure the still frame. The projected film moves inside its footprint. */
.home-note__reel { --arrival: 1; --passage: .5; min-width: 0; }
.home-note__film { position: relative; padding: 1.1rem .4rem; background: #222f39; box-shadow: 0 9px 22px -8px #38262260; border-radius: .2rem; }
.home-note__film::before, .home-note__film::after {
  content: ''; position: absolute; left: .5rem; right: .5rem; height: .38rem;
  background: repeating-linear-gradient(to right, #f0e5bd 0 .7rem, transparent .7rem 1.2rem);
  background-position-x: calc(var(--passage) * 14.4rem);
}
.home-note__film:not(:focus-within):has(.glint-video__play) {
  transform: scale(calc(.87 + var(--arrival) * .13)) perspective(48rem) rotateY(calc((1 - var(--arrival)) * -15deg)) rotate(calc((1 - var(--arrival)) * 4deg));
}
.home-note__film:has(.glint-video__play)::after { background-position-x: calc(var(--passage) * -14.4rem); }
.home-note__film:has(.glint-video__play) :deep(video) { filter: sepia(calc(1 - var(--arrival))); }
.home-note__film:focus-within :deep(video) { filter: none; }
.home-note__film::before { top: .36rem; }
.home-note__film::after { bottom: .36rem; }
.home-note__film .glint-video { margin: 0; }
.home-note__film :deep(.glint-video__play) { place-items: center; }
.home-note__film :deep(.glint-video__play svg) { width: clamp(2.8rem, 5vw, 4.5rem); height: auto; }
.home-note__film :deep(.glint-video__error) { color: #fff8d8; }
.home-note__film :deep(.glint-video__error button) { color: #ffe0a0; }
.home-note__film :deep(:focus-visible) { outline-color: #ffe59b; }
.home-note:not(.home-note--film) { padding-left: clamp(1rem, 2vw, 1.6rem); }
.home-note:not(.home-note--film)::before {
  content: ''; position: absolute; top: .6rem; left: 0; bottom: .4rem; width: 3px; border-radius: 60%;
  background: var(--home-pen); rotate: 1deg; opacity: .7;
}
.home-note:nth-child(2n)::before { background: var(--bs-link); rotate: -1deg; }
.home-note__link { display: inline-flex; gap: .7rem; align-items: center; min-height: 44px; color: var(--bs-link); font-size: .85rem; font-variant-numeric: tabular-nums; text-decoration: none; }
.home-note__print { position: absolute; z-index: 1; box-sizing: border-box; top: -.25rem; right: .25rem; width: clamp(4.35rem,22vw,7.4rem); padding: .28rem .28rem .5rem; background: #fffdf1; box-shadow: 0 4px 12px #12283324; transform: rotate(4deg); }
.home-note:nth-child(even) .home-note__print { transform: rotate(-4deg); }
.home-note__print::before { content: ''; position: absolute; width: 35%; height: .7rem; top: -.35rem; left: 33%; background: #f1cd78ad; transform: rotate(-4deg); }
.home-note__print img { display: block; width: 100%; height: auto; }
.home-note--print strong { padding-right: clamp(5.1rem,25vw,8.4rem); text-wrap: balance; }
.home-note--print summary::after { content: none; }
.home-note--print strong::after { content: '+'; margin-left: .45em; font-size: .85em; color: var(--bs-link); font-weight: 400; }
.home-note--print details[open] strong::after { content: '−'; }
.home-note__link:focus-visible .home-note__print { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }
@media (max-width: 360px) { .home-note--print strong { font-size: 1.12rem; } }
.home-note__link:hover time { text-decoration: underline; text-underline-offset: .25em; }
summary { position: relative; cursor: pointer; list-style: none; min-height: 44px; }
summary::-webkit-details-marker { display: none; }
summary::after { content: '+'; position: absolute; top: .05rem; right: .25rem; font-size: 1.25rem; color: var(--bs-link); line-height: 1.3; }
details[open] summary::after { content: '−'; }
strong { display: block; padding-right: 1.8rem; color: var(--bs-ink); font: 600 clamp(1.38rem, 2.1vw, 1.75rem)/1.55 var(--bs-font-hand); }
summary:hover strong { color: var(--bs-link-strong); }
:is(summary, a):focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }
.home-note__summary, .home-note__body { display: block; margin-top: .55rem; color: var(--bs-ink-body); font-size: 1.07rem; line-height: 1.9; text-wrap: pretty; }
details[open] .home-note__summary { display: none; }
.home-note__body :deep(p) { margin: 0 0 .65rem; }
.home-note__body :deep(img) { max-width: 100%; height: auto; }
.home-note__body :deep(pre) { max-width: 100%; overflow: auto; }
.home-note--film strong { font-size: clamp(1.6rem, 2.8vw, 2rem); text-wrap: balance; }
.home-note--film .home-note__summary { font-size: clamp(1.07rem, 1.4vw, 1.22rem); }
@media (min-width: 980px) {
  .home-notes { grid-template-columns: minmax(0,.95fr) minmax(0,1.05fr); column-gap: 8%; }
  .home-note--film { grid-template-columns: minmax(0,.7fr) minmax(0,1.3fr); gap: 6%; }
  .home-note:nth-child(odd):not(.home-note--film) { margin-top: 2rem; }
}
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) .home-note__print { transition: transform .32s var(--bs-ease-glide); }
  html:not(.bs-reduced-motion,.bs-motion-paused) .home-note__link:is(:hover,:focus-visible) .home-note__print { transform: translateY(-4px) rotate(0deg) scale(1.05); }
  html:not(.bs-reduced-motion,.bs-motion-paused) details[open] .home-note__body { animation: note-open .28s ease-out; }
}
@keyframes note-open { from { opacity: .45; transform: translateY(-4px); } }
</style>
