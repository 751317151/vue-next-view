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
const nuxtApp = useNuxtApp();
let earlyViewChoice = false;
const archiveViewOptions = [
  { value: 'timeline', label: '时间线', mark: '⌁', hint: '顺着日子慢慢走' },
  { value: 'index', label: '纸页索引', mark: '▦', hint: '一眼看见整页线索' },
] as const;
// A tiny SSR-only listener records native use, including index → timeline.
useHead({ script: import.meta.server ? [{
  key: 'archive-view-early',
  innerHTML: '(function(){var pick=function(e){if(e.target instanceof HTMLInputElement&&e.target.name==="archive-view")document.documentElement.dataset.archiveViewChosen="1";};document.addEventListener("change",pick);window.__bsArchiveViewStop=function(){document.removeEventListener("change",pick);};})();',
}] : [] });
const releaseEarlyView = () => {
  const boot = window as Window & { __bsArchiveViewStop?: () => void };
  boot.__bsArchiveViewStop?.();
  delete boot.__bsArchiveViewStop;
  delete document.documentElement.dataset.archiveViewChosen;
};
onBeforeMount(() => {
  if (!nuxtApp.isHydrating) return;
  earlyViewChoice = document.documentElement.dataset.archiveViewChosen === '1';
  const selected = document.querySelector<HTMLInputElement>('input[name="archive-view"]:checked')?.value;
  if (selected === 'timeline' || selected === 'index') archiveView.value = selected;
  releaseEarlyView();
});
onMounted(() => {
  if (earlyViewChoice) { setArchiveView(archiveView.value); return; }
  try {
    const saved = localStorage.getItem('blackstar-archive-view');
    if (saved === 'timeline' || saved === 'index') archiveView.value = saved;
  } catch { /* local preferences are optional */ }
});
onBeforeUnmount(releaseEarlyView);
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
  { kind: 'all', label: '全部记录' },
  { kind: 'article', label: '文章' },
  { kind: 'glint', label: '短记' },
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
const title = computed(() => `${options.value.year ? `${options.value.year} 年 · ` : ''}文章归档${effective.value.page > 1 ? ` · 第 ${effective.value.page} 页` : ''} | ${siteConfig.name}`);
const description = '按年份和内容类型浏览生活倒影的文章与短记，查看发布日期、分类、阅读时长和摘要。';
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
  <section class="timeline">
    <header class="timeline__intro">
      <h1>文章归档</h1>
      <svg viewBox="0 0 184 96" class="timeline__postmark" fill="none" aria-hidden="true">
        <g transform="rotate(-9 139 48)">
          <path fill="#fff2c8" stroke="#a96c46" stroke-width="3" stroke-dasharray="4 4" d="M105 6h68v84h-68z"/>
          <path fill="#8bcbd3" d="M111 12h56v72h-56z"/>
          <circle cx="149" cy="30" r="11" fill="#ffe193"/>
          <path d="M111 57V44l13-8 9 4 7 10 11-5 16 4v10z" fill="#337485"/>
          <path d="M111 53h56v31h-56z" fill="#1e5268"/>
          <path d="M111 56h41m-14 4h15m-29 6h20m-6 4h16M115 78h17m8-2h27" stroke="#f4d89c" stroke-width="2"/>
          <path d="M113 28q6-2 9 3 2-6 8-7" stroke="#194555" stroke-width="1.7"/>
          <path d="m120 56 3-21h5l4 21z" fill="#fff7d8"/><path d="M121 48h9l-1-5h-7zm-1-13h11l-5-6z" fill="#cc5835"/>
        </g>
        <g stroke="currentColor" stroke-width="1.5" opacity=".9">
          <circle cx="85" cy="54" r="32"/><circle cx="85" cy="54" r="27" stroke-dasharray="2 3"/>
          <path d="M3 46q9-6 25-2t19 1M4 55q9-6 25-2t19 1M6 64q9-6 25-2t19 1"/>
          <path d="m68 52 33-13-9 28-8-11-16-4Zm14 3 19-16M84 56l-4 7-1-8" stroke-linejoin="round" stroke-width="2"/>
        </g>
      </svg>
    </header>
    <div class="timeline__tools">
      <nav class="timeline__filters" aria-label="筛选档案类型">
        <NuxtLink v-for="filter in filters" :key="filter.kind" :to="location({ kind: filter.kind })" :aria-current="options.kind === filter.kind ? 'page' : undefined" :class="{ 'is-active': options.kind === filter.kind }">
          {{ filter.label }} <small v-if="ready && archive">{{ archive.counts[filter.kind] }}</small>
        </NuxtLink>
      </nav>
      <nav class="timeline__years" aria-label="按年份翻阅">
        <NuxtLink :to="location({ year: '' })" :aria-current="!options.year ? 'page' : undefined">所有年份</NuxtLink>
        <NuxtLink v-for="year in yearFacets" :key="year.year" :to="location({ year: year.year })" :aria-current="options.year === year.year ? 'page' : undefined" @click="followTurn($event, { year: year.year })"><span>{{ year.year }}</span><small>{{ year.count }} 则</small></NuxtLink>
        <span v-if="options.year && !yearFacets.some(year => year.year === options.year)" class="timeline__missing-year">{{ options.year }} 年</span>
      </nav>
      <fieldset class="timeline__reading-tools" aria-describedby="archive-view-help">
        <legend class="timeline__sr">选择档案阅读方式</legend>
        <div class="timeline__view-switch">
          <span v-for="view in archiveViewOptions" :key="view.value">
            <input :id="'archive-view-' + view.value" v-model="archiveView" type="radio" name="archive-view" :value="view.value" :aria-label="view.label" @change="setArchiveView(view.value)">
            <label :for="'archive-view-' + view.value" :title="view.hint"><span aria-hidden="true">{{ view.mark }}</span><span>{{ view.label }}</span></label>
          </span>
        </div>
        <small id="archive-view-help">按日期读，或翻一页索引。</small>
      </fieldset>
    </div>
    <div :class="{ 'archive-error': failed }">
      <div id="archive-status" ref="statusRegion" class="timeline__summary" role="status" aria-live="polite" aria-atomic="true" tabindex="-1">
        <template v-if="failed"><span class="timeline__cloud" aria-hidden="true">☁</span><strong>归档加载失败</strong><p>{{ retrying ? '正在重试当前筛选…' : '这次没有取到记录，请稍后再试。' }}</p></template>
        <p v-else-if="loading || !ready">正在加载归档…</p>
        <p v-else-if="archive">{{ options.year ? `${options.year} 年` : '全部年份' }} <strong>{{ archive.counts.all }}</strong> 条记录<span v-if="archive.counts.all"> · {{ archive.counts.article }} 篇文章 · {{ archive.counts.glint }} 条短记</span><span v-if="options.kind !== 'all'" class="timeline__page-note">当前筛选 {{ archive.total }} 条</span><span v-if="archive.totalPages > 1" class="timeline__page-note">第 {{ archive.page }} / {{ archive.totalPages }} 页</span></p>
      </div>
      <form v-if="failed" method="get" action="/archive" @submit.prevent="retryArchive">
        <input v-if="options.kind !== 'all'" type="hidden" name="kind" :value="options.kind" />
        <input v-if="options.year" type="hidden" name="year" :value="options.year" />
        <input v-if="options.page > 1" type="hidden" name="page" :value="options.page" />
        <button ref="retryButton" type="submit" :aria-disabled="retrying"><span aria-hidden="true">↻</span> {{ retrying ? '找回中…' : '再试一次' }}</button>
      </form>
    </div>
    <div :aria-busy="loading">
      <div v-if="ready" :key="archive?.requestKey" class="timeline__chapter">
        <div class="archive-sheet__header"><span>纸页索引</span><small>第 {{ archive?.page }} 页</small></div>
        <section v-for="[year, items] in chapters" :key="year" class="timeline__year" :aria-label="`${year} 年的文章和短记`">
          <header class="timeline__year-head"><h2>{{ year }}</h2><span class="timeline__year-pill">{{ items.length }} 则</span><span class="timeline__year-line" aria-hidden="true"></span></header>
          <ol class="timeline__list">
            <li v-for="(entry, index) in items" :key="entry.key" class="timeline__row" :class="`is-${entry.kind}`" :style="{ '--archive-card-delay': Math.min(index, 8) * 25 + 'ms' }">
              <span class="timeline__spine" aria-hidden="true"></span>
              <NuxtLink :to="entry.path" class="timeline__item">
                <span class="timeline__dot" aria-hidden="true"><b>{{ entry.emoji }}</b></span>
                <span class="timeline__body">
                  <span class="timeline__title-line"><strong>{{ entry.title }}</strong><em class="timeline__kind">{{ entry.kind === 'glint' ? '短记' : '文章' }}</em></span>
                  <span class="timeline__meta"><time :datetime="entry.date">{{ dateLabel(entry.date) }}</time><template v-if="entry.category"><span aria-hidden="true">·</span><span>{{ entry.category }}</span></template><template v-if="entry.minutes"><span aria-hidden="true">·</span><span>{{ entry.minutes }} 分钟</span></template></span>
                  <span class="timeline__blurb">{{ entry.summary }}</span>
                </span>
                <span class="timeline__index" aria-hidden="true">{{ String(entry.position).padStart(2, '0') }}</span>
              </NuxtLink>
            </li>
          </ol>
        </section>
        <div v-if="!chapters.length" class="timeline__empty"><span aria-hidden="true">✧ ︶ ✧</span><h2>当前筛选没有记录</h2><p>换一个年份或内容类型，继续查找文章和短记。</p><NuxtLink to="/archive">清除筛选 <span aria-hidden="true">↗</span></NuxtLink></div>
      </div>
    </div>
    <section v-if="ready && archive?.total" class="archive-pager" aria-label="归档分页">
      <div class="archive-pager__receipt"><span aria-hidden="true">▤</span><p><strong>{{ archive.totalPages > 1 ? '按页浏览记录。' : '当前筛选只有这一页。' }}</strong><small>第 {{ offset + 1 }}—{{ Math.min(offset + archive.pageSize, archive.total) }} 条 · 共 {{ archive.total }} 条</small></p><span class="archive-pager__number">{{ archive.page }}<small> / {{ archive.totalPages }}</small></span></div>
      <nav v-if="archive.totalPages > 1" aria-label="档案分页">
        <NuxtLink v-if="archive.page > 1" :to="location({ page: archive.page - 1 })" rel="prev" @click="followTurn($event, { page: archive.page - 1 }, true)"><span aria-hidden="true">←</span> 上一页</NuxtLink><span v-else class="archive-pager__edge">第 1 页</span>
        <span class="archive-pager__thread" aria-hidden="true">· · ✦ · ·</span>
        <NuxtLink v-if="archive.page < archive.totalPages" :to="location({ page: archive.page + 1 })" rel="next" @click="followTurn($event, { page: archive.page + 1 }, true)">下一页 <span aria-hidden="true">→</span></NuxtLink><span v-else class="archive-pager__edge">最后一页</span>
      </nav>
    </section>
  </section>
