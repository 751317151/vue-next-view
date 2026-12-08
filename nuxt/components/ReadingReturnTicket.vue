<script setup lang="ts">
import { readingPercent } from '../../src/utils/reading-progress';

const props = defineProps<{ progress: number; headingText?: string; chapter?: number; chapters: number }>();
const emit = defineEmits<{ resume: []; start: [] }>();
const percent = computed(() => readingPercent(props.progress));
const ordinal = (value: number) => String(value).padStart(2, '0');
</script>

<template>
  <section class="reading-return reading__resume" aria-label="停泊书签">
    <div class="reading-return__ribbon" aria-hidden="true">
      <span class="reading-return__friend">✦<i></i><i></i></span>
      <span>为你留着</span>
    </div>
    <div class="reading-return__paper">
      <div class="reading-return__caption"><span>停泊书签</span><span aria-hidden="true">A LITTLE PAUSE, CONTINUED</span></div>
      <h2>故事替你留了一页。</h2>
      <p class="reading-return__place"><span>上次读到</span><strong>{{ headingText || '故事里的这个位置' }}</strong></p>
      <div class="reading-return__route" aria-hidden="true">
        <span class="reading-return__line"><i :style="{ '--return-progress': `${percent}%` }"></i></span>
        <span class="reading-return__ticks"><i v-for="tick in 12" :key="tick"></i></span>
      </div>
      <div class="reading-return__footer">
        <p class="reading-return__position"><strong>已读 {{ percent }}%</strong><span v-if="chapter && chapters">第 {{ ordinal(chapter) }} / {{ ordinal(chapters) }} 节</span><span v-else>沿着上次的书签，慢慢读</span></p>
        <div class="reading-return__actions">
          <button type="button" class="reading-return__start" @click="emit('start')">从头看</button>
          <button type="button" class="reading-return__continue" aria-label="接着读 ✦" @click="emit('resume')">接着读 <span aria-hidden="true">✦</span></button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.reading-return { --return-line: var(--bs-border-accent); position: relative; display: grid; grid-template-columns: 4.2rem minmax(0, 1fr); margin: 1.8rem 0 .5rem; border: 1px solid var(--return-line); border-radius: .3rem 1rem 1rem .3rem; background: var(--bs-paper-strong); box-shadow: 0 5px 0 -2px var(--bs-tint-lilac), var(--bs-shadow-soft); isolation: isolate; }
.reading-return::before { position: absolute; z-index: -1; inset: -.45rem .8rem .35rem -.35rem; border: 1px solid var(--bs-border); border-radius: .3rem .8rem .8rem .3rem; background: var(--bs-tint-yellow); content: ''; transform: rotate(-1deg); pointer-events: none; }
.reading-return__ribbon { position: relative; display: flex; align-items: center; flex-direction: column; gap: .8rem; margin: -.7rem .65rem .85rem; padding: 1rem 0 1.25rem; background: var(--bs-tint-pink); border-inline: 1px solid var(--return-line); border-bottom: 1px solid var(--return-line); border-radius: .2rem .2rem .6rem .6rem; color: var(--bs-accent-ink); transform-origin: center top; animation: return-ribbon .62s var(--bs-ease-pop) both; }
.reading-return__ribbon > span:last-child { writing-mode: vertical-rl; font-size: .65rem; letter-spacing: .24em; }
.reading-return__friend { position: relative; color: var(--bs-accent-ink); font-size: 1.8rem; line-height: 1; }
.reading-return__friend i { position: absolute; top: 45%; left: 38%; width: 2px; height: 3px; border-radius: 50%; background: var(--bs-paper-strong); }
.reading-return__friend i:last-child { left: 55%; }
.reading-return__paper { min-width: 0; padding: 1.1rem 1.3rem 1.1rem .65rem; }
.reading-return__caption { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .3rem 1rem; color: var(--bs-ink-soft); font-size: .65rem; }
.reading-return__caption > span:first-child { color: var(--bs-accent-ink); letter-spacing: .15em; }
.reading-return__caption > span:last-child { font: .5rem/1.5 ui-monospace, monospace; letter-spacing: .08em; }
.reading-return h2 { margin: .5rem 0 .65rem; color: var(--bs-ink); font-size: clamp(1.15rem, 3.5vw, 1.55rem); font-weight: 500; line-height: 1.6; }
.reading-return__place { display: flex; flex-wrap: wrap; gap: .25rem .6rem; margin: 0; font-size: .78rem; line-height: 1.8; }
.reading-return__place > span { color: var(--bs-ink-soft); white-space: nowrap; }
.reading-return__place strong { min-width: 0; color: var(--bs-ink-body); font-weight: 500; overflow-wrap: anywhere; }
.reading-return__route { margin: 1rem 0 .7rem; }
.reading-return__line { position: relative; display: block; height: 4px; border-radius: 1rem; background: var(--bs-tint-lilac); }
.reading-return__line > i { position: absolute; inset: 0 auto 0 0; width: var(--return-progress); border-radius: inherit; background: var(--bs-accent-ink); transform-origin: left; animation: return-ink .48s .12s var(--bs-ease-soft) both; }
.reading-return__line > i::after { position: absolute; right: -4px; top: -3px; width: 8px; height: 8px; border: 1px solid var(--bs-paper-strong); border-radius: 50%; background: var(--bs-accent-ink); content: ''; }
.reading-return__ticks { display: flex; justify-content: space-between; padding-top: .25rem; }
.reading-return__ticks > i { height: 4px; border-left: 1px solid var(--return-line); }
.reading-return__footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .6rem 1rem; }
.reading-return__position { display: grid; gap: .15rem; margin: 0; color: var(--bs-ink-soft); font-size: .65rem; font-variant-numeric: tabular-nums; line-height: 1.5; }
.reading-return__position strong { color: var(--bs-accent-ink); font-size: .78rem; font-weight: 500; }
.reading-return__actions { display: flex; flex-wrap: wrap; gap: .5rem; }
.reading-return button { display: inline-flex; gap: .55rem; align-items: center; justify-content: center; min-height: 44px; padding: .4rem .8rem; border: 1px solid var(--return-line); border-radius: .4rem; font: inherit; font-size: .78rem; cursor: pointer; transition: background-color .18s ease, box-shadow .18s ease; }
.reading-return__start { color: var(--bs-ink-body); background: var(--bs-surface-soft); }
.reading-return__continue { color: var(--bs-ink-on-accent); background: var(--bs-yellow); box-shadow: 2px 2px 0 var(--bs-ink-line); }
.reading-return button:hover { background: var(--bs-tint-pink); color: var(--bs-ink); box-shadow: 2px 2px 0 var(--return-line); }
.reading-return button:focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 4px; }
@keyframes return-ribbon { from { transform: rotate(-9deg) translateY(-5px); } 65% { transform: rotate(3deg); } to { transform: none; } }
@keyframes return-ink { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@media (max-width: 480px) { .reading-return { grid-template-columns: 3rem minmax(0, 1fr); } .reading-return__ribbon { margin-inline: .4rem; } .reading-return__paper { padding: .9rem .85rem 1rem .45rem; } .reading-return__caption > span:last-child { font-size: .43rem; letter-spacing: 0; } .reading-return__footer { align-items: start; flex-direction: column; } .reading-return__actions { width: 100%; } .reading-return__actions button { flex: 1; } }
@media (prefers-reduced-motion: reduce) { .reading-return * { animation: none !important; transition: none !important; } }
:global(html.bs-reduced-motion .reading-return *), :global(html.bs-motion-paused .reading-return *) { animation: none !important; transition: none !important; }
</style>
