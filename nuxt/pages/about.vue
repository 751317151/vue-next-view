<script setup lang="ts">
import { siteConfig } from '../../src/config/site';
import type { PublicGrowthSnapshot } from '../../src/types/growth';
import { growthTotals } from '../../src/utils/growth';

const { data: snapshot, error, status, refresh } = await useAsyncData<PublicGrowthSnapshot>(
  'about-growth',
  () => $fetch<PublicGrowthSnapshot>('/api/growth', { retry: 0 }),
);
const hasSnapshot = computed(() => Boolean(snapshot.value) && !error.value);
const totals = computed(() => growthTotals(
  hasSnapshot.value ? snapshot.value!.articles : [],
  hasSnapshot.value ? snapshot.value!.glints : [],
));
const capturedTime = computed(() => snapshot.value?.capturedAt.slice(0, 16).replace('T', ' '));

const refreshGrowth = async (event: SubmitEvent) => {
  if (status.value === 'pending') return;
  const button = event.submitter as HTMLButtonElement | null;
  const ownedFocus = button === document.activeElement;
  await refresh({ dedupe: 'cancel' });
  await nextTick();
  // A completed request must not steal focus after navigation or a reader's move.
  if (ownedFocus && button?.isConnected
    && (document.activeElement === document.body || document.activeElement === button)) {
    button.focus({ preventScroll: true });
  }
};

usePageSeo({
  path: '/about',
  title: `关于 | ${siteConfig.name}`,
  description: '认识 BlackStar：前端工程师、二次元爱好者，以及这个个人博客的作者。',
  jsonLd: () => ({
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    name: `关于 ${siteConfig.author} | ${siteConfig.name}`,
    description: '认识 BlackStar：前端工程师、二次元爱好者，以及这个个人博客的作者。',
    inLanguage: siteConfig.locale,
    mainEntity: {
      '@type': 'Person',
      name: siteConfig.author,
      description: '前端工程师、二次元爱好者、夜猫子写作者。记录 Vue、Nuxt、TypeScript 和个人博客维护过程。',
      url: 'https://github.com/751317151',
      sameAs: ['https://github.com/751317151'],
      knowsAbout: ['Vue 3', 'TypeScript', 'Nuxt 4', 'Vite', 'Node.js', 'Spring Boot'],
    },
    // 给读者和索引工具提供与可见统计一致的数据。
    ...(hasSnapshot.value
      ? {
        subjectOf: {
          '@type': 'Dataset',
          name: `${siteConfig.name}公开内容统计`,
          dateModified: snapshot.value!.capturedAt,
          description: `截至 ${snapshot.value!.capturedAt.slice(0, 10)}（UTC），站内公开 ${totals.value.articles} 篇文章、${totals.value.glints} 条短记，正文合计约 ${(totals.value.words / 1000).toFixed(1)} 千字。`,
          variableMeasured: [
            { '@type': 'PropertyValue', name: '文章数', value: totals.value.articles },
            { '@type': 'PropertyValue', name: '微光数', value: totals.value.glints },
            { '@type': 'PropertyValue', name: '正文字数', value: totals.value.words, description: '文章 Markdown 正文移除空白后的 UTF-16 字符数，含标点和标记；不计短记。' },
          ],
          creator: { '@type': 'Person', name: siteConfig.author },
        },
      }
      : {}),
  }),
});

const stacks = ['Vue 3', 'TypeScript', 'Nuxt 4', 'Vite', 'Node.js', 'Spring Boot'];
const values = [
  { emoji: '🧾', title: '问题带着复现步骤', text: '修完一处以后，记下出现条件、原因和验证方法，让以后再遇到时少绕一圈。' },
  { emoji: '⌨️', title: '操作要有明确回音', text: '表单说明会发生什么，失败时留重试入口；键盘操作完成后，焦点也留在合适的位置。' },
  { emoji: '📤', title: '读者数据可以带走', text: '阅读记录、收藏和摘抄尽量留在本机，摘抄本也能导出成 Markdown。' },
];
</script>

