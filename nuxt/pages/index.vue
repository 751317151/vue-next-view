<script setup lang="ts">
import { siteConfig } from '../../src/config/site';
import { canResumeReading, readingPercent } from '../../src/utils/reading-progress';
import type { PublicArticleListItem, PublicCategory, PublicGlint } from '../types/public';
usePageSeo({
  path: '/',
  title: siteConfig.name,
  description: siteConfig.description,
});

// Both themes open on the original middle illustration.
useHead({
  link: [{ rel: 'preload', as: 'image', href: '/bg1.webp', fetchpriority: 'high', type: 'image/webp' }],
});
// 首页的 100svh 大图会盖住 body 的固定渐变，切到纯色底能省掉一层全屏合成。
useHead({ bodyAttrs: { class: 'bs-home' } });

const [{ data: articles }, { data: categories }, { data: glints }] = await Promise.all([
  useAsyncData<PublicArticleListItem[]>('public-articles', () => $fetch<PublicArticleListItem[]>('/api/articles')),
  useAsyncData<PublicCategory[]>('public-categories', () => $fetch<PublicCategory[]>('/api/categories')),
  useAsyncData<PublicGlint[]>('public-glints', () => $fetch<PublicGlint[]>('/api/glints')),
]);

const latest = computed(() => (articles.value || []).slice(0, 6));
const notes = computed(() => glints.value?.slice(0, 3) || []);
// Keep the list height stable when history restores the scroll position
// after a reader opens a letter further down the page.
const selectedCategory = useState('home-story-category', () => '');
const delivery = useState('home-post-delivery', () => 0);
const filtersReady = ref(false);
const homeEl = ref<HTMLElement | null>(null);
const storyStage = ref<HTMLElement | null>(null);
const storyGrid = ref<HTMLElement | null>(null);
const { changingStories, transitionStories } = useHomeChoreography(homeEl, storyStage, storyGrid);
useHomeScroll(homeEl);
const selectCategory = (name: string) => {
  if (name !== selectedCategory.value) void transitionStories(() => { selectedCategory.value = name; });
};
const categoryOf = (article: PublicArticleListItem) => article.category?.trim() || '随笔';
const latestCategories = computed(() => {
  const counts = new Map<string, number>();
  for (const article of latest.value) {
    const category = categoryOf(article);
    counts.set(category, (counts.get(category) || 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, count }));
});
const visibleLatest = computed(() => selectedCategory.value
  ? latest.value.filter((article) => categoryOf(article) === selectedCategory.value)
  : latest.value);
watch(latestCategories, (next) => {
  if (!next.some((category) => category.name === selectedCategory.value)) selectedCategory.value = '';
}, { immediate: true });
/**
 * 「接着读」只在客户端出现：localStorage 里没有记录时整块不渲染，
 * SSR 和首次水合都不会多出一块占位，首页不会跳。
 */
const { items: readingTrail, hydrate: hydrateReadingTrail } = useReadingTrail();
const nextRead = computed(() => {
  const inProgress = readingTrail.value
    .filter((item) => canResumeReading(item.progress))
    .sort((a, b) => b.at - a.at);
  const picked = inProgress[0];
  if (!picked) return null;
  return {
    ...picked,
    percent: readingPercent(picked.progress),
  };
});

// Restore the exact letter for each history entry, including after a reload.
const restorePost = () => {
  const saved = window.history.state?.postOffice;
  if (!saved) return;
  const index = notes.value.findIndex(note => note.slug === saved.slug);
  const n = saved.delivery;
  // A new publication may have changed the order or displaced this note.
  delivery.value = index >= 0 && Number.isSafeInteger(n) && n > 0 && (n - 1) % notes.value.length === index
    ? n : index + 1;
  selectedCategory.value = latestCategories.value.some(category => category.name === saved.category) ? saved.category : '';
};
if (import.meta.client) {
  if (useNuxtApp().isHydrating) onMounted(restorePost);
  else restorePost();
}
onMounted(() => {
  hydrateReadingTrail();
  filtersReady.value = true;
});
</script>

