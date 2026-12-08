<script setup lang="ts">
import type { GrowthArticle, GrowthGlint } from '../../src/types/growth';

interface DialMonth {
  key: string;
  label: string;
  articles: GrowthArticle[];
  glints: GrowthGlint[];
  total: number;
}
interface DialYear { year: number; months: DialMonth[]; total: number; tone: string }
const props = defineProps<{ years: DialYear[] }>();
const ready = ref(false);
const choice = ref<{ year: number; month: number } | null>(null);
const year = computed(() => props.years.find((item) => item.year === choice.value?.year) || props.years[0]);
const month = computed(() => choice.value?.year === year.value?.year
  ? choice.value!.month
  : Math.max(1, ...(year.value?.months.map((item) => Number(item.key.slice(5))) || [])));
const months = computed(() => Array.from({ length: 12 }, (_, index) => {
  const number = index + 1;
  const record = year.value?.months.find((item) => Number(item.key.slice(5)) === number);
  return { number, total: record?.total || 0, record };
}));
const current = computed(() => months.value[month.value - 1]!);
const maximum = computed(() => Math.max(1, ...months.value.map((item) => item.total)));
const period = computed(() => `${year.value?.year} 年 ${month.value} 月`);
const monthTarget = computed(() => `#growth-month-${year.value?.year}-${String(month.value).padStart(2, '0')}`);
const entries = computed(() => [
  ...(current.value.record?.articles || []).map((item) => ({
    key: `a-${item.id}`, title: item.articleTitle, date: item.createTime, kind: '长文', mark: '▤',
    to: `/article/${encodeURIComponent(item.slug)}`,
  })),
  ...(current.value.record?.glints || []).map((item) => ({
    key: `g-${item.id}`, title: item.title, date: item.date, kind: '微光', mark: item.emoji,
    to: item.path || `/glints/${encodeURIComponent(item.slug)}`,
  })),
].sort((left, right) => right.date.localeCompare(left.date)));
const point = (number: number, radius: number) => {
  const angle = (number - 1) * Math.PI / 6 - Math.PI / 2;
  // Quantize SVG coordinates so Node and browser trigonometry hydrate identically.
  return { x: Number((140 + Math.cos(angle) * radius).toFixed(3)), y: Number((140 + Math.sin(angle) * radius).toFixed(3)) };
};
const changeYear = (event: Event) => {
  const next = props.years.find((item) => item.year === Number((event.target as HTMLSelectElement).value));
  if (next) choice.value = { year: next.year, month: Math.max(1, ...next.months.map((item) => Number(item.key.slice(5)))) };
};
const chooseMonth = (number: number) => {
  if (year.value) choice.value = { year: year.value.year, month: number };
};
onMounted(() => { ready.value = true; });
</script>

