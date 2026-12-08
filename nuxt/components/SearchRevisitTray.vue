<script setup lang="ts">
import type { SearchHistoryState } from '../../src/utils/search-history';
defineProps<{ terms: string[]; problem: SearchHistoryState['problem'] }>();
const emit = defineEmits<{ revisit: [term: string]; clear: [] }>();
const revisit = (event: MouseEvent, term: string) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  emit('revisit', term);
};
</script>

<template>
  <section class="revisit-tray" aria-label="最近线索">
    <div class="revisit-tray__heading">
      <div><span class="revisit-tray__eyebrow" aria-hidden="true">RETURN TICKETS</span><h2><span :key="terms[0]" aria-hidden="true">↶</span> 最近线索</h2></div>
      <button v-if="terms.length || problem === 'clear'" type="button" aria-label="清空回访线索" @click="emit('clear')">{{ problem === 'clear' ? '重试清除' : '清空' }} <span aria-hidden="true">×</span></button>
    </div>
    <ol v-if="terms.length" class="revisit-tray__tickets">
      <li v-for="(term, index) in terms" :key="term">
        <NuxtLink :to="{ path: '/search', query: { q: term } }" :title="term" :prefetch="false" @click.capture="revisit($event, term)">
          <span class="revisit-tray__number" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>
          <span class="revisit-tray__word">{{ term }}</span>
          <span class="revisit-tray__arrow" aria-hidden="true">↗</span>
        </NuxtLink>
      </li>
    </ol>
    <p v-if="problem" class="revisit-tray__warning" role="status">{{ problem === 'clear' ? '本页的线索已收起，浏览器中的记录未能清除。可以再试一次。' : '浏览器暂时无法保存回访线索，本次只在当前页显示。' }}</p>
    <p v-else class="revisit-tray__privacy"><span aria-hidden="true">⌁</span> 只在这个浏览器里记住最近 5 个词。点一张小票，再去看看。</p>
  </section>
</template>

<style scoped>
.revisit-tray { position: relative; min-width: 0; margin-top: 1rem; padding-top: 1rem; border-top: 1px dashed var(--bs-border-accent); }
.revisit-tray__heading { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
.revisit-tray__eyebrow { display: block; color: var(--bs-ink-soft); font: .55rem/1.5 ui-monospace, monospace; letter-spacing: .12em; }
.revisit-tray h2 { display: flex; align-items: center; gap: .4rem; margin: .12rem 0 0; color: var(--bs-ink); font-size: .9rem; font-weight: 500; }
.revisit-tray h2 > span { color: var(--bs-accent-ink); font-size: 1.1rem; animation: revisit-ink .32s ease-out both; }
@keyframes revisit-ink { from { opacity: .3; transform: rotate(-32deg) scale(.85); } to { opacity: 1; transform: rotate(0) scale(1); } }
.revisit-tray__heading button { display: inline-flex; align-items: center; gap: .5rem; min-height: 44px; padding: .3rem .55rem; border: 0; border-radius: .4rem; background: transparent; color: var(--bs-ink-soft); font: inherit; font-size: .72rem; cursor: pointer; }
.revisit-tray__heading button:hover { background: var(--bs-tint-pink); color: var(--bs-ink); }
.revisit-tray__heading button > span { font-size: 1rem; }
.revisit-tray__tickets { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 145px), 1fr)); gap: .6rem; margin: .65rem 0 0; padding: 0; list-style: none; }
.revisit-tray__tickets li { min-width: 0; }
.revisit-tray__tickets a { position: relative; display: grid; grid-template-columns: 1.3rem minmax(0, 1fr) auto; align-items: center; gap: .5rem; min-height: 54px; box-sizing: border-box; padding: .5rem .6rem .5rem .45rem; border: 1px solid var(--bs-border-accent); border-radius: .15rem .55rem .55rem .15rem; background: var(--bs-tint-yellow); box-shadow: 0 3px 0 -1px var(--bs-tint-lilac); color: var(--bs-ink-body); text-decoration: none; transition: background-color .18s ease, border-color .18s ease; }
.revisit-tray__tickets a::before { position: absolute; top: -3px; bottom: -3px; left: 1.95rem; border-left: 1px dashed var(--bs-border-accent); content: ''; pointer-events: none; }
.revisit-tray__tickets a::after { position: absolute; top: -.22rem; right: .6rem; width: .75rem; height: .25rem; border: 1px solid var(--bs-border-accent); border-radius: .1rem; background: var(--bs-paper); content: ''; pointer-events: none; }
.revisit-tray__tickets a:hover { border-color: var(--bs-link-strong); background: var(--bs-tint-lilac); }
.revisit-tray__number { align-self: stretch; display: grid; align-items: center; color: var(--bs-ink-soft); font: .62rem/1.5 ui-monospace, monospace; }
.revisit-tray__word { display: -webkit-box; overflow: hidden; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; color: var(--bs-ink); font-size: .8rem; line-height: 1.6; }
.revisit-tray__arrow { color: var(--bs-accent-ink); font-size: 1rem; }
.revisit-tray__privacy, .revisit-tray__warning { margin: .7rem 0 0; color: var(--bs-ink-soft); font-size: .65rem; line-height: 1.8; overflow-wrap: anywhere; }
.revisit-tray__privacy > span { margin-right: .3rem; color: var(--bs-accent-ink); }
.revisit-tray__warning { color: var(--bs-ink-body); }
.revisit-tray :is(a, button):focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 4px; }
@media (max-width: 640px) { .revisit-tray__tickets { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .55rem; } .revisit-tray__tickets a { gap: .35rem; } .revisit-tray__word { font-size: .75rem; } }
@media (prefers-reduced-motion: reduce) { .revisit-tray * { animation: none !important; transition: none !important; } }
:global(html.bs-reduced-motion .revisit-tray *), :global(html.bs-motion-paused .revisit-tray *) { animation: none !important; transition: none !important; }
</style>