<template>
  <div ref="homeEl" class="home-page">
    <HomeHero :latest-article="latest[0]" />

    <div id="home-body" class="home" tabindex="-1">
      <ClientOnly>
        <NuxtLink v-if="nextRead" :to="`/article/${nextRead.slug}`" class="home__continue">
          <span>接着读</span>
          <strong>{{ nextRead.title }}</strong>
          <span v-if="nextRead.headingText" class="home__continue-heading">{{ nextRead.headingText }}</span>
          <span class="home__percent">已读 {{ nextRead.percent }}%</span>
        </NuxtLink>
      </ClientOnly>

      <div class="home__chapters">
        <section class="home__latest" aria-labelledby="latest-articles-title">
          <div class="home__flight" data-home-scene aria-hidden="true">
            <svg viewBox="0 0 1060 118" fill="none" stroke-linecap="round" stroke-linejoin="round">
              <path id="article-flight" d="M1042 23C850 150 720-17 525 65C398 119 407 10 469 29C547 54 404 123 231 65Q110 24 22 92" pathLength="1" />
              <use href="#article-flight" stroke="currentColor" stroke-dasharray=".005 .012" stroke-width="2" opacity=".29" />
              <use class="home__ink" href="#article-flight" stroke="var(--home-pen)" stroke-dasharray="1" stroke-width="2.4" />
              <g class="home__airmail" stroke="#243e56" stroke-width="2.5">
                <path d="M-34-18 40 0-30 20-15 0Z" fill="#fffbea" />
                <path d="M-15 0H40L-16 10-26 23Z" fill="#8ecbda" />
              </g>
            </svg>
          </div>
          <div class="home__section-head">
            <h2 id="latest-articles-title" data-home-reveal>
              <svg aria-hidden="true" viewBox="0 0 84 70" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">
                <path d="M5 31 55 13l13 38-47 16Z" fill="#ee966e" stroke="none" />
                <path d="m7 22 48-12 10 39-48 13Z" fill="var(--bs-paper)" />
                <path d="m18 32 23-6M21 40l16-4m-14 12 11-3" />
                <path d="m39 45 5-13L68 4q3-4 7 0l4 4-29 34Z" fill="#ffcf71" stroke="#21455b" />
                <path d="m44 32 6 9m16-34 8 8m-34 29 5-2-3-3Z" stroke="#21455b" />
              </svg>
              最新文章
            </h2>
            <NuxtLink to="/archive">文章归档 <span aria-hidden="true">→</span></NuxtLink>
          </div>
          <div v-if="latestCategories.length > 1" class="home__story-toolbar">
            <div class="home__story-filters" role="group" aria-label="按分类筛选文章">
              <button type="button" :disabled="!filtersReady" :aria-pressed="!selectedCategory" aria-controls="home-stories" @click="selectCategory('')">全部 <span>{{ latest.length }}</span></button>
              <button
                v-for="category in latestCategories"
                :key="category.name"
                type="button"
                :disabled="!filtersReady"
                :aria-pressed="selectedCategory === category.name"
                :aria-label="`只看${category.name}`"
                aria-controls="home-stories"
                @click="selectCategory(category.name)"
              >{{ category.name }} <span>{{ category.count }}</span></button>
            </div>
            <p class="home__story-count" role="status" aria-atomic="true">显示 {{ visibleLatest.length }} / {{ latest.length }} 篇文章</p>
          </div>
          <div ref="storyStage" class="home__story-stage" :class="{ 'is-changing': changingStories }">
            <div id="home-stories" ref="storyGrid" class="home__grid">
              <ArticleCard
                v-for="(article, index) in visibleLatest"
                :key="article.slug"
                :article="article"
                :featured="index === 0"
                data-home-reveal
                :data-reveal-order="index"
              />
              <p v-if="!latest.length" class="home__empty">还没有公开的文章。</p>
            </div>
          </div>
        </section>

        <HomePostOffice v-if="notes.length" v-model="delivery" :notes="notes" :category="selectedCategory" />

        <section v-if="notes.length" class="home__glints" aria-labelledby="home-glints-title" data-home-reveal>
          <div class="home__section-head">
            <h2 id="home-glints-title">
              <svg aria-hidden="true" viewBox="0 0 84 70" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">
                <path d="M11 28Q40 23 66 29L63 55Q47 61 12 56Z" fill="#ffbf74" stroke="none" />
                <path d="M55 32q23-2 15 11-3 6-18 5M8 27q-1 31 20 32 29 4 28-32M3 63q22 6 60-1M9 27q26-5 47 0-12 7-47 0M24 17q-7-6 1-13M38 18q-5-3 2-10M70 4q0 9 9 11-9 2-9 11-2-10-10-11 9-2 10-11Z" />
              </svg>
              短记
            </h2>
            <NuxtLink to="/glints">全部短记 <span aria-hidden="true">→</span></NuxtLink>
          </div>
          <HomeGlints :glints="notes" />
        </section>
      </div>

      <HomeSignalStation data-home-reveal>
        <nav v-if="categories?.length" class="home__paths" aria-label="文章分类" data-home-reveal>
          <NuxtLink to="/categories">全部分类 <span aria-hidden="true">→</span></NuxtLink>
          <NuxtLink v-for="category in categories" :key="category.id" :to="`/categories/${category.slug}`">
            {{ category.categoryName }} <span>{{ category.articleCount || 0 }} 篇</span>
          </NuxtLink>
        </nav>
      </HomeSignalStation>
    </div>
  </div>