<template>
  <section v-if="year" class="growth-dial" aria-labelledby="growth-dial-title">
    <header class="growth-dial__head">
      <div>
        <p class="growth-dial__eyebrow">BLACKSTAR · GROWTH SPECIMEN</p>
        <h3 id="growth-dial-title">拨一格，看看那时的生长。</h3>
      </div>
      <label class="growth-dial__year" for="growth-dial-year">年份
        <select id="growth-dial-year" :value="year.year" :disabled="!ready" @change="changeYear">
          <option v-for="item in years" :key="item.year" :value="item.year">{{ item.year }} 年</option>
        </select>
      </label>
    </header>
    <div class="growth-dial__body">
      <div class="growth-dial__instrument" aria-hidden="true">
        <svg viewBox="0 0 280 280" fill="none">
          <circle cx="140" cy="140" r="130" class="growth-dial__rim" />
          <circle cx="140" cy="140" r="117" class="growth-dial__orbit" />
          <circle cx="140" cy="140" r="73" class="growth-dial__ring" />
          <circle cx="140" cy="140" r="59" class="growth-dial__ring" />
          <circle cx="140" cy="140" r="44" class="growth-dial__ring" />
          <g v-for="item in months" :key="item.number" :class="{ 'is-selected': item.number === month }">
            <line :x1="point(item.number, 85).x" :y1="point(item.number, 85).y" :x2="point(item.number, 103).x" :y2="point(item.number, 103).y" class="growth-dial__track" />
            <line v-if="item.total" :x1="point(item.number, 85).x" :y1="point(item.number, 85).y" :x2="point(item.number, 85 + 18 * item.total / maximum).x" :y2="point(item.number, 85 + 18 * item.total / maximum).y" class="growth-dial__bar" />
            <text :x="point(item.number, 117).x" :y="point(item.number, 117).y" text-anchor="middle" dominant-baseline="central">{{ String(item.number).padStart(2, '0') }}</text>
          </g>
          <g :key="`${year.year}-${month}`" class="growth-dial__ink">
            <circle :cx="point(month, 73).x" :cy="point(month, 73).y" r="4" class="growth-dial__pin" />
            <path d="M136 124L140 116L144 124L152 128L144 132L140 140L136 132L128 128Z" class="growth-dial__seed" />
          </g>
        </svg>
        <span class="growth-dial__center"><b>{{ year.year }}</b><span>留下 {{ year.total }} 次更新</span></span>
        <span class="growth-dial__specimen">SPECIMEN / {{ year.year }}</span>
      </div>
      <div class="growth-dial__reading">
        <p class="growth-dial__receipt" role="status" aria-live="polite" aria-atomic="true">{{ period }} · {{ current.total }} 次更新</p>
        <div v-if="entries.length" class="growth-dial__month-story">
          <h4>这一格，留下了这些。</h4>
          <ol class="growth-dial__entries">
            <li v-for="entry in entries.slice(0, 3)" :key="entry.key">
              <NuxtLink :to="entry.to">
                <span class="growth-dial__entry-mark" aria-hidden="true">{{ entry.mark }}</span>
                <span><strong>{{ entry.title }}</strong><small>{{ entry.kind }} · <time :datetime="entry.date">{{ entry.date }}</time></small></span>
                <span class="growth-dial__entry-arrow" aria-hidden="true">↗</span>
              </NuxtLink>
            </li>
          </ol>
          <a :href="monthTarget" class="growth-dial__jump">{{ entries.length > 3 ? `还有 ${entries.length - 3} 则，展开这个月` : '在年轮里展开这个月' }} <span aria-hidden="true">↓</span></a>
        </div>
        <div v-else class="growth-dial__quiet">
          <span aria-hidden="true">◌</span><h4>这一格，留着呼吸。</h4>
          <p>这个月没有公开记录。空白也是生长的一部分。</p>
          <a href="#growth-timeline">看看完整年轮 <span aria-hidden="true">↓</span></a>
        </div>
      </div>
    </div>
    <div class="growth-dial__months" role="group" :aria-label="`${year.year} 年的月份刻度`">
      <button v-for="item in months" :key="item.number" type="button" :aria-pressed="item.number === month" :disabled="!ready" :aria-label="`${item.number} 月，${item.total} 次更新`" @click="chooseMonth(item.number)">
        <span>{{ String(item.number).padStart(2, '0') }}<small>月</small></span><b>{{ item.total }}<span class="growth-dial__sr"> 次更新</span></b>
      </button>
    </div>
    <p class="growth-dial__help">挑一个月份，读读那时留下的故事。刻度长度表示当年的每月更新量。</p>
    <noscript>年份与月份选择需要 JavaScript，完整创作记录可在下方年轮中直接浏览。</noscript>
  </section>
</template>

