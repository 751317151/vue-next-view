<script setup lang="ts">
import { siteConfig } from '../../src/config/site';
import { nowPage } from '../../src/config/now-page';
import type { PublicArticleListItem } from '../../src/types/article';
import type { PublicGlint } from '../types/public';
import { formatDate } from '../utils/article-art';

const [{ data: articles, error: articleError }, { data: glints, error: glintError }] = await Promise.all([
  useAsyncData<PublicArticleListItem[]>('now-public-articles', () => $fetch('/api/articles'), { default: () => [] }),
  useAsyncData<PublicGlint[]>('now-public-glints', () => $fetch('/api/glints'), { default: () => [] }),
]);

const recentEntries = computed(() => [
  ...(articles.value || []).map((article) => ({
    key: `article:${article.slug}`,
    kind: '文章',
    title: article.articleTitle,
    date: article.createTime,
    summary: article.summary || article.excerpt,
    to: `/article/${article.slug}`,
  })),
  ...(glints.value || []).map((glint) => ({
    key: `glint:${glint.slug}`,
    kind: '短记',
    title: glint.title,
    date: glint.date,
    summary: glint.summary || glint.text,
    to: glint.path || `/glints/${encodeURIComponent(glint.slug)}`,
  })),
].sort((left, right) => right.date.localeCompare(left.date) || left.title.localeCompare(right.title)).slice(0, 5));
const recentUnavailable = computed(() => Boolean(articleError.value || glintError.value));

const updatedAt = new Date(`${nowPage.updatedAt}T00:00:00Z`);
const updatedLabel = `${updatedAt.getUTCFullYear()} 年 ${updatedAt.getUTCMonth() + 1} 月 ${updatedAt.getUTCDate()} 日`;
const description = `BlackStar 最近在做什么：${nowPage.focus.text}`;

usePageSeo({
  path: '/now',
  title: `最近在做 | ${siteConfig.name}`,
  description,
  jsonLd: {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    name: `最近在做 | ${siteConfig.name}`,
    description,
    dateModified: nowPage.updatedAt,
    inLanguage: siteConfig.locale,
    mainEntity: { '@type': 'Person', name: siteConfig.author },
  },
});
</script>

<template>
  <MigrationPage title="最近在做" description="记几件眼下正在处理的事，也留一条能回来的路。">
    <div class="now-page">
      <section class="now-note" aria-labelledby="now-focus-title">
        <span class="now-note__tape" aria-hidden="true"></span>
        <div class="now-note__copy">
          <p class="now-note__kicker">BLACKSTAR · NOW</p>
          <h2 id="now-focus-title">{{ nowPage.focus.title }}</h2>
          <p>{{ nowPage.focus.text }}</p>
          <NuxtLink to="/colophon" class="now-note__link">制作说明 <span aria-hidden="true">↗</span></NuxtLink>
        </div>
        <div class="now-note__date" aria-label="状态更新时间">
          <span>更新于</span>
          <time :datetime="nowPage.updatedAt">{{ updatedLabel }}</time>
          <b aria-hidden="true">✦</b>
        </div>
      </section>

      <section class="now-work" aria-labelledby="now-work-title">
        <header class="now-section-head">
          <div><p>桌面上的纸条</p><h2 id="now-work-title">这阵子在忙这些</h2></div>
          <span aria-hidden="true">{{ String(nowPage.notes.length).padStart(2, '0') }} NOTES</span>
        </header>
        <ol class="now-work__list">
          <li v-for="(note, index) in nowPage.notes" :key="note.id" class="now-work__item" :class="`now-work__item--${note.id}`">
            <span class="now-work__pin" aria-hidden="true">{{ note.mark }}</span>
            <span class="now-work__copy">
              <small><span>{{ note.label }}</span><span>0{{ index + 1 }}</span></small>
              <strong>{{ note.title }}</strong>
              <span>{{ note.text }}</span>
            </span>
          </li>
        </ol>
      </section>

      <NuxtMigrationBoard />

      <section class="now-recent" aria-labelledby="now-recent-title">
        <header class="now-section-head">
          <div><p>内容会继续更新</p><h2 id="now-recent-title">最近发布</h2></div>
          <NuxtLink to="/archive">打开完整归档 <span aria-hidden="true">↗</span></NuxtLink>
        </header>
        <p v-if="recentUnavailable && !recentEntries.length" class="now-recent__status" role="status">最近发布内容暂时没有加载出来，可以直接打开归档查看。</p>
        <p v-else-if="!recentEntries.length" class="now-recent__status">还没有公开的文章或短记。</p>
        <ol v-else class="now-recent__list">
          <li v-for="entry in recentEntries" :key="entry.key">
            <NuxtLink :to="entry.to">
              <span class="now-recent__kind">{{ entry.kind }}</span>
              <span class="now-recent__copy"><strong>{{ entry.title }}</strong><small>{{ entry.summary }}</small></span>
              <time :datetime="entry.date">{{ formatDate(entry.date) }}</time>
              <span class="now-recent__arrow" aria-hidden="true">↗</span>
            </NuxtLink>
          </li>
        </ol>
        <p v-if="recentUnavailable && recentEntries.length" class="now-recent__partial" role="status">当前显示已加载的公开内容，另一组内容暂时不可用。</p>
      </section>

      <details class="now-details">
        <summary><span>这些小决定背后的想法</span><span aria-hidden="true">＋</span></summary>
        <ul>
          <li v-for="detail in nowPage.details" :key="detail">{{ detail }}</li>
        </ul>
      </details>
    </div>
  </MigrationPage>