<template>
  <MigrationPage title="关于" description="">
    <div class="about">
      <div class="about__profile">
        <span class="about__avatar-wrap">
          <img src="/luffy.jpg" alt="BlackStar 的头像" class="about__avatar" width="96" height="96" />
          <i class="about__avatar-pin" aria-hidden="true"></i>
        </span>
        <div class="about__intro">
          <strong>{{ siteConfig.author }}</strong>
          <p>前端工程师 · 二次元爱好者 · 夜猫子写作者</p>
          <div class="about__links">
            <a href="https://github.com/751317151" target="_blank" rel="noopener">GitHub ↗</a>
            <a href="mailto:751317151@qq.com">Email ✉</a>
            <NuxtLink to="/subscribe">RSS 订阅 ✉</NuxtLink>
            <NuxtLink to="/now">最近在做 ↗</NuxtLink>
            <NuxtLink to="/colophon">制作说明 ✎</NuxtLink>
          </div>
        </div>
        <span v-if="hasSnapshot && totals.total" class="about__grown" aria-label="站内已写下内容的数量">
          <b>{{ totals.total }}</b>
          <small>条公开记录</small>
        </span>
      </div>

      <div class="about__growth">
        <div :aria-busy="status === 'pending'">
          <GrowthRings v-if="hasSnapshot && totals.total" :articles="snapshot!.articles" :glints="snapshot!.glints" />
          <section v-else class="growth-rest" aria-labelledby="growth-title">
            <span class="growth-rest__seed" :class="{ 'growth-rest__seed--pending': status === 'pending' }" aria-hidden="true">🌱</span>
            <div>
              <h2 id="growth-title">{{ error ? '公开统计暂时不可用' : '还没有公开的文章或短记' }}</h2>
              <p>{{ error ? '这次没有取到统计数据，可以重试，或打开归档查看已发布内容。' : '发布第一篇文章后，这里会开始记录作品数量和字数。' }}</p>
              <NuxtLink v-if="error" class="growth-rest__archive" to="/archive">打开归档 <span aria-hidden="true">↗</span></NuxtLink>
            </div>
          </section>
        </div>
        <div class="growth-receipt">
          <p id="growth-status" role="status" aria-live="polite" aria-atomic="true">
            <template v-if="status === 'pending'">正在读取公开统计… </template>
            <template v-else-if="error">统计加载失败，可以重试。</template>
            <template v-if="hasSnapshot">统计更新时间：<time :datetime="snapshot!.capturedAt">{{ capturedTime }}</time> · UTC</template>
          </p>
          <form action="/about#growth-title" method="get" @submit.prevent="refreshGrowth">
            <button class="growth-receipt__retry" type="submit" :disabled="status === 'pending'" aria-describedby="growth-status">
              <span aria-hidden="true">↻</span>{{ status === 'pending' ? '正在读取…' : error ? '重试统计' : '更新统计' }}
            </button>
          </form>
        </div>
      </div>

      <section class="about__values" aria-label="工作习惯">
        <h2 class="about__section-title">我做事时会留意这些</h2>
        <article v-for="value in values" :key="value.title" class="about__value">
          <span>{{ value.emoji }}</span>
          <div>
            <strong>{{ value.title }}</strong>
            <p>{{ value.text }}</p>
          </div>
        </article>
      </section>

      <section class="about__stack" aria-label="常用技术">
        <h2 class="about__section-title">常在手边的工具</h2>
        <ul>
          <li v-for="item in stacks" :key="item">{{ item }}</li>
        </ul>
      </section>
    </div>
  </MigrationPage>
</template>

<style scoped>
.about { display: grid; gap: 1.4rem; }

