<script setup lang="ts">
import { useReadingTrail } from '../composables/useReadingTrail';
import { useStarJar } from '../composables/useStarJar';
import { useExcerpts } from '../composables/useExcerpts';

const trail = useReadingTrail();
const jar = useStarJar();
const excerpts = useExcerpts();
const drawers = computed(() => [
  { name: '足迹', store: trail, mark: '◌' },
  { name: '星星', store: jar, mark: '✦' },
  { name: '摘抄', store: excerpts, mark: '❞' },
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
  loading: ['正在整理书桌…', ''],
  saved: ['记录保存在这个浏览器，打开别的窗口也能接着读。', ''],
  received: ['已收到另一扇窗口的阅读记录。', ''],
  temporary: ['有些改动只留在本页。', '离开前，请先下载一份书桌备份。'],
  conflict: ['另一扇窗口更新了书桌。', '本页还有未保存的改动。先下载本页备份，再刷新合并。'],
  unreadable: ['暂时读不到原有记录。', '本页内容还在。请先备份，再检查浏览器存储并刷新。'],
} as const;
const needsCare = computed(() => ['temporary', 'conflict', 'unreadable'].includes(state.value));
const drawerLabel = (store: typeof trail | typeof jar | typeof excerpts) => store.syncIssue.value === 'changed'
  ? '两边保留' : store.syncIssue.value === 'unreadable' ? '待确认' : !store.persisted.value ? '留在本页' : store.received.value ? '已接新页' : '已收好';
</script>

<template>
  <section class="desk-signal" :class="{ 'desk-signal--care': needsCare }" :data-state="state" aria-label="书桌传信">
    <div class="desk-signal__post" aria-hidden="true">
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
    </div>
    <div class="desk-signal__body">
      <div role="status" aria-live="polite" aria-atomic="true">
        <p>{{ notes[state][0] }}</p>
        <p v-if="notes[state][1]">{{ notes[state][1] }}</p>
      </div>
      <ul v-if="needsCare" class="desk-signal__drawers" aria-label="书桌保存状态">
        <li v-for="drawer in drawers" :key="drawer.name"><span aria-hidden="true">{{ drawer.mark }}</span><strong>{{ drawer.name }}</strong><span>{{ drawer.store.ready.value ? drawerLabel(drawer.store) : '整理中' }}</span></li>
      </ul>
      <a v-if="needsCare" class="desk-signal__care" href="#desk-luggage">去备份 <span aria-hidden="true">↓</span></a>
    </div>
  </section>
</template>

<style scoped>
.desk-signal { display: flex; gap: .55rem; align-items: center; color: var(--bs-ink-muted); font-size: .88rem; line-height: 1.8; margin: .7rem 0 0; }
.desk-signal__post { flex: 0 0 2.9rem; color: #244151; }
.desk-signal__post svg { display: block; width: 100%; }
.desk-signal__ears { fill: #f1aa70; }
.desk-signal__envelope { fill: #90c9c1; }
.desk-signal__stamp { fill: #ffe19b; }
.desk-signal__body p { margin: 0; }
.desk-signal--care { padding: .7rem; align-items: flex-start; border-left: 3px solid var(--bs-accent-ink); background: var(--bs-tint-yellow); color: var(--bs-ink); }
.desk-signal__drawers { display: flex; flex-wrap: wrap; list-style: none; margin: .35rem 0; padding: 0; gap: .25rem 1.2rem; }
.desk-signal__drawers li { display: flex; align-items: baseline; gap: .35rem; font-size: .8rem; }
.desk-signal__care { display: inline-flex; align-items: center; gap: .4rem; min-height: 44px; color: var(--bs-link-strong); text-underline-offset: .3em; }
.desk-signal__letter.is-delivered { transform-origin: 83px 51px; animation: desk-delivery .7s var(--bs-ease-pop) both; }
@keyframes desk-delivery { from { opacity: 0; transform: translate(17px, -12px) rotate(18deg); } 70% { opacity: 1; transform: translate(-2px, 1px) rotate(-5deg); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .desk-signal__letter.is-delivered { animation: none; } }
:global(html.bs-reduced-motion .desk-signal__letter.is-delivered), :global(html.bs-motion-paused .desk-signal__letter.is-delivered) { animation: none !important; }
</style>
