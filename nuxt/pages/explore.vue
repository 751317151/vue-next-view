<script setup lang="ts">
import { siteConfig } from '../../src/config/site';
import { EXPLORE_MOODS, EXPLORE_PAGE_SIZE, exploreLocation, normalizeExploreOptions } from '../../src/utils/explore';
import type { ExploreOptions, PublicExploreDraw, PublicExplorePage } from '../../src/types/explore';
import type { PublicArticleListItem } from '../../src/types/article';
import { articleArt, excerptOf, formatDate } from '../utils/article-art';
import { prefersReducedMotion } from '../utils/motion';

const route = useRoute();
const router = useRouter();
const options = computed(() => normalizeExploreOptions(route.query));
const requestedStar = computed(() => {
  const raw = Array.isArray(route.query.star) ? route.query.star[0] : route.query.star;
  return typeof raw === 'string' ? raw.trim() : '';
});
const requestKey = computed(() => JSON.stringify(options.value));
type ExploreState = PublicExplorePage & { requestKey: string };
const statusRegion = ref<HTMLElement | null>(null);
const retryButton = ref<HTMLButtonElement | null>(null);
const retrying = ref(false);
const hydrated = ref(false);
onMounted(() => { hydrated.value = true; });
const turnFocusKey = ref('');
const turnFocusOrigin = ref<Element | null>(null);
let focusTurnOnSuccess = false;

const { data: atlas, status, error, refresh } = await useAsyncData<ExploreState>(
  'explore-atlas',
  async (_, { signal }) => {
    const key = requestKey.value;
    const page = await $fetch<PublicExplorePage>('/api/explore', {
      query: { ...options.value, star: requestedStar.value || undefined },
      signal,
      retry: 0,
    });
    return { ...page, requestKey: key };
  },
);
if (import.meta.server && error.value) setResponseStatus(503);
watch(requestKey, (key) => {
  if (turnFocusKey.value !== key) turnFocusKey.value = '';
  void refresh({ dedupe: 'cancel' });
});
const ready = computed(() => !retrying.value && status.value === 'success' && atlas.value?.requestKey === requestKey.value);
const failed = computed(() => retrying.value || (!ready.value && status.value === 'error'));
const loading = computed(() => status.value === 'pending');
const effective = computed<ExploreOptions>(() => ready.value && atlas.value ? atlas.value.options : options.value);
// While a new sheet is in flight, keep the previous sheet navigable. Only a
// failed request clears it, so a reader can still change filters instead of
// waiting for a skeleton that has temporarily removed every control.
const visible = computed(() => !failed.value && Boolean(atlas.value));
const selectedStar = computed(() => {
  if (failed.value) return '';
  if (requestedStar.value && items.value.some((item) => item.slug === requestedStar.value)) return requestedStar.value;
  return atlas.value?.selectedStar || '';
});
const items = computed<PublicArticleListItem[]>(() => !failed.value ? atlas.value?.items || [] : []);
const offset = computed(() => ((atlas.value?.page || 1) - 1) * EXPLORE_PAGE_SIZE);
const selected = computed(() => items.value.find((item) => item.slug === selectedStar.value) || null);
const facets = computed(() => !failed.value ? atlas.value?.facets : undefined);

const moods = EXPLORE_MOODS;
const activeMood = computed(() => ready.value ? atlas.value?.options.mood || 'all' : options.value.mood);
const activeCategory = computed(() => effective.value.category);
const activeYear = computed(() => effective.value.year);
const hasFilters = computed(() => activeMood.value !== 'all' || Boolean(activeCategory.value) || Boolean(activeYear.value));
const locations = {
  mood: (mood: ExploreOptions['mood']) => exploreLocation({ ...effective.value, mood, page: 1 }),
  category: (category: string) => exploreLocation({ ...effective.value, category, page: 1 }),
  year: (year: string) => exploreLocation({ ...effective.value, year, page: 1 }),
  page: (page: number) => exploreLocation({ ...effective.value, page }),
  all: () => exploreLocation({ mood: 'all', category: '', year: '', page: 1 }),
};
const coordinateBase = computed(() => router.resolve(exploreLocation({ ...effective.value, page: 1 })).href);
const followTurn = (event: MouseEvent, destination: string, focusOnSuccess = false) => {
  if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const target = router.resolve(destination);
  const query = Object.fromEntries(Object.entries(target.query).filter(([key]) => key !== 'star'));
  turnFocusKey.value = JSON.stringify(normalizeExploreOptions(query));
  turnFocusOrigin.value = document.activeElement;
  focusTurnOnSuccess = focusOnSuccess;
};
watch([status, ready, atlas, retryButton], async () => {
  const key = turnFocusKey.value;
  if (!key || key !== requestKey.value || loading.value || !['success', 'error'].includes(status.value)) return;
  if (status.value === 'success' && (!ready.value || !focusTurnOnSuccess)) return;
  const target = failed.value ? retryButton.value : statusRegion.value;
  if (!target) return;
  await nextTick();
  if (key !== requestKey.value) return;
  const active = document.activeElement;
  if (active && active !== document.body && active !== document.documentElement && active !== turnFocusOrigin.value) {
    turnFocusKey.value = '';
    return;
  }
  turnFocusKey.value = '';
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}, { flush: 'post' });

