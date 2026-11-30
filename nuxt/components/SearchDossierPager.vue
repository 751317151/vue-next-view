<script setup lang="ts">
import type { PublicSearchPage } from '../../src/types/search';

defineProps<{
  page: PublicSearchPage;
  location: (page: number) => { path: string; query: Record<string, string | undefined> };
}>();
const emit = defineEmits<{ navigate: [page: number] }>();
const follow = (event: MouseEvent, page: number) => {
  if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  emit('navigate', page);
};
</script>

<template>
  <section class="search-dossier" aria-label="线索卷宗">
    <div class="search-dossier__receipt">
      <span class="search-dossier__seal" aria-hidden="true"><i>✦</i><b>· ·</b></span>
      <p><strong>{{ page.totalPages > 1 ? '线索分叠，慢慢翻找' : '这一叠，线索都在这里' }}</strong><span>第 {{ (page.page - 1) * page.pageSize + 1 }}—{{ Math.min(page.page * page.pageSize, page.total) }} 条 · 共 {{ page.total }} 条</span></p>
      <span class="search-dossier__tab" :aria-current="page.totalPages > 1 ? 'page' : undefined">{{ page.page }}<small> / {{ page.totalPages }}</small></span>
    </div>
    <nav v-if="page.totalPages > 1" class="search-dossier__turns" aria-label="搜索结果分页">
      <NuxtLink v-if="page.page > 1" :to="location(page.page - 1)" rel="prev" @click="follow($event, page.page - 1)"><span aria-hidden="true">←</span> 上一叠线索</NuxtLink>
      <span v-else class="search-dossier__edge" aria-disabled="true">已经是第一叠</span>
      <span class="search-dossier__thread" aria-hidden="true">· · ✧ · ·</span>
      <NuxtLink v-if="page.page < page.totalPages" :to="location(page.page + 1)" rel="next" @click="follow($event, page.page + 1)">下一叠线索 <span aria-hidden="true">→</span></NuxtLink>
      <span v-else class="search-dossier__edge" aria-disabled="true">这一卷翻完啦</span>
    </nav>
  </section>
</template>

<style scoped>
.search-dossier { position: relative; isolation: isolate; margin: 1.8rem .2rem .5rem; border: 1px solid var(--bs-border-accent); border-radius: .45rem .45rem 1rem 1rem; background: var(--bs-paper-strong); box-shadow: var(--bs-shadow-soft); }
.search-dossier::before, .search-dossier::after { position: absolute; z-index: -1; inset: .6rem .3rem -.3rem; border: 1px solid var(--bs-border); border-radius: inherit; background: var(--bs-paper); content: ''; pointer-events: none; }
.search-dossier::after { inset: .9rem .6rem -.6rem; z-index: -2; }
.search-dossier__receipt { display: flex; gap: .8rem; align-items: center; padding: 1rem; }
.search-dossier__receipt p { display: grid; gap: .25rem; min-width: 0; margin: 0; color: var(--bs-ink-soft); font-size: .76rem; line-height: 1.6; }
.search-dossier__receipt strong { color: var(--bs-ink-body); font-size: .9rem; font-weight: 500; }
.search-dossier__seal { display: grid; place-content: center; flex: 0 0 2.4rem; height: 2.4rem; border: 1px dashed var(--bs-accent-ink); border-radius: 50%; background: var(--bs-tint-yellow); color: var(--bs-accent-ink); text-align: center; transform: rotate(-9deg); animation: dossier-stamp var(--bs-dur-mid) var(--bs-ease-pop) both; }
.search-dossier__seal i { height: .95rem; font-size: .9rem; line-height: 1; font-style: normal; }
.search-dossier__seal b { height: .6rem; font: 700 .8rem/.65 serif; letter-spacing: .1rem; }
.search-dossier__tab { align-self: stretch; display: flex; align-items: center; flex: 0 0 auto; margin: -1rem 0 -1rem auto; padding: .5rem .7rem; border-inline: 1px dashed var(--bs-border-accent); background: var(--bs-tint-lilac); color: var(--bs-ink); font-size: 1.35rem; font-variant-numeric: tabular-nums; transform: rotate(2deg); }
.search-dossier__tab small { margin-left: .3rem; color: var(--bs-ink-soft); font-size: .72rem; }
.search-dossier__turns { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: .6rem; padding: .5rem .65rem; border-top: 1px dashed var(--bs-border-accent); }
.search-dossier__turns a { display: inline-flex; gap: .35rem; align-items: center; justify-content: center; min-height: 44px; padding: .35rem .55rem; border: 1px solid var(--bs-hairline); border-radius: .35rem; background: var(--bs-paper); color: var(--bs-ink-body); font-size: .8rem; text-decoration: none; transition: background var(--bs-dur-quick), transform var(--bs-dur-quick) var(--bs-ease-pop); }
.search-dossier__turns a:hover { background: var(--bs-tint-yellow); transform: translateY(-2px) rotate(-1deg); }
.search-dossier__turns a:last-child:hover { transform: translateY(-2px) rotate(1deg); }
.search-dossier__turns a:focus-visible { outline: 3px solid var(--bs-link); outline-offset: 3px; }
.search-dossier__turns a span { transition: transform var(--bs-dur-quick) var(--bs-ease-pop); }
.search-dossier__turns a:hover span { transform: translateX(-2px); }
.search-dossier__turns a:last-child:hover span { transform: translateX(2px); }
.search-dossier__edge { color: var(--bs-ink-muted); font-size: .73rem; text-align: center; }
.search-dossier__thread { color: var(--bs-ink-muted); font-size: .75rem; white-space: nowrap; }
@keyframes dossier-stamp { from { opacity: 0; transform: scale(1.15) rotate(-16deg); } to { opacity: 1; transform: scale(1) rotate(-9deg); } }
@media (max-width: 380px) { .search-dossier__receipt { gap: .6rem; padding-inline: .75rem; } .search-dossier__tab { padding-inline: .45rem; } .search-dossier__thread { display: none; } .search-dossier__turns { grid-template-columns: 1fr 1fr; } }
@media (prefers-reduced-motion: reduce) { .search-dossier__seal { animation: none; } .search-dossier__turns a, .search-dossier__turns a span { transition: none; } }
html.bs-reduced-motion .search-dossier__seal { animation: none; }
html.bs-reduced-motion .search-dossier__turns a, html.bs-reduced-motion .search-dossier__turns a span { transition: none; }
</style>
