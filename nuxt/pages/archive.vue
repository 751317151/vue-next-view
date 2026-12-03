<script setup lang="ts">
import { siteConfig } from '../../src/config/site';
import { ARCHIVE_PAGE_SIZE, archiveLocation, normalizeArchiveOptions } from '../../src/utils/archive';
import type { ArchiveEntry, ArchiveOptions, PublicArchivePage } from '../../src/types/archive';
import { prefersReducedMotion } from '../utils/motion';

const route = useRoute();
const router = useRouter();
const options = computed(() => normalizeArchiveOptions(route.query));
const requestKey = computed(() => JSON.stringify(options.value));
type ArchiveState = PublicArchivePage & { requestKey: string };
const statusRegion = ref<HTMLElement | null>(null);
const retryButton = ref<HTMLButtonElement | null>(null);
const retrying = ref(false);
type ArchiveView = 'timeline' | 'index';
const archiveView = ref<ArchiveView>('timeline');
const archiveViewOptions = [
  { value: 'timeline', label: '时间线', mark: '⌁', hint: '顺着日子慢慢走' },
  { value: 'index', label: '纸页索引', mark: '▦', hint: '一眼看见整页线索' },
] as const;
onMounted(() => {
  try {
    const saved = localStorage.getItem('blackstar-archive-view');
    if (saved === 'timeline' || saved === 'index') archiveView.value = saved;
  } catch { /* local preferences are optional */ }
});
const setArchiveView = (view: ArchiveView) => {
  archiveView.value = view;
  try { localStorage.setItem('blackstar-archive-view', view); } catch { /* local preferences are optional */ }
};
const pageFocusKey = ref('');
let pageFocusOrigin: Element | null = null;
let focusSuccessfulTurn = false;
const { data: archive, status, error, refresh } = await useAsyncData<ArchiveState>(
  'archive-ledger',
  async (_, { signal }) => {
    const key = requestKey.value;
    const page = await $fetch<PublicArchivePage>('/api/archive', { query: options.value, signal, retry: 0 });
    return { ...page, requestKey: key };
  },
);
if (import.meta.server && error.value) setResponseStatus(503);
watch(requestKey, (key) => {
  if (pageFocusKey.value !== key) pageFocusKey.value = '';
  void refresh({ dedupe: 'cancel' });
});
const ready = computed(() => !retrying.value && status.value === 'success' && archive.value?.requestKey === requestKey.value);
const failed = computed(() => retrying.value || status.value === 'error');
const loading = computed(() => status.value === 'pending');
// Years depend only on kind, so a year/page turn can keep its focused stamp
// and truthful year counts while awaiting the next page.
const yearFacets = computed(() => status.value !== 'error' && archive.value?.options.kind === options.value.kind ? archive.value.years : []);
const effective = computed(() => ready.value && archive.value ? archive.value.options : options.value);
const offset = computed(() => ((archive.value?.page || 1) - 1) * ARCHIVE_PAGE_SIZE);
const chapters = computed(() => {
  const years = new Map<string, Array<ArchiveEntry & { position: number }>>();
  if (!ready.value) return [];
  for (const entry of entries.value) {
    const year = entry.date.slice(0, 4);
    if (!years.has(year)) years.set(year, []);
    years.get(year)!.push(entry);
  }
  return [...years.entries()];
});
const entries = computed<Array<ArchiveEntry & { position: number }>>(() => ready.value
  ? (archive.value?.items || []).map((entry, index) => ({ ...entry, position: offset.value + index + 1 }))
  : []);