.about__profile { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 1.1rem; align-items: center; padding: 1.2rem; border: 1px solid var(--bs-border); border-radius: 1.4rem; background: radial-gradient(circle at 6% 10%, rgba(255, 228, 138, .22), transparent 32%), var(--bs-surface); }
.about__avatar-wrap { position: relative; display: inline-grid; flex: 0 0 auto; }
.about__avatar { width: 96px; height: 96px; border-radius: 38% 62% 52% 48%; object-fit: cover; box-shadow: 0 10px 26px rgba(95,66,118,.2); transform: rotate(-3deg); transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.about__profile:hover .about__avatar { transform: rotate(2deg) scale(1.03); }
.about__avatar-pin { position: absolute; top: -.2rem; right: -.25rem; width: .85rem; height: .85rem; border: 1.5px solid var(--bs-ink-line); border-radius: 50%; background: var(--bs-pink); box-shadow: inset 0 0 0 2px var(--bs-paper); }
.about__intro { min-width: 0; }
.about__intro strong { color: var(--bs-ink); font-size: 1.1rem; }
.about__intro p { margin: .25rem 0 .5rem; color: var(--bs-ink-soft); }
.about__links { display: flex; flex-wrap: wrap; gap: .7rem; }
.about__links a { display: inline-flex; align-items: center; min-height: 44px; color: var(--bs-link); font-size: .82rem; text-decoration: underline dotted transparent; text-underline-offset: .2em; transition: color var(--bs-dur-quick) ease, text-decoration-color var(--bs-dur-quick) ease, transform var(--bs-dur-quick) ease; }
.about__links a:hover { color: var(--bs-accent-strong); text-decoration-color: currentColor; transform: translateY(-2px); }
.about__links a:focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 3px; border-radius: .2rem; }

/* 数量像一张别在衣角的小票，给介绍一个轻量的“仍在生长”提示。 */
.about__grown { display: grid; place-items: center; align-self: start; gap: .05rem; min-width: 5rem; padding: .5rem .65rem; border: 1px dashed var(--bs-border-accent); border-radius: .9rem; background: var(--bs-tint-yellow); text-align: center; transform: rotate(1.2deg); }
.about__grown b { color: var(--bs-ink); font-size: 1.25rem; line-height: 1; }
.about__grown small { color: var(--bs-accent-ink); font-size: .6rem; line-height: 1.4; }

.about__section-title { margin: 0 0 .6rem; color: var(--bs-ink); font-size: 1rem; }

