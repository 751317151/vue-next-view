<script setup lang="ts">
import type { ReadingTrailItem } from '../composables/useReadingTrail';
import { readingConstellation } from '../utils/reading-constellation';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';

const props = defineProps<{ items: ReadingTrailItem[] }>();
const identity = useId();
const root = ref<HTMLElement | null>(null);
const sky = computed(() => readingConstellation(props.items));
const selectedSlug = ref(props.items[0]?.slug || '');
const selected = computed(() => sky.value.stars.find((star) => star.slug === selectedSlug.value) || sky.value.stars[0]);
const selectedIndex = computed(() => sky.value.stars.findIndex((star) => star.slug === selected.value?.slug));
const selectedCluster = computed(() => sky.value.clusters.findIndex((cluster) => cluster.category === selected.value?.category));
const { ambientMotion, init } = useAppearance();
const reduced = ref(false);
const onScreen = ref(true);
const foreground = ref(true);
const still = computed(() => reduced.value || !onScreen.value || !foreground.value || ambientMotion.value === 'paused');
let observer: IntersectionObserver | undefined;
let stopMotion: (() => void) | undefined;
const visibility = () => { foreground.value = !document.hidden; };
const progressLabel = (star: { finished: boolean; percent: number }) => star.finished ? '已读完' : `读到 ${star.percent}%`;
const number = (value: number) => String(value).padStart(2, '0');
const scopeStyle = computed(() => ({
  '--sky-height': sky.value.height + 'px', '--sky-wide-height': sky.value.wideHeight + 'px',
  '--scope-x': (selected.value?.x ?? 50) + '%', '--scope-y': (selected.value?.y ?? 50) + '%',
  '--scope-wide-x': (selected.value?.wideX ?? 50) + '%', '--scope-wide-y': (selected.value?.wideY ?? 50) + '%',
  '--selected-cluster': String(selectedCluster.value),
}));
watch(() => props.items, (items) => {
  if (!items.some((item) => item.slug === selectedSlug.value)) selectedSlug.value = items[0]?.slug || '';
});
const step = (direction: number) => {
  const stars = sky.value.stars;
  if (stars.length < 2) return;
  selectedSlug.value = stars[(selectedIndex.value + direction + stars.length) % stars.length]!.slug;
};
onMounted(() => {
  init();
  reduced.value = prefersReducedMotion();
  foreground.value = !document.hidden;
  stopMotion = onReducedMotionChange((value) => { reduced.value = value; });
  document.addEventListener('visibilitychange', visibility);
  if ('IntersectionObserver' in window && root.value) {
    observer = new IntersectionObserver(([entry]) => { onScreen.value = Boolean(entry?.isIntersecting); }, { threshold: .05 });
    observer.observe(root.value);
  }
});
onBeforeUnmount(() => {
  observer?.disconnect();
  stopMotion?.();
  document.removeEventListener('visibilitychange', visibility);
});
</script>

