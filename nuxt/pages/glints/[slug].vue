<script setup lang="ts">
import { siteConfig } from '../../../src/config/site';
import type { PublicGlint } from '../../types/public';
import { getContentPageError } from '../../utils/content-page-error';

const route = useRoute();
const slug = String(route.params.slug || '');

// 微光之间通过前后链接互相跳转；强制按完整路径重建页面，
// 避免复用组件时仍显示上一条微光的标题和正文。
definePageMeta({ key: (current) => current.fullPath });

if (!slug) {
  throw createError(getContentPageError(undefined, { resource: 'glint' }));
}

const { data: glint, error } = await useAsyncData<PublicGlint>(
  `public-glint-${slug}`,
  () => $fetch<PublicGlint>(`/api/glints/${encodeURIComponent(slug)}`),
);

if (error.value || !glint.value) {
  throw createError(getContentPageError(error.value, { resource: 'glint' }));
}

const item = glint.value;
const fromPost = shallowRef<{ slug: string; delivery: number; category: string }>();
onMounted(() => {
  const saved = window.history.state?.postOffice;
  if (saved?.slug === item.slug) fromPost.value = saved;
});
const canonicalPath = `/glints/${encodeURIComponent(item.slug)}`;
const runtimeConfig = useRuntimeConfig();
const requestUrl = useRequestURL();
const origin = String(runtimeConfig.public.siteUrl || '').replace(/\/$/, '') || requestUrl.origin;
const canonical = new URL(canonicalPath, origin).toString();
const description = item.summary || item.text.slice(0, 150);
const image = new URL(item.video?.poster || '/bg1.jpg', origin).toString();

usePageSeo({
  path: canonicalPath,
  title: `${item.title} | 微光 | ${siteConfig.name}`,
  description,
  type: 'article',
  image,
  jsonLd: {
    '@context': 'https://schema.org',
    '@type': 'SocialMediaPosting',
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    headline: item.title,
    description,
    image,
    articleBody: item.text,
    datePublished: item.date,
    dateModified: item.date,
    inLanguage: siteConfig.locale,
    author: { '@type': 'Person', name: siteConfig.author },
    publisher: { '@type': 'Person', name: siteConfig.author },
    isPartOf: {
      '@type': 'CollectionPage',
      name: '微光',
      url: new URL('/glints', origin).toString(),
    },
  },
});

useSeoMeta({
  articlePublishedTime: item.date,
  articleModifiedTime: item.date,
  articleAuthor: [siteConfig.author],
  ogImageAlt: item.video?.description || item.title,
});

