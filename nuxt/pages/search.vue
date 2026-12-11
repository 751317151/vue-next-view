<script setup lang="ts">
import { siteConfig } from '../../src/config/site';
import { MAX_SEARCH_LENGTH, SEARCH_PAGE_SIZE, normalizeSearchOptions, normalizeSearchQuery, searchTokens } from '../../src/utils/search';
import type { PublicSearchPage, SearchOptions } from '../../src/types/search';
import type { PublicTag } from '../types/public';
import { prefersReducedMotion } from '../utils/motion';

usePublicCanonical('/search');
const route = useRoute();
const query = computed(() => normalizeSearchQuery(route.query.q));
const searchInput = ref(query.value);
const inputEl = ref<HTMLInputElement | null>(null);
const { terms: recentTerms, ready: recentReady, problem: recentProblem, remember: rememberClue, clear: clearClues } = useSearchRevisit();
const revisitReceipt = ref('');
const pending = ref(false);
const retrying = ref(false);
const statusRegion = ref<HTMLElement | null>(null);
const retryButton = ref<HTMLButtonElement | null>(null);
const options = computed(() => normalizeSearchOptions(route.query));
const selectedKind = computed(() => options.value.kind);
const sortBy = computed(() => options.value.sort);
const requestKey = computed(() => JSON.stringify([query.value, options.value]));
type SearchPageState = PublicSearchPage & { requestKey: string };
const pageFocusRequest = ref('');

const { data: resultPage, status, error, refresh } = await useAsyncData<SearchPageState>(
  'search-result-page',
  async (_, { signal }) => {
    const key = requestKey.value;
    const page = query.value
      ? await $fetch<PublicSearchPage>('/api/search/page', { query: { q: query.value, ...options.value }, signal, retry: 0 })
      : { items: [], counts: { all: 0, article: 0, glint: 0 }, total: 0, page: 1, pageSize: SEARCH_PAGE_SIZE, totalPages: 0 };
    return { ...page, requestKey: key };
  },
);
// Refresh directly so a slow page cannot queue newer clues behind its response.
watch(requestKey, (key) => {
  if (pageFocusRequest.value !== key) pageFocusRequest.value = '';
  void refresh({ dedupe: 'cancel' });
});
const { data: tags } = await useAsyncData<PublicTag[]>('search-tags', () => $fetch<PublicTag[]>('/api/tags'));

const isSearching = computed(() => pending.value || retrying.value || status.value === 'pending');
const hasSearchError = computed(() => Boolean(query.value && (retrying.value || (!isSearching.value && error.value))));
const showResults = computed(() => Boolean(query.value && !isSearching.value && status.value === 'success' && resultPage.value?.requestKey === requestKey.value));
const counts = computed(() => resultPage.value?.counts || { all: 0, article: 0, glint: 0 });
const resultOffset = computed(() => ((resultPage.value?.page || 1) - 1) * SEARCH_PAGE_SIZE);
const filters = [
  { kind: 'all', label: '全部线索', mark: '✦' },
  { kind: 'article', label: '长文', mark: '▤' },
  { kind: 'glint', label: '微光', mark: '✧' },
] as const;
const visibleResults = computed(() => resultPage.value?.items || []);
const suggestions = computed(() => [...new Set([...(tags.value || []).slice(0, 5).map((tag) => tag.tagName), '猫', '雨'])]);
const tokens = computed(() => searchTokens(query.value));

const searchLocation = (next: Partial<SearchOptions> & { q?: string } = {}) => {
  const { q = query.value, kind = selectedKind.value, sort = sortBy.value, page = 1 } = next;
  return { path: '/search', query: { q: q || undefined, kind: kind === 'all' ? undefined : kind, sort: sort === 'recent' ? 'recent' : undefined, page: page > 1 ? String(page) : undefined } };
};
const pageLocation = (page: number) => searchLocation({ page });
const requestPageFocus = (page: number) => {
  pageFocusRequest.value = JSON.stringify([query.value, { ...options.value, page }]);
};

// A paper link may disappear during loading. Return keyboard readers to the
// receipt after completion, unless they have moved to another control meanwhile.
watch([status, isSearching, resultPage], async () => {
  const key = pageFocusRequest.value;
  if (!key || key !== requestKey.value || isSearching.value || !['success', 'error'].includes(status.value)) return;
  if (status.value === 'success' && resultPage.value?.requestKey !== key) return;
  pageFocusRequest.value = '';
  await nextTick();
  if (requestKey.value !== key) return;
  const active = document.activeElement;
  if (active && active !== document.body && active !== document.documentElement && !active.closest('.search-dossier')) return;
  const target = error.value ? retryButton.value : statusRegion.value;
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}, { flush: 'post' });