const retryAtlas = async () => {
  const restoreFocus = document.activeElement === retryButton.value;
  retrying.value = true;
  try {
    await refresh({ dedupe: 'cancel' });
  } finally {
    retrying.value = false;
    if (restoreFocus && status.value === 'success') {
      await nextTick();
      statusRegion.value?.focus({ preventScroll: true });
    }
  }
};

/* ------------------------------ 摇一封小笺 ------------------------------ */
type DrawPhase = 'idle' | 'drawing';
const drawPhase = ref<DrawPhase>('idle');
const drawn = ref<PublicArticleListItem | null>(null);
const drawError = ref('');
const drawNotice = ref<HTMLElement | null>(null);
let drawBeat: ReturnType<typeof setTimeout> | null = null;
let drawRequest: AbortController | null = null;
let drawTargetKey = '';
let alive = true;
const activeMoodCount = computed(() => facets.value?.moods.find((entry) => entry.mood === effective.value.mood)?.count || 0);
const cancelDraw = () => {
  if (drawBeat !== null) clearTimeout(drawBeat);
  drawBeat = null;
  drawRequest?.abort();
  drawRequest = null;
  drawTargetKey = '';
  drawPhase.value = 'idle';
};
const drawOne = async () => {
  if (drawPhase.value === 'drawing' || !activeMoodCount.value) return;
  cancelDraw();
  const key = requestKey.value;
  drawTargetKey = key;
  drawPhase.value = 'drawing';
  drawn.value = null;
  drawError.value = '';
  const controller = new AbortController();
  drawRequest = controller;
  try {
    // The paper beat and the network request share one clock: neither can
    // stretch the other into a second wait. Filters cancel both together.
    const beat = prefersReducedMotion() ? Promise.resolve() : new Promise<void>((resolve) => {
      drawBeat = setTimeout(() => { drawBeat = null; resolve(); }, 260);
    });
    const response = await $fetch<PublicExploreDraw>('/api/explore/draw', { query: options.value, signal: controller.signal, retry: 0 });
    if (!alive || drawTargetKey !== key || drawPhase.value !== 'drawing') return;
    if (!response.item) { drawError.value = '这片天区还没有可以拆开的信。'; return; }
    await beat;
    if (!alive || drawTargetKey !== key || drawPhase.value !== 'drawing') return;
    drawn.value = response.item;
    await nextTick();
    if (alive) drawNotice.value?.focus({ preventScroll: true });
  } catch {
    if (!alive || controller.signal.aborted || drawTargetKey !== key) return;
    drawError.value = '风铃这次没有响。稍等片刻，再摇一次吧。';
    await nextTick();
    if (alive && !controller.signal.aborted) drawNotice.value?.focus({ preventScroll: true });
  } finally {
    if (drawBeat !== null) { clearTimeout(drawBeat); drawBeat = null; }
    if (drawTargetKey === key) {
      drawTargetKey = '';
      drawPhase.value = 'idle';
      drawRequest = null;
    }
  }
};
watch(requestKey, () => { cancelDraw(); drawn.value = null; drawError.value = ''; });
onBeforeUnmount(() => { alive = false; cancelDraw(); });

/* ------------------------------- 地址与 SEO ------------------------------- */
const canonicalPath = computed(() => router.resolve(exploreLocation(ready.value && atlas.value ? atlas.value.options : options.value)).href);
const title = computed(() => {
  const parts = [effective.value.year, effective.value.category].filter(Boolean).join(' · ');
  return (parts ? parts + ' · ' : '') + '灵感星图' + (effective.value.page > 1 ? ' · 第 ' + effective.value.page + ' 页' : '') + ' | ' + siteConfig.name;
});
const description = '沿着心情、时间和主题漫游生活倒影：抽取一封今日小笺，或从星图里找到下一篇想读的故事。';
const runtime = useRuntimeConfig();
const requestUrl = useRequestURL();
const absoluteOrigin = String(runtime.public.siteUrl || requestUrl.origin).replace(/\/$/, '');
const absolute = (path: string) => new URL(path, absoluteOrigin).toString();
usePageSeo({
  path: canonicalPath, title, description,
  jsonLd: () => ready.value && atlas.value ? {
    '@context': 'https://schema.org', '@type': 'CollectionPage',
    name: title.value, description, url: absolute(canonicalPath.value), inLanguage: siteConfig.locale,
    isPartOf: { '@type': 'WebSite', name: siteConfig.name, url: absolute('/') },
    mainEntity: {
      '@type': 'ItemList', numberOfItems: atlas.value.items.length,
      itemListElement: atlas.value.items.map((item, index) => ({
        '@type': 'ListItem', position: offset.value + index + 1, name: item.articleTitle,
        url: absolute('/article/' + encodeURIComponent(item.slug)),
      })),
    },
  } : undefined,
});
useSeoMeta({ robots: () => ready.value && atlas.value?.total && !hasFilters.value ? 'index, follow' : 'noindex, follow' });
const selectedTags = computed(() => selected.value?.tags || []);
const recordLabel = (index: number) => String(offset.value + index + 1).padStart(2, '0');
const selectStar = (slug: string) => {
  void router.push({ path: '/explore', query: { ...route.query, star: slug } });
};
</script>


