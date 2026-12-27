<script setup lang="ts">
import { siteConfig } from '../../../src/config/site';
import type { PublicGlint } from '../../types/public';
import { linkedGlintSlug } from '../../utils/glint-hash';

const { data: glints, error } = await useAsyncData<PublicGlint[]>(
  'public-glints',
  () => $fetch<PublicGlint[]>('/api/glints'),
);
if (import.meta.server && error.value) setResponseStatus(503);

useCollectionSeo({
  path: '/glints',
  title: `微光 | ${siteConfig.name}`,
  description: '生活里那些适合一两分钟读完的短记：一段路、一句话、一个当天的小发现。',
  items: () => (glints.value || []).map((glint) => ({
    articleTitle: glint.title,
    slug: glint.slug,
    path: glint.path || `/glints#${encodeURIComponent(glint.slug)}`,
  })),
});

const total = computed(() => (glints.value || []).length);
const view = ref<'calendar' | 'list'>('calendar');
const route = useRoute();
let mounted = false;
const showLinkedGlint = () => {
  if (mounted && linkedGlintSlug(window.location.hash, glints.value || [])) view.value = 'list';
};

// Fragments are absent from SSR requests. Keep the first client render identical,
// then reveal a real old permalink after mounting; manual view choices stay local.
onMounted(() => {
  mounted = true;
  showLinkedGlint();
});
watch([() => route.hash, glints], showLinkedGlint, { flush: 'post' });
</script>

<template>
  <div class="glints-page">
    <header class="glints-page__head">
      <svg viewBox="0 0 78 64" width="74" height="62" fill="none" aria-hidden="true">
        <path d="M7 22 55 6l15 39-50 15Z" fill="#dc9768"/>
        <path d="m13 15 50-8 8 40-51 8Z" fill="#fff4ce" stroke="currentColor" stroke-width="2"/>
        <path d="M19 19 59 12l5 28-40 7Z" fill="#76bbc4"/>
        <path d="m22 35 11-12 9 6 8-7 13 9 1 9-40 7Z" fill="#376478"/>
        <circle cx="47" cy="20" r="4" fill="#fff0ab"/>
        <path d="M12 1Q13 11 23 11 12 12 12 22 11 12 1 11 11 10 12 1Z" fill="#ffcb64" stroke="currentColor" stroke-width="1.5"/>
      </svg>
      <h1>微光</h1>
      <span v-if="!error" class="glints-page__count">{{ total }} 条短记</span>
    </header>

    <section v-if="error" class="glints-page__unavailable" role="status">
      <span aria-hidden="true">⌁</span>
      <h2>短记暂时无法加载</h2>
      <p>这次没有取到公开短记，可以稍后重试。</p>
      <a href="/glints">重新看看 <span aria-hidden="true">↗</span></a>
    </section>
    <template v-else-if="glints?.length">
      <GlintProjector :glints="glints" />
      <div class="glints-page__browsing">
        <div class="glints-page__view" role="group" aria-label="短记浏览方式">
          <button
            type="button"
            class="glints-page__view-btn"
            :class="{ 'is-active': view === 'calendar' }"
            :aria-pressed="view === 'calendar'"
            @click="view = 'calendar'"
          >
            拾光年历
          </button>
          <button
            type="button"
            class="glints-page__view-btn"
            :class="{ 'is-active': view === 'list' }"
            :aria-pressed="view === 'list'"
            @click="view = 'list'"
          >
            纸带清单
          </button>
        </div>

        <GlintCalendar v-if="view === 'calendar'" :glints="glints" />
        <GlintStrip v-else :glints="glints" :limit="999" />
      </div>
    </template>
    <p v-else class="glints-page__empty">还没有公开短记。</p>
  </div>
</template>

<style scoped>
.glints-page { max-width: 1040px; margin: 0 auto; padding: 1.6rem 0 6rem; }
.glints-page__browsing { max-width: 780px; margin-inline: auto; }
.glints-page__unavailable { display: grid; justify-items: start; gap: .6rem; margin-top: 1.5rem; padding: 1.5rem; border: 1px dashed var(--bs-border-accent); border-radius: .6rem; background: var(--bs-paper-strong); }
.glints-page__unavailable > span { color: var(--bs-accent-ink); font-size: 2rem; }
.glints-page__unavailable h2 { margin: 0; color: var(--bs-ink); font-size: 1.2rem; }
.glints-page__unavailable p { margin: 0; color: var(--bs-ink-soft); font-size: .85rem; line-height: 1.8; }
.glints-page__unavailable a { display: inline-flex; align-items: center; gap: 1rem; min-height: 44px; padding: .4rem .7rem; border: 1px solid var(--bs-border-accent); border-radius: .3rem; color: var(--bs-ink-body); font-size: .8rem; text-decoration: none; }
.glints-page__unavailable a:focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 4px; }

.glints-page__head { display: flex; gap: .9rem; align-items: center; margin-block: 1rem 2.4rem; }
.glints-page__head h1 { margin: 0; font-size: clamp(2.15rem,4.3vw,3.25rem); letter-spacing: .08em; font-weight: 600; }
.glints-page__count { align-self: end; margin-bottom: .5rem; color: var(--bs-ink-soft); font-size: .95rem; }
.glints-page__view { display: flex; gap: 1.25rem; margin-bottom: 1rem; border-bottom: 1px solid var(--home-rule); }
.glints-page__view-btn { display: inline-flex; align-items: center; min-height: 44px; padding: .25rem; border: 0; border-bottom: 3px solid transparent; background: transparent; color: var(--bs-ink-soft); font: inherit; font-size: 1.05rem; cursor: pointer; }
.glints-page__view-btn:hover, .glints-page__view-btn.is-active { color: var(--bs-ink); border-color: var(--home-pen); }
.glints-page__view-btn:focus-visible { outline: 2px solid var(--bs-link); outline-offset: 2px; }
@media (max-width: 740px) {
  .glints-page { padding: .6rem .55rem 3rem; }
  .glints-page__head { margin: .5rem 0 1rem; gap: .55rem; }
  .glints-page__head svg { width: 3rem; height: auto; }
  .glints-page__count { margin-bottom: .3rem; }
}
</style>