watch(query, (value) => { searchInput.value = value; });

const retrySearch = async () => {
  if (!query.value || isSearching.value) return;
  retrying.value = true;
  try {
    await refresh();
  } finally {
    const restoreFocus = status.value === 'success' && document.activeElement === retryButton.value;
    retrying.value = false;
    if (restoreFocus) {
      await nextTick();
      statusRegion.value?.focus();
    }
  }
};

const submitSearch = async () => {
  const next = normalizeSearchQuery(searchInput.value);
  searchInput.value = next;
  if (next === query.value && (options.value.page === 1 || error.value)) {
    if (error.value) await retrySearch();
    if (next) rememberClue(next);
    revisitReceipt.value = '';
    return;
  }
  pending.value = Boolean(next);
  try {
    await navigateTo(searchLocation(next ? { q: next } : { q: '', kind: 'all', sort: 'relevance' }));
    if (next && query.value === next) rememberClue(next);
    revisitReceipt.value = '';
  } finally {
    pending.value = false;
  }
};

const clearInput = () => {
  searchInput.value = '';
  inputEl.value?.focus();
};
const onSearchKeydown = (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || !searchInput.value) return;
  event.preventDefault();
  event.stopPropagation();
  clearInput();
};
const revisitClue = (term: string) => { rememberClue(term); revisitReceipt.value = ''; };
const clearRecentClues = async () => {
  clearClues();
  revisitReceipt.value = recentProblem.value ? '' : '已清空这个浏览器的回访线索。';
  await nextTick();
  inputEl.value?.focus({ preventScroll: true });
};

useSeoMeta({
  title: computed(() => query.value ? `搜索：${query.value} | ${siteConfig.name}` : `寻星事务所 · 搜索 | ${siteConfig.name}`),
  description: computed(() => query.value ? `在长文与微光里，寻找与“${query.value}”有关的故事。` : '记得一个词，就能找回一段故事。在生活倒影的寻星事务所，搜索长文、微光、分类和标签。'),
  robots: 'noindex, follow',
});
</script>