<template>
  <section ref="root" class="constellation" :class="{ 'is-still': still }" :style="scopeStyle" :data-selected-cluster="selectedCluster" :aria-labelledby="identity + '-title'">
    <header class="constellation__head">
      <div><p class="constellation__eyebrow">MY LITTLE READING SKY</p><h2 :id="identity + '-title'">阅读星座</h2><p class="constellation__sub">翻过的故事，在这里连成只属于你的夜空。</p></div>
      <p v-if="items.length" class="constellation__tally"><b>{{ items.length }}</b> 颗星 · {{ sky.clusters.length }} 个星座</p>
    </header>

    <fieldset v-if="items.length" class="constellation__sky" :aria-describedby="identity + '-help'">
      <legend class="constellation__sr">选一颗阅读星</legend>
      <span class="constellation__bearing" aria-hidden="true">✧ 你的故事坐标 ✧</span>
      <span class="constellation__moon" aria-hidden="true"></span>
      <span class="constellation__dust" aria-hidden="true"></span>
      <svg class="constellation__lines constellation__lines--narrow" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path v-for="(cluster, clusterIndex) in sky.clusters" :key="cluster.category" :d="cluster.path" :data-cluster="clusterIndex" pathLength="1" class="constellation__line" :style="{ '--line-color': cluster.color }" />
      </svg>
      <svg class="constellation__lines constellation__lines--wide" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path v-for="(cluster, clusterIndex) in sky.clusters" :key="cluster.category" :d="cluster.widePath" :data-cluster="clusterIndex" pathLength="1" class="constellation__line" :style="{ '--line-color': cluster.color }" />
      </svg>
      <span class="constellation__sight" aria-hidden="true"><i></i></span>
      <label v-for="star in sky.stars" :key="star.slug" class="constellation__star" :class="{ 'is-selected': selected?.slug === star.slug, 'is-related': selected?.category === star.category, 'is-finished': star.finished }" :style="{ '--star-x': star.x + '%', '--star-y': star.y + '%', '--star-wide-x': star.wideX + '%', '--star-wide-y': star.wideY + '%', '--star-color': star.color }">
        <input v-model="selectedSlug" type="radio" :name="identity + '-star'" :value="star.slug" :aria-label="`观测《${star.title}》，${star.category}，${progressLabel(star)}`" />
        <span class="constellation__halo" aria-hidden="true"></span>
        <span class="constellation__core" aria-hidden="true">{{ star.finished ? '✧' : '✦' }}</span>
        <small class="constellation__number" aria-hidden="true">{{ number(star.number) }}</small>
      </label>
      <span class="constellation__sky-foot" aria-hidden="true">每一点光，都有来处。</span>
    </fieldset>
    <p v-else class="constellation__empty">夜空还暗着。读过几篇文章，这里就会长出只属于你的星座。</p>

    <template v-if="selected">
      <nav class="constellation__stepper" aria-label="逐颗观测阅读足迹">
        <button type="button" :disabled="items.length < 2" @click="step(-1)"><span aria-hidden="true">←</span> 上一颗</button>
        <span><b>{{ number(selectedIndex + 1) }}</b><small>/ {{ number(items.length) }}</small></span>
        <button type="button" :disabled="items.length < 2" @click="step(1)">下一颗 <span aria-hidden="true">→</span></button>
      </nav>
      <div class="constellation__note" :data-slug="selected.slug">
        <header class="constellation__note-head">
          <div><p class="constellation__eyebrow">OBSERVATION NOTE · 观测札记</p><span class="constellation__category"><i :style="{ background: selected.color }"></i>{{ selected.category }}</span></div>
          <svg class="constellation__mochi" viewBox="0 0 104 70" fill="none" aria-hidden="true">
            <path d="m61 27 22-12 8 12-23 11-7-11Z" fill="var(--bs-mint)" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
            <path d="m77 34-6 25m7-25 11 24M56 59h35" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
            <path d="M14 51c-2-16 7-28 22-28s25 13 22 28c-1 7-42 7-44 0Z" fill="var(--bs-paper)" stroke="currentColor" stroke-width="1.5" />
            <path d="M29 40v3m13-3v3m-8 5q2 2 4 0" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
            <ellipse cx="24" cy="46" rx="4" ry="2" fill="var(--bs-pink)" /><ellipse cx="48" cy="46" rx="4" ry="2" fill="var(--bs-pink)" />
            <path d="m26 24-2-9 11 7m58-15 2 4 4 1-4 2-1 4-2-4-4-1 4-2 1-4Z" fill="var(--bs-yellow)" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" />
          </svg>
        </header>
        <h3>{{ selected.title }}</h3>
        <p class="constellation__progress"><b>{{ progressLabel(selected) }}</b><span v-if="selected.headingText">停在「{{ selected.headingText }}」</span><span v-else>{{ selected.finished ? '这一颗，已经完整读亮了。' : '让这一页，接着上次的小小心动。' }}</span></p>
        <div class="constellation__track" aria-hidden="true"><span :style="{ width: selected.percent + '%' }"></span></div>
        <NuxtLink class="constellation__open" :to="`/article/${encodeURIComponent(selected.slug)}`">回到这篇文章 <span aria-hidden="true">↗</span></NuxtLink>
        <span :key="selected.slug" class="constellation__receipt" aria-hidden="true">✧</span>
      </div>
      <p class="constellation__sr" role="status" aria-live="polite" aria-atomic="true">已选中《{{ selected.title }}》，{{ progressLabel(selected) }}。</p>
      <ul class="constellation__legend" aria-label="星座分类"><li v-for="cluster in sky.clusters" :key="cluster.category" :class="{ 'is-active': selected.category === cluster.category }"><i :style="{ background: cluster.color }" aria-hidden="true"></i><span>{{ cluster.category }}</span><b>{{ cluster.stars.length }}</b></li></ul>
      <p :id="identity + '-help'" class="constellation__hint">点星星先看札记；方向键换一颗，想继续读时再翻开文章。</p>
    </template>
  </section>