<template>
  <MigrationPage class="atlas-page" title="灵感星图" description="沿着心情、时间和主题漫游生活倒影：抽取一封今日小笺，或从星图里找到下一篇想读的故事。">
    <div class="atlas">
      <section class="atlas__intro" aria-labelledby="atlas-title">
        <div class="atlas__intro-copy">
          <p class="atlas__eyebrow"><span aria-hidden="true">✧</span> BLACKSTAR · STAR ATLAS</p>
          <h2 id="atlas-title">把心情，交给一片星图。</h2>
          <p>这里没有按时间排好的目录，只有一页页会呼吸的星图。选一种心情，或让风铃替你摇一封信。</p>
        </div>
        <div class="atlas__draw-wrap">
          <button type="button" class="atlas__draw" :class="{ 'is-drawing': drawPhase === 'drawing' }" :disabled="!hydrated || !ready || drawPhase === 'drawing' || !activeMoodCount" :aria-busy="drawPhase === 'drawing'" @click="drawOne">
            <span aria-hidden="true">{{ drawPhase === 'drawing' ? '✦' : '🎐' }}</span>
            {{ drawPhase === 'drawing' ? '正在听风铃…' : '替我摇一封' }}
          </button>
          <p v-if="drawError" class="atlas__draw-error" role="alert">{{ drawError }}</p>
          <p v-else class="atlas__draw-hint">从全部 {{ activeMoodCount }} 封符合条件的信里，摇一封给你。</p>
        </div>
      </section>

      <Transition name="atlas-letter">
        <article v-if="drawn" class="atlas__letter" aria-labelledby="atlas-letter-title">
          <span class="atlas__letter-seal" aria-hidden="true">✦</span>
          <p class="atlas__eyebrow">A LETTER FROM THE STARS</p>
          <h2 id="atlas-letter-title">{{ drawn.articleTitle }}</h2>
          <p class="atlas__letter-meta">{{ drawn.category || '随笔' }} · {{ formatDate(drawn.createTime) }} · 约 {{ drawn.readingMinutes }} 分钟</p>
          <p class="atlas__letter-copy">{{ drawn.summary || excerptOf(drawn.excerpt, 180) }}</p>
          <div class="atlas__letter-actions">
            <NuxtLink :to="`/article/${drawn.slug}`" class="atlas__read">拆开这封信 <span aria-hidden="true">→</span></NuxtLink>
            <button type="button" class="atlas__quiet" :disabled="drawPhase === 'drawing'" @click="drawn = null">先放回星图</button>
          </div>
          <p ref="drawNotice" class="atlas__sr-status" tabindex="-1" role="status">风铃替你把信送到了。</p>
        </article>
      </Transition>

      <section class="atlas__book" aria-labelledby="star-map-title">
        <header class="atlas__book-head">
          <div>
            <p class="atlas__eyebrow">THE CONSTELLATION INDEX</p>
            <h2 id="star-map-title">本页星图</h2>
          </div>
          <span class="atlas__book-page">{{ ready && atlas?.totalPages ? `${effective.page} / ${atlas.totalPages}` : '· · ·' }}</span>
        </header>

        <div id="explore-status" ref="statusRegion" class="atlas__status" role="status" aria-live="polite" aria-atomic="true" tabindex="-1">
          <template v-if="failed"><span aria-hidden="true">☁</span> 星图暂时被云挡住了。<span class="atlas__status-small">这一页没有丢，稍后再试一次就好。</span></template>
          <template v-else-if="loading || !ready">正在擦亮望远镜，等星星就位…</template>
          <template v-else><span aria-hidden="true">✦</span> 这一页有 <strong>{{ items.length }}</strong> 颗故事<span v-if="atlas?.totalAll">，整片星图共 <strong>{{ atlas.totalAll }}</strong> 颗</span><span v-if="hasFilters && facets" class="atlas__status-small">当前筛选 {{ atlas?.total || 0 }} 颗</span></template>
        </div>
        <div v-if="failed" class="atlas__error">
          <form method="get" action="/explore" @submit.prevent="retryAtlas">
            <input v-if="options.mood !== 'all'" type="hidden" name="mood" :value="options.mood" />
            <input v-if="options.category" type="hidden" name="category" :value="options.category" />
            <input v-if="options.year" type="hidden" name="year" :value="options.year" />
            <input v-if="options.page > 1" type="hidden" name="page" :value="options.page" />
            <input v-if="requestedStar" type="hidden" name="star" :value="requestedStar" />
            <button ref="retryButton" type="submit" :aria-disabled="retrying"><span aria-hidden="true">↻</span> {{ retrying ? '正在找回…' : '再试一次' }}</button>
          </form>
        </div>

        <div v-if="visible" class="atlas__sheet" :class="{ 'is-loading': loading }" :aria-busy="loading">
          <div class="atlas__layout">
            <section class="atlas__map-panel" aria-label="本页故事星图">
              <ExploreAtlas :items="items" :selected="selectedStar" :interactive="true" :offset="offset" :coordinate-base="coordinateBase" @select="selectStar" />
            </section>

            <aside class="atlas__postcard" :class="{ 'has-story': selected }" aria-live="polite">
              <Transition name="atlas-card" mode="out-in">
                <div v-if="selected" :key="selected.slug" class="atlas__postcard-inner">
                  <span class="atlas__postcard-stamp" :style="articleArt(selected).style" aria-hidden="true">{{ articleArt(selected).emoji }}</span>
                  <p class="atlas__eyebrow">PICKED FROM THE ATLAS</p>
                  <p class="atlas__postcard-meta">{{ selected.category || '随笔' }} · {{ formatDate(selected.createTime) }}</p>
                  <h3>{{ selected.articleTitle }}</h3>
                  <p class="atlas__postcard-copy">{{ selected.summary || excerptOf(selected.excerpt, 130) }}</p>
                  <div v-if="selectedTags.length" class="atlas__postcard-tags">
                    <NuxtLink v-for="tag in selectedTags" :key="tag" :to="`/tags/${encodeURIComponent(tag)}`">#{{ tag }}</NuxtLink>
                  </div>
                  <div class="atlas__postcard-actions">
                    <NuxtLink :to="`/article/${selected.slug}`" class="atlas__read">去读这一篇 <span aria-hidden="true">→</span></NuxtLink>
                    <NuxtLink :to="{ path: '/explore', query: { ...route.query, star: selected.slug } }" class="atlas__quiet" aria-label="分享这颗星的坐标">分享星位 ↗</NuxtLink>
                    <NuxtLink :to="{ path: '/explore', query: { ...route.query, star: undefined } }" class="atlas__quiet" aria-label="把这封信放回星图">放回去</NuxtLink>
                  </div>
                </div>
                <div v-else key="empty" class="atlas__postcard-inner atlas__postcard-inner--empty">
                  <span class="atlas__postcard-moon" aria-hidden="true">☾</span>
                  <p class="atlas__eyebrow">A QUIET OBSERVATORY</p>
                  <h3>拾一颗星，<br>读一封手写的故事。</h3>
                  <p class="atlas__postcard-copy">点一下上面的星星，会有一张明信片落在这边。也可以摇一摇风铃，让运气替你挑。</p>
                  <span class="atlas__postcard-sign">—— 生活倒影 · 星图管理员</span>
                </div>
              </Transition>
            </aside>
          </div>

          <section class="atlas__filters" aria-labelledby="atlas-filters-title">
            <div class="atlas__filters-head">
              <div><p class="atlas__eyebrow">TUNE THE TELESCOPE</p><h2 id="atlas-filters-title">调一调观测镜</h2></div>
              <NuxtLink v-if="hasFilters" :to="locations.all()" class="atlas__reset">收起筛选 ↺</NuxtLink>
            </div>

            <nav class="atlas__moods" aria-label="按心情挑选">
              <NuxtLink v-for="mood in moods" :key="mood.value" :to="locations.mood(mood.value)" :aria-current="activeMood === mood.value ? 'page' : undefined" :class="{ 'is-active': activeMood === mood.value }" @click="followTurn($event, router.resolve(locations.mood(mood.value)).href)">
                <span aria-hidden="true">{{ mood.emoji }}</span>
                <span class="atlas__mood-copy"><strong>{{ mood.label }}</strong><small>{{ mood.hint }}</small></span>
                <b v-if="facets" aria-hidden="true">{{ facets.moods.find(entry => entry.mood === mood.value)?.count || 0 }}</b>
              </NuxtLink>
            </nav>

            <nav class="atlas__chips" aria-label="按分类筛选">
              <NuxtLink :to="locations.category('')" :aria-current="!activeCategory ? 'page' : undefined" :class="{ 'is-active': !activeCategory }" @click="followTurn($event, router.resolve(locations.category('')).href)">全部主题</NuxtLink>
              <NuxtLink v-for="category in facets?.categories || []" :key="category.name" :to="locations.category(category.name)" :aria-current="activeCategory === category.name ? 'page' : undefined" :class="{ 'is-active': activeCategory === category.name }" @click="followTurn($event, router.resolve(locations.category(category.name)).href)">
                {{ category.name }} <small>{{ category.count }}</small>
              </NuxtLink>
            </nav>
            <nav v-if="facets?.years.length" class="atlas__chips atlas__chips--years" aria-label="按年份筛选">
              <NuxtLink :to="locations.year('')" :aria-current="!activeYear ? 'page' : undefined" :class="{ 'is-active': !activeYear }" @click="followTurn($event, router.resolve(locations.year('')).href)">所有年份</NuxtLink>
              <NuxtLink v-for="year in facets.years" :key="year.year" :to="locations.year(year.year)" :aria-current="activeYear === year.year ? 'page' : undefined" :class="{ 'is-active': activeYear === year.year }" @click="followTurn($event, router.resolve(locations.year(year.year)).href)">
                {{ year.year }} <small>{{ year.count }}</small>
              </NuxtLink>
            </nav>

            <section class="atlas__clues" aria-labelledby="atlas-clues-title">
              <h2 id="atlas-clues-title" class="atlas__sr-only">本页故事清单</h2>
              <p v-if="items.length" class="atlas__clues-note">星星的另一种读法：留一组文字线索，给不开星图的浏览器和赶时间的人。</p>
              <ol v-if="items.length" class="atlas__clue-list">
                <li v-for="(item, index) in items" :key="item.id">
                  <NuxtLink :to="`/article/${item.slug}`" class="explore__result" :style="articleArt(item).style">
                    <span class="atlas__clue-index" aria-hidden="true">{{ recordLabel(index) }}</span>
                    <span class="atlas__clue-art" aria-hidden="true">{{ articleArt(item).emoji }}</span>
                    <span class="atlas__clue-body"><strong>{{ item.articleTitle }}</strong><small>{{ item.category || '随笔' }} · {{ formatDate(item.createTime) }}</small></span>
                    <span class="atlas__clue-arrow" aria-hidden="true">↗</span>
                  </NuxtLink>
                </li>
              </ol>
              <div v-if="!items.length" class="atlas__empty">
                <span aria-hidden="true">✧ ︶ ✧</span>
                <h3>这一片天区，暂时很安静。</h3>
                <p>也许换一种心情，或者把年份拨回别处，会遇见正在等你的故事。</p>
                <NuxtLink :to="locations.all()" class="atlas__read">把望远镜 reset 一下 <span aria-hidden="true">↺</span></NuxtLink>
              </div>
            </section>

            <nav v-if="atlas && atlas.total > 0" class="atlas__pager explore-pager" aria-label="星图分页">
              <NuxtLink v-if="atlas.page > 1" :to="locations.page(atlas.page - 1)" rel="prev" @click="followTurn($event, router.resolve(locations.page(atlas.page - 1)).href, true)"><span aria-hidden="true">←</span> 上一页星图</NuxtLink>
              <span v-else class="atlas__pager-edge">从这一页开始</span>
              <span class="atlas__pager-thread" aria-hidden="true">✦ · · · ✦</span>
              <NuxtLink v-if="atlas.page < atlas.totalPages" :to="locations.page(atlas.page + 1)" rel="next" @click="followTurn($event, router.resolve(locations.page(atlas.page + 1)).href, true)">下一页星图 <span aria-hidden="true">→</span></NuxtLink>
              <span v-else class="atlas__pager-edge">这一册翻完啦</span>
            </nav>
          </section>
        </div>
      </section>
    </div>
  </MigrationPage>