</template>

<style scoped>
.now-page { display: grid; gap: 1.65rem; }
.now-note { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1rem; align-items: center; padding: 1.25rem 1.35rem; border: 1px solid var(--bs-border-accent); border-radius: .35rem 1.1rem .6rem .5rem; background: repeating-linear-gradient(0deg, transparent 0 30px, rgba(57,45,79,.055) 30px 31px), linear-gradient(90deg, transparent 0 2.6rem, rgba(255,143,179,.16) 2.6rem 2.67rem, transparent 2.67rem), var(--bs-paper-strong); box-shadow: 3px 4px 0 var(--bs-hairline); }
.now-note__tape { position: absolute; top: -.55rem; left: 2.2rem; width: 4.5rem; height: 1.1rem; border: 1px solid rgba(57,45,79,.08); background: rgba(255,228,138,.62); transform: rotate(-3deg); }
.now-note__copy { min-width: 0; padding-left: .55rem; }
.now-note__kicker { margin: 0 0 .35rem; color: var(--bs-accent-ink); font: .62rem ui-monospace, monospace; letter-spacing: .14em; }
.now-note h2 { margin: 0; color: var(--bs-ink); font-size: clamp(1.25rem, 3vw, 1.75rem); line-height: 1.45; }
.now-note__copy > p:not(.now-note__kicker) { max-width: 39rem; margin: .5rem 0 0; color: var(--bs-ink-soft); font-size: .84rem; line-height: 1.85; }
.now-note__link { display: inline-flex; align-items: center; gap: .35rem; min-height: 44px; margin-top: .45rem; color: var(--bs-link); font-size: .78rem; text-underline-offset: .2em; }
.now-note__link span { display: inline-block; transition: transform var(--bs-dur-quick) ease; }
.now-note__link:hover span { transform: translate(2px, -2px); }
.now-note__date { display: grid; justify-items: center; gap: .25rem; width: 6rem; padding: .65rem .45rem; border: 1px dashed var(--bs-accent-ink); outline: 1px solid var(--bs-border-accent); outline-offset: -5px; border-radius: 50%; background: var(--bs-tint-yellow); color: var(--bs-accent-ink); text-align: center; transform: rotate(5deg); }
.now-note__date span { font-size: .56rem; }
.now-note__date time { color: var(--bs-ink); font-size: .68rem; font-weight: 600; line-height: 1.4; }
.now-note__date b { font-size: .8rem; font-weight: 400; }
.now-section-head { display: flex; align-items: end; justify-content: space-between; gap: .75rem; padding-bottom: .55rem; border-bottom: 1px dashed var(--bs-border-accent); }
.now-section-head p { margin: 0 0 .12rem; color: var(--bs-accent-ink); font-size: .62rem; letter-spacing: .13em; }
.now-section-head h2 { margin: 0; color: var(--bs-ink); font-size: 1.08rem; }
.now-section-head > span { color: var(--bs-ink-faint); font: .58rem ui-monospace, monospace; letter-spacing: .08em; }
.now-work__list { position: relative; display: grid; gap: .65rem; margin: .85rem 0 0; padding: 0 0 0 .9rem; list-style: none; }
.now-work__list::before { position: absolute; top: 1.2rem; bottom: 1.2rem; left: 1.52rem; border-left: 1px dashed var(--bs-border-accent); content: ''; }
.now-work__item { position: relative; display: grid; grid-template-columns: 2.2rem minmax(0,1fr); gap: .65rem; align-items: start; padding: .85rem .95rem .9rem .35rem; border: 1px solid var(--bs-border); border-radius: .45rem 1rem .6rem .7rem; background: var(--bs-paper-strong); box-shadow: 2px 3px 0 var(--bs-hairline); transition: transform var(--bs-dur-quick) var(--bs-ease-pop), box-shadow var(--bs-dur-quick) ease; }
.now-work__item:nth-child(2) { margin-left: 1.2rem; transform: rotate(.35deg); }
.now-work__item:nth-child(3) { margin-right: 1.1rem; transform: rotate(-.25deg); }
.now-work__item:hover { z-index: 1; transform: translateY(-2px) rotate(0); box-shadow: var(--bs-shadow-soft); }
.now-work__pin { z-index: 1; display: grid; place-items: center; width: 1.8rem; height: 1.8rem; border: 1px solid var(--bs-ink-line); border-radius: 48% 52% 55% 45%; background: var(--bs-tint-pink); color: var(--bs-accent-ink); font-size: .9rem; }
.now-work__item--mobile .now-work__pin { background: var(--bs-tint-mint); }
.now-work__item--next .now-work__pin { background: var(--bs-tint-yellow); }
.now-work__copy { display: grid; gap: .2rem; min-width: 0; }
.now-work__copy > small { display: flex; justify-content: space-between; gap: .5rem; color: var(--bs-ink-faint); font-size: .6rem; }
.now-work__copy > small span:first-child { color: var(--bs-accent-ink); }
.now-work__copy > strong { color: var(--bs-ink); font-size: .9rem; }
.now-work__copy > span { color: var(--bs-ink-soft); font-size: .76rem; line-height: 1.75; }
.now-recent__list { display: grid; gap: .3rem; margin: .65rem 0 0; padding: 0; list-style: none; }
.now-recent__list li { border-bottom: 1px solid var(--bs-hairline); }
.now-recent__list a { display: grid; grid-template-columns: 3.2rem minmax(0,1fr) auto 1rem; gap: .65rem; align-items: center; min-height: 4.2rem; padding: .5rem .2rem; color: var(--bs-ink-body); text-decoration: none; }
.now-recent__kind { justify-self: start; padding: .14rem .4rem; border: 1px dashed var(--bs-border-accent); border-radius: .35rem .6rem .35rem .35rem; background: var(--bs-surface-soft); color: var(--bs-accent-ink); font-size: .62rem; white-space: nowrap; }
.now-recent__copy { display: grid; gap: .14rem; min-width: 0; }
.now-recent__copy strong { overflow: hidden; color: var(--bs-ink); font-size: .82rem; text-overflow: ellipsis; white-space: nowrap; }
.now-recent__copy small { overflow: hidden; color: var(--bs-ink-muted); font-size: .67rem; text-overflow: ellipsis; white-space: nowrap; }
.now-recent__list time { color: var(--bs-ink-muted); font-size: .65rem; white-space: nowrap; }
.now-recent__arrow { color: var(--bs-link); opacity: .5; transition: transform var(--bs-dur-quick) ease, opacity var(--bs-dur-quick) ease; }
.now-recent__list a:hover .now-recent__arrow { opacity: 1; transform: translate(2px, -2px); }
.now-section-head a { display: inline-flex; align-items: center; gap: .3rem; min-height: 44px; color: var(--bs-link); font-size: .74rem; text-decoration: none; }
.now-section-head a:hover span { transform: translate(2px, -2px); }
.now-section-head a span { display: inline-block; transition: transform var(--bs-dur-quick) ease; }
.now-recent__status, .now-recent__partial { margin: .8rem 0 0; color: var(--bs-ink-muted); font-size: .76rem; line-height: 1.7; }
.now-details { border: 1px dashed var(--bs-border-accent); border-radius: .6rem .9rem .65rem .75rem; background: var(--bs-surface-soft); }
.now-details summary { display: flex; align-items: center; justify-content: space-between; gap: .6rem; min-height: 48px; padding: .45rem .75rem; color: var(--bs-ink-body); font-size: .78rem; cursor: pointer; list-style: none; }
.now-details summary::-webkit-details-marker { display: none; }
.now-details summary span:last-child { color: var(--bs-accent-ink); font-size: 1.1rem; transition: transform var(--bs-dur-quick) var(--bs-ease-pop); }
.now-details[open] summary span:last-child { transform: rotate(45deg); }
.now-details ul { display: grid; gap: .45rem; margin: 0; padding: 0 .9rem .9rem 2rem; }
.now-details li { padding-left: .15rem; color: var(--bs-ink-soft); font-size: .74rem; line-height: 1.7; }
.now-details :is(summary, a):focus-visible, .now-note__link:focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 3px; }
@media (max-width: 560px) {
  .now-note { grid-template-columns: minmax(0,1fr) 4.8rem; gap: .5rem; padding: 1rem .8rem; }
  .now-note__copy { padding-left: .3rem; }
  .now-note__date { width: 4.6rem; padding: .55rem .25rem; }
  .now-note__date time { font-size: .58rem; }
  .now-work__list { padding-left: 0; }
  .now-work__list::before { left: .62rem; }
  .now-work__item { grid-template-columns: 1.65rem minmax(0,1fr); gap: .45rem; padding-right: .55rem; }
  .now-work__pin { width: 1.5rem; height: 1.5rem; font-size: .78rem; }
  .now-work__item:nth-child(2) { margin-left: .45rem; }
  .now-work__item:nth-child(3) { margin-right: .25rem; }
  .now-recent__list a { grid-template-columns: 2.8rem minmax(0,1fr) 1rem; gap: .45rem; }
  .now-recent__list time { grid-column: 2; grid-row: 2; }
  .now-recent__arrow { grid-column: 3; grid-row: 1 / span 2; }
}
@media (prefers-reduced-motion: reduce) { .now-page :is(.now-note__link span,.now-work__item,.now-recent__arrow,.now-section-head a span,.now-details summary span:last-child) { transition: none; } .now-page :is(.now-note__link:hover span,.now-work__item:hover,.now-recent__list a:hover .now-recent__arrow,.now-section-head a:hover span,.now-details[open] summary span:last-child) { transform: none; } }
html.bs-reduced-motion .now-page :is(.now-note__link span,.now-work__item,.now-recent__arrow,.now-section-head a span,.now-details summary span:last-child) { transition: none; }
html.bs-reduced-motion .now-page :is(.now-note__link:hover span,.now-work__item:hover,.now-recent__list a:hover .now-recent__arrow,.now-section-head a:hover span,.now-details[open] summary span:last-child) { transform: none; }
</style>