const filters = [
  { kind: 'all', label: '全部胶囊', mark: '✦' },
  { kind: 'article', label: '长文', mark: '▤' },
  { kind: 'glint', label: '微光', mark: '✧' },
] as const;
const location = (next: Partial<ArchiveOptions> = {}) => archiveLocation({ ...effective.value, page: 1, ...next });
const followTurn = (event: MouseEvent, next: Partial<ArchiveOptions>, focusOnSuccess = false) => {
  if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const key = JSON.stringify({ ...effective.value, page: 1, ...next });
  if (key === requestKey.value) return;
  pageFocusKey.value = key;
  pageFocusOrigin = document.activeElement;
  focusSuccessfulTurn = focusOnSuccess;
};
// Pagination removes its source link while loading. Restore the reader's place
// only when they have not moved focus to another control in the meantime.
watch([status, ready, archive], async () => {
  const key = pageFocusKey.value;
  if (!key || key !== requestKey.value || loading.value || !['success', 'error'].includes(status.value)) return;
  if (status.value === 'success' && !ready.value) return;
  pageFocusKey.value = '';
  if (status.value === 'success' && !focusSuccessfulTurn) return;
  await nextTick();
  if (key !== requestKey.value) return;
  const active = document.activeElement;
  if (active && active !== document.body && active !== document.documentElement && active !== pageFocusOrigin) return;
  const target = failed.value ? retryButton.value : statusRegion.value;
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}, { flush: 'post' });
const retryArchive = async () => {
  if (loading.value || retrying.value) return;
  retrying.value = true;
  try {
    await refresh({ dedupe: 'cancel' });
  } finally {
    const restore = status.value === 'success' && document.activeElement === retryButton.value;
    retrying.value = false;
    if (restore) {
      await nextTick();
      statusRegion.value?.focus({ preventScroll: true });
    }
  }
};
const dateLabel = (value: string) => `${Number(value.slice(5, 7))} 月 ${Number(value.slice(8, 10))} 日`;
const canonicalPath = computed(() => router.resolve(archiveLocation(effective.value)).href);
const title = computed(() => `${options.value.year ? `${options.value.year} 年 · ` : ''}时光档案${effective.value.page > 1 ? ` · 第 ${effective.value.page} 页` : ''} | ${siteConfig.name}`);
const description = '长文是折起来的一页，微光是夹在页角的一束光。按年份与类型翻阅生活倒影的时间胶囊册，把喜欢的一页留给未来。';
const runtime = useRuntimeConfig();
const requestUrl = useRequestURL();
const origin = String(runtime.public.siteUrl || requestUrl.origin);
const absolute = (path: string) => new URL(path, origin).toString();
usePageSeo({
  path: canonicalPath, title, description,
  jsonLd: () => ready.value && archive.value ? {
    '@context': 'https://schema.org', '@type': 'CollectionPage',
    name: title.value, description, url: absolute(canonicalPath.value), inLanguage: siteConfig.locale,
    isPartOf: { '@type': 'WebSite', name: siteConfig.name, url: absolute('/') },
    mainEntity: {
      '@type': 'ItemList', numberOfItems: archive.value.items.length,
      itemListElement: archive.value.items.map((entry, index) => ({
        '@type': 'ListItem', position: offset.value + index + 1, name: entry.title, url: absolute(entry.path),
      })),
    },
  } : undefined,
});
useSeoMeta({ robots: () => !ready.value || !archive.value?.total || options.value.kind !== 'all' || options.value.year ? 'noindex, follow' : 'index, follow' });
</script>

