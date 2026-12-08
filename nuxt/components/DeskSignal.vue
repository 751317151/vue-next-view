<script setup lang="ts">
import { useReadingTrail } from '../composables/useReadingTrail';
import { useStarJar } from '../composables/useStarJar';
import { useExcerpts } from '../composables/useExcerpts';

const trail = useReadingTrail();
const jar = useStarJar();
const excerpts = useExcerpts();
const drawers = computed(() => [
  { name: '足迹', store: trail, count: trail.items.value.length, unit: '篇', mark: '◌' },
  { name: '星星', store: jar, count: jar.stars.value.length, unit: '颗', mark: '✦' },
  { name: '摘抄', store: excerpts, count: excerpts.items.value.length, unit: '句', mark: '❞' },
]);
const received = computed(() => drawers.value.reduce((sum, { store }) => sum + store.received.value, 0));
const state = computed(() => {
  if (drawers.value.some(({ store }) => store.syncIssue.value === 'changed')) return 'conflict';
  if (drawers.value.some(({ store }) => store.syncIssue.value === 'unreadable')) return 'unreadable';
  if (drawers.value.some(({ store }) => !store.ready.value)) return 'loading';
  if (drawers.value.some(({ store }) => !store.persisted.value)) return 'temporary';
  return received.value ? 'received' : 'saved';
});
const notes = {
  loading: ['小信使正在整理书桌…', '让每一份心动，都找到自己的小抽屉。'],
  saved: ['小小心动，已经收好。', '同一浏览器的几扇窗口，会替你传递书桌的新变化。'],
  received: ['另一扇窗口的心动，送到了。', '足迹、星星和摘抄已接上新一页，可以继续慢慢读。'],
  temporary: ['这份心动，先替你收着。', '有些改动只留在本页。离开前，先把当前书桌装进行李箱。'],
  conflict: ['两份心动，都先好好留着。', '另一窗口有了新变化，本页还有未保存的改动。先下载本页备份，再刷新合并。'],
  unreadable: ['小抽屉还需要确认一下。', '暂时读不清原有记录，已保留本页内容。先带走备份，再检查浏览器存储并刷新。'],
} as const;
const needsCare = computed(() => ['temporary', 'conflict', 'unreadable'].includes(state.value));
const drawerLabel = (store: typeof trail | typeof jar | typeof excerpts) => store.syncIssue.value === 'changed'
  ? '两边保留' : store.syncIssue.value === 'unreadable' ? '待确认' : !store.persisted.value ? '留在本页' : store.received.value ? '已接新页' : '已收好';
</script>

<template>
  <section class="desk-signal" :class="{ 'desk-signal--care': needsCare }" :data-state="state" aria-label="书桌传信">
    <div class="desk-signal__post" aria-hidden="true">
      <span class="desk-signal__caption">书桌传信</span>
      <svg viewBox="0 0 120 94" fill="none">
        <path d="M8 77c17 8 24-8 42-5s30 12 59-4" stroke="currentColor" stroke-dasharray="2 5" stroke-linecap="round" />
        <path d="M19 62 14 26l18 4 8-18 14 15 21-4 7 39" class="desk-signal__ears" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
        <rect x="17" y="35" width="65" height="41" rx="7" class="desk-signal__envelope" stroke="currentColor" stroke-width="1.5" />
        <path d="m19 38 27 21a6 6 0 0 0 7 0l27-21M20 72l18-17m40 17L61 55" stroke="currentColor" stroke-width="1.3" />
        <path d="M37 29v3m22-3v3m-14 0c1 3 4 3 5 0" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        <g :key="received" class="desk-signal__letter" :class="{ 'is-delivered': received > 0 }">
          <rect x="69" y="39" width="28" height="25" rx="3" class="desk-signal__stamp" stroke="currentColor" stroke-width="1.2" transform="rotate(12 83 51)" />
          <path d="m84 44 2 5 5 1-4 3v5l-4-3-5 1 2-5-2-4 5 1Z" fill="currentColor" />
        </g>
        <path d="m94 22 2-5m4 10 5-1m-96 8-4-2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
      </svg>
      <span class="desk-signal__postmark">LOCAL · WITH LOVE</span>
    </div>
    <div class="desk-signal__body">
      <p class="desk-signal__eyebrow"><span aria-hidden="true">✦</span> 为每份心动，留一封回信</p>
      <div role="status" aria-live="polite" aria-atomic="true"><h2>{{ notes[state][0] }}</h2><p class="desk-signal__note">{{ notes[state][1] }}</p></div>
      <ul class="desk-signal__drawers" aria-label="书桌保存状态">
        <li v-for="drawer in drawers" :key="drawer.name"><span aria-hidden="true">{{ drawer.mark }}</span><strong>{{ drawer.name }} {{ drawer.count }}<small>{{ drawer.unit }}</small></strong><span>{{ drawer.store.ready.value ? drawerLabel(drawer.store) : '整理中' }}</span></li>
      </ul>
      <a v-if="needsCare" class="desk-signal__care" href="#desk-luggage">先把心动装好 <span aria-hidden="true">↓</span></a>
    </div>
  </section>