</template>

<style scoped>
.timeline { --archive-columns: 3; max-width: 54rem; margin: auto; padding: clamp(.65rem,2vw,2rem) 0 5rem; color: var(--bs-ink-body); }
.timeline__intro { display: flex; align-items: center; justify-content: space-between; gap: .6rem; padding: .4rem .3rem 1.3rem 0; }
.timeline__intro h1 { margin: 0; color: var(--bs-ink); font: 600 clamp(2rem,4vw,3.2rem)/1.35 var(--bs-font-hand); letter-spacing: .04em; }
.timeline__postmark { width: clamp(6rem,22vw,10rem); flex: none; color: var(--bs-accent-ink); animation: archive-stamp .55s var(--bs-ease-pop) both; }
.timeline__tools { display: grid; grid-template-columns: minmax(0,1fr) auto; align-items: center; gap: .3rem 2rem; padding-block: .3rem; border-block: 1px solid var(--home-rule); }
.timeline__filters, .timeline__years, .timeline__view-switch { display: flex; align-items: center; flex-wrap: wrap; gap: 0 clamp(.75rem,3vw,1.65rem); }
.timeline__years { grid-column: 1; }
.timeline__tools a, .timeline__view-switch label { display: inline-flex; position: relative; align-items: center; justify-content: center; box-sizing: border-box; gap: .35rem; min-width: 44px; min-height: 44px; padding-inline: .1rem; font-size: 1rem; text-decoration: none; cursor: pointer; color: var(--bs-ink-soft); }
.timeline__tools a[aria-current], .timeline__view-switch input:checked + label { color: var(--bs-ink); font-weight: 600; }
.timeline__filters a::after, .timeline__view-switch label::after { content: ''; position: absolute; bottom: .25rem; left: 0; right: 0; height: .3rem; clip-path: polygon(0 60%, 34% 8%, 100% 45%, 79% 88%, 36% 70%, 0 100%); background: var(--home-pen); transform: scaleX(0); transform-origin: left; transition: transform .25s ease; }
.timeline__filters a[aria-current]::after, .timeline__view-switch input:checked + label::after { transform: scaleX(1); }
.timeline__tools a:hover, .timeline__view-switch label:hover { color: var(--bs-link-strong); }
.timeline__tools small, .timeline__missing-year { color: var(--bs-ink-muted); font-size: .79rem; font-variant-numeric: tabular-nums; font-weight: 400; }
.timeline__years a { font-size: .92rem; }
.timeline__years a[aria-current] { color: var(--bs-link-strong); text-decoration: underline; text-underline-offset: .38em; }
.timeline__reading-tools { grid-area: 1 / 2 / 3; min-width: 0; margin: 0; padding: 0; border: none; }
.timeline__sr, .timeline__view-switch input { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.timeline__reading-tools > small { display: block; text-align: right; margin-top: .55rem; font-size: .8rem; line-height: 1.65; }
.timeline__view-switch { gap: 1.1rem; }
.timeline__view-switch label { font-size: .93rem; }
.timeline__view-switch label > span:first-child { font-size: 1.15rem; }
.timeline__view-switch input:focus-visible + label, .timeline :is(a,button):focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }
.timeline__summary { margin: 1.25rem 0; scroll-margin-top: 6rem; color: var(--bs-ink-soft); font-size: .9rem; line-height: 1.7; }
.timeline__summary:focus { outline: none; }
.timeline__summary p { margin: 0; }
.timeline__summary strong { color: var(--bs-ink); font-weight: 500; }
.timeline__page-note { display: inline-block; margin-left: .7rem; padding-left: .7rem; border-left: 1px solid var(--home-rule); white-space: nowrap; }
.timeline__chapter { display: grid; gap: 2.4rem; transform-origin: 0 0; animation: archive-unfold 450ms var(--bs-ease-soft) both; }
.timeline__year { min-width: 0; }
.timeline__year-head { display: flex; align-items: baseline; gap: .8rem; }
.timeline__year h2 { margin: 0; color: var(--bs-ink); font: 600 clamp(1.65rem,3vw,2.15rem)/1.4 var(--bs-font-hand); }
.timeline__year-pill { color: var(--bs-accent-ink); font-size: .84rem; }
.timeline__year-line { flex: 1; height: 1px; background: var(--home-rule); }
.timeline__list { display: grid; margin: .55rem 0 0; padding: 0; list-style: none; }
.timeline__row { position: relative; min-width: 0; padding-left: 2.4rem; }
.timeline__spine { position: absolute; inset: 0 auto 0 .9rem; width: 1px; background: var(--home-rule); }
.timeline__row:first-child .timeline__spine { top: 2.2rem; }
.timeline__row:last-child .timeline__spine { bottom: auto; height: 2.2rem; }
.timeline__item { position: relative; display: flex; gap: .8rem; align-items: baseline; padding: 1.05rem .1rem 1.2rem .6rem; color: var(--bs-ink-body); text-decoration: none; }
.timeline__row + .timeline__row .timeline__item { border-top: 1px solid var(--bs-border); }
.timeline__dot { position: absolute; left: -2.35rem; top: 1.25rem; display: grid; place-items: center; width: 1.7rem; height: 1.7rem; background: var(--bs-page-bottom); transition: transform .28s var(--bs-ease-pop); }
.timeline__dot b { font-size: 1.07rem; line-height: 1; }
.timeline__item:hover .timeline__dot { transform: scale(1.14) rotate(-9deg); }
.timeline__body { display: grid; grid-template-columns: minmax(6.8rem,auto) minmax(0,1fr); flex: 1; gap: .34rem 1rem; min-width: 0; }
.timeline__title-line { display: flex; flex-wrap: wrap; align-items: baseline; gap: .2rem .85rem; grid-column: 2; }
.timeline__body strong { color: var(--bs-ink); font-size: 1.25rem; font-weight: 600; line-height: 1.55; overflow-wrap: anywhere; }
.timeline__item:is(:hover,:focus-visible) strong { color: var(--bs-link-strong); text-decoration: underline; text-decoration-color: var(--home-pen); text-underline-offset: .27em; }
.timeline__kind { color: var(--bs-accent-ink); font-size: .8rem; font-style: normal; white-space: nowrap; }
.is-article .timeline__kind { color: var(--bs-link); }
.timeline__meta { grid-row: 1 / 3; grid-column: 1; display: flex; flex-direction: column; align-items: flex-start; gap: .2rem; padding-top: .25rem; color: var(--bs-ink-muted); font-size: .84rem; line-height: 1.6; overflow-wrap: anywhere; }
.timeline__meta time { color: var(--bs-ink-body); font-size: .94rem; font-variant-numeric: tabular-nums; }
.timeline__meta [aria-hidden] { display: none; }
.timeline__blurb { grid-column: 2; color: var(--bs-ink-soft); font-size: .97rem; line-height: 1.8; overflow-wrap: anywhere; text-wrap: pretty; }
.timeline__index { flex: 0 0 auto; color: var(--bs-ink-muted); font-size: .8rem; font-variant-numeric: tabular-nums; }
.archive-sheet__header { display: none; }
.timeline:has(#archive-view-index:checked) .timeline__chapter { animation: none; gap: 1.45rem; }
.timeline:has(#archive-view-index:checked) .archive-sheet__header { display: flex; justify-content: space-between; align-items: baseline; color: var(--bs-accent-ink); }
.timeline:has(#archive-view-index:checked) .timeline__list { grid-template-columns: repeat(var(--archive-columns),minmax(0,1fr)); gap: 1.4rem 1.1rem; margin-top: 1.35rem; }
.timeline:has(#archive-view-index:checked) .timeline__row { padding: 0; animation: archive-card-in .4s var(--bs-ease-soft) var(--archive-card-delay) both; }
.timeline:has(#archive-view-index:checked) .timeline__spine { display: none; }
.timeline:has(#archive-view-index:checked) .timeline__item { box-sizing: border-box; display: grid; grid-template-columns: 1fr auto; align-content: start; min-width: 0; height: 100%; gap: .6rem; padding: 1rem; border: 1px solid var(--bs-border); background: var(--bs-paper); box-shadow: 0 .45rem 1rem -.5rem #0c2b4126; transition: transform .32s ease; }
.timeline:has(#archive-view-index:checked) .timeline__item::before { content: ''; position: absolute; width: 3.8rem; height: .95rem; top: -.45rem; left: calc(50% - 1.9rem); background: var(--home-highlight); transform: rotate(-5deg); pointer-events: none; }
.timeline:has(#archive-view-index:checked) .is-glint .timeline__item::before { background: var(--home-wash); transform: rotate(4deg); }
.timeline:has(#archive-view-index:checked) .timeline__item:hover { transform: translateY(-3px); }
.timeline:has(#archive-view-index:checked) .timeline__dot { position: static; grid-column: 1; grid-row: 1; background: transparent; }
.timeline:has(#archive-view-index:checked) .timeline__index { grid-column: 2; grid-row: 1; }
.timeline:has(#archive-view-index:checked) .timeline__body { grid-column: 1 / -1; display: flex; flex-direction: column; gap: .55rem; }
.timeline:has(#archive-view-index:checked) .timeline__body strong { font-size: 1.03rem; }
.timeline:has(#archive-view-index:checked) .timeline__meta { flex-direction: row; flex-wrap: wrap; gap: .2rem .5rem; font-size: .76rem; }
.timeline:has(#archive-view-index:checked) .timeline__blurb { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; font-size: .9rem; }
.timeline__empty, .archive-error { padding: 1.6rem 0; color: var(--bs-ink-soft); text-align: center; }
.timeline__empty h2 { margin: .6rem 0; color: var(--bs-ink-body); font-size: 1.12rem; }
.timeline__empty a, .archive-error button, .archive-pager a { display: inline-flex; align-items: center; justify-content: center; gap: .35rem; min-height: 44px; padding-inline: .3rem; border: 0; background: transparent; color: var(--bs-link); font: inherit; text-decoration: underline; text-underline-offset: .32em; cursor: pointer; }
.archive-pager { margin-top: 2rem; border-top: 1px solid var(--home-rule); font-size: .9rem; color: var(--bs-ink-muted); }
.archive-pager__receipt { display: flex; align-items: center; gap: .7rem; padding-block: 1.2rem; }
.archive-pager__receipt p { display: grid; gap: .2rem; margin: 0; min-width: 0; line-height: 1.6; }
.archive-pager__receipt strong { font-weight: 400; }
.archive-pager__number { margin-left: auto; color: var(--bs-ink); font-size: 1.45rem; white-space: nowrap; }
.archive-pager nav { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
@keyframes archive-unfold { from { opacity: .25; transform: translateY(7px) rotateX(2deg); } to { opacity: 1; transform: none; } }
@keyframes archive-stamp { from { opacity: .25; transform: scale(1.15) rotate(12deg); } to { opacity: 1; transform: rotate(4deg); } }
@keyframes archive-card-in { from { opacity: .15; transform: translateY(9px) rotate(.5deg); } to { opacity: 1; transform: none; } }
@media (max-width: 640px) {
  .timeline { --archive-columns: 2; }
  .timeline__intro { padding-block: 0 .8rem; }
  .timeline__tools { grid-template-columns: minmax(0,1fr); gap: 0; }
  .timeline__filters, .timeline__years { column-gap: 1.1rem; }
  .timeline__reading-tools { grid-area: auto; }
  .timeline__reading-tools > small { text-align: left; margin: 0 0 .45rem; }
  .timeline__summary { margin: 1rem 0; font-size: .85rem; }
  .timeline__row { padding-left: 1.55rem; }
  .timeline__item { padding: .9rem 0 .9rem .55rem; }
  .timeline__body { display: flex; flex-direction: column; gap: .35rem; }
  .timeline__body strong { font-size: 1.1rem; }
  .timeline__meta { flex-direction: row; flex-wrap: wrap; gap: .2rem .5rem; padding-top: 0; }
  .timeline__meta time { font-size: .85rem; }
  .timeline__index { display: none; }
  .timeline__spine { left: .7rem; }
  .timeline__dot { left: -1.7rem; top: .9rem; }
  .timeline:has(#archive-view-index:checked) .timeline__list { column-gap: .65rem; }
  .timeline:has(#archive-view-index:checked) .timeline__item { padding: .8rem .65rem; }
  .timeline:has(#archive-view-index:checked) .timeline__index { display: block; }
}
@media (max-width: 360px) { .timeline { --archive-columns: 1; } .timeline__tools a { font-size: .88rem; } .archive-pager__thread { display: none; } }
@media (prefers-reduced-motion: reduce) {
  .timeline__chapter, .timeline__postmark, .timeline .timeline__row { animation: none !important; }
  .timeline a, .timeline label, .timeline__dot, .timeline__filters a::after, .timeline__view-switch label::after { transition: none !important; }
  .timeline a:hover, .timeline a:hover .timeline__dot { transform: none !important; }
}
html:is(.bs-reduced-motion,.bs-motion-paused) .timeline :is(.timeline__chapter,.timeline__postmark,.timeline__row) { animation: none !important; }
html:is(.bs-reduced-motion,.bs-motion-paused) .timeline :is(a,label,.timeline__dot), html:is(.bs-reduced-motion,.bs-motion-paused) .timeline :is(a,label)::after { transition: none !important; }
html:is(.bs-reduced-motion,.bs-motion-paused) .timeline a:hover, html:is(.bs-reduced-motion,.bs-motion-paused) .timeline a:hover .timeline__dot { transform: none !important; }
</style>