<template>
  <MigrationPage title="时光档案" description="长文是折起来的一页，微光是夹在页角的一束光。">
    <div class="timeline">
      <div class="timeline__intro">
        <div><span class="timeline__eyebrow">BLACKSTAR · TIME CAPSULES</span><h2>把日子，轻轻收好。</h2><p>挑一枚年份邮戳，打开那一年的小小宇宙。</p></div>
        <span class="timeline__postmark" aria-hidden="true"><span>时光保管处</span><b>✧</b><small>妥善珍藏</small></span>
      </div>
      <nav class="timeline__filters" aria-label="筛选档案类型">
        <NuxtLink v-for="filter in filters" :key="filter.kind" :to="location({ kind: filter.kind })" :aria-current="options.kind === filter.kind ? 'page' : undefined" :class="{ 'is-active': options.kind === filter.kind }">
          <span aria-hidden="true">{{ filter.mark }}</span> {{ filter.label }} <small v-if="ready && archive">{{ archive.counts[filter.kind] }}</small>
        </NuxtLink>
      </nav>
      <nav class="timeline__years" aria-label="按年份翻阅">
        <NuxtLink :to="location({ year: '' })" :aria-current="!options.year ? 'page' : undefined">所有年份</NuxtLink>
        <NuxtLink v-for="year in yearFacets" :key="year.year" :to="location({ year: year.year })" :aria-current="options.year === year.year ? 'page' : undefined" @click="followTurn($event, { year: year.year })"><span>{{ year.year }}</span><small>{{ year.count }} 则</small></NuxtLink>
        <span v-if="options.year && !yearFacets.some(year => year.year === options.year)" class="timeline__missing-year">{{ options.year }} 年</span>
      </nav>
      <div class="timeline__reading-tools">
        <span class="timeline__reading-label">阅读方式</span>
        <div class="timeline__view-switch" role="group" aria-label="选择档案阅读方式">
          <button v-for="view in archiveViewOptions" :key="view.value" type="button" :aria-pressed="archiveView === view.value" :title="view.hint" @click="setArchiveView(view.value)">
            <span aria-hidden="true">{{ view.mark }}</span><span>{{ view.label }}</span>
          </button>
        </div>
      </div>
      <div :class="{ 'archive-error': failed }">
        <div id="archive-status" ref="statusRegion" class="timeline__summary" role="status" aria-live="polite" aria-atomic="true" tabindex="-1">
          <template v-if="failed"><span class="timeline__cloud" aria-hidden="true">☁</span><strong>时光邮袋暂时迷路了</strong><p>{{ retrying ? '正在重新找回这一页…' : '这次没能打开档案，稍等片刻，再试一次吧。' }}</p></template>
          <p v-else-if="loading || !ready">正在轻轻展开这一页…</p>
          <p v-else-if="archive"><span aria-hidden="true">⌛</span> {{ options.year ? `${options.year} 年` : '已封存' }} <strong>{{ archive.counts.all }}</strong> 颗时间胶囊<span v-if="archive.counts.all"> · {{ archive.counts.article }} 篇故事 · {{ archive.counts.glint }} 束微光</span><span v-if="options.kind !== 'all'" class="timeline__page-note">当前筛选 {{ archive.total }} 则</span><span v-if="archive.totalPages > 1" class="timeline__page-note">第 {{ archive.page }} / {{ archive.totalPages }} 页</span></p>
        </div>
        <form v-if="failed" method="get" action="/archive" @submit.prevent="retryArchive">
          <input v-if="options.kind !== 'all'" type="hidden" name="kind" :value="options.kind" />
          <input v-if="options.year" type="hidden" name="year" :value="options.year" />
          <input v-if="options.page > 1" type="hidden" name="page" :value="options.page" />
          <button ref="retryButton" type="submit" :aria-disabled="retrying"><span aria-hidden="true">↻</span> {{ retrying ? '找回中…' : '再试一次' }}</button>
        </form>
      </div>
      <div :aria-busy="loading">
        <Transition name="archive-view" mode="out-in">
        <div v-if="ready && archiveView === 'timeline'" :key="'timeline-' + archive?.requestKey" class="timeline__chapter">
          <section v-for="[year, items] in chapters" :key="year" class="timeline__year" :aria-label="`${year} 年的时间胶囊`">
            <header class="timeline__year-head"><h2>{{ year }}</h2><span class="timeline__year-pill">本页 {{ items.length }} 则</span><span class="timeline__year-line" aria-hidden="true"></span></header>
            <ol class="timeline__list">
              <li v-for="entry in items" :key="entry.key" class="timeline__row" :class="`is-${entry.kind}`">
                <span class="timeline__spine" aria-hidden="true"></span>
                <NuxtLink :to="entry.path" class="timeline__item">
                  <span class="timeline__dot" aria-hidden="true"><b>{{ entry.emoji }}</b></span>
                  <span class="timeline__body">
                    <span class="timeline__title-line"><strong>{{ entry.title }}</strong><em class="timeline__kind">{{ entry.kind === 'glint' ? '微光' : '长文' }}</em></span>
                    <span class="timeline__meta"><time :datetime="entry.date">{{ dateLabel(entry.date) }}</time><template v-if="entry.category"><span aria-hidden="true">·</span><span>{{ entry.category }}</span></template><template v-if="entry.minutes"><span aria-hidden="true">·</span><span>{{ entry.minutes }} 分钟</span></template></span>
                    <span class="timeline__blurb">{{ entry.summary }}</span>
                  </span>
                  <span class="timeline__index" aria-hidden="true">{{ String(entry.position).padStart(2, '0') }}</span>
                </NuxtLink>
              </li>
            </ol>
          </section>
          <div v-if="!chapters.length" class="timeline__empty"><span aria-hidden="true">✧ ︶ ✧</span><h2>这一格，留给未来的故事</h2><p>这里还没有时间胶囊。换一枚邮戳，也许会遇见喜欢的日子。</p><NuxtLink to="/archive">翻翻全部档案 <span aria-hidden="true">↗</span></NuxtLink></div>
        </div>
        <div v-else-if="ready" :key="'index-' + archive?.requestKey" class="archive-index" aria-label="纸页索引">
          <div class="archive-index__header"><span>THE LITTLE INDEX</span><small>把这一页的线索摊开来看</small></div>
          <ol class="archive-index__grid">
            <li v-for="(entry, index) in entries" :key="entry.key" class="archive-index__card" :class="'is-' + entry.kind" :style="{ '--archive-card-delay': (Math.min(12, index) * 35) + 'ms' }">
              <NuxtLink :to="entry.path" class="archive-index__item">
                <span class="archive-index__top"><span class="archive-index__emoji" aria-hidden="true">{{ entry.emoji }}</span><span class="archive-index__number">{{ String(entry.position).padStart(2, '0') }}</span></span>
                <span class="archive-index__kind">{{ entry.kind === 'glint' ? '微光' : '长文' }}</span>
                <strong>{{ entry.title }}</strong>
                <span class="archive-index__meta"><time :datetime="entry.date">{{ dateLabel(entry.date) }}</time><template v-if="entry.category"> · {{ entry.category }}</template></span>
                <span class="archive-index__summary">{{ entry.summary }}</span>
                <span class="archive-index__arrow" aria-hidden="true">↗</span>
              </NuxtLink>
            </li>
          </ol>
          <div v-if="!entries.length" class="timeline__empty"><span aria-hidden="true">✧ ︶ ✧</span><h2>这一格，留给未来的故事</h2><p>这里还没有时间胶囊。换一枚邮戳，也许会遇见喜欢的日子。</p><NuxtLink to="/archive">翻翻全部档案 <span aria-hidden="true">↗</span></NuxtLink></div>
        </div>
        </Transition>
      </div>
      <section v-if="ready && archive?.total" class="archive-pager" aria-label="时间胶囊册">
        <div class="archive-pager__receipt"><span aria-hidden="true">▤</span><p><strong>{{ archive.totalPages > 1 ? '日子有很多页，慢慢翻就好。' : '这一页，装着这些小小的日子。' }}</strong><small>第 {{ offset + 1 }}—{{ Math.min(offset + archive.pageSize, archive.total) }} 则 · 共 {{ archive.total }} 则</small></p><span class="archive-pager__number">{{ archive.page }}<small> / {{ archive.totalPages }}</small></span></div>
        <nav v-if="archive.totalPages > 1" aria-label="档案分页">
          <NuxtLink v-if="archive.page > 1" :to="location({ page: archive.page - 1 })" rel="prev" @click="followTurn($event, { page: archive.page - 1 }, true)"><span aria-hidden="true">←</span> 上一页日子</NuxtLink><span v-else class="archive-pager__edge">从这一页开始</span>
          <span class="archive-pager__thread" aria-hidden="true">· · ✦ · ·</span>
          <NuxtLink v-if="archive.page < archive.totalPages" :to="location({ page: archive.page + 1 })" rel="next" @click="followTurn($event, { page: archive.page + 1 }, true)">下一页日子 <span aria-hidden="true">→</span></NuxtLink><span v-else class="archive-pager__edge">这一册翻完啦</span>
        </nav>
      </section>
      <p class="timeline__footnote">把这一页的地址收好，下次就从这里继续。<span aria-hidden="true">✦</span></p>
    </div>
  </MigrationPage>
