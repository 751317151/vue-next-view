<script setup lang="ts">
import { siteConfig } from '../../src/config/site';
import { canResumeReading, isReadingFinished, readingPercent } from '../../src/utils/reading-progress';
import { useReadingTrail } from '../composables/useReadingTrail';
import { useStarJar } from '../composables/useStarJar';
import { useExcerpts } from '../composables/useExcerpts';
import { useRemovedFocusRecovery } from '../composables/useRemovedFocusRecovery';

// 书桌是纯个人工作台，不需要被搜索引擎或生成式引擎当作公共内容收录。
useHead({
  title: `我的书桌 | ${siteConfig.name}`,
  meta: [
    { name: 'robots', content: 'noindex, follow' },
    { name: 'description', content: '你的阅读足迹、星愿瓶和摘抄本都收在这张书桌上，随时接着自己的阅读旅程。' },
  ],
});

const { items: trail, ready: trailReady, hydrate: hydrateTrail, remove: removeTrail, clear: clearTrail } = useReadingTrail();
const { stars, ready: starsReady, hydrate: hydrateStars, remove: removeStar, clear: clearStars } = useStarJar();
const { items: excerpts, ready: excerptsReady, persisted: excerptsPersisted, hydrate: hydrateExcerpts, remove: removeExcerpt, clear: clearExcerpts } = useExcerpts();

const shelf = ref<'trail' | 'stars' | 'excerpts'>('trail');
const exported = ref(false);
let exportTimer = 0;

const hydrated = computed(() => trailReady.value && starsReady.value && excerptsReady.value);

const reading = computed(() => trail.value
  .filter((item) => canResumeReading(item.progress))
  .sort((a, b) => b.at - a.at));
const finished = computed(() => trail.value
  .filter((item) => isReadingFinished(item.progress))
  .sort((a, b) => b.at - a.at));

const percentOf = readingPercent;
const totalRead = computed(() => trail.value.length);
const totalStars = computed(() => stars.value.length);
const totalExcerpts = computed(() => excerpts.value.length);

const excerptBySlug = computed(() => {
  const map = new Map<string, number>();
  for (const item of excerpts.value) map.set(item.slug, (map.get(item.slug) || 0) + 1);
  return map;
});

const isEmpty = computed(() => {
  if (shelf.value === 'trail') return !reading.value.length && !finished.value.length;
  if (shelf.value === 'stars') return !stars.value.length;
  return !excerpts.value.length;
});

useRemovedFocusRecovery(() => [trail.value, stars.value, excerpts.value],
  () => document.getElementById('desk-panel'),
  () => document.getElementById('desk-tab-' + shelf.value)?.focus({ preventScroll: true }));

const timeLabel = (at: number) => {
  const diff = Math.max(0, Date.now() - at);
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  if (diff < 7 * 86_400_000) return `${Math.floor(diff / 86_400_000)} 天前`;
  const date = new Date(at);
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
};

/**
 * 导出成 Markdown 文件：摘抄本放在浏览器里，但读者应该能把它们带走。
 * 用 Blob + 下载链接，不经过服务器，内容不会离开这台设备。
 */
