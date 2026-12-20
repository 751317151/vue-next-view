<script setup lang="ts">
import { migrationProgress, migrationProgressTotal } from '../../src/config/migration-progress';

const updatedAt = new Date(`${migrationProgress.updatedAt}T00:00:00Z`);
const updatedLabel = `${updatedAt.getUTCFullYear()} 年 ${updatedAt.getUTCMonth() + 1} 月 ${updatedAt.getUTCDate()} 日`;
</script>

<template>
  <section class="migration-board" aria-labelledby="migration-board-title">
    <header class="migration-board__head">
      <div class="migration-board__copy">
        <p class="migration-board__kicker">NUXT 4 · MIGRATION DESK</p>
        <h2 id="migration-board-title">把搬家变成看得见的进度</h2>
        <p>{{ migrationProgress.intro }}</p>
      </div>
      <div class="migration-board__total" :style="{ '--migration-progress': `${migrationProgressTotal}%` }" role="progressbar" aria-label="Nuxt 4 迁移总体进度" :aria-valuenow="migrationProgressTotal" aria-valuemin="0" aria-valuemax="100">
        <div class="migration-board__total-ring" aria-hidden="true"><strong>{{ migrationProgressTotal }}%</strong></div>
        <span>整体进度</span>
      </div>
    </header>

    <ol class="migration-board__tracks">
      <li v-for="track in migrationProgress.tracks" :key="track.id" class="migration-board__track" :class="`is-${track.id}`">
        <span class="migration-board__mark" aria-hidden="true">{{ track.mark }}</span>
        <div class="migration-board__track-copy">
          <div class="migration-board__track-title">
            <h3>{{ track.title }}</h3>
            <span>{{ track.status }}</span>
          </div>
          <p>{{ track.detail }}</p>
          <div class="migration-board__progress" role="progressbar" :aria-label="`${track.title}进度`" :aria-valuenow="track.progress" aria-valuemin="0" aria-valuemax="100">
            <span :style="{ width: `${track.progress}%` }"></span>
          </div>
        </div>
      </li>
    </ol>

    <footer class="migration-board__foot">
      <span><b aria-hidden="true">✦</b> 最近整理于 {{ updatedLabel }}</span>
      <NuxtLink to="/colophon">看制作说明 <span aria-hidden="true">↗</span></NuxtLink>
    </footer>
  </section>
</template>