<style scoped>
.growth-dial { --dial-line: color-mix(in srgb,var(--bs-ink) 25%,transparent); --dial-link: color-mix(in srgb,var(--bs-link) 55%,var(--bs-ink)); padding: 1.1rem; border: 1px solid var(--dial-line); border-radius: .5rem; background: var(--bs-paper); color: var(--bs-ink); }
.growth-dial *, .growth-dial *::before, .growth-dial *::after { box-sizing: border-box; }
.growth-dial__head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .6rem 1rem; }
.growth-dial__eyebrow { margin: 0 0 .3rem; color: var(--bs-ink-soft); font: .5rem/1.6 ui-monospace,monospace; letter-spacing: .08em; }
.growth-dial h3 { margin: 0; font-size: 1rem; font-weight: 600; line-height: 1.65; }
.growth-dial__year { display: flex; align-items: center; gap: .5rem; color: var(--bs-ink-soft); font-size: .7rem; }
.growth-dial__year select { min-height: 44px; min-width: 6.3rem; padding: .35rem .5rem; border: 1px solid var(--dial-line); border-radius: .25rem; background: var(--bs-surface-soft); color: var(--bs-ink); font: .8rem/1.5 var(--bs-font-hand-rich); cursor: pointer; }
.growth-dial__body { display: grid; grid-template-columns: minmax(0,.85fr) minmax(0,1fr); gap: 1.2rem; align-items: center; margin: .5rem 0 .85rem; }
.growth-dial__instrument { position: relative; width: min(100%,17.5rem); justify-self: center; aspect-ratio: 1; }
.growth-dial__instrument svg { display: block; width: 100%; height: 100%; overflow: visible; }
.growth-dial__rim { stroke: var(--dial-line); }
.growth-dial__orbit { stroke: var(--dial-line); stroke-dasharray: 1 5; }
.growth-dial__ring { stroke: var(--dial-line); stroke-width: .7; }
.growth-dial__track { stroke: var(--bs-tint-lilac); stroke-width: 12; stroke-linecap: round; }
.growth-dial__bar { stroke: var(--bs-accent-ink); stroke-width: 12; stroke-linecap: round; opacity: .5; }
.growth-dial__instrument text { fill: var(--bs-ink-soft); font: 8px ui-monospace,monospace; }
.growth-dial__instrument .is-selected text { fill: var(--bs-ink); font-weight: 700; }
.growth-dial__instrument .is-selected .growth-dial__bar { opacity: 1; }
.growth-dial__pin { fill: var(--bs-accent-ink); stroke: var(--bs-paper); stroke-width: 2; }
.growth-dial__seed { fill: var(--bs-tint-yellow); stroke: var(--bs-accent-ink); stroke-width: 1; }
.growth-dial__ink { animation: growth-dial-ink .45s ease-out both; }
.growth-dial__center { position: absolute; inset: 51% 0 auto; display: grid; justify-items: center; gap: .15rem; pointer-events: none; }
.growth-dial__center b { font: 1.5rem/1 ui-monospace,monospace; letter-spacing: -.07em; }
.growth-dial__center > span { color: var(--bs-ink-soft); font-size: .48rem; }
.growth-dial__specimen { position: absolute; right: 0; bottom: -.25rem; color: var(--bs-ink-soft); font: .43rem/1.6 ui-monospace,monospace; letter-spacing: .06em; }
.growth-dial__reading { min-width: 0; align-self: stretch; display: flex; flex-direction: column; justify-content: center; padding: .5rem 0; }
.growth-dial__receipt { margin: 0 0 .55rem; color: var(--bs-ink-soft); font: .63rem/1.8 var(--bs-font-hand-rich); }
.growth-dial h4 { margin: 0 0 .65rem; font-size: .95rem; font-weight: 600; line-height: 1.7; }
.growth-dial__entries { display: grid; gap: .25rem; margin: 0; padding: 0; list-style: none; }
.growth-dial__entries a { display: grid; grid-template-columns: 1.25rem minmax(0,1fr) .8rem; align-items: center; gap: .5rem; min-height: 48px; padding: .45rem .2rem; border-bottom: 1px dashed var(--dial-line); color: var(--bs-ink); text-decoration: none; }
.growth-dial__entry-mark { font-size: 1rem; color: var(--bs-accent-ink); }
.growth-dial__entries strong { display: block; font-size: .78rem; font-weight: 600; line-height: 1.6; overflow-wrap: anywhere; }
.growth-dial__entries small { display: block; margin-top: .1rem; color: var(--bs-ink-soft); font-size: .55rem; }
.growth-dial__entry-arrow { color: var(--dial-link); transition: transform .2s ease; }
.growth-dial__jump, .growth-dial__quiet a { display: inline-flex; align-items: center; justify-content: space-between; gap: 1rem; min-height: 44px; margin-top: .3rem; padding: .2rem; color: var(--dial-link); font-size: .67rem; text-decoration: underline dotted; text-underline-offset: 4px; }
.growth-dial__quiet { padding: .1rem 0; }
.growth-dial__quiet > span { display: block; color: var(--bs-accent-ink); font-size: 2rem; line-height: 1.5; }
.growth-dial__quiet h4 { margin-bottom: .3rem; }
.growth-dial__quiet p { margin: 0; color: var(--bs-ink-soft); font-size: .78rem; line-height: 1.85; }
.growth-dial__months { display: grid; grid-template-columns: repeat(6,minmax(0,1fr)); gap: .35rem; padding-top: .8rem; border-top: 1px solid var(--dial-line); }
.growth-dial__months button { display: flex; align-items: center; justify-content: space-between; gap: .2rem; min-width: 0; min-height: 44px; padding: .4rem .5rem; border: 1px solid var(--dial-line); border-radius: .2rem; background: var(--bs-surface-soft); color: var(--bs-ink); font: .75rem/1.5 ui-monospace,monospace; cursor: pointer; }
.growth-dial__months small { margin-left: .12rem; color: var(--bs-ink-soft); font: .55rem var(--bs-font-hand-rich); }
.growth-dial__months b { color: var(--bs-ink-soft); font-size: .65rem; font-weight: 400; }
.growth-dial__months button[aria-pressed=true] { border-color: var(--bs-ink-soft); background: var(--bs-tint-yellow); box-shadow: inset 0 -2px 0 var(--bs-accent-ink); }
.growth-dial__months button:disabled, .growth-dial__year select:disabled { cursor: default; opacity: .7; }
.growth-dial__help, .growth-dial noscript { display: block; margin: .7rem 0 0; color: var(--bs-ink-soft); font-size: .62rem; line-height: 1.8; }
.growth-dial__sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.growth-dial :is(button,select,a):focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 3px; }
@keyframes growth-dial-ink { from { opacity: .2; } to { opacity: 1; } }
@media (hover:hover) and (pointer:fine) {
  .growth-dial__months button:hover:enabled { border-color: var(--bs-ink-soft); background: var(--bs-tint-lilac); }
  .growth-dial__entries a:hover .growth-dial__entry-arrow { transform: translate(2px,-2px); }
}
@media (max-width:640px) {
  .growth-dial { padding: .85rem; }
  .growth-dial__body { grid-template-columns: 1fr; gap: .6rem; }
  .growth-dial__instrument { width: min(100%,15rem); }
  .growth-dial__months { grid-template-columns: repeat(4,minmax(0,1fr)); }
  .growth-dial__months button { padding-inline: .35rem; }
  .growth-dial__year select { font-size: 16px; }
}
@media (max-width:360px) { .growth-dial { padding: .65rem; } .growth-dial__months { gap: .25rem; } .growth-dial__months small { display: none; } }
@media (prefers-reduced-motion:reduce) {
  .growth-dial__ink { animation: none; }
  .growth-dial *, .growth-dial *::before, .growth-dial *::after { transition: none !important; }
  .growth-dial__entry-arrow { transform: none !important; }
}
html:is(.bs-reduced-motion,.bs-motion-paused) .growth-dial__ink { animation: none; }
html:is(.bs-reduced-motion,.bs-motion-paused) .growth-dial *,
html:is(.bs-reduced-motion,.bs-motion-paused) .growth-dial *::before,
html:is(.bs-reduced-motion,.bs-motion-paused) .growth-dial *::after { transition: none !important; }
html:is(.bs-reduced-motion,.bs-motion-paused) .growth-dial__entry-arrow { transform: none !important; }
</style>