</template>

<style scoped>
.home {
  width: min(100%, 67rem);
  margin-inline: auto;
  padding: 0 0 2rem;
  scroll-margin-top: 3.5rem;
}
.home:focus { outline: none; }
.home__chapters { display: grid; grid-template-columns: minmax(0,1fr); gap: clamp(4rem, 8.5vw, 7rem); }
.home__latest, .home__glints { min-width: 0; }
.home__section-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .4rem; }
.home__section-head h2 {
  position: relative; isolation: isolate; display: inline-flex; align-items: center; gap: .45em;
  margin: 0; font: 600 clamp(1.6rem, 3vw, 2.35rem)/1.45 var(--bs-font-hand); letter-spacing: .09em;
}
.home__section-head h2::before {
  content: ''; z-index: -1; position: absolute; inset: auto -.15em 10% 1.8em; height: .34em;
  clip-path: polygon(0 22%, 67% 0,100% 32%,94% 62%,100% 82%,33% 96%,0 100%,6% 68%);
  background: var(--home-highlight); rotate: -2deg;
}
.home__section-head svg { width: 1.45em; rotate: -5deg; color: var(--bs-ink-body); }
.home__section-head a, .home__paths a { display: inline-flex; align-items: center; gap: .4rem; min-height: 44px; color: var(--bs-link); font-size: 1rem; text-decoration: none; }
.home__section-head a span { font-size: 1.4rem; }
.home__section-head a:is(:hover,:focus-visible), .home__paths a:is(:hover,:focus-visible), .home__continue:is(:hover,:focus-visible) strong { text-decoration: underline; text-underline-offset: .3em; }
.home :is(a,button):focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }
.home__story-toolbar { margin: .9rem 0 .5rem; }
.home__story-filters { display: flex; flex-wrap: wrap; gap: 0 clamp(.8rem, 2.8vw, 2.1rem); }
.home__story-filters button {
  position: relative; display: inline-flex; align-items: center; gap: .3rem; min-width: 44px; min-height: 44px;
  max-width: 100%; padding: 0; background: none; border: 0; color: var(--bs-ink-soft);
  font: inherit; font-size: 1.02rem; overflow-wrap: anywhere; cursor: pointer;
}
.home__story-filters button::after {
  content: ''; position: absolute; left: 0; bottom: .26rem; width: 95%; height: .31rem;
  border-top: 2px solid var(--home-pen); border-radius: 50%; transform: scaleX(0) rotate(-4deg); transform-origin: left;
}
.home__story-filters button[aria-pressed="true"], .home__story-filters button:hover:not(:disabled) { color: var(--bs-link-strong); }
.home__story-filters button[aria-pressed="true"]::after { transform: scaleX(1) rotate(-4deg); }
.home__story-filters button:disabled { cursor: default; }
.home__story-filters button span { font-size: .78rem; margin-top: -.6em; font-variant-numeric: tabular-nums; }
.home__story-count { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.home__story-stage { display: flow-root; overflow-anchor: none; }
.home__story-stage.is-changing { overflow: clip; }
.home__grid { display: grid; grid-template-columns: minmax(0,1fr); row-gap: clamp(2.5rem, 5.5vw, 4rem); padding: 1.85rem 0 .5rem; }
.home__empty { margin-block: 2rem; color: var(--bs-ink-soft); }
.home__continue, .home__paths { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem 1.2rem; }
.home__continue { margin-top: 2.25rem; padding: .6rem 1.2rem; background: var(--bs-paper); border-left: .28rem solid var(--home-pen); color: var(--bs-link); text-decoration: none; font-size: .95rem; overflow-wrap: anywhere; }
.home__continue strong { color: var(--bs-ink); font-size: 1rem; }
.home__continue-heading { color: var(--bs-ink-soft); }
.home__percent { margin-left: auto; white-space: nowrap; }
.home__paths { margin-top: 1rem; gap: 0 1rem; }
.home__paths a { min-height: 46px; color: var(--bs-ink-body); font-size: .94rem; overflow-wrap: anywhere; }
.home__paths a:first-child { flex-basis: 100%; color: var(--bs-link); }
.home__paths a:not(:first-child) span { color: var(--bs-ink-muted); font-size: .78rem; white-space: nowrap; }
.home__glints { position: relative; isolation: isolate; }
#home-glints-title { scroll-margin-top: 6rem; }
.home__glints::before {
  content: ''; position: absolute; z-index: -1; inset: -4rem calc(50% - 50vw) -5rem; pointer-events: none;
  mask-image: linear-gradient(transparent, #000 19% 84%, transparent);
  background: radial-gradient(ellipse 65% 62% at 78% 46%, var(--home-blush), transparent), radial-gradient(ellipse 65% 61% at 14% 54%, var(--home-wash), transparent);
}
.home__glints > .home__section-head { margin-bottom: clamp(1.25rem, 3.5vw, 3rem); }
.home__flight { --arrival: 1; grid-column: 1 / -1; min-width: 0; pointer-events: none; }
.home__flight svg { display: block; width: 100%; overflow: visible; }
.home__ink { stroke-dashoffset: calc(1 - var(--arrival)); }
.home__airmail { offset-path: url(#article-flight); offset-distance: calc(var(--arrival) * 100%); offset-anchor: 0 0; }
@media (max-width: 600px) {
  .home__flight { margin-block: .9rem .4rem; }
  .home__airmail { transform: scale(1.5); }
}
@media (min-width: 980px) {
  .home__latest { display: grid; grid-template-columns: auto 1fr auto; align-items: center; }
  .home__latest > .home__section-head { display: contents; }
  .home__latest > .home__section-head a { grid-column: 3; grid-row: 2; }
  .home__story-toolbar { margin: 0 2.4rem; grid-column: 2; grid-row: 2; }
  .home__story-stage { grid-column: 1 / -1; min-width: 0; margin-top: 1.75rem; }
  .home__grid { grid-template-columns: minmax(0, 1.08fr) minmax(0,.92fr); column-gap: clamp(3rem, 7vw, 7rem); align-items: start; }
}
@media (max-width: 979px) { .home { max-width: 40rem; } }
@media (max-width: 1099px) {
  .home__paths { justify-content: center; }
  .home__paths a:first-child { justify-content: center; }
}
@media (max-width: 480px) {
  .home { width: calc(100% - 1.5rem); }
  .home__story-filters { justify-content: space-between; gap: 0 .28rem; }
  .home__story-filters button { font-size: clamp(.83rem, 3.95vw, .97rem); gap: .2rem; }
  .home__story-filters button span { font-size: .7rem; }
  .home__story-toolbar { margin-block: .4rem 0; }
  .home__grid { padding-top: 1.45rem; }
  .home__section-head a { font-size: .9rem; }
}
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) .home__story-filters button::after { transition: transform .36s var(--bs-ease-glide); }
  html:not(.bs-reduced-motion,.bs-motion-paused) .home__section-head a span { transition: translate .36s var(--bs-ease-glide); }
  html:not(.bs-reduced-motion,.bs-motion-paused) .home__section-head a:is(:hover,:focus-visible) span { translate: .25rem; }
}
</style>