<style scoped>
.migration-board {
  position: relative;
  display: grid;
  gap: 1.15rem;
  padding: 1.15rem 1.2rem 1rem;
  overflow: hidden;
  border: 1px solid var(--bs-border-accent);
  border-radius: 1rem .55rem 1.2rem .75rem;
  background: linear-gradient(135deg, var(--bs-paper-strong), var(--bs-tint-mint));
  box-shadow: 3px 4px 0 var(--bs-hairline);
}
:root.bs-dark .migration-board { background: linear-gradient(135deg, var(--bs-paper-strong), rgba(158, 230, 208, .08)); }
.migration-board::after {
  position: absolute;
  right: -3rem;
  bottom: -3rem;
  width: 10rem;
  height: 10rem;
  border: 1px dashed rgba(113, 138, 175, .38);
  border-radius: 50%;
  content: '';
  pointer-events: none;
}
.migration-board__head { position: relative; z-index: 1; display: grid; grid-template-columns: minmax(0, 1fr) 6.4rem; gap: 1rem; align-items: center; }
.migration-board__copy { min-width: 0; }
.migration-board__kicker { margin: 0 0 .35rem; color: var(--bs-accent-ink); font: .6rem/1.5 ui-monospace, monospace; letter-spacing: .14em; }
.migration-board h2 { margin: 0; color: var(--bs-ink); font-size: clamp(1.15rem, 3vw, 1.55rem); line-height: 1.45; }
.migration-board__copy > p:not(.migration-board__kicker) { max-width: 38rem; margin: .4rem 0 0; color: var(--bs-ink-soft); font-size: .78rem; line-height: 1.75; }
.migration-board__total { position: relative; z-index: 1; display: grid; justify-items: center; gap: .3rem; }
.migration-board__total-ring { position: relative; display: grid; place-items: center; width: 5.2rem; aspect-ratio: 1; border: 1px solid var(--bs-border-accent); border-radius: 50%; background: conic-gradient(var(--bs-mint) var(--migration-progress), rgba(57, 45, 79, .1) 0); box-shadow: inset 0 0 0 .55rem var(--bs-paper-strong); transform: rotate(-18deg); }
.migration-board__total-ring::before { position: absolute; width: 3.75rem; aspect-ratio: 1; border: 1px dashed var(--bs-ink-line); border-radius: 50%; content: ''; }
.migration-board__total-ring strong { color: var(--bs-ink); font-size: 1rem; transform: rotate(18deg); }
.migration-board__total > span { color: var(--bs-ink-muted); font-size: .62rem; }
.migration-board__tracks { position: relative; z-index: 1; display: grid; gap: .5rem; margin: 0; padding: 0; list-style: none; }
.migration-board__track { display: grid; grid-template-columns: 2rem minmax(0, 1fr); gap: .6rem; align-items: start; padding: .65rem .7rem; border: 1px solid var(--bs-border); border-radius: .45rem .8rem .55rem .65rem; background: color-mix(in srgb, var(--bs-paper-strong) 82%, transparent); transition: transform var(--bs-dur-quick) var(--bs-ease-pop), box-shadow var(--bs-dur-quick) ease; }
.migration-board__track:nth-child(2) { margin-left: .85rem; transform: rotate(.25deg); }
.migration-board__track:nth-child(3) { margin-right: .55rem; transform: rotate(-.18deg); }
.migration-board__track:hover { z-index: 1; transform: translateY(-2px) rotate(0); box-shadow: var(--bs-shadow-soft); }
.migration-board__mark { display: grid; place-items: center; width: 1.8rem; height: 1.8rem; border: 1px solid var(--bs-ink-line); border-radius: 45% 55% 52% 48%; background: var(--bs-tint-yellow); color: var(--bs-accent-ink); font: .6rem ui-monospace, monospace; }
.migration-board__track.is-content .migration-board__mark { background: var(--bs-tint-lilac); }
.migration-board__track.is-reading .migration-board__mark { background: var(--bs-tint-pink); }
.migration-board__track.is-legacy .migration-board__mark { background: var(--bs-tint-mint); }
.migration-board__track-copy { display: grid; gap: .22rem; min-width: 0; }
.migration-board__track-title { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
.migration-board__track-title h3 { margin: 0; color: var(--bs-ink); font-size: .82rem; }
.migration-board__track-title > span { flex: 0 0 auto; padding: .12rem .38rem; border: 1px dashed var(--bs-border-accent); border-radius: 999px; color: var(--bs-accent-ink); font-size: .58rem; }
.migration-board__track-copy p { margin: 0; color: var(--bs-ink-soft); font-size: .69rem; line-height: 1.65; }
.migration-board__progress { width: 100%; height: .3rem; overflow: hidden; border-radius: 999px; background: rgba(57, 45, 79, .1); }
.migration-board__progress span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--bs-lilac), var(--bs-pink), var(--bs-yellow)); transition: width var(--bs-dur-slow) var(--bs-ease-pop); }
.migration-board__foot { position: relative; z-index: 1; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; padding-top: .2rem; border-top: 1px dashed var(--bs-border-accent); color: var(--bs-ink-muted); font-size: .64rem; }
.migration-board__foot b { color: var(--bs-accent-ink); font-size: .8rem; font-weight: 400; }
.migration-board__foot a { display: inline-flex; align-items: center; gap: .3rem; min-height: 44px; color: var(--bs-link); text-decoration: none; }
.migration-board__foot a span { transition: transform var(--bs-dur-quick) ease; }
.migration-board__foot a:hover span { transform: translate(2px, -2px); }
.migration-board__foot a:focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 3px; }
@media (max-width: 560px) {
  .migration-board { padding: 1rem .8rem .85rem; }
  .migration-board__head { grid-template-columns: minmax(0, 1fr) 5rem; gap: .55rem; }
  .migration-board__total-ring { width: 4.25rem; box-shadow: inset 0 0 0 .45rem var(--bs-paper-strong); }
  .migration-board__total-ring::before { width: 3.1rem; }
  .migration-board__track { grid-template-columns: 1.7rem minmax(0,1fr); gap: .45rem; padding: .6rem .55rem; }
  .migration-board__track:nth-child(2) { margin-left: .35rem; }
  .migration-board__track:nth-child(3) { margin-right: .2rem; }
  .migration-board__mark { width: 1.5rem; height: 1.5rem; font-size: .53rem; }
  .migration-board__track-title { align-items: flex-start; flex-direction: column; gap: .2rem; }
}
@media (prefers-reduced-motion: reduce) {
  .migration-board__track, .migration-board__progress span, .migration-board__foot a span { transition: none; }
  .migration-board__track:hover, .migration-board__foot a:hover span { transform: none; }
}
html.bs-reduced-motion .migration-board__track, html.bs-reduced-motion .migration-board__progress span, html.bs-reduced-motion .migration-board__foot a span { transition: none; }
html.bs-reduced-motion .migration-board__track:hover, html.bs-reduced-motion .migration-board__foot a:hover span { transform: none; }
</style>