</template>

<style scoped>
.constellation { position: relative; min-width: 0; padding: 1.05rem 1.1rem 1rem; border: 1px solid var(--bs-border-accent); border-radius: 1.4rem; background: var(--bs-paper-strong); box-shadow: var(--bs-shadow-soft); }
.constellation__head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: .4rem 1rem; }
.constellation__head h2 { margin: .2rem 0 0; color: var(--bs-ink); font-size: 1.05rem; letter-spacing: .04em; }
.constellation__eyebrow { margin: 0; color: var(--bs-accent-ink); font: .52rem/1.7 ui-monospace, monospace; letter-spacing: .1em; }
.constellation__sub { margin: .3rem 0 0; color: var(--bs-ink-muted); font-size: .76rem; line-height: 1.7; }
.constellation__tally { margin: 0; color: var(--bs-ink-soft); font-size: .74rem; }
.constellation__tally b { color: var(--bs-accent-strong); font-size: 1rem; }
.constellation__sky { position: relative; isolation: isolate; box-sizing: border-box; display: block; min-width: 0; width: 100%; height: var(--sky-height); margin: .85rem 0 0; padding: 0; overflow: hidden; border: 1px solid rgba(185,167,255,.3); border-radius: 1.1rem; background: radial-gradient(circle at 18% 22%, rgba(185,167,255,.22), transparent 45%), radial-gradient(circle at 82% 74%, rgba(255,143,179,.16), transparent 48%), #1b1733; }
.constellation__bearing, .constellation__sky-foot { position: absolute; left: .8rem; top: .6rem; z-index: 1; color: #d8cee8; font: .57rem/1.5 var(--bs-font-hand-rich); letter-spacing: .08em; pointer-events: none; }
.constellation__sky-foot { inset: auto 0 .6rem; color: #bdb0d6; font-size: .55rem; text-align: center; }
.constellation__moon { position: absolute; top: .7rem; right: .85rem; width: 1.1rem; height: 1.1rem; border-radius: 50%; background: #ffe6a4; box-shadow: 0 0 18px rgba(255,228,138,.4); }
.constellation__moon::after { position: absolute; inset: -.1rem -.05rem .25rem .25rem; content: ''; border-radius: 50%; background: #27203f; }
.constellation__dust { position: absolute; inset: 0; pointer-events: none; background-image: radial-gradient(rgba(255,250,245,.7) .7px, transparent 1px), radial-gradient(rgba(185,167,255,.5) .7px, transparent 1px); background-position: 0 0, 1.4rem 1.9rem; background-size: 3.1rem 3.1rem, 4.7rem 4.7rem; opacity: .3; animation: constellation-drift 26s linear infinite; }
.constellation__lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.constellation__lines--wide { display: none; }
.constellation__line { fill: none; stroke: var(--line-color); stroke-width: 1; stroke-linecap: round; stroke-dasharray: 1; opacity: .18; vector-effect: non-scaling-stroke; animation: constellation-draw 900ms var(--bs-ease-glide) both; transition: opacity var(--bs-dur-quick) ease; }
.constellation[data-selected-cluster="0"] .constellation__line[data-cluster="0"], .constellation[data-selected-cluster="1"] .constellation__line[data-cluster="1"], .constellation[data-selected-cluster="2"] .constellation__line[data-cluster="2"], .constellation[data-selected-cluster="3"] .constellation__line[data-cluster="3"], .constellation[data-selected-cluster="4"] .constellation__line[data-cluster="4"], .constellation[data-selected-cluster="5"] .constellation__line[data-cluster="5"] { opacity: .72; }
.constellation__star { position: absolute; z-index: 1; top: var(--star-y); left: var(--star-x); display: grid; place-items: center; width: 44px; height: 44px; border-radius: 50%; color: var(--star-color); transform: translate(-50%,-50%); cursor: pointer; }
.constellation__star input { position: absolute; z-index: 2; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.constellation__star:has(input:focus-visible) { outline: 2px solid #fff4c9; outline-offset: 2px; }
.constellation__core { width: 1.6rem; height: 1.6rem; color: var(--star-color); font-size: 1.4rem; line-height: 1.6rem; text-align: center; filter: drop-shadow(0 0 6px var(--star-color)); animation: constellation-twinkle 4.6s var(--bs-ease-breathe) infinite; transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.constellation__halo { position: absolute; inset: 7px; border: 1px solid var(--star-color); border-radius: 50%; opacity: .18; transition: opacity var(--bs-dur-quick) ease; }
.constellation__number { position: absolute; right: -1px; bottom: 0; color: #c8bfdb; font: .49rem/1.2 ui-monospace, monospace; }
.constellation__star.is-selected .constellation__halo { opacity: .8; }
.constellation__star.is-selected .constellation__core { animation-play-state: paused; transform: scale(1.12); }
.constellation__star:not(.is-related) .constellation__core { opacity: .5; }
.constellation__star:hover .constellation__halo, .constellation__star:has(input:focus-visible) .constellation__halo { opacity: 1; }
.constellation__sight { position: absolute; top: var(--scope-y); left: var(--scope-x); width: 1px; height: 1px; pointer-events: none; transition: top 420ms var(--bs-ease-glide), left 420ms var(--bs-ease-glide); }
.constellation__sight i { position: absolute; top: 0; left: 0; width: 48px; height: 48px; border: 1px dashed rgba(255,238,184,.66); border-radius: 50%; transform: translate(-50%,-50%); }
.constellation__sight i::before, .constellation__sight i::after { position: absolute; top: 50%; left: -5px; width: 5px; height: 1px; background: #ffedb8; content: ''; }
.constellation__sight i::after { left: auto; right: -5px; }
.constellation__stepper { display: grid; grid-template-columns: minmax(0,1fr) auto minmax(0,1fr); align-items: center; gap: .6rem; margin: .6rem 0; }
.constellation__stepper button { min-height: 44px; padding: .4rem .3rem; border: 1px dashed var(--bs-border-accent); border-radius: .35rem .65rem .4rem .6rem; background: var(--bs-surface); color: var(--bs-link-strong); font: inherit; font-size: .73rem; cursor: pointer; }
.constellation__stepper button:hover:not(:disabled) { background: var(--bs-tint-yellow); border-style: solid; }
.constellation__stepper button:disabled { opacity: .5; cursor: default; }
.constellation__stepper > span { display: flex; gap: .2rem; align-items: baseline; color: var(--bs-ink); font: .8rem/1.5 ui-monospace, monospace; }
.constellation__stepper small { color: var(--bs-ink-muted); font-size: .6rem; }
.constellation__note { position: relative; overflow: hidden; min-width: 0; padding: .85rem 1rem 1rem; border: 1px solid var(--bs-border-accent); border-radius: .35rem 1rem .65rem .35rem; background: linear-gradient(90deg, var(--bs-tint-yellow) 0 5px, transparent 5px), var(--bs-paper); box-shadow: 2px 3px 0 var(--bs-tint-pink); }
.constellation__note-head { display: flex; align-items: center; justify-content: space-between; gap: .4rem; }
.constellation__note-head > div { min-width: 0; }
.constellation__note .constellation__eyebrow { font-size: .46rem; letter-spacing: .04em; overflow-wrap: anywhere; }
.constellation__category { display: inline-flex; align-items: center; gap: .35rem; margin-top: .3rem; color: var(--bs-ink-muted); font-size: .66rem; overflow-wrap: anywhere; }
.constellation__category i, .constellation__legend i { display: inline-block; flex: none; width: .45rem; height: .45rem; border: 1px solid var(--bs-border-accent); border-radius: 50%; }
.constellation__mochi { flex: none; width: 5.5rem; height: 3.7rem; color: var(--bs-ink-body); }
.constellation__note h3 { margin: .25rem 0 .5rem; color: var(--bs-ink); font: 600 1rem/1.8 var(--bs-font-hand-rich); overflow-wrap: anywhere; }
.constellation__progress { display: flex; flex-wrap: wrap; align-items: baseline; gap: .3rem .6rem; margin: 0; color: var(--bs-ink-muted); font-size: .72rem; line-height: 1.8; overflow-wrap: anywhere; }
.constellation__progress b { color: var(--bs-accent-ink); font-weight: 600; }
.constellation__track { height: 3px; margin: .55rem 0 .45rem; overflow: hidden; border-radius: 999px; background: var(--bs-tint-lilac); }
.constellation__track span { display: block; height: 100%; border-radius: inherit; background: var(--bs-accent-ink); }
.constellation__open { display: inline-flex; align-items: center; justify-content: space-between; gap: 1rem; min-height: 44px; color: var(--bs-link-strong); font-size: .78rem; text-decoration: underline; text-decoration-style: dotted; text-underline-offset: 4px; }
.constellation__open:hover { text-decoration-style: solid; }
.constellation__receipt { position: absolute; right: .9rem; bottom: .8rem; color: var(--bs-accent-ink); font-size: 1.8rem; opacity: .45; pointer-events: none; transform: rotate(-12deg); animation: constellation-receive 560ms var(--bs-ease-pop) both; }
.constellation__legend { display: flex; flex-wrap: wrap; gap: .35rem; margin: .85rem 0 0; padding: 0; list-style: none; }
.constellation__legend li { display: inline-flex; align-items: center; gap: .3rem; min-width: 0; max-width: 100%; padding: .2rem .45rem; border: 1px solid var(--bs-hairline); border-radius: 999px; color: var(--bs-ink-muted); font-size: .65rem; }
.constellation__legend li.is-active { border-color: var(--bs-border-accent); background: var(--bs-tint-yellow); color: var(--bs-ink-body); }
.constellation__legend span { overflow-wrap: anywhere; }
.constellation__legend b { font-size: .6rem; font-weight: 500; }
.constellation__hint { margin: .65rem 0 0; color: var(--bs-ink-muted); font-size: .68rem; line-height: 1.8; }
.constellation__empty { margin: .85rem 0 0; padding: 2rem 1rem; border: 1px dashed var(--bs-border-accent); border-radius: 1rem; color: var(--bs-ink-muted); font-size: .82rem; line-height: 1.9; text-align: center; }
.constellation__sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
.constellation__stepper button:focus-visible, .constellation__open:focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }
@keyframes constellation-twinkle { 0%, 100% { opacity: .75; } 50% { opacity: 1; } }
@keyframes constellation-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes constellation-drift { to { background-position: 3.1rem 3.1rem, 6.1rem 6.6rem; } }
@keyframes constellation-receive { from { opacity: 0; transform: translateY(5px) rotate(-24deg) scale(.8); } to { opacity: .45; transform: rotate(-12deg); } }
@media (min-width: 641px) { .constellation__sky { height: var(--sky-wide-height); } .constellation__star { left: var(--star-wide-x); top: var(--star-wide-y); } .constellation__sight { left: var(--scope-wide-x); top: var(--scope-wide-y); } .constellation__lines--narrow { display: none; } .constellation__lines--wide { display: block; } }
@media (max-width: 640px) { .constellation { padding: .85rem .8rem .8rem; } .constellation__note { padding-inline: .8rem; } .constellation__mochi { width: 4.3rem; height: 3.1rem; } }
.constellation.is-still .constellation__dust, .constellation.is-still .constellation__core { animation-play-state: paused; }
.constellation.is-still .constellation__line, .constellation.is-still .constellation__receipt { animation: none; }
.constellation.is-still .constellation__sight, .constellation.is-still .constellation__core { transition: none; }
@media (prefers-reduced-motion: reduce) { .constellation__dust, .constellation__core, .constellation__line, .constellation__receipt { animation: none; } .constellation__sight, .constellation__core, .constellation__halo, .constellation__line { transition: none; } }
:global(html.bs-reduced-motion .constellation__dust), :global(html.bs-reduced-motion .constellation__core),
:global(html.bs-reduced-motion .constellation__line), :global(html.bs-reduced-motion .constellation__receipt),
:global(html.bs-motion-paused .constellation__line), :global(html.bs-motion-paused .constellation__receipt) { animation: none !important; }
:global(html.bs-reduced-motion .constellation__sight), :global(html.bs-reduced-motion .constellation__core),
:global(html.bs-reduced-motion .constellation__halo), :global(html.bs-reduced-motion .constellation__line),
:global(html.bs-motion-paused .constellation__sight) { transition: none !important; }
</style>