<template>
  <section class="search-office">
    <header class="search-office__masthead">
      <div class="search-office__intro">
        <span class="search-office__eyebrow"><span aria-hidden="true">✦</span> BLACKSTAR · LOST & FOUND</span>
        <h1>寻星事务所<span class="search-office__title-star" aria-hidden="true">✧</span></h1>
        <p>记得一个词，就能找回一段故事。</p>
      </div>
      <div class="search-office__mascot" aria-hidden="true">
        <svg viewBox="0 0 160 140" fill="none">
          <circle cx="85" cy="67" r="54" stroke="currentColor" stroke-dasharray="2 7" opacity=".25" />
          <path d="M33 96C20 87 27 71 32 60C37 47 51 36 69 39C88 33 101 48 106 64C113 84 109 103 91 108C76 116 66 108 57 111C45 112 38 106 33 96Z" fill="var(--bs-paper)" stroke="currentColor" stroke-width="1.7" />
          <ellipse cx="48" cy="81" rx="8" ry="4" fill="var(--bs-pink)" opacity=".45" />
          <ellipse cx="84" cy="81" rx="8" ry="4" fill="var(--bs-pink)" opacity=".45" />
          <g class="search-office__eyes" fill="currentColor"><ellipse cx="53" cy="72" rx="2.4" ry="4" /><ellipse cx="79" cy="72" rx="2.4" ry="4" /></g>
          <path d="M62 81Q66 86 70 81M56 39L65 32L74 39" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
          <path d="M65 32L69 22L76 24" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
          <g class="search-office__lens">
            <path d="M121 104L141 124" stroke="currentColor" stroke-width="8" stroke-linecap="round" />
            <circle cx="105" cy="87" r="25" fill="var(--bs-tint-yellow)" stroke="currentColor" stroke-width="2.5" />
            <path d="M89 84C89 76 94 71 101 71" stroke="var(--bs-paper)" stroke-width="4" stroke-linecap="round" />
            <path d="M106 76L109 84L117 87L109 90L106 98L103 90L95 87L103 84Z" fill="var(--bs-yellow)" stroke="currentColor" stroke-width="1.2" />
          </g>
          <path d="M129 27L132 35L140 38L132 41L129 49L126 41L118 38L126 35Z" fill="var(--bs-pink)" />
          <path d="M24 31L26 37L32 39L26 41L24 47L22 41L16 39L22 37Z" fill="var(--bs-lilac)" />
          <path d="M26 111L29 114M32 120L35 123M15 93L11 93" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
        <span>小小线索，认真寻找。</span>
      </div>
    </header>

    <div class="search-office__request">
      <div class="search-office__request-head"><label for="story-query">写下一点点线索</label><span aria-hidden="true">SEARCH REQUEST / 01</span></div>
      <form class="search-form" role="search" method="get" action="/search" @submit.prevent="submitSearch">
        <div class="search-form__field">
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="6" stroke="currentColor" stroke-width="1.6" /><path d="M14.5 14.5L20 20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
          <input id="story-query" ref="inputEl" v-model="searchInput" type="search" name="q" :maxlength="MAX_SEARCH_LENGTH" placeholder="标题、标签，或记忆里的一个词…" aria-describedby="search-help" @keydown="onSearchKeydown" />
          <button v-if="searchInput" type="button" class="search-form__clear" aria-label="清空搜索词" @click="clearInput">×</button>
        </div>
        <input v-if="selectedKind !== 'all'" type="hidden" name="kind" :value="selectedKind" />
        <input v-if="sortBy === 'recent'" type="hidden" name="sort" value="recent" />
        <button type="submit" class="search-form__submit" :disabled="isSearching"><span>{{ isSearching ? '寻星中…' : '出发寻星' }}</span><span aria-hidden="true">↗</span></button>
      </form>
      <p id="search-help" class="search-office__help">多个线索用空格隔开，试试「CSS 动画」。<span>长文与微光，都在这里。</span><span v-if="recentReady" class="search-office__keyboard"><kbd>Esc</kbd> 清空输入 <i aria-hidden="true">·</i> <kbd>Ctrl/⌘K</kbd> 星海罗盘</span></p>
      <SearchRevisitTray v-if="recentReady && (recentTerms.length || recentProblem)" :terms="recentTerms" :problem="recentProblem" @revisit="revisitClue" @clear="clearRecentClues" />
      <p class="search-office__revisit-receipt" role="status" aria-live="polite">{{ revisitReceipt }}</p>
    </div>

    <div class="search-office__workspace">
      <div class="search-office__main">
        <div v-if="query" class="search-office__tools">
          <nav class="search-filters" aria-label="搜索内容类型">
            <NuxtLink v-for="filter in filters" :key="filter.kind" :to="searchLocation({ kind: filter.kind })" :aria-current="selectedKind === filter.kind ? 'page' : undefined" :class="{ 'is-active': selectedKind === filter.kind }">
              <span aria-hidden="true">{{ filter.mark }}</span> {{ filter.label }} <span v-if="showResults" class="search-filters__count">{{ counts[filter.kind] }}</span>
            </NuxtLink>
          </nav>
          <nav class="search-sort" aria-label="搜索结果排序">
            <NuxtLink :to="searchLocation({ sort: 'relevance' })" :aria-current="sortBy === 'relevance' ? 'page' : undefined">最相关</NuxtLink>
            <span aria-hidden="true">/</span>
            <NuxtLink :to="searchLocation({ sort: 'recent' })" :aria-current="sortBy === 'recent' ? 'page' : undefined">最近写下</NuxtLink>
          </nav>
        </div>

        <div :class="{ 'search-error': hasSearchError }">
          <span v-if="hasSearchError" class="search-error__mark" aria-hidden="true">☁</span>
          <div ref="statusRegion" class="search-status" role="status" aria-live="polite" aria-atomic="true" tabindex="-1">
            <template v-if="hasSearchError"><strong>星云遮住了信号</strong><p>{{ retrying ? '正在重新连接…' : '搜索暂时连不上，稍等片刻再试。' }}</p></template>
            <p v-else-if="isSearching" class="search-loading"><span class="search-loading__star" aria-hidden="true">✦</span>正在翻找「{{ pending ? searchInput : query }}」的线索…</p>
            <p v-else-if="showResults" class="search-status__count">
              <template v-if="visibleResults.length">为「{{ query }}」找到 <strong>{{ resultPage?.total }}</strong> {{ selectedKind === 'article' ? '篇长文' : selectedKind === 'glint' ? '束微光' : '条线索' }}<span v-if="(resultPage?.totalPages || 0) > 1" class="search-status__page"> · 第 {{ resultPage?.page }} 页</span></template>
              <template v-else>还没有找到与「{{ query }}」有关的{{ selectedKind === 'article' ? '长文' : selectedKind === 'glint' ? '微光' : '线索' }}。</template>
            </p>
          </div>
          <button v-if="hasSearchError" ref="retryButton" type="button" class="search-error__retry" :aria-disabled="retrying" @click="retrySearch"><span aria-hidden="true">↻</span>{{ retrying ? '连接中…' : '再试一次' }}</button>
        </div>

        <div :aria-busy="isSearching">
          <TransitionGroup v-if="showResults && visibleResults.length" name="search-line" tag="div" class="search-office__results">
            <SearchResultSlip v-for="(result, index) in visibleResults" :key="`${result.kind}:${result.slug}`" :result="result" :query="query" :index="index" :offset="resultOffset" />
          </TransitionGroup>

          <div v-else-if="showResults" class="search-empty">
            <span class="search-empty__drawing" aria-hidden="true">✧<span>︶</span>✧</span>
            <h2>这颗星星，还在远一点的地方</h2>
            <template v-if="selectedKind !== 'all' && counts.all"><p>另一边还有 {{ counts.all }} 条线索，也许故事藏在那里。</p><NuxtLink :to="searchLocation({ kind: 'all' })" class="search-empty__reset">看看全部线索 <span aria-hidden="true">↗</span></NuxtLink></template>
            <p v-else>试试更短的词，或换一种说法。<br />也可以让下面的小线索带路。</p>
            <section v-if="selectedKind === 'all' && tokens.length > 1" class="search-empty__loosen" aria-label="拆开关键词搜索">
              <p>把线索拆开，单独找找：</p>
              <div class="search-suggestions">
                <NuxtLink v-for="token in tokens" :key="token" :to="searchLocation({ q: token, kind: 'all' })">只搜「{{ token }}」 <span aria-hidden="true">↗</span></NuxtLink>
              </div>
            </section>
            <div class="search-suggestions" aria-label="换个关键词"><NuxtLink v-for="term in suggestions.slice(0, 5)" :key="term" :to="searchLocation({ q: term, kind: 'all' })">{{ term }} <span aria-hidden="true">↗</span></NuxtLink></div>
          </div>

          <section v-else-if="!query && !isSearching" class="search-start" aria-labelledby="search-start-title">
            <span class="search-start__pin" aria-hidden="true">✦</span>
            <p class="search-start__eyebrow">还没想好找什么？</p>
            <h2 id="search-start-title">让一个词带路</h2>
            <p>从写过的主题里，挑一枚感兴趣的小线索。</p>
            <div class="search-suggestions"><NuxtLink v-for="term in suggestions" :key="term" :to="searchLocation({ q: term, kind: 'all' })"><span aria-hidden="true">#</span> {{ term }} <span aria-hidden="true">↗</span></NuxtLink></div>
            <span class="search-start__note">每一个词后面，都住着一段小小的生活。</span>
          </section>
        </div>
        <SearchDossierPager v-if="showResults && resultPage && visibleResults.length" :page="resultPage" :location="pageLocation" @navigate="requestPageFocus" />
      </div>

      <aside class="search-guide" aria-labelledby="search-guide-title">
        <span class="search-guide__tape" aria-hidden="true"></span>
        <span class="search-guide__eyebrow">事务所便笺</span>
        <h2 id="search-guide-title">{{ query ? '收到你的线索啦' : '偶遇，也很好' }}</h2>
        <template v-if="query">
          <ul class="search-guide__tokens" aria-label="当前搜索关键词"><li v-for="token in tokens" :key="token">{{ token }}</li></ul>
          <p>每个词都会参与寻找。少一个词，也许就能遇见更多故事。</p>
        </template>
        <p v-else>没有明确的目的地，也能遇见喜欢的故事。</p>
        <nav aria-label="继续发现故事">
          <NuxtLink to="/explore"><span aria-hidden="true">✦</span><span>去灵感星图<small>让心情和运气带路</small></span><b aria-hidden="true">↗</b></NuxtLink>
          <NuxtLink to="/archive"><span aria-hidden="true">▤</span><span>翻翻时光档案<small>顺着时间慢慢遇见</small></span><b aria-hidden="true">↗</b></NuxtLink>
        </nav>
        <NuxtLink v-if="query" to="/search" class="search-guide__restart">收起线索，重新找找 <span aria-hidden="true">↻</span></NuxtLink>
        <span class="search-guide__sign" aria-hidden="true">愿你找到，心里那颗星。</span>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.search-office { --search-line: var(--bs-ink-faint); max-width: 1040px; margin: 0 auto; padding: 2rem 0 4rem; color: var(--bs-ink-body); }