</template>


<style scoped>
.atlas-page { max-width: 1080px; }
.atlas { display: grid; gap: 1.2rem; }
.atlas__eyebrow { margin: 0; color: var(--bs-ink-muted); font-size: .62rem; letter-spacing: .14em; }
.atlas__sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
.atlas__sr-status { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); }
.atlas__intro { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 1rem; }
.atlas__intro-copy { max-width: 34rem; }
.atlas__intro h2 { margin: .35rem 0 .3rem; color: var(--bs-ink); font-size: clamp(1.3rem, 3vw, 1.8rem); font-weight: 500; }
.atlas__intro-copy > p:last-child { margin: 0; color: var(--bs-ink-soft); font-size: .84rem; line-height: 1.85; }
.atlas__draw-wrap { display: grid; gap: .35rem; justify-items: end; }
.atlas__draw { display: inline-flex; align-items: center; gap: .4rem; min-height: 44px; padding: .55rem 1rem; border: 1.5px solid var(--bs-ink-line); border-radius: 999px; background: linear-gradient(135deg, var(--bs-yellow), var(--bs-pink)); color: var(--bs-ink-on-accent); font: inherit; font-size: .84rem; font-weight: 700; cursor: pointer; box-shadow: var(--bs-sticker-shadow); transition: transform var(--bs-dur-quick) var(--bs-ease-pop), box-shadow var(--bs-dur-quick) ease; }
.atlas__draw:hover:not(:disabled) { transform: translate(-2px, -2px) rotate(-1deg); box-shadow: 5px 5px 0 var(--bs-ink-line); }
.atlas__draw:disabled { cursor: not-allowed; opacity: .55; }
.atlas__draw.is-drawing { cursor: progress; opacity: 1; }
.atlas__draw.is-drawing span { animation: atlas-chime .4s var(--bs-ease-soft) infinite alternate; }
.atlas__draw-hint, .atlas__draw-error { max-width: 16rem; margin: 0; color: var(--bs-ink-muted); font-size: .66rem; line-height: 1.6; text-align: right; }
.atlas__draw-error { color: var(--bs-accent-ink); }
.atlas__letter { position: relative; padding: 1.15rem 1.25rem; border: 1px solid var(--bs-border-accent); border-radius: 1rem .35rem 1rem 1rem; background: linear-gradient(145deg, var(--bs-paper-strong), var(--bs-tint-yellow)); box-shadow: var(--bs-shadow-soft); }
.atlas__letter-seal { position: absolute; top: -.65rem; right: 1.1rem; display: grid; place-items: center; width: 2rem; height: 2rem; border: 1px solid var(--bs-accent-ink); border-radius: 50%; background: var(--bs-tint-pink); color: var(--bs-accent-ink); font-size: .8rem; transform: rotate(9deg); }
.atlas__letter h2 { margin: .25rem 2rem .2rem 0; color: var(--bs-ink); font-size: clamp(1.1rem, 2.6vw, 1.4rem); }
.atlas__letter-meta { margin: 0; color: var(--bs-accent-ink); font-size: .72rem; }
.atlas__letter-copy { margin: .5rem 0 0; color: var(--bs-ink-soft); font-size: .84rem; line-height: 1.8; }
.atlas__letter-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .45rem; margin-top: .75rem; }
.atlas__read { display: inline-flex; align-items: center; gap: .35rem; min-height: 44px; padding: .45rem .8rem; border: 1.5px solid var(--bs-ink-line); border-radius: 999px; background: var(--bs-yellow); color: var(--bs-ink-on-accent); font-size: .8rem; font-weight: 700; text-decoration: none; box-shadow: 2px 2px 0 var(--bs-ink-line); transition: transform var(--bs-dur-quick) var(--bs-ease-pop), box-shadow var(--bs-dur-quick) ease; }
.atlas__read:hover { transform: translate(-1px, -2px); box-shadow: 4px 4px 0 var(--bs-ink-line); }
.atlas__quiet { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: .4rem .7rem; border: 1px dashed var(--bs-hairline); border-radius: 999px; background: transparent; color: var(--bs-ink-soft); font: inherit; font-size: .76rem; text-decoration: none; cursor: pointer; }
.atlas__quiet:hover { border-color: var(--bs-pink); color: var(--bs-ink); }
.atlas__book { padding: .85rem; border: 1px solid var(--bs-border); border-radius: 1.6rem; background: var(--bs-paper-strong); box-shadow: var(--bs-shadow); }
.atlas__book-head { display: flex; align-items: flex-start; justify-content: space-between; gap: .8rem; padding: .1rem .15rem .55rem; }
.atlas__book-head h2 { margin: .2rem 0 0; color: var(--bs-ink); font-size: 1.25rem; }
.atlas__book-page { color: var(--bs-accent-ink); font-size: .78rem; font-variant-numeric: tabular-nums; letter-spacing: .08em; }
.atlas__status { min-height: 2rem; margin: 0 .15rem .6rem; padding: .35rem .55rem; border-left: 2px solid var(--bs-pink); color: var(--bs-ink-soft); font-size: .75rem; line-height: 1.7; }
.atlas__status:focus-visible { outline: 2px solid var(--bs-link); outline-offset: 3px; }
.atlas__status strong { color: var(--bs-ink); }
.atlas__status-small { margin-left: .4rem; color: var(--bs-ink-muted); }
.atlas__error { margin: 0 .15rem .7rem; padding: .7rem; border: 1px dashed var(--bs-border-accent); border-radius: .65rem; background: var(--bs-tint-yellow); }
.atlas__error button { display: inline-flex; align-items: center; gap: .4rem; min-height: 44px; padding: .4rem .8rem; border: 1px solid var(--bs-border-accent); border-radius: .45rem; background: var(--bs-paper); color: var(--bs-ink-body); font: inherit; font-size: .82rem; cursor: pointer; }
.atlas__sheet { animation: atlas-unfold .5s var(--bs-ease-soft) both; }
.atlas__sheet.is-loading { cursor: progress; }
.atlas__sheet.is-loading .atlas__map-panel, .atlas__sheet.is-loading .atlas__postcard { opacity: .72; transition: opacity var(--bs-dur-base) ease; }
.atlas__layout { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(16rem, .8fr); gap: .85rem; }
.atlas__map-panel { min-width: 0; padding: .2rem; }
.atlas__postcard { position: relative; display: flex; flex-direction: column; min-height: 100%; overflow: hidden; padding: 1.15rem; border: 1px solid var(--bs-border-accent); border-radius: 1.1rem .35rem 1.1rem 1.1rem; background: linear-gradient(160deg, rgba(255,250,245,.8), rgba(246,243,255,.65)); }
.atlas__postcard::before { position: absolute; inset: .45rem; border: 1px dashed rgba(177,118,140,.28); border-radius: .85rem; content: ""; pointer-events: none; }
:root.bs-dark .atlas__postcard { background: linear-gradient(160deg, rgba(48,38,74,.94), rgba(33,26,54,.9)); }
:root.bs-dark .atlas__postcard::before { border-color: rgba(196,178,255,.28); }
.atlas__postcard-inner { position: relative; display: flex; flex: 1; flex-direction: column; min-width: 0; }
.atlas__postcard-stamp { align-self: flex-end; display: grid; place-items: center; width: 2.7rem; height: 2.7rem; margin-bottom: .25rem; border-radius: .65rem; font-size: 1.15rem; box-shadow: 0 7px 16px rgba(57,45,79,.16); transform: rotate(6deg); }
.atlas__postcard-meta { margin: .25rem 0 0; color: var(--bs-accent-ink); font-size: .72rem; }
.atlas__postcard h3 { margin: .35rem 0 .45rem; color: var(--bs-ink); font-size: clamp(1.05rem, 2vw, 1.35rem); line-height: 1.45; overflow-wrap: anywhere; }
.atlas__postcard-copy { margin: 0; color: var(--bs-ink-soft); font-size: .82rem; line-height: 1.8; }
.atlas__postcard-tags { display: flex; flex-wrap: wrap; gap: .25rem; margin-top: .65rem; }
.atlas__postcard-tags a { padding: .16rem .45rem; border-radius: 999px; background: var(--bs-tint-lilac); color: var(--bs-link); font-size: .68rem; text-decoration: none; }
.atlas__postcard-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; margin-top: auto; padding-top: 1.1rem; }
.atlas__postcard-inner--empty { justify-content: center; }
.atlas__postcard-moon { color: var(--bs-lilac); font-size: 2.3rem; line-height: 1; }
.atlas__postcard-sign { margin-top: 1rem; color: var(--bs-ink-muted); font-size: .72rem; text-align: right; }
.atlas__filters { margin-top: 1rem; padding: 1rem; border-top: 1px dashed var(--bs-border-accent); }
.atlas__filters-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: .5rem; }
.atlas__filters h2 { margin: .2rem 0 0; color: var(--bs-ink); font-size: 1.05rem; }
.atlas__reset { display: inline-flex; align-items: center; min-height: 44px; color: var(--bs-ink-soft); font-size: .74rem; text-decoration: none; }
.atlas__reset:hover { color: var(--bs-accent-ink); }
.atlas__moods { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: .4rem; margin-top: .7rem; }
.atlas__moods a { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: .45rem; align-items: center; min-height: 44px; padding: .5rem .6rem; border: 1px solid var(--bs-border); border-radius: .85rem; background: var(--bs-surface-soft); color: var(--bs-ink-body); text-decoration: none; transition: transform var(--bs-dur-quick) var(--bs-ease-pop), border-color var(--bs-dur-quick) ease; }
.atlas__moods a:hover { border-color: var(--bs-border-accent); transform: translateY(-2px); }
.atlas__moods a.is-active { border-color: var(--bs-pink); background: var(--bs-tint-pink); }
.atlas__moods a > span:first-child { font-size: 1.1rem; }
.atlas__mood-copy { display: grid; gap: .05rem; min-width: 0; }
.atlas__mood-copy strong { color: var(--bs-ink); font-size: .8rem; }
.atlas__mood-copy small { color: var(--bs-ink-muted); font-size: .64rem; line-height: 1.45; }
.atlas__moods b { color: var(--bs-accent-ink); font-size: .65rem; font-weight: 500; }
.atlas__chips { display: flex; flex-wrap: wrap; gap: .3rem; margin-top: .55rem; }
.atlas__chips--years { padding-top: .5rem; border-top: 1px dashed var(--bs-hairline); }
.atlas__chips a { display: inline-flex; align-items: center; gap: .25rem; min-height: 44px; padding: .25rem .65rem; border: 1px solid var(--bs-border); border-radius: 999px; background: var(--bs-surface); color: var(--bs-ink-soft); font-size: .75rem; text-decoration: none; transition: background var(--bs-dur-quick) ease, transform var(--bs-dur-quick) var(--bs-ease-pop); }
.atlas__chips a small { color: var(--bs-ink-muted); font-size: .63rem; }
.atlas__chips a:hover { transform: translateY(-2px); background: var(--bs-tint-lilac); }
.atlas__chips a.is-active { border-color: var(--bs-ink-line); background: var(--bs-tint-yellow); color: var(--bs-ink); box-shadow: 2px 2px 0 var(--bs-ink-line); }
.atlas__clues { margin-top: .9rem; }
.atlas__clues-note { margin: 0 0 .45rem; color: var(--bs-ink-muted); font-size: .69rem; }
.atlas__clue-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .35rem; margin: 0; padding: 0; list-style: none; }
.atlas__clue-list li { min-width: 0; }
.explore__result { display: grid; grid-template-columns: auto auto minmax(0, 1fr) auto; gap: .45rem; align-items: center; min-height: 44px; padding: .35rem .45rem; border: 1px solid transparent; border-radius: .55rem; color: var(--bs-ink-body); text-decoration: none; transition: background var(--bs-dur-quick) ease; }
.explore__result:hover { border-color: var(--bs-border); background: var(--bs-surface-soft); }
.atlas__clue-index { color: var(--bs-ink-faint); font-size: .58rem; font-variant-numeric: tabular-nums; }
.atlas__clue-art { display: grid; place-items: center; width: 1.55rem; height: 1.55rem; border-radius: .4rem; font-size: .7rem; }
.atlas__clue-body { display: grid; min-width: 0; gap: .02rem; }
.atlas__clue-body strong { overflow: hidden; color: var(--bs-ink); font-size: .78rem; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.atlas__clue-body small { color: var(--bs-ink-muted); font-size: .62rem; }
.atlas__clue-arrow { color: var(--bs-ink-muted); font-size: .7rem; opacity: 0; transition: opacity var(--bs-dur-quick) ease, transform var(--bs-dur-quick) ease; }
.explore__result:hover .atlas__clue-arrow { opacity: 1; transform: translate(2px, -2px); }
.atlas__empty { padding: 1.6rem 1rem; border: 1px dashed var(--bs-border-accent); border-radius: .8rem; background: var(--bs-surface-soft); text-align: center; }
.atlas__empty > span { color: var(--bs-lilac); font-size: 1.4rem; }
.atlas__empty h3 { margin: .4rem 0 .25rem; color: var(--bs-ink); font-size: 1.05rem; }
.atlas__empty p { margin: 0 auto .6rem; max-width: 27rem; color: var(--bs-ink-soft); font-size: .78rem; line-height: 1.8; }
.atlas__pager { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: .4rem; margin-top: .9rem; padding-top: .7rem; border-top: 1px dashed var(--bs-border-accent); }
.atlas__pager a, .atlas__pager-edge { display: flex; align-items: center; justify-content: center; gap: .3rem; min-height: 44px; color: var(--bs-ink-soft); font-size: .74rem; text-decoration: none; }
.atlas__pager a:hover { color: var(--bs-accent-ink); }
.atlas__pager-thread { color: var(--bs-ink-faint); font-size: .62rem; letter-spacing: .1em; }
.atlas__pager-edge { color: var(--bs-ink-faint); }
.atlas__sheet :is(a, button):focus-visible { outline: 2px solid var(--bs-link); outline-offset: 3px; }
@keyframes atlas-unfold { from { opacity: .2; transform: translateY(6px) rotateX(1.5deg); } to { opacity: 1; transform: none; } }
@keyframes atlas-chime { from { transform: rotate(-8deg); } to { transform: rotate(12deg); } }
@media (max-width: 880px) { .atlas__layout { grid-template-columns: 1fr; } .atlas__postcard { min-height: 15rem; } }
@media (max-width: 640px) {
  .atlas { gap: .85rem; }
  .atlas__intro { align-items: flex-start; }
  .atlas__draw-wrap { width: 100%; justify-items: start; }
  .atlas__draw-hint, .atlas__draw-error { text-align: left; }
  .atlas__book { padding: .6rem; border-radius: 1.2rem; }
  .atlas__book-head h2 { font-size: 1.1rem; }
  .atlas__filters { padding: .6rem 0; }
  .atlas__moods { grid-template-columns: 1fr 1fr; }
  .atlas__mood-copy small { display: none; }
  .atlas__clue-list { grid-template-columns: 1fr; }
  .atlas__pager { grid-template-columns: 1fr 1fr; }
  .atlas__pager-thread { display: none; }
  .atlas__postcard { padding: 1rem; }
}
@media (max-width: 350px) { .atlas__moods { grid-template-columns: 1fr; } .atlas__book-head { flex-direction: column; gap: .1rem; } }
@media (prefers-reduced-motion: reduce) { .atlas__sheet, .atlas__draw span { animation: none; } .atlas-letter-enter-active, .atlas-letter-leave-active, .atlas-card-enter-active, .atlas-card-leave-active { transition: none; } }
html.bs-reduced-motion .atlas__sheet, html.bs-reduced-motion .atlas__draw span { animation: none; }
html.bs-reduced-motion .atlas-letter-enter-active, html.bs-reduced-motion .atlas-letter-leave-active, html.bs-reduced-motion .atlas-card-enter-active, html.bs-reduced-motion .atlas-card-leave-active { transition: none; }
.atlas-letter-enter-active, .atlas-letter-leave-active { transition: opacity var(--bs-dur-base) ease, transform var(--bs-dur-base) var(--bs-ease-pop); }
.atlas-letter-enter-from, .atlas-letter-leave-to { opacity: 0; transform: translateY(-6px) rotate(-.4deg); }
.atlas-card-enter-active, .atlas-card-leave-active { transition: opacity var(--bs-dur-quick) ease, transform var(--bs-dur-quick) ease; }
.atlas-card-enter-from { opacity: 0; transform: translateY(4px); }
.atlas-card-leave-to { opacity: 0; transform: translateY(-3px); }
</style>