.about__growth { display: grid; gap: .65rem; min-width: 0; }
.growth-rest { display: flex; align-items: center; gap: 1rem; padding: 1.3rem; border: 1px dashed var(--bs-border-accent); border-radius: 1.35rem 1.5rem 1.3rem 1.4rem; background: var(--bs-paper-strong); box-shadow: var(--bs-shadow-soft); animation: growth-unfold var(--bs-dur-slow) var(--bs-ease-pop) both; }
.growth-rest__seed { display: grid; place-items: center; flex: 0 0 auto; width: 3rem; height: 3rem; border: 1px solid var(--bs-border); border-radius: 46% 54% 52% 48%; background: var(--bs-tint-yellow); font-size: 1.7rem; transform: rotate(-6deg); }
.growth-rest__seed--pending { animation: growth-sway var(--bs-dur-drift) var(--bs-ease-breathe) infinite alternate; }
.growth-rest h2 { margin: 0; color: var(--bs-ink); font-size: 1.08rem; }
.growth-rest p { margin: .5rem 0 0; color: var(--bs-ink-soft); font-size: .88rem; line-height: 1.8; }
.growth-rest__archive { display: inline-flex; align-items: center; gap: .3rem; min-height: 44px; margin-top: .25rem; color: var(--bs-link); font-size: .78rem; text-underline-offset: .2em; }
.growth-rest__archive span { display: inline-block; transition: transform var(--bs-dur-quick) ease; }
.growth-rest__archive:hover span { transform: translate(2px,-2px); }
.growth-rest__archive:focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 3px; }
.growth-receipt { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .45rem .8rem; padding: 0 .3rem; }
.growth-receipt p { flex: 1 1 15rem; margin: 0; color: var(--bs-ink-soft); font-size: .72rem; line-height: 1.8; }
.growth-receipt time { color: var(--bs-ink-soft); font-variant-numeric: tabular-nums; }
.growth-receipt__retry { display: inline-flex; align-items: center; justify-content: center; gap: .4rem; min-height: 44px; padding: .45rem .85rem; border: 1px dashed var(--bs-border-accent); border-radius: 1rem .7rem .9rem .75rem; background: var(--bs-tint-lilac); color: var(--bs-ink-body); font: inherit; font-size: .8rem; cursor: pointer; transition: transform var(--bs-dur-quick) var(--bs-ease-pop), background var(--bs-dur-quick) ease; }
.growth-receipt__retry span { font-size: 1.1rem; transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.growth-receipt__retry:hover:enabled { background: var(--bs-tint-yellow); transform: translateY(-2px) rotate(-1deg); }
.growth-receipt__retry:hover:enabled span { transform: rotate(-35deg); }
.growth-receipt__retry:focus-visible { outline: 2px solid var(--bs-link); outline-offset: 3px; }
.growth-receipt__retry:disabled { cursor: progress; }
@keyframes growth-unfold { from { opacity: .5; transform: translateY(5px) rotate(-.4deg); } to { opacity: 1; transform: none; } }
@keyframes growth-sway { from { transform: rotate(-6deg); } to { transform: rotate(6deg); } }

.about__values { display: grid; gap: .7rem; }
.about__values .about__section-title { margin-bottom: 0; }
.about__value { display: flex; gap: .7rem; padding: 1rem; border: 1px solid var(--bs-border); border-radius: 1.2rem; background: var(--bs-surface); transition: transform var(--bs-dur-base) var(--bs-ease-pop), background var(--bs-dur-base) ease; }
.about__value:hover { background: var(--bs-surface-strong); transform: translateX(3px); }
.about__value span { font-size: 1.5rem; }
.about__value strong { color: var(--bs-ink); }
.about__value p { margin: .3rem 0 0; color: var(--bs-ink-soft); font-size: .9rem; line-height: 1.6; }

.about__stack { padding-top: .2rem; }
.about__stack ul { display: flex; flex-wrap: wrap; gap: .55rem; margin: 0; padding: 0; list-style: none; }
.about__stack li { padding: .45rem .8rem; border-radius: 999px; background: var(--bs-tint-lilac); color: var(--bs-ink-body); font-size: .85rem; }

@media (max-width: 640px) {
  .about__profile { grid-template-columns: auto minmax(0, 1fr); align-items: start; }
  .about__avatar { width: 76px; height: 76px; }
  .about__grown { grid-column: 1 / -1; justify-self: start; transform: none; }
  .growth-rest { align-items: start; gap: .7rem; padding: 1rem; }
  .growth-rest__seed { width: 2.3rem; height: 2.3rem; font-size: 1.3rem; }
}
@media (prefers-reduced-motion: reduce) {
  .about__avatar, .about__value, .about__links a { transition: none; }
  .about__profile:hover .about__avatar, .about__value:hover, .about__links a:hover { transform: none; }
  .growth-rest, .growth-rest__seed { animation: none; }
  .growth-receipt__retry, .growth-receipt__retry span, .growth-rest__archive span { transition: none; }
  .growth-receipt__retry:hover:enabled, .growth-receipt__retry:hover:enabled span { transform: none; }
  .growth-rest__archive:hover span { transform: none; }
}
html.bs-reduced-motion .about__avatar,
html.bs-reduced-motion .about__value,
html.bs-reduced-motion .about__links a { transition: none; }
html.bs-reduced-motion .about__profile:hover .about__avatar,
html.bs-reduced-motion .about__value:hover,
html.bs-reduced-motion .about__links a:hover { transform: none; }
html.bs-reduced-motion .growth-rest,
html.bs-reduced-motion .growth-rest__seed { animation: none; }
html.bs-reduced-motion .growth-receipt__retry,
html.bs-reduced-motion .growth-receipt__retry span,
html.bs-reduced-motion .growth-rest__archive span { transition: none; }
html.bs-reduced-motion .growth-receipt__retry:hover:enabled,
html.bs-reduced-motion .growth-receipt__retry:hover:enabled span,
html.bs-reduced-motion .growth-rest__archive:hover span { transform: none; }
</style>