.search-office__masthead { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: 0 1.25rem .7rem; }
.search-office__intro { min-width: 0; }
.search-office__eyebrow { display: inline-flex; align-items: center; gap: .55rem; color: var(--bs-ink-soft); font-size: .65rem; letter-spacing: .16em; }
.search-office__eyebrow > span { color: var(--bs-link); font-size: 1.05rem; }
.search-office h1 { position: relative; width: fit-content; margin: .5rem 0 .5rem; color: var(--bs-ink); font-size: clamp(2rem, 4.5vw, 2.8rem); letter-spacing: .06em; line-height: 1.4; }
.search-office h1::after { position: absolute; inset: auto .25rem .03rem 0; z-index: -1; height: .4rem; border-radius: 50%; background: var(--bs-tint-pink); content: ''; transform: rotate(-2deg); }
.search-office__title-star { position: absolute; top: -.3rem; right: -1.5rem; color: var(--bs-accent-strong); font-size: 1.4rem; transform: rotate(12deg); }
.search-office__intro > p { margin: 0; color: var(--bs-ink-soft); font-size: .94rem; }
.search-office__mascot { display: grid; justify-items: center; flex: 0 0 170px; color: var(--bs-ink); transform: rotate(4deg); }
.search-office__mascot svg { display: block; width: 145px; height: auto; }
.search-office__mascot > span { margin-top: -.4rem; color: var(--bs-ink-soft); font-size: .68rem; letter-spacing: .03em; }
.search-office__lens { transform-origin: 105px 87px; transition: transform var(--bs-dur-mid) var(--bs-ease-pop); }
.search-office__mascot:hover .search-office__lens { transform: rotate(-12deg) translateY(-3px); }
.search-office__eyes { transform-box: fill-box; transform-origin: center; }
.search-office__mascot:hover .search-office__eyes { animation: search-blink var(--bs-dur-slow) ease; }
.search-office__request { position: relative; margin-top: .9rem; padding: 1.25rem 1.5rem 1rem; border: 1px solid var(--bs-hairline); border-radius: 1.1rem; background: var(--bs-paper-strong); box-shadow: var(--bs-shadow-soft); }
.search-office__request::before { position: absolute; inset: 0 1rem auto; height: 3px; border-radius: 0 0 3px 3px; background: repeating-linear-gradient(110deg, var(--bs-pink) 0 18px, transparent 18px 25px, var(--bs-lilac) 25px 43px, transparent 43px 50px); opacity: .55; content: ''; }
.search-office__request-head { display: flex; align-items: center; justify-content: space-between; gap: .5rem; margin-bottom: .7rem; }
.search-office__request-head label { color: var(--bs-ink); font-size: .87rem; }
.search-office__request-head > span { color: var(--bs-ink-soft); font-size: .59rem; letter-spacing: .13em; }
.search-form { display: flex; gap: .65rem; }
.search-form__field { display: flex; align-items: center; flex: 1; min-width: 0; padding-left: .85rem; border: 1px solid var(--search-line); border-radius: .65rem; background: var(--bs-surface-strong); transition: border-color var(--bs-dur-quick), box-shadow var(--bs-dur-quick); }
.search-form__field:focus-within { border-color: var(--bs-link); box-shadow: 0 0 0 3px var(--bs-tint-lilac); }
.search-form__field > svg { flex: 0 0 1.25rem; width: 1.25rem; height: 1.25rem; color: var(--bs-ink-soft); }
.search-form input[type='search'] { min-width: 0; width: 100%; min-height: 3.2rem; padding: .6rem .65rem; border: 0; background: transparent; color: var(--bs-ink); font: inherit; font-size: 1rem; outline: none; appearance: none; }
.search-form input::placeholder { color: var(--bs-ink-soft); font-size: .9rem; opacity: 1; }
.search-form input::-webkit-search-cancel-button { appearance: none; }
.search-form button { font: inherit; cursor: pointer; }
.search-form__clear { flex: 0 0 44px; min-height: 44px; padding: 0; border: 0; border-radius: .5rem; background: transparent; color: var(--bs-ink-soft); font-size: 1.3rem !important; }
.search-form__submit { display: flex; align-items: center; justify-content: center; gap: .7rem; flex: 0 0 auto; min-height: 3.2rem; padding: .65rem 1.15rem; border: 1.5px solid var(--bs-ink-line); border-radius: .65rem; background: var(--bs-yellow); color: var(--bs-ink-on-accent); box-shadow: 3px 3px 0 var(--bs-ink-line); transition: transform var(--bs-dur-quick) var(--bs-ease-pop), box-shadow var(--bs-dur-quick); }
.search-form__submit:hover:not(:disabled) { transform: translate(-1px, -2px) rotate(-1deg); box-shadow: 4px 5px 0 var(--bs-ink-line); }
.search-form__submit:active:not(:disabled) { transform: translate(2px, 2px); box-shadow: 1px 1px 0 var(--bs-ink-line); }
.search-form__submit:disabled { opacity: .65; cursor: wait; }
.search-office__help { display: flex; justify-content: space-between; flex-wrap: wrap; gap: .15rem 1rem; margin: .65rem 0 0; color: var(--bs-ink-soft); font-size: .74rem; line-height: 1.7; }
.search-office__workspace { display: grid; grid-template-columns: minmax(0, 1fr) 220px; align-items: start; gap: 2rem; margin-top: 2rem; }
.search-office__main { min-width: 0; }
.search-office__tools { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .7rem; padding-bottom: .7rem; border-bottom: 1px dashed var(--search-line); }
.search-office__keyboard { display: inline-flex; align-items: center; flex-wrap: wrap; gap: .25rem; margin-left: 0 !important; }
.search-office__keyboard kbd { padding: 0 .25rem; border: 1px solid var(--bs-border-accent); border-radius: .2rem; background: var(--bs-paper); color: var(--bs-ink-body); font: .65rem/1.5 ui-monospace, monospace; }
.search-office__keyboard i { font-style: normal; margin: 0 .1rem; }
.search-office__revisit-receipt { margin: .5rem 0 0; color: var(--bs-ink-soft); font-size: .7rem; line-height: 1.7; }
.search-office__revisit-receipt:empty { margin: 0; }
.search-filters { display: flex; flex-wrap: wrap; gap: .4rem; }
.search-filters a { display: inline-flex; align-items: center; justify-content: center; gap: .3rem; box-sizing: border-box; min-height: 44px; padding: .4rem .7rem; border: 1px solid transparent; border-radius: .55rem; color: var(--bs-ink-soft); font-size: .82rem; text-decoration: none; transition: background var(--bs-dur-quick), transform var(--bs-dur-quick) var(--bs-ease-pop); }
.search-filters a:hover { background: var(--bs-tint-lilac); transform: translateY(-2px); }
.search-filters a.is-active { border-color: var(--search-line); background: var(--bs-tint-yellow); color: var(--bs-ink); }
.search-filters__count { font-size: .7rem; font-variant-numeric: tabular-nums; }
.search-sort { display: flex; align-items: center; gap: .45rem; color: var(--bs-ink-muted); font-size: .74rem; }
.search-sort a { display: inline-flex; align-items: center; min-height: 44px; color: var(--bs-ink-soft); text-decoration: none; text-underline-offset: .35rem; }
.search-sort a[aria-current='page'] { color: var(--bs-ink); text-decoration: underline; text-decoration-color: var(--bs-pink); }
.search-office__results { display: grid; gap: 1rem; }
.search-line-move { transition: transform var(--bs-dur-mid) var(--bs-ease-glide); }
.search-status { min-width: 0; overflow-wrap: anywhere; }
.search-status__count { margin: .85rem 0 1rem; color: var(--bs-ink-soft); font-size: .8rem; }
.search-status__count strong { color: var(--bs-ink); font-weight: 700; }
.search-loading { display: flex; align-items: center; gap: .6rem; margin: 1.7rem 0; color: var(--bs-ink-soft); font-size: .9rem; }
.search-loading__star { display: inline-block; color: var(--bs-link); animation: search-spin var(--bs-dur-drift) ease-in-out infinite; }
.search-error { display: flex; flex-wrap: wrap; align-items: center; gap: .55rem 1rem; margin: 1.2rem 0; padding: .9rem 1rem; border: 1px dashed var(--bs-lilac); border-radius: .7rem; background: var(--bs-tint-lilac); }
.search-error__mark { color: var(--bs-link); font-size: 1.8rem; }
.search-error .search-status { flex: 1; min-width: 8rem; }
.search-error .search-status strong { color: var(--bs-ink); font-size: .95rem; }
.search-error .search-status p { margin: .2rem 0 0; color: var(--bs-ink-body); font-size: .82rem; }
.search-error__retry { display: inline-flex; align-items: center; gap: .4rem; min-height: 44px; padding: .3rem .75rem; border: 1px solid var(--search-line); border-radius: .5rem; background: var(--bs-surface-strong); color: var(--bs-ink); font: inherit; font-size: .8rem; cursor: pointer; }
.search-error__retry[aria-disabled='true'] { cursor: wait; }
.search-start { position: relative; padding: 2rem 1.8rem 1.6rem; border: 1px solid var(--bs-hairline); border-radius: .5rem .5rem 1.1rem .5rem; background: repeating-linear-gradient(transparent 0 31px, var(--bs-tint-lilac) 31px 32px), var(--bs-surface-soft); }
.search-start__pin { position: absolute; top: -.7rem; left: 1.5rem; display: grid; place-items: center; width: 1.6rem; height: 1.6rem; border: 1px solid var(--bs-ink-line); border-radius: 50%; background: var(--bs-pink); color: var(--bs-ink-on-accent); box-shadow: 1px 2px 0 var(--bs-ink-line); transform: rotate(-15deg); }
.search-start__eyebrow { margin: 0 0 .3rem; color: var(--bs-ink-soft); font-size: .77rem; }
.search-start h2 { margin: 0; color: var(--bs-ink); font-size: 1.45rem; }
.search-start h2 + p { margin: .5rem 0 0; color: var(--bs-ink-soft); font-size: .85rem; line-height: 1.85; }
.search-suggestions { display: flex; flex-wrap: wrap; gap: .65rem; margin-top: 1.25rem; }
.search-suggestions a { display: inline-flex; align-items: center; gap: .45rem; box-sizing: border-box; min-height: 44px; padding: .45rem .8rem; border: 1px solid var(--search-line); border-radius: .4rem; background: var(--bs-paper); color: var(--bs-ink-body); font-size: .83rem; text-decoration: none; box-shadow: 2px 2px 0 var(--bs-tint-lilac); transition: transform var(--bs-dur-base) var(--bs-ease-pop), box-shadow var(--bs-dur-base); }
.search-suggestions a:nth-child(3n + 1) { transform: rotate(-2deg); }
.search-suggestions a:nth-child(3n) { transform: rotate(2deg); }
.search-suggestions a:hover { transform: translateY(-4px) rotate(-3deg); box-shadow: 3px 5px 0 var(--bs-tint-pink); }
.search-suggestions a > span:last-child { color: var(--bs-ink-soft); }
.search-start__note { display: block; margin-top: 1.5rem; color: var(--bs-ink-soft); font-size: .74rem; }
.search-guide { position: sticky; top: 5.5rem; padding: 1.35rem 1rem 1rem; border: 1px solid var(--bs-hairline); border-radius: .3rem .7rem .5rem .7rem; background: var(--bs-tint-yellow); transform: rotate(1deg); }
.search-guide__tape { position: absolute; top: -.55rem; left: calc(50% - 1.6rem); width: 3.2rem; height: 1.1rem; background: var(--bs-tint-pink); border: 1px solid var(--bs-border-accent); transform: rotate(-8deg); }
.search-guide__eyebrow { color: var(--bs-ink-soft); font-size: .66rem; letter-spacing: .12em; }
.search-guide h2 { margin: .45rem 0 .6rem; color: var(--bs-ink); font-size: 1.05rem; }
.search-guide > p { color: var(--bs-ink-body); font-size: .78rem; line-height: 1.9; }
.search-guide__tokens { display: flex; flex-wrap: wrap; gap: .35rem; margin: .6rem 0; padding: 0; list-style: none; }
.search-guide__tokens li { max-width: 100%; padding: .12rem .45rem; border-bottom: 1px dashed var(--bs-ink-soft); color: var(--bs-ink); font-size: .82rem; overflow-wrap: anywhere; }
.search-guide nav { display: grid; margin-top: .9rem; padding-top: .7rem; border-top: 1px dashed var(--search-line); }
.search-guide nav a { display: flex; align-items: center; gap: .5rem; min-height: 3.4rem; color: var(--bs-ink); font-size: .82rem; text-decoration: none; }
.search-guide nav a > span:first-child { color: var(--bs-ink-soft); font-size: 1.1rem; }
.search-guide nav small { display: block; margin-top: .15rem; color: var(--bs-ink-soft); font-size: .69rem; }
.search-guide nav b { margin-left: auto; font-weight: 400; transition: transform var(--bs-dur-quick) var(--bs-ease-pop); }
.search-guide nav a:hover b { transform: translate(2px, -2px); }
.search-guide__restart { display: flex; align-items: center; justify-content: space-between; gap: .3rem; min-height: 44px; margin-top: .5rem; border-top: 1px dashed var(--search-line); color: var(--bs-ink-body); font-size: .72rem; text-decoration: none; }
.search-guide__sign { display: block; margin-top: .9rem; color: var(--bs-ink-soft); font-size: .66rem; text-align: right; }
.search-empty { padding: 2rem 1.25rem; border: 1px dashed var(--search-line); border-radius: .8rem; background: var(--bs-surface-soft); text-align: center; }
.search-empty__drawing { display: inline-flex; align-items: center; gap: .3rem; margin-bottom: .5rem; color: var(--bs-link); font-size: 2.1rem; letter-spacing: .1em; }
.search-empty__drawing > span { color: var(--bs-ink-soft); font-size: 1.6rem; }
.search-empty h2 { margin: .5rem 0; color: var(--bs-ink); font-size: 1.2rem; }
.search-empty p { color: var(--bs-ink-soft); font-size: .87rem; line-height: 1.9; }
.search-empty__reset { display: inline-flex; align-items: center; gap: .5rem; min-height: 44px; color: var(--bs-link); font-size: .86rem; }
.search-empty .search-suggestions { justify-content: center; }
.search-empty__loosen { margin-top: 1rem; padding-top: .8rem; border-top: 1px dashed var(--search-line); animation: search-clues-in var(--bs-dur-mid) var(--bs-ease-pop) both; }
.search-empty__loosen > p { margin: 0; font-size: .75rem; }
.search-empty__loosen .search-suggestions { margin-top: .55rem; }
@keyframes search-clues-in { from { opacity: .45; transform: translateY(5px) rotate(-.4deg); } to { opacity: 1; transform: none; } }
.search-office :is(a, button):focus-visible, .search-status:focus-visible { outline: 2px solid var(--bs-link); outline-offset: 4px; }
@keyframes search-spin { 0%, 100% { transform: rotate(-12deg) scale(1); } 50% { transform: rotate(60deg) scale(1.2); } }
@keyframes search-blink { 0%, 40%, 70%, 100% { transform: scaleY(1); } 55% { transform: scaleY(.1); } }
@media (max-width: 800px) {
  .search-office__workspace { grid-template-columns: minmax(0, 1fr) 190px; gap: 1.1rem; }
  .search-office__request { padding: 1.1rem 1.1rem .9rem; }
  .search-start { padding: 1.6rem 1.2rem; }
}
@media (max-width: 640px) {
  .search-office { padding-top: 1.1rem; }
  .search-office__masthead { gap: .4rem; padding: 0 .4rem .3rem; }
  .search-office__eyebrow { gap: .3rem; font-size: .49rem; letter-spacing: .1em; }
  .search-office h1 { margin: .45rem 0 .35rem; font-size: 1.95rem; }
  .search-office__intro > p { font-size: .8rem; line-height: 1.7; }
  .search-office__mascot { flex-basis: 90px; }
  .search-office__mascot svg { width: 90px; }
  .search-office__mascot > span { display: none; }
  .search-office__request { padding: 1.1rem .9rem .8rem; }
  .search-office__request-head > span { font-size: .48rem; letter-spacing: .06em; }
  .search-form { gap: .55rem; }
  .search-form__field { padding-left: .55rem; }
  .search-form__field > svg { flex-basis: 1rem; width: 1rem; height: 1rem; }
  .search-form input[type='search'] { min-height: 3rem; padding: .5rem .4rem; font-size: 1rem; }
  .search-form input::placeholder { font-size: .75rem; }
  .search-form__submit { min-height: 3rem; gap: .3rem; padding: .5rem .7rem; font-size: .85rem; }
  .search-office__help { font-size: .65rem; }
  .search-office__workspace { grid-template-columns: minmax(0, 1fr); gap: 1.8rem; margin-top: 1.6rem; }
  .search-guide { position: relative; top: auto; max-width: none; margin: 0 .3rem; }
  .search-guide nav { grid-template-columns: 1fr 1fr; gap: 1rem; }
  .search-guide__sign { margin-top: .6rem; }
  .search-office__tools { gap: .1rem .5rem; }
  .search-filters { gap: .2rem; }
  .search-filters a { gap: .2rem; padding: .35rem .45rem; font-size: .76rem; }
  .search-sort { gap: .3rem; font-size: .69rem; }
  .search-empty { padding: 1.5rem .9rem; }
  .search-empty h2 { font-size: 1.05rem; }
}
@media (max-width: 360px) { .search-office h1 { font-size: 1.75rem; } .search-office__mascot { flex-basis: 74px; } .search-office__mascot svg { width: 74px; } .search-form__submit { padding: .5rem; } .search-form__submit > span:last-child { display: none; } }
@media (prefers-reduced-motion: reduce) { .search-loading__star, .search-office__mascot:hover .search-office__eyes, .search-empty__loosen { animation: none; } .search-line-move, .search-office__lens, .search-form__submit, .search-suggestions a, .search-filters a, .search-guide nav b { transition: none; } }
html.bs-reduced-motion .search-loading__star, html.bs-reduced-motion .search-office__eyes, html.bs-reduced-motion .search-empty__loosen, html.bs-motion-paused .search-empty__loosen { animation: none; }
</style>