</template>

<style scoped>
.timeline { display: grid; gap: 1.25rem; }
.timeline__intro { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: .15rem 0 1rem; border-bottom: 1px dashed var(--bs-border-accent); }
.timeline__eyebrow { color: var(--bs-ink-muted); font-size: .6rem; letter-spacing: .14em; }
.timeline__intro h2 { margin: .35rem 0 .25rem; color: var(--bs-ink); font-size: clamp(1.2rem, 3vw, 1.6rem); font-weight: 500; }
.timeline__intro p { margin: 0; color: var(--bs-ink-soft); font-size: .8rem; }
.timeline__postmark { display: grid; place-content: center; flex: 0 0 5.4rem; width: 5.4rem; height: 5.4rem; border: 1px dashed var(--bs-accent-ink); outline: 1px solid var(--bs-border-accent); outline-offset: -5px; border-radius: 50%; color: var(--bs-accent-ink); background: var(--bs-tint-pink); text-align: center; transform: rotate(11deg); animation: archive-stamp 450ms var(--bs-ease-pop) both; }
.timeline__postmark > span { font-size: .65rem; letter-spacing: .08em; }
.timeline__postmark b { font-size: 1.55rem; line-height: 1.2; font-weight: 400; }
.timeline__postmark small { font-size: .55rem; letter-spacing: .2em; }
.timeline__filters { display: inline-flex; gap: .2rem; justify-self: start; max-width: 100%; padding: .2rem; border: 1px solid var(--bs-border); border-radius: 999px; background: var(--bs-surface-soft); }
.timeline__filters a { display: inline-flex; gap: .3rem; align-items: center; justify-content: center; min-height: 44px; padding: .25rem .6rem; border: 1px solid transparent; border-radius: 999px; color: var(--bs-ink-soft); font-size: .78rem; text-decoration: none; transition: transform var(--bs-dur-quick) var(--bs-ease-pop), background var(--bs-dur-quick); }
.timeline__filters a.is-active { border-color: var(--bs-border-accent); background: var(--bs-tint-yellow); color: var(--bs-ink); box-shadow: 1.5px 1.5px 0 var(--bs-ink-line); }
.timeline__filters small { padding: .02rem .3rem; border-radius: 999px; background: var(--bs-tint-lilac); color: var(--bs-ink-soft); font-size: .65rem; }
.timeline__years { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.timeline__years a { display: inline-flex; align-items: center; justify-content: center; gap: .45rem; min-height: 44px; padding: .3rem .65rem; border: 1px dashed var(--bs-border-accent); border-radius: .35rem; background: var(--bs-paper); color: var(--bs-ink-soft); font-size: .82rem; text-decoration: none; transition: transform var(--bs-dur-quick) var(--bs-ease-pop), background var(--bs-dur-quick); }
.timeline__years a[aria-current] { border-style: solid; background: var(--bs-tint-lilac); color: var(--bs-ink); box-shadow: 2px 2px 0 var(--bs-ink-line); transform: rotate(-2deg); }
.timeline__years small, .timeline__missing-year { color: var(--bs-ink-muted); font-size: .68rem; }
.timeline__filters a:hover, .timeline__years a:hover { transform: translateY(-2px) rotate(-2deg); background: var(--bs-tint-yellow); }
.timeline__reading-tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .55rem; padding: .55rem .65rem; border: 1px dashed var(--bs-border-accent); border-radius: .8rem; background: var(--bs-surface-soft); }
.timeline__reading-label { color: var(--bs-ink-muted); font-size: .7rem; letter-spacing: .08em; }
.timeline__view-switch { display: inline-flex; gap: .2rem; padding: .18rem; border: 1px solid var(--bs-border); border-radius: 999px; background: var(--bs-paper); }
.timeline__view-switch button { display: inline-flex; align-items: center; gap: .3rem; min-height: 44px; padding: .25rem .65rem; border: 1px solid transparent; border-radius: 999px; background: transparent; color: var(--bs-ink-soft); font: inherit; font-size: .72rem; cursor: pointer; transition: transform var(--bs-dur-quick) var(--bs-ease-pop), background var(--bs-dur-quick) ease, color var(--bs-dur-quick) ease; }
.timeline__view-switch button:hover { color: var(--bs-ink); transform: translateY(-1px); }
.timeline__view-switch button[aria-pressed='true'] { border-color: var(--bs-border-accent); background: var(--bs-tint-yellow); color: var(--bs-ink); box-shadow: 1px 1px 0 var(--bs-ink-line); }
.archive-index { display: grid; gap: .9rem; padding: .75rem; border: 1px solid var(--bs-border); border-radius: 1.1rem; background: repeating-linear-gradient(0deg, transparent 0 27px, rgba(185,167,255,.1) 27px 28px), var(--bs-paper-strong); animation: archive-index-in 420ms var(--bs-ease-soft) both; }
.archive-index__header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: .5rem; padding: .1rem .2rem .55rem; border-bottom: 1px dashed var(--bs-border-accent); color: var(--bs-accent-ink); font-size: .63rem; letter-spacing: .16em; }
.archive-index__header small { color: var(--bs-ink-muted); font-size: .68rem; letter-spacing: 0; }
.archive-index__grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .7rem; margin: 0; padding: 0; list-style: none; }
.archive-index__card { min-width: 0; animation: archive-card-in 420ms var(--bs-ease-pop) var(--archive-card-delay) both; }
.archive-index__item { position: relative; display: grid; align-content: start; min-height: 13.5rem; gap: .35rem; padding: .8rem .75rem .9rem; border: 1px solid var(--bs-border-accent); border-radius: .35rem .9rem .55rem .7rem; background: var(--bs-paper); color: var(--bs-ink-body); text-decoration: none; box-shadow: 3px 4px 0 rgba(185,167,255,.18); transform: rotate(-.65deg); transition: transform var(--bs-dur-base) var(--bs-ease-pop), box-shadow var(--bs-dur-base) ease, background var(--bs-dur-base) ease; }
.archive-index__card:nth-child(3n + 2) .archive-index__item { transform: rotate(.75deg); }
.archive-index__card:nth-child(3n) .archive-index__item { transform: rotate(-1.1deg); }
.archive-index__item:hover { z-index: 1; background: var(--bs-surface-strong); box-shadow: 6px 8px 0 rgba(255,143,179,.2); transform: translateY(-5px) rotate(0deg); }
.archive-index__top { display: flex; align-items: center; justify-content: space-between; gap: .4rem; }
.archive-index__emoji { display: grid; place-items: center; width: 2rem; height: 2rem; border: 1px solid var(--bs-border-accent); border-radius: .65rem; background: var(--bs-tint-yellow); font-size: .95rem; transform: rotate(-5deg); }
.archive-index__card.is-glint .archive-index__emoji { background: var(--bs-tint-pink); }
.archive-index__number { color: var(--bs-ink-faint); font-size: .66rem; font-variant-numeric: tabular-nums; }
.archive-index__kind { width: fit-content; padding: .1rem .35rem; border: 1px dashed var(--bs-border-accent); border-radius: 999px; color: var(--bs-accent-ink); font-size: .61rem; }
.archive-index__card.is-glint .archive-index__kind { background: var(--bs-tint-yellow); }
.archive-index__item strong { display: -webkit-box; overflow: hidden; color: var(--bs-ink); font-size: .86rem; line-height: 1.55; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.archive-index__meta { overflow: hidden; color: var(--bs-ink-muted); font-size: .67rem; text-overflow: ellipsis; white-space: nowrap; }
.archive-index__summary { display: -webkit-box; overflow: hidden; margin-top: .15rem; color: var(--bs-ink-soft); font-size: .73rem; line-height: 1.65; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.archive-index__arrow { align-self: end; margin-top: auto; color: var(--bs-accent-ink); font-size: .8rem; text-align: right; transition: transform var(--bs-dur-quick) ease; }
.archive-index__item:hover .archive-index__arrow { transform: translate(2px, -2px); }
.archive-view-enter-active, .archive-view-leave-active { transition: opacity var(--bs-dur-mid) ease, transform var(--bs-dur-mid) var(--bs-ease-pop); }
.archive-view-enter-from { opacity: 0; transform: translateY(8px) rotate(.3deg); }
.archive-view-leave-to { opacity: 0; transform: translateY(-5px) rotate(-.2deg); }
.timeline a:focus-visible, .timeline button:focus-visible { outline: 3px solid var(--bs-link); outline-offset: 3px; }
.timeline__summary { scroll-margin-top: 6rem; color: var(--bs-ink-muted); font-size: .8rem; }
.timeline__summary:focus { outline: none; }
.timeline__summary p { margin: 0; }
.timeline__summary strong { color: var(--bs-ink-body); font-weight: 500; }
.timeline__page-note { display: inline-block; margin-left: .7rem; padding-left: .7rem; border-left: 1px solid var(--bs-border-accent); white-space: nowrap; }
.timeline__chapter { display: grid; gap: 1.65rem; transform-origin: 0 0; animation: archive-unfold 450ms var(--bs-ease-soft) both; }
.timeline__year-head { display: flex; align-items: center; gap: .6rem; }
.timeline__year h2 { margin: 0; color: var(--bs-ink); font-size: 1.65rem; letter-spacing: .02em; }
.timeline__year-pill { padding: .12rem .55rem; border-radius: 999px; background: var(--bs-tint-pink); color: var(--bs-accent-ink); font-size: .7rem; }
.timeline__year-line { flex: 1; height: 1px; background: linear-gradient(90deg, var(--bs-border-accent), transparent); }
.timeline__list { display: grid; gap: .5rem; margin: .85rem 0 0; padding: 0; list-style: none; }
.timeline__row { position: relative; padding-left: 2.4rem; }
.timeline__spine { position: absolute; top: 0; bottom: -.5rem; left: 1rem; width: 2px; background: linear-gradient(180deg, var(--bs-pink), var(--bs-lilac)); opacity: .4; }
.timeline__row:first-child .timeline__spine { top: 1rem; }
.timeline__row:last-child .timeline__spine { bottom: auto; height: 1rem; }
.timeline__item { position: relative; display: flex; gap: .8rem; align-items: center; padding: .7rem .9rem; border-left: 2px solid var(--bs-lilac); border-radius: .3rem .95rem .95rem .3rem; background: var(--bs-surface-soft); color: var(--bs-ink-body); text-decoration: none; transition: transform var(--bs-dur-base) var(--bs-ease-pop), background var(--bs-dur-base); }
.timeline__row.is-glint .timeline__item { border: 1px dashed var(--bs-border-accent); border-left: 2px solid var(--bs-yellow); background: transparent; }
.timeline__item:hover { background: var(--bs-surface-strong); transform: translateX(4px); }
.timeline__dot { position: absolute; left: -1.55rem; display: grid; place-items: center; width: 1.6rem; height: 1.6rem; border-radius: 50%; background: var(--bs-tint-lilac); box-shadow: 0 0 0 4px var(--bs-paper), 0 4px 12px var(--bs-hairline); transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.is-glint .timeline__dot { background: var(--bs-tint-yellow); }
.timeline__dot b { font-size: .8rem; line-height: 1; }
.timeline__item:hover .timeline__dot { transform: scale(1.15) rotate(-8deg); }
.timeline__body { display: grid; flex: 1; gap: .2rem; min-width: 0; }
.timeline__body strong { color: var(--bs-ink); font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
.timeline__title-line { display: flex; flex-wrap: wrap; align-items: baseline; gap: .4rem; }
.timeline__kind { padding: .02rem .38rem; border: 1px dashed var(--bs-border-accent); border-radius: 999px; color: var(--bs-accent-ink); font-size: .62rem; font-style: normal; white-space: nowrap; }
.timeline__row.is-glint .timeline__kind { background: var(--bs-tint-yellow); }
.timeline__meta { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem; color: var(--bs-ink-muted); font-size: .76rem; }
.timeline__blurb { overflow: hidden; color: var(--bs-ink-soft); font-size: .78rem; line-height: 1.65; text-overflow: ellipsis; white-space: nowrap; }
.timeline__index { flex: 0 0 auto; color: var(--bs-ink-faint); font-size: .72rem; font-variant-numeric: tabular-nums; }
.timeline__empty { padding: 1.5rem .4rem; text-align: center; color: var(--bs-ink-soft); }
.timeline__empty > span { color: var(--bs-accent-ink); font-size: 1.7rem; }
.timeline__empty h2 { margin: .6rem 0 .4rem; color: var(--bs-ink-body); font-size: 1.1rem; font-weight: 500; }
.timeline__empty p { font-size: .85rem; }
.timeline__empty a, .archive-error button { display: inline-flex; gap: .4rem; align-items: center; justify-content: center; min-height: 44px; padding: .4rem .8rem; border: 1px solid var(--bs-border-accent); border-radius: .45rem; background: var(--bs-paper); color: var(--bs-ink-body); font: inherit; font-size: .82rem; text-decoration: none; cursor: pointer; }
.archive-error { padding: 1.2rem; border: 1px dashed var(--bs-border-accent); border-radius: .7rem; background: var(--bs-tint-yellow); }
.archive-error p { margin: .3rem 0 .8rem; }
.timeline__cloud { display: inline-block; margin-right: .4rem; color: var(--bs-accent-ink); font-size: 1.2rem; }
.archive-pager { position: relative; margin-bottom: .3rem; border: 1px solid var(--bs-border-accent); border-radius: .35rem .35rem .8rem .8rem; background: var(--bs-paper-strong); box-shadow: 0 4px 0 -1px var(--bs-paper), 0 5px 0 -1px var(--bs-border-accent); }
.archive-pager__receipt { display: flex; align-items: center; gap: .7rem; padding: .9rem; }
.archive-pager__receipt > span:first-child { color: var(--bs-accent-ink); font-size: 1.6rem; transform: rotate(-8deg); }
.archive-pager__receipt p { display: grid; gap: .15rem; margin: 0; min-width: 0; line-height: 1.6; }
.archive-pager__receipt strong { color: var(--bs-ink-body); font-size: .8rem; font-weight: 500; }
.archive-pager__receipt small { color: var(--bs-ink-muted); font-size: .7rem; }
.archive-pager__number { flex: 0 0 auto; margin-left: auto; padding-left: .65rem; border-left: 1px dashed var(--bs-border-accent); color: var(--bs-ink); font-size: 1.5rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
.archive-pager nav { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: .5rem; padding: .5rem; border-top: 1px dashed var(--bs-border-accent); }
.archive-pager a { display: flex; gap: .35rem; align-items: center; justify-content: center; min-height: 44px; padding: .3rem; border: 1px solid var(--bs-hairline); border-radius: .35rem; background: var(--bs-paper); color: var(--bs-ink-body); font-size: .8rem; text-decoration: none; transition: transform var(--bs-dur-quick) var(--bs-ease-pop), background var(--bs-dur-quick); }
.archive-pager a:hover { transform: translateY(-2px) rotate(-1deg); background: var(--bs-tint-yellow); }
.archive-pager a[rel=next]:hover { transform: translateY(-2px) rotate(1deg); }
.archive-pager__edge, .archive-pager__thread { color: var(--bs-ink-muted); font-size: .7rem; text-align: center; }
.timeline__footnote { display: flex; gap: .5rem; align-items: center; justify-content: center; margin: 0; color: var(--bs-ink-muted); font-size: .7rem; text-align: center; }
.timeline__footnote span { color: var(--bs-accent-ink); }
@keyframes archive-unfold { from { opacity: .25; transform: translateY(7px) rotateX(2deg); } to { opacity: 1; transform: none; } }
@keyframes archive-stamp { from { opacity: .25; transform: scale(1.12) rotate(17deg); } to { opacity: 1; transform: rotate(11deg); } }
@keyframes archive-index-in { from { opacity: .2; transform: translateY(8px) rotateX(1deg); } to { opacity: 1; transform: none; } }
@keyframes archive-card-in { from { opacity: 0; transform: translateY(9px) rotate(0deg) scale(.98); } to { opacity: 1; } }
@media (max-width: 640px) {
  .timeline__intro { gap: .65rem; }
  .timeline__postmark { flex-basis: 4.4rem; width: 4.4rem; height: 4.4rem; }
  .timeline__postmark > span { font-size: .56rem; }
  .timeline__postmark small { font-size: .5rem; }
  .timeline__row { padding-left: 2rem; }
  .timeline__item { padding: .65rem .7rem; }
  .timeline__index { display: none; }
  .timeline__blurb { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; white-space: normal; overflow-wrap: anywhere; }
  .timeline__intro p { max-width: 15rem; }
  .timeline__filters a { gap: .2rem; padding-inline: .4rem; font-size: .73rem; }
  .timeline__reading-tools { align-items: flex-start; flex-direction: column; }
  .timeline__view-switch { width: 100%; }
  .timeline__view-switch button { flex: 1; justify-content: center; }
  .archive-index { padding: .55rem; }
  .archive-index__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .55rem; }
  .archive-index__item { min-height: 12.5rem; padding: .65rem .6rem .75rem; }
  .archive-pager__receipt { gap: .5rem; padding: .75rem; }
}
@media (max-width: 360px) { .timeline__filters a > span { display: none; } .timeline__eyebrow { font-size: .53rem; letter-spacing: .07em; } .archive-pager__thread { display: none; } .archive-pager nav { grid-template-columns: 1fr 1fr; } .archive-index__grid { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .timeline__chapter, .timeline__postmark, .archive-index, .archive-index__card { animation: none; } .timeline__item, .timeline__dot, .timeline__filters a, .timeline__view-switch button, .archive-pager a, .archive-index__item, .archive-index__arrow { transition: none; } .timeline__item:hover, .timeline__item:hover .timeline__dot, .timeline__filters a:hover, .timeline__years a:hover, .archive-pager a:hover, .archive-index__item:hover { transform: none; } }
html.bs-reduced-motion .timeline__chapter, html.bs-reduced-motion .timeline__postmark { animation: none; }
html.bs-reduced-motion .archive-index, html.bs-reduced-motion .archive-index__card { animation: none; }
html.bs-reduced-motion .timeline__item, html.bs-reduced-motion .timeline__dot, html.bs-reduced-motion .timeline__filters a, html.bs-reduced-motion .timeline__view-switch button, html.bs-reduced-motion .archive-pager a, html.bs-reduced-motion .archive-index__item, html.bs-reduced-motion .archive-index__arrow { transition: none; }
html.bs-reduced-motion .timeline__item:hover, html.bs-reduced-motion .timeline__item:hover .timeline__dot, html.bs-reduced-motion .timeline__filters a:hover, html.bs-reduced-motion .timeline__years a:hover, html.bs-reduced-motion .archive-pager a:hover, html.bs-reduced-motion .archive-index__item:hover { transform: none; }
</style>