</template>

<style scoped>
.desk-signal { position: relative; display: grid; grid-template-columns: 8.5rem minmax(0, 1fr); gap: .9rem; margin: 1.5rem 0 1rem; padding: 1.2rem 1.3rem 1.2rem .8rem; border: 1px solid var(--bs-border-accent); border-radius: .5rem 1.25rem 1.25rem .5rem; background: var(--bs-paper-strong); box-shadow: 0 4px 0 -1px var(--bs-tint-lilac); color: var(--bs-ink); isolation: isolate; }
.desk-signal::before { position: absolute; top: -.35rem; left: 1.25rem; width: 3.3rem; height: .75rem; border: 1px solid var(--bs-border); background: var(--bs-tint-yellow); content: ''; transform: rotate(-5deg); pointer-events: none; }
.desk-signal__post { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .25rem; min-width: 0; border-right: 1px dashed var(--bs-border-accent); padding-right: .6rem; color: var(--bs-accent-ink); }
.desk-signal__caption { font-size: .68rem; letter-spacing: .25em; }
.desk-signal__post svg { display: block; width: 100%; max-width: 8rem; overflow: visible; color: var(--bs-ink-on-accent); }
.desk-signal__ears { fill: var(--bs-peach); }
.desk-signal__envelope { fill: var(--bs-pink); }
.desk-signal__stamp { fill: var(--bs-yellow); }
.desk-signal__postmark { font: .42rem/1.5 ui-monospace, monospace; letter-spacing: .05em; white-space: nowrap; }
.desk-signal__body { min-width: 0; }
.desk-signal__eyebrow { display: flex; align-items: center; gap: .4rem; margin: 0 0 .4rem; color: var(--bs-accent-ink); font-size: .65rem; }
.desk-signal h2 { margin: 0; color: var(--bs-ink); font-size: clamp(1rem, 2.8vw, 1.3rem); font-weight: 500; line-height: 1.7; }
.desk-signal__note { margin: .35rem 0 .8rem; color: var(--bs-ink-soft); font-size: .75rem; line-height: 1.8; overflow-wrap: anywhere; }
.desk-signal__drawers { display: flex; flex-wrap: wrap; gap: .4rem; margin: 0; padding: 0; list-style: none; }
.desk-signal__drawers li { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem; padding: .35rem .5rem; border: 1px solid var(--bs-border); border-radius: .35rem; background: var(--bs-tint-lilac); font-size: .65rem; line-height: 1.5; }
.desk-signal__drawers li > span:first-child { color: var(--bs-accent-ink); font-size: .9rem; }
.desk-signal__drawers strong { font-weight: 500; font-variant-numeric: tabular-nums; }
.desk-signal__drawers small { margin-left: .1rem; font-size: inherit; }
.desk-signal__drawers li > span:last-child { padding-left: .35rem; border-left: 1px solid var(--bs-border-accent); color: var(--bs-ink-soft); }
.desk-signal--care { background: linear-gradient(120deg, var(--bs-tint-yellow), var(--bs-paper-strong) 65%); }
.desk-signal__care { display: inline-flex; align-items: center; gap: .8rem; min-height: 44px; margin-top: .6rem; padding: .2rem .6rem; border: 1px dashed var(--bs-border-accent); border-radius: .4rem; color: var(--bs-link-strong); font-size: .75rem; text-decoration: none; }
.desk-signal__care:hover { background: var(--bs-tint-pink); }
.desk-signal__care:focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }
.desk-signal__letter.is-delivered { transform-origin: 83px 51px; animation: desk-delivery .7s var(--bs-ease-pop) both; }
@keyframes desk-delivery { from { opacity: 0; transform: translate(17px, -12px) rotate(18deg); } 70% { opacity: 1; transform: translate(-2px, 1px) rotate(-5deg); } to { opacity: 1; transform: none; } }
@media (max-width: 480px) { .desk-signal { grid-template-columns: minmax(0, 1fr); padding: 1rem; gap: .7rem; } .desk-signal__post { display: grid; grid-template-columns: auto 4rem; justify-content: start; gap: .4rem .7rem; border-right: 0; border-bottom: 1px dashed var(--bs-border-accent); padding: 0 0 .4rem; } .desk-signal__post svg { grid-column: 2; grid-row: 1 / 3; } .desk-signal__caption, .desk-signal__postmark { grid-column: 1; } .desk-signal__caption { align-self: end; } .desk-signal__postmark { align-self: start; } .desk-signal__drawers { gap: .35rem; } .desk-signal__drawers li { padding-inline: .4rem; } }
@media (prefers-reduced-motion: reduce) { .desk-signal__letter.is-delivered { animation: none; } }
:global(html.bs-reduced-motion .desk-signal__letter.is-delivered), :global(html.bs-motion-paused .desk-signal__letter.is-delivered) { animation: none !important; }
</style>