const exportExcerpts = () => {
  if (!excerpts.value.length) return;
  const lines = [
    `# 我的摘抄本 · ${siteConfig.name}`,
    '',
    `> 导出于 ${new Date().toLocaleDateString('zh-CN')}，共 ${excerpts.value.length} 句。`,
    '',
  ];
  for (const item of excerpts.value) {
    lines.push(`## ${item.title}`);
    if (item.headingText) lines.push(`*${item.headingText}*`);
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    lines.push('', `> ${item.text}`, '', `— <${origin}/article/${encodeURIComponent(item.slug)}>`, '');
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = '我的摘抄本.md';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  exported.value = true;
  window.clearTimeout(exportTimer);
  exportTimer = window.setTimeout(() => { exported.value = false; }, 2400);
};

const clearCurrent = async () => {
  if (shelf.value === 'trail') clearTrail();
  else if (shelf.value === 'stars') clearStars();
  else clearExcerpts();
  await nextTick();
  document.getElementById(`desk-tab-${shelf.value}`)?.focus({ preventScroll: true });
};

const removeDeskExcerpt = async (id: string) => {
  removeExcerpt(id);
  if (excerpts.value.length) return;
  await nextTick();
  document.getElementById('desk-tab-excerpts')?.focus({ preventScroll: true });
};

const removeCurrent = (id: string) => {
  if (shelf.value === 'trail') removeTrail(id);
  else if (shelf.value === 'stars') removeStar(id);
  else removeExcerpt(id);
};

const hintFor = computed(() => {
  if (shelf.value === 'trail') return '读过就会自动记下，不用手动收藏。';
  if (shelf.value === 'stars') return '在文章标题旁点 ☆，故事就会落进星愿瓶。';
  return '在文章里选中一句话，点「夹进摘抄本 ✦」。';
});

/**
 * WAI-ARIA 的 tablist 约定：左右方向键在抽屉间移动，Home / End 跳到两头。
 * 只标 role="tab" 而不实现键盘，读屏用户会以为坏了。
 */
const TABS = ['trail', 'stars', 'excerpts'] as const;
const onTabKeydown = (event: KeyboardEvent) => {
  const index = TABS.indexOf(shelf.value);
  let next = index;
  if (event.key === 'ArrowRight') next = (index + 1) % TABS.length;
  else if (event.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = TABS.length - 1;
  else return;
  event.preventDefault();
  shelf.value = TABS[next]!;
  nextTick(() => document.getElementById(`desk-tab-${shelf.value}`)?.focus());
};

onMounted(() => {
  hydrateTrail();
  hydrateStars();
  hydrateExcerpts();
});

onBeforeUnmount(() => {
  window.clearTimeout(exportTimer);
});
</script>

<template>
  <section class="desk">
    <header class="desk__head">
      <svg class="desk__lamp" viewBox="0 0 340 180" aria-hidden="true" fill="none" stroke="#233e4b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <defs>
          <linearGradient id="desk-light" x1=".6" x2=".35" y2="1">
            <stop stop-color="#ffe387" stop-opacity=".8" /><stop offset="1" stop-color="#ffcf71" stop-opacity=".05" />
          </linearGradient>
        </defs>
        <path d="M12 158q143-4 315 0m-188 8 93-1m-204 0h38" stroke="currentColor" opacity=".6" />
        <g class="desk__lamp-glow" stroke="none">
          <path d="M145 40 8 146Q82 169 167 157l23-94Z" fill="url(#desk-light)" />
          <path d="m108 89 3 7 6 2-6 2-3 8-2-8-7-2 7-2Zm-40 11 1 4 4 1-4 1-1 5-2-5-4-1 4-1Z" fill="#edad46" />
        </g>
        <path d="M224 146 258 79 192 24M237 148l33-72-72-58" stroke="#578f91" stroke-width="5" />
        <path d="m225 145 33-66L193 25m44 123 33-72-72-58" stroke-width="1.6" />
        <circle cx="264" cy="77" r="9" fill="#ef9760" /><circle cx="264" cy="77" r="2.2" fill="#233e4b" />
        <path d="M196 156v-5q2-13 36-13t34 13v5Z" fill="#77aca7" /><path d="M203 152h55M243 142l3-5h6" />
        <g transform="rotate(31 171 47)">
          <path d="M158 20v-7q0-7 14-7t13 7v7" fill="#f0a56c" />
          <path d="M135 52q6-37 36-37 29 0 37 37l2 6h-78Z" fill="#78b5ad" />
          <path d="M144 46q7-21 22-23" stroke="#e6f8e0" stroke-width="4" />
          <ellipse cx="171" cy="58" rx="39" ry="6.5" fill="#ffcf74" />
          <path d="M157 57a14 14 0 0 0 28 0q-14-4-28 0Z" fill="#fff5b6" stroke-width="1.5" />
        </g>
        <path d="M31 142 92 140v16h-61q-10-7 0-14Z" fill="#d87852" />
        <path d="M90 143H35q-6 5 0 10h55" fill="#ffedc9" stroke-width="1.6" />
        <path d="M35 140v-13l51 1q9 8 0 13Z" fill="#5a959d" /><path d="M38 131h43q5 3 1 6H37" fill="#faf4d9" stroke-width="1.6" />
        <path d="M87 151v-10l49-3q11 0 12 4 7-4 15-3l47 5v10l-62 4Z" fill="#529096" />
        <path d="m87 144 12-25q27-4 49 7 22-9 46 2l16 18q-43-3-62 8-25-12-61-10Z" fill="#fff7de" />
        <path d="M148 127v27m-45-26q18-2 34 4m-37 3q17-2 29 2m28-5q14-3 27 1m-25 6q16-4 30 0" stroke-width="1.35" />
        <path d="m85 169 14-8 63-3 3 6-65 4Z" fill="#ffc260" stroke-width="1.8" /><path d="m100 168-1-7m57-2 2 6" stroke-width="1.2" />
        <g class="desk__steam" stroke="currentColor" stroke-width="1.8">
          <path d="M280 112c-10-12 7-15 0-26m13 25c-7-9 8-13 2-20" />
        </g>
        <path d="M305 124q29-7 12 15l-14 4" stroke="#dd7851" stroke-width="5" />
        <path d="M269 123h38l-2 23q-1 11-17 11t-17-11Z" fill="#e5865d" />
        <ellipse cx="288" cy="122" rx="19" ry="4.6" fill="#774326" stroke="#ffe8bf" />
        <path d="M293 132a9 9 0 1 0 3 13q-12 2-3-13Z" fill="#fff0b2" stroke="none" />
      </svg>
      <h1>我的书桌</h1>

      <dl class="desk__stats">
        <div>
          <dt>翻过</dt>
          <dd>{{ totalRead }}<small>篇</small></dd>
        </div>
        <div>
          <dt>收着</dt>
          <dd>{{ totalStars }}<small>颗星</small></dd>
        </div>
        <div>
          <dt>夹下</dt>
          <dd>{{ totalExcerpts }}<small>句话</small></dd>
        </div>
      </dl>
    </header>

    <DeskSignal />

    <div class="desk__tabs" role="tablist" aria-label="书桌抽屉" @keydown="onTabKeydown">
      <button
        id="desk-tab-trail"
        type="button"
        role="tab"
        :aria-selected="shelf === 'trail'"
        aria-controls="desk-panel"
        :tabindex="shelf === 'trail' ? 0 : -1"
        :class="{ 'is-active': shelf === 'trail' }"
        @click="shelf = 'trail'"
      >
        阅读足迹
      </button>
      <button
        id="desk-tab-stars"
        type="button"
        role="tab"
        :aria-selected="shelf === 'stars'"
        aria-controls="desk-panel"
        :tabindex="shelf === 'stars' ? 0 : -1"
        :class="{ 'is-active': shelf === 'stars' }"
        @click="shelf = 'stars'"
      >
        星愿瓶
      </button>
      <button
        id="desk-tab-excerpts"
        type="button"
        role="tab"
        :aria-selected="shelf === 'excerpts'"
        aria-controls="desk-panel"
        :tabindex="shelf === 'excerpts' ? 0 : -1"
        :class="{ 'is-active': shelf === 'excerpts' }"
        @click="shelf = 'excerpts'"
      >
        摘抄本
      </button>
    </div>

    <div id="desk-panel" class="desk__panel" role="tabpanel" :aria-labelledby="`desk-tab-${shelf}`">
      <div v-if="hydrated && !isEmpty" class="desk__panel-head">
        <p class="desk__hint">{{ hintFor }}</p>
        <div class="desk__panel-tools">
          <button v-if="shelf === 'excerpts' && excerpts.length" type="button" class="desk__tool" @click="exportExcerpts">
            {{ exported ? '已经装好啦 ✨' : '导出为 Markdown ↓' }}
          </button>
          <button type="button" class="desk__tool desk__tool--danger" @click="clearCurrent">
            清空
          </button>
        </div>
      </div>

      <p v-if="!hydrated" class="desk__loading">正在点亮书桌…</p>

      <template v-else-if="shelf === 'trail'">
        <DeskFirstSteps v-if="isEmpty" :shelf="shelf" @choose="shelf = $event" />
        <template v-else>
          <ReadingConstellation :items="trail" class="desk__constellation" />

          <section v-if="reading.length" class="desk__group" aria-labelledby="desk-reading-title">
            <h2 id="desk-reading-title" class="desk__group-title">接着读</h2>
            <ul class="desk__list">
              <li v-for="item in reading" :key="item.slug" class="desk__row">
                <NuxtLink :to="`/article/${encodeURIComponent(item.slug)}`" class="desk__row-link">
                  <span class="desk__row-emoji" aria-hidden="true">{{ item.emoji || '📖' }}</span>
                  <span class="desk__row-body">
                    <strong>{{ item.title }}</strong>
                    <small>
                      {{ item.headingText ? `停在「${item.headingText}」` : item.category || '随笔' }}
                      · {{ timeLabel(item.at) }}
                    </small>
                    <span class="desk__track" aria-hidden="true">
                      <span :style="{ width: `${percentOf(item.progress)}%` }"></span>
                    </span>
                    <em>{{ percentOf(item.progress) }}%</em>
                  </span>
                </NuxtLink>
                <button type="button" class="desk__remove" :aria-label="`从阅读足迹移除《${item.title}》`" @click="removeCurrent(item.slug)">×</button>
              </li>
            </ul>
          </section>

          <section v-if="finished.length" class="desk__group" aria-labelledby="desk-finished-title">
            <h2 id="desk-finished-title" class="desk__group-title">读完的</h2>
            <ul class="desk__list">
              <li v-for="item in finished" :key="item.slug" class="desk__row">
                <NuxtLink :to="`/article/${encodeURIComponent(item.slug)}`" class="desk__row-link">
                  <span class="desk__row-emoji" aria-hidden="true">{{ item.emoji || '🌟' }}</span>
                  <span class="desk__row-body">
                    <strong>{{ item.title }}</strong>
                    <small>{{ item.category || '随笔' }} · {{ timeLabel(item.at) }}</small>
                  </span>
                  <span class="desk__done" aria-hidden="true">✓</span>
                </NuxtLink>
                <button type="button" class="desk__remove" :aria-label="`从阅读足迹移除《${item.title}》`" @click="removeCurrent(item.slug)">×</button>
              </li>
            </ul>
          </section>
        </template>
      </template>

      <template v-else-if="shelf === 'stars'">
        <DeskFirstSteps v-if="isEmpty" :shelf="shelf" @choose="shelf = $event" />
        <ul v-else class="desk__list">
          <li v-for="star in stars" :key="star.slug" class="desk__row">
            <NuxtLink :to="`/article/${encodeURIComponent(star.slug)}`" class="desk__row-link">
              <span class="desk__row-emoji" aria-hidden="true">{{ star.emoji }}</span>
              <span class="desk__row-body">
                <strong>{{ star.title }}</strong>
                <small>{{ star.category || '随笔' }} · {{ timeLabel(star.savedAt) }}收进</small>
              </span>
              <span v-if="excerptBySlug.get(star.slug)" class="desk__badge">夹了 {{ excerptBySlug.get(star.slug) }} 句</span>
            </NuxtLink>
            <button type="button" class="desk__remove" :aria-label="`从星愿瓶移除《${star.title}》`" @click="removeCurrent(star.slug)">×</button>
          </li>
        </ul>
      </template>

      <template v-else>
        <DeskFirstSteps v-if="isEmpty" :shelf="shelf" @choose="shelf = $event" />
        <DeskExcerptFolio v-else :items="excerpts" :persisted="excerptsPersisted" @remove="removeDeskExcerpt" />
      </template>
    </div>

    <DeskLuggage />
  </section>
</template>

<style scoped>
.desk { max-width: 900px; margin: 0 auto; padding: clamp(1.2rem,3vw,2.6rem) .7rem 5rem; }
.desk__head { display: grid; grid-template-columns: minmax(0,1fr) min(40%,22rem); column-gap: 1rem; align-items: center; }
.desk__lamp { grid-area: 1/2/3/3; width: 100%; color: var(--bs-ink); }
.desk__lamp-glow { animation: desk-lamp-breathe 6s var(--bs-ease-breathe) infinite; }
.desk__steam { animation: desk-steam 4s ease-in-out infinite; }
@keyframes desk-lamp-breathe { 0%, 100% { opacity: .64; } 50% { opacity: 1; } }
@keyframes desk-steam { 0% { opacity: 0; transform: translateY(5px); } 35% { opacity: .62; } 100% { opacity: 0; transform: translate(5px,-12px); } }
.desk h1 { align-self: end; margin: 0; color: var(--bs-ink); font-size: clamp(1.92rem,3.6vw,3rem); line-height: 1.3; }
.desk__stats { display: flex; align-self: start; flex-wrap: wrap; gap: .3rem 1.15rem; margin: 1.15rem 0 0; font-size: 1rem; color: var(--bs-ink-soft); }
.desk__stats > div { display: flex; align-items: baseline; gap: .32em; white-space: nowrap; }
.desk__stats dd { margin: 0; color: var(--bs-accent-ink); font-size: 1.4em; }
.desk__stats small { margin-left: .32em; color: var(--bs-ink-soft); font-size: .71em; }

.desk__tabs { display: flex; gap: clamp(1rem,5vw,3.2rem); margin-top: 2rem; border-bottom: 1px solid var(--bs-hairline); }
.desk__tabs button { position: relative; min-height: 3.2rem; padding: .3rem 0 .6rem; border: 0; background: transparent; color: var(--bs-ink-soft); font: inherit; font-size: clamp(1rem,2vw,1.25rem); cursor: pointer; }
.desk__tabs button::after { position: absolute; inset: auto -3% -2px; height: 5px; content: ''; background: #dc854e; clip-path: polygon(0 47%,32% 10%,95% 23%,100% 63%,62% 70%,1% 100%); transform: scaleX(0); transform-origin: left; transition: transform var(--bs-dur-base) var(--bs-ease-glide); }
.desk__tabs button:hover { color: var(--bs-link); }
.desk__tabs button.is-active { color: var(--bs-ink); font-weight: 700; }
.desk__tabs button.is-active::after { transform: scaleX(1); }
.desk :is(button,a):focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }
.desk__panel { padding: .7rem 0 1rem; }
.desk__panel-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem .9rem; margin-bottom: .8rem; }
.desk__hint { margin: 0; color: var(--bs-ink-muted); font-size: .9rem; }
.desk__panel-tools { display: flex; gap: .6rem; }
.desk__tool { min-height: 2.75rem; padding: .3rem .35rem; border: 0; background: transparent; color: var(--bs-link); font: inherit; font-size: .9rem; cursor: pointer; }
.desk__tool:hover { text-decoration: underline; text-underline-offset: .35em; }
.desk__tool--danger { color: var(--bs-accent-ink); }
.desk__loading { margin: 0; padding: 1.6rem .4rem; color: var(--bs-ink-soft); font-size: .88rem; line-height: 1.9; text-align: center; }

.desk__group + .desk__group { margin-top: 1.4rem; }
.desk__constellation { margin-bottom: 1.4rem; }
.desk__group-title { margin: 0 0 .55rem; color: var(--bs-ink); font-size: .95rem; letter-spacing: .04em; }
.desk__list { display: grid; gap: .45rem; margin: 0; padding: 0; list-style: none; }

.desk__row { display: flex; align-items: stretch; gap: .2rem; border-bottom: 1px solid var(--bs-hairline); }
.desk__row:hover strong { color: var(--bs-link); }
.desk__row-link { display: flex; flex: 1; align-items: center; gap: .6rem; min-width: 0; padding: .6rem .7rem; color: inherit; text-decoration: none; }
.desk__row-emoji { flex: 0 0 auto; font-size: 1.15rem; }
.desk__row-body { display: grid; min-width: 0; flex: 1; gap: .1rem; }
.desk__row-body strong { overflow: hidden; color: var(--bs-ink); font-size: 1.1rem; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.desk__row-body small { overflow: hidden; color: var(--bs-ink-muted); font-size: .9rem; text-overflow: ellipsis; white-space: nowrap; }
.desk__row-body em { color: var(--bs-accent-ink); font-size: .7rem; font-style: normal; }
.desk__track { display: block; width: 100%; height: .22rem; margin-top: .2rem; overflow: hidden; border-radius: 999px; background: var(--bs-hairline); }
.desk__track span { display: block; height: 100%; border-radius: inherit; background: var(--bs-link); }
.desk__done { flex: 0 0 auto; color: var(--bs-mint); font-size: 1rem; }
.desk__badge { flex: 0 0 auto; padding: .1rem .4rem; border-radius: 999px; background: var(--bs-tint-yellow); color: var(--bs-accent-ink); font-size: .66rem; }

.desk__remove { flex: 0 0 auto; width: 2.75rem; min-height: 2.75rem; align-self: center; margin-right: .25rem; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--bs-ink-faint); font-size: 1rem; line-height: 1; cursor: pointer; opacity: 0; transition: var(--bs-dur-quick) ease; }
.desk__row:hover .desk__remove, .desk__remove:focus-visible { opacity: 1; }
.desk__remove:hover { background: var(--bs-tint-pink); color: var(--bs-accent-strong); transform: rotate(90deg); }

@media (max-width: 640px) {
  .desk { padding-top: .75rem; }
  .desk__head { grid-template-columns: minmax(0,1fr) 48%; column-gap: .2rem; }
  .desk__lamp { grid-row: 1; }
  .desk h1 { align-self: center; font-size: clamp(1.78rem,7.9vw,2.4rem); }
  .desk__stats { grid-column: 1/-1; gap: .3rem .8rem; margin-top: .8rem; font-size: clamp(.83rem,3.8vw,1rem); }
  .desk__tabs { margin-top: 1.35rem; gap: clamp(1.45rem,7vw,2.8rem); }
  .desk__row-body strong { white-space: normal; overflow-wrap: anywhere; }
}
@media (max-width: 640px), (hover: none) { .desk__remove { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .desk__lamp-glow, .desk__steam { animation: none; }
  .desk__tabs button::after { transition: none; }
}
html.bs-reduced-motion :is(.desk__lamp-glow,.desk__steam), html.bs-motion-paused .desk__steam { animation: none; }
html.bs-reduced-motion .desk__tabs button::after, html.bs-motion-paused .desk__tabs button::after { transition: none; }
</style>