const dayLabel = (value: string) => {
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${Number(match[1])} 月 ${Number(match[2])} 日` : value;
};

const { data: allGlints } = await useAsyncData<PublicGlint[]>(
  'public-glints',
  () => $fetch<PublicGlint[]>('/api/glints'),
);
const neighbours = computed(() => {
  const list = allGlints.value || [];
  const index = list.findIndex((entry) => entry.slug === item.slug);
  return index < 0 ? { newer: null, older: null } : {
    newer: list[index - 1] || null,
    older: list[index + 1] || null,
  };
});

</script>

<template>
  <article class="glint-detail" :class="{ 'from-post': fromPost }">
    <nav class="glint-detail__crumbs" aria-label="面包屑">
      <NuxtLink to="/">首页</NuxtLink>
      <span aria-hidden="true">✧</span>
      <NuxtLink to="/glints">微光</NuxtLink>
      <span aria-hidden="true">✧</span>
      <span aria-current="page">{{ item.title }}</span>
    </nav>

    <div class="glint-detail__stage">
      <header class="glint-detail__head">
        <div class="glint-detail__heading">
          <p class="glint-detail__date">
            <time :datetime="item.date">{{ dayLabel(item.date) }}</time>
            <span aria-hidden="true">·</span>
            <span>{{ fromPost ? '黄昏邮局 · 来信' : '一则微光' }}</span>
          </p>
          <h1>{{ item.title }}</h1>
          <p v-if="item.summary" class="glint-detail__summary">{{ item.summary }}</p>
        </div>
      </header>

      <GlintVideo v-if="item.video" :video="item.video" />
      <GlintIllustration v-else-if="item.illustration" :kind="item.illustration" />
      <div class="glint-detail__body" v-html="item.html"></div>
      <div class="glint-detail__actions">
        <NuxtLink v-if="fromPost" :to="{ path: '/', hash: '#home-post-office', state: { postOffice: fromPost } }" class="glint-detail__all">回到黄昏邮局 <span aria-hidden="true">↩</span></NuxtLink>
        <NuxtLink v-else to="/glints" class="glint-detail__all">回到微光 <span aria-hidden="true">↩</span></NuxtLink>
        <CopyTextAction
          :text="canonical"
          label="收藏这条链接 ↗"
          success-label="链接收好啦 ✦"
          manual-label="手动复制这条微光链接"
          compact
        />
      </div>
    </div>

    <nav v-if="neighbours.newer || neighbours.older" class="glint-detail__neighbours" aria-label="前后微光">
      <NuxtLink v-if="neighbours.newer" :to="neighbours.newer.path || `/glints/${encodeURIComponent(neighbours.newer.slug)}`" class="glint-detail__neighbour">
        <span>更近的一束光</span>
        <strong><b aria-hidden="true">{{ neighbours.newer.emoji }}</b>{{ neighbours.newer.title }}</strong>
      </NuxtLink>
      <span v-else></span>
      <NuxtLink v-if="neighbours.older" :to="neighbours.older.path || `/glints/${encodeURIComponent(neighbours.older.slug)}`" class="glint-detail__neighbour glint-detail__neighbour--older">
        <span>再往前一点</span>
        <strong><b aria-hidden="true">{{ neighbours.older.emoji }}</b>{{ neighbours.older.title }}</strong>
      </NuxtLink>
    </nav>
  </article>
</template>

<style scoped>
.glint-detail { max-width: 780px; margin: 0 auto; padding: 1.4rem 0 6rem; }
.glint-detail__crumbs { display: flex; flex-wrap: wrap; gap: .45rem; align-items: center; color: var(--bs-ink-muted); font-size: .82rem; }
.glint-detail__crumbs a { color: var(--bs-link); text-decoration: none; }
.glint-detail__crumbs a:hover { color: var(--bs-accent-strong); }

.glint-detail__stage { margin-top: clamp(1.75rem,4.5vw,3.2rem); }
.glint-detail__head { margin-bottom: clamp(1.15rem,3vw,1.65rem); }
.from-post .glint-detail__head { position: relative; isolation: isolate; }
.from-post .glint-detail__date { padding-right: 3.25rem; }
.from-post .glint-detail__date::after {
  content: ''; width: 2rem; height: 2rem; margin-left: .2rem; position: absolute; top: -.65rem; right: .5rem;
  border: 3px double var(--home-pen); border-radius: 50%; opacity: .78;
  background: repeating-linear-gradient(-26deg,transparent 0 5px,var(--home-pen) 5px 6px);
}
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) .from-post {
    .glint-detail__head { animation: open-letter .56s var(--bs-ease-glide) both; transform-origin: center top; }
    .glint-detail__date::after { animation: postmark .32s ease-out .3s backwards; }
  }
}
@keyframes open-letter { from { transform: perspective(800px) rotateX(-36deg) rotateZ(-2deg); opacity: .35; } }
@keyframes postmark { from { opacity: 0; scale: 2; } 74% { scale: .84; } }
.glint-detail__date { display: flex; flex-wrap: wrap; gap: .55rem; margin: 0; color: var(--bs-accent-ink); font-size: .92rem; letter-spacing: .05em; }
.glint-detail h1 { margin: .45rem 0 .7rem; color: var(--bs-ink); font-size: clamp(1.8rem,4.5vw,2.8rem); font-weight: 600; line-height: 1.35; text-wrap: balance; overflow-wrap: anywhere; }
.glint-detail__summary { margin: 0; color: var(--bs-ink-soft); font-size: 1.03rem; line-height: 1.8; text-wrap: pretty; }
.glint-detail .glint-drawing { border-radius: .3rem; }
.glint-detail__body { max-width: 41rem; margin: clamp(1.5rem,4vw,2.8rem) auto; color: var(--bs-ink-body); font-size: clamp(1.1rem, 2vw, 1.23rem); line-height: 2.05; overflow-wrap: anywhere; }
.glint-detail__body :deep(p) { margin: 0 0 .95rem; }
.glint-detail__body :deep(img) { max-width: 100%; height: auto; }
.glint-detail__body :deep(pre) { overflow-x: auto; }
.glint-detail__actions { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .75rem; align-items: center; margin: 1.5rem auto 0; max-width: 41rem; }
.glint-detail__all { display: inline-flex; align-items: center; min-height: 44px; color: var(--bs-link); text-underline-offset: .3em; }
.glint-detail__neighbours { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 1rem; margin-top: 1.6rem; border-top: 1px solid var(--home-rule); }
.glint-detail__neighbour { display: grid; align-content: start; gap: .5rem; padding-block: 1.35rem; color: var(--bs-ink); text-decoration: none; }
.glint-detail__neighbour:hover strong { color: var(--bs-link); text-decoration: underline; text-underline-offset: .3em; }
.glint-detail__neighbour--older { text-align: right; }
.glint-detail__neighbour > span { color: var(--bs-ink-muted); font-size: .9rem; }
.glint-detail__neighbour strong { font-size: 1.08rem; font-weight: 500; overflow-wrap: anywhere; }
.glint-detail__neighbour b { margin-right: .4rem; }
.glint-detail a:focus-visible { outline: 2px solid var(--bs-link); outline-offset: 3px; }
@media (max-width: 560px) {
  .glint-detail { padding: .9rem .75rem 3.5rem; }
  .glint-detail__neighbour b { display: none; }
}
</style>
