<script setup lang="ts">
import type { PublicArticleListItem } from '../../src/types/article';
import { atlasLines, atlasNeighbour, atlasPoints } from '../utils/explore-atlas';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';

const props = defineProps<{ items: PublicArticleListItem[]; selected: string; interactive: boolean; offset: number; coordinateBase: string }>();
const emit = defineEmits<{ select: [slug: string] }>();
const canvas = ref<HTMLElement | null>(null);
const stepper = ref<HTMLElement | null>(null);
let stepOrigin: HTMLAnchorElement | null = null;
const hydrated = ref(false);
const { ambientMotion, init } = useAppearance();
const hovered = ref('');
const focused = ref('');
const reduced = ref(false);
const onScreen = ref(true);
const foreground = ref(true);
const still = computed(() => reduced.value || !onScreen.value || !foreground.value || ambientMotion.value === 'paused');
let observer: IntersectionObserver | undefined;
let stopMotion: (() => void) | undefined;
const points = computed(() => atlasPoints(props.items.map((item) => item.slug)));
const narrowLines = computed(() => atlasLines(points.value));
const wideLines = computed(() => atlasLines(points.value, true));
const observed = computed(() => points.value.find((point) => point.slug === focused.value)
  || points.value.find((point) => point.slug === hovered.value)
  || points.value.find((point) => point.slug === props.selected));
const observedIndex = computed(() => points.value.findIndex((point) => point === observed.value));
const selectedIndex = computed(() => points.value.findIndex((point) => point.slug === props.selected));
const previous = computed(() => points.value[selectedIndex.value - 1]);
const following = computed(() => points.value[selectedIndex.value + 1]);
const scopeStyle = computed(() => ({
  '--scope-x': (observed.value?.x ?? 50) + '%', '--scope-y': (observed.value?.y ?? 50) + '%',
  '--scope-wide-x': (observed.value?.wideX ?? 50) + '%', '--scope-wide-y': (observed.value?.wideY ?? 50) + '%',
}));
const record = (index: number) => String(props.offset + index + 1).padStart(2, '0');
const connected = (key: string) => observedIndex.value >= 0 && key.split('-').includes(String(observedIndex.value));
const preview = (event: PointerEvent, slug: string) => {
  if (event.pointerType === 'touch' || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  hovered.value = slug;
};
const focusStar = (event: FocusEvent, slug: string) => {
  focused.value = (event.currentTarget as HTMLElement).matches(':focus-visible') ? slug : '';
};
const settle = () => {
  for (const animation of canvas.value?.getAnimations({ subtree: true }) || []) {
    try { animation.finish(); } catch { animation.cancel(); }
  }
};
const visibility = () => { foreground.value = !document.hidden; };
watch(still, (value) => { if (value) settle(); }, { flush: 'post' });
watch(points, () => { hovered.value = ''; focused.value = ''; });
onMounted(() => {
  init();
  reduced.value = prefersReducedMotion();
  foreground.value = !document.hidden;
  hydrated.value = true;
  stopMotion = onReducedMotionChange((value) => { reduced.value = value; });
  document.addEventListener('visibilitychange', visibility);
  if ('IntersectionObserver' in window && canvas.value) {
    observer = new IntersectionObserver(([entry]) => {
      onScreen.value = Boolean(entry?.isIntersecting);
      if (!onScreen.value) hovered.value = '';
    }, { threshold: .08 });
    observer.observe(canvas.value);
  }
  if (still.value) settle();
});
onBeforeUnmount(() => {
  observer?.disconnect();
  stopMotion?.();
  document.removeEventListener('visibilitychange', visibility);
});
const tones = ['var(--bs-pink)', 'var(--bs-lilac)', 'var(--bs-mint)', 'var(--bs-yellow)', 'var(--bs-peach)'];
const select = (slug: string) => {
  if (!hydrated.value) return;
  emit('select', slug);
};
const coordinateHref = (slug: string) => props.coordinateBase + (props.coordinateBase.includes('?') ? '&' : '?') + 'star=' + encodeURIComponent(slug);
const step = (event: MouseEvent, slug: string) => {
  if (!hydrated.value || !props.interactive || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  stepOrigin = document.activeElement === event.currentTarget ? event.currentTarget as HTMLAnchorElement : null;
  select(slug);
};
watch(() => props.selected, async (selected) => {
  const origin = stepOrigin;
  stepOrigin = null;
  if (!origin || document.activeElement !== origin) return;
  await nextTick();
  // Only hand off focus when this selection removes its own active link.
  if (props.selected !== selected || origin.isConnected || document.activeElement !== document.body) return;
  const target = stepper.value?.querySelector<HTMLAnchorElement>('a')
    || canvas.value?.querySelector<HTMLButtonElement>('.explore__star.is-selected');
  target?.focus({ preventScroll: true });
});
const move = (event: KeyboardEvent, index: number) => {
  if (!hydrated.value) return;
  const element = canvas.value;
  if (!element) return;
  const bounds = element.getBoundingClientRect();
  const next = atlasNeighbour(points.value, index, event.key, bounds.width, bounds.height, window.matchMedia('(min-width: 641px)').matches);
  if (next < 0) return;
  event.preventDefault();
  element.querySelectorAll<HTMLButtonElement>('.explore__star')[next]?.focus({ preventScroll: true });
};
</script>

<template>
  <div class="explore__atlas" :class="{ 'is-still': still }" :style="scopeStyle" :data-observed="observed?.slug || undefined">
    <div class="atlas__instrument-head" aria-hidden="true"><span>STORY SCANNER <b>/ 观测镜</b></span><span class="atlas__instrument-lights"><i></i><i></i><i></i></span></div>
    <div ref="canvas" class="explore__canvas-wrap" role="group" aria-label="故事星图" aria-describedby="atlas-keyboard-help" @pointerleave="hovered = ''">
      <span class="atlas__compass" aria-hidden="true">N<br>╵</span>
      <span class="atlas__bearing" aria-hidden="true">✧ STORY OBSERVATORY ✧</span>
      <span class="atlas__calibration" aria-hidden="true"></span>
      <span class="atlas__readout" aria-hidden="true"><i :class="{ 'is-locked': observed && observed.slug === selected }"></i>{{ observed ? (observed.slug === selected ? '锁定' : '观测') + ' ' + record(observedIndex) : '等待观测' }}</span>
      <svg v-for="[name, lines] in [['narrow', narrowLines], ['wide', wideLines]] as const" :key="name" class="explore__lines" :class="'is-' + name" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <line v-for="line in lines" :key="line.key" :class="{ 'is-observed': connected(line.key) }" :x1="line.x1" :y1="line.y1" :x2="line.x2" :y2="line.y2" pathLength="1" />
      </svg>
      <div class="explore__sight" :class="{ 'is-visible': observed, 'is-locked': observed && observed.slug === selected }" aria-hidden="true"><span class="explore__sight-ring"></span><span class="explore__sight-axis"></span><span class="explore__sight-brackets"></span></div>
      <button v-for="(point, index) in points" :key="point.slug" type="button" class="explore__star" :class="{ 'is-selected': selected === point.slug, 'is-west': point.x < 34, 'is-east': point.x > 66, 'is-north': point.y > 70 }" :style="{ '--star-x': point.x + '%', '--star-y': point.y + '%', '--star-wide-x': point.wideX + '%', '--star-wide-y': point.wideY + '%', '--star-size': point.size + 'rem', '--star-dot': tones[point.tone], '--star-delay': index * 35 + 'ms' }" :disabled="!interactive || !hydrated" :aria-label="'查看《' + items[index]!.articleTitle + '》'" :aria-pressed="selected === point.slug" @click="select(point.slug)" @keydown="move($event, index)" @pointerenter="preview($event, point.slug)" @pointerdown="focused = ''" @focus="focusStar($event, point.slug)" @blur="focused = ''">
        <span class="explore__star-core" aria-hidden="true">✦</span>
        <span class="atlas__number" aria-hidden="true">{{ String(offset + index + 1).padStart(2, '0') }}</span>
        <span class="explore__star-label">{{ items[index]!.articleTitle }}</span>
      </button>
      <a v-for="(point, index) in points" :key="point.slug + '-coordinate'" class="explore__coordinate" :class="{ 'is-hydrated': hydrated }" :href="coordinateHref(point.slug)" :style="{ '--star-x': point.x + '%', '--star-y': point.y + '%', '--star-wide-x': point.wideX + '%', '--star-wide-y': point.wideY + '%' }" :tabindex="hydrated ? -1 : 0" :aria-hidden="hydrated ? 'true' : undefined" :aria-label="'打开《' + items[index]!.articleTitle + '》的星图坐标'">↗</a>
      <p v-if="!points.length" class="explore__empty">这一片天区，留给下一颗故事。</p>
    </div>
    <nav v-if="interactive && points.length" ref="stepper" class="atlas__stepper" aria-label="逐颗观测本页故事">
      <a v-if="previous" :href="coordinateHref(previous.slug)" aria-label="上一颗故事" @click="step($event, previous.slug)"><span aria-hidden="true">←</span> 上一颗</a>
      <span v-else class="atlas__step-edge" aria-disabled="true"><span aria-hidden="true">←</span> 上一颗</span>
      <span class="atlas__step-position"><b>{{ selectedIndex >= 0 ? record(selectedIndex) : '— —' }}</b><small>{{ selectedIndex >= 0 ? `本页 ${selectedIndex + 1} / ${points.length}` : `本页共 ${points.length} 颗` }}</small></span>
      <a v-if="following" :href="coordinateHref(following.slug)" aria-label="下一颗故事" @click="step($event, following.slug)">下一颗 <span aria-hidden="true">→</span></a>
      <span v-else class="atlas__step-edge" aria-disabled="true">下一颗 <span aria-hidden="true">→</span></span>
    </nav>
    <p id="atlas-keyboard-help" class="atlas__help">{{ interactive ? '点星星拾起明信片；方向键挪动观测镜，Enter 打开。' : '每颗星都有下方的故事入口，沿着清单也能出发。' }}</p>
  </div>
</template>

<style scoped>
.atlas__instrument-head { display: flex; align-items: center; justify-content: space-between; gap: .5rem; margin: .35rem .25rem .1rem; color: var(--bs-accent-ink); font: .56rem/1.6 ui-monospace, monospace; letter-spacing: .08em; }
.atlas__instrument-head b { color: var(--bs-ink-muted); font: inherit; letter-spacing: 0; }
.atlas__instrument-lights { display: flex; gap: 4px; }
.atlas__instrument-lights i { width: 4px; height: 4px; border: 1px solid var(--bs-border-accent); border-radius: 50%; }
.atlas__instrument-lights i:first-child { background: var(--bs-mint); }
.explore__canvas-wrap { position: relative; isolation: isolate; height: 24rem; margin-top: .75rem; overflow: hidden; border: 1px solid rgba(215,197,255,.25); border-radius: 1.15rem; background: radial-gradient(ellipse at 30% 20%, rgba(185,167,255,.2), transparent 48%), radial-gradient(ellipse at 80% 75%, rgba(255,143,179,.12), transparent 45%), #1e1834; animation: atlas-open 500ms var(--bs-ease-soft) both; }
.explore__canvas-wrap::before { position: absolute; inset: 0; z-index: -1; border-radius: inherit; content: ''; background-image: radial-gradient(circle, rgba(255,250,245,.4) .8px, transparent 1px); background-size: 29px 31px; opacity: .5; }
.explore__canvas-wrap::after { position: absolute; inset: 0; z-index: -1; content: ''; pointer-events: none; background: repeating-radial-gradient(circle at center, transparent 0 58px, rgba(205,193,232,.075) 59px 60px, transparent 61px 90px); }
.atlas__calibration { position: absolute; inset: 2.2rem .5rem 2rem; pointer-events: none; background: repeating-linear-gradient(to bottom, #cbbbea 0 1px, transparent 1px 16px) left top / 4px 100% no-repeat, repeating-linear-gradient(to bottom, #cbbbea 0 1px, transparent 1px 16px) right top / 4px 100% no-repeat; opacity: .35; }
.atlas__readout { position: absolute; top: .65rem; right: .8rem; display: flex; align-items: center; gap: .4rem; color: #d8cee8; font: .58rem/1.3 ui-monospace, monospace; letter-spacing: .05em; pointer-events: none; }
.atlas__readout i { width: 4px; height: 4px; border: 1px solid #bfb0d4; border-radius: 50%; }
.atlas__readout i.is-locked { border-color: #fff1bf; background: #fff1bf; box-shadow: 0 0 7px rgba(255,241,191,.5); }
.explore__sight { --scope-ink: #cec5f1; position: absolute; inset: 0; pointer-events: none; opacity: 0; transform: translate(var(--scope-x), var(--scope-y)); transition: transform .42s cubic-bezier(.18,.8,.25,1), opacity .18s ease; }
.explore__sight.is-visible { opacity: 1; }
.explore__sight.is-locked { --scope-ink: #fff1bf; }
.explore__sight-ring { position: absolute; top: 0; left: 0; width: clamp(4.8rem,12vw,6.4rem); aspect-ratio: 1; border: 1px dashed var(--scope-ink); border-radius: 50%; opacity: .38; transform: translate(-50%,-50%); }
.explore__sight-axis::before, .explore__sight-axis::after { position: absolute; content: ''; opacity: .16; }
.explore__sight-axis::before { top: 0; left: -600px; width: 1200px; height: 1px; background: linear-gradient(90deg, transparent, var(--scope-ink) 42% 58%, transparent); }
.explore__sight-axis::after { top: -500px; left: 0; width: 1px; height: 1000px; background: linear-gradient(transparent, var(--scope-ink) 42% 58%, transparent); }
.explore__sight-brackets { position: absolute; top: 0; left: 0; width: 58px; height: 58px; background: linear-gradient(var(--scope-ink),var(--scope-ink)) left top / 10px 1px no-repeat, linear-gradient(var(--scope-ink),var(--scope-ink)) left top / 1px 10px no-repeat, linear-gradient(var(--scope-ink),var(--scope-ink)) right top / 10px 1px no-repeat, linear-gradient(var(--scope-ink),var(--scope-ink)) right top / 1px 10px no-repeat, linear-gradient(var(--scope-ink),var(--scope-ink)) left bottom / 10px 1px no-repeat, linear-gradient(var(--scope-ink),var(--scope-ink)) left bottom / 1px 10px no-repeat, linear-gradient(var(--scope-ink),var(--scope-ink)) right bottom / 10px 1px no-repeat, linear-gradient(var(--scope-ink),var(--scope-ink)) right bottom / 1px 10px no-repeat; opacity: .8; transform: translate(-50%,-50%); transition: transform .35s var(--bs-ease-soft); }
.explore__sight.is-locked .explore__sight-brackets { transform: translate(-50%,-50%) rotate(45deg); }
.atlas__stepper { display: grid; grid-template-columns: 1fr minmax(0,1.2fr) 1fr; align-items: center; gap: .35rem; margin: .7rem .1rem 0; padding-bottom: .55rem; border-bottom: 1px dashed var(--bs-border-accent); }
.atlas__stepper a, .atlas__step-edge { display: inline-flex; align-items: center; justify-content: center; gap: .4rem; min-height: 44px; box-sizing: border-box; border: 1px solid transparent; border-radius: .35rem; color: var(--bs-ink-faint); font-size: .7rem; white-space: nowrap; text-decoration: none; }
.atlas__stepper a { border-color: var(--bs-border-accent); background: var(--bs-surface); color: var(--bs-link); transition: border-color .2s ease, background-color .2s ease; }
.atlas__stepper a:hover { border-color: var(--bs-ink-line); background: var(--bs-tint-yellow); }
.atlas__stepper a:focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 3px; }
.atlas__step-position { display: grid; gap: .15rem; text-align: center; color: var(--bs-ink); }
.atlas__step-position b { font: .78rem/1 ui-monospace, monospace; letter-spacing: .1em; }
.atlas__step-position small { color: var(--bs-ink-muted); font-size: .55rem; }
.atlas__compass { position: absolute; top: .55rem; left: .8rem; color: #cbbbea; font-size: .6rem; line-height: 1.1; text-align: center; }
.atlas__bearing { position: absolute; bottom: .45rem; left: 0; width: 100%; color: #bfb0d4; font-size: .5rem; letter-spacing: .15em; text-align: center; }
.explore__lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.explore__lines.is-wide { display: none; }
.explore__lines line { stroke: #dcca9e; stroke-opacity: .38; stroke-width: .7px; vector-effect: non-scaling-stroke; stroke-dasharray: 1; animation: atlas-ink 650ms var(--bs-ease-soft) both; }
.explore__lines line { transition: stroke-opacity .25s ease, stroke-width .25s ease; }
.explore__lines line.is-observed { stroke: #ffe5a6; stroke-opacity: .95; stroke-width: 1.4px; stroke-dasharray: none; }
.explore__star { position: absolute; z-index: 1; top: var(--star-y); left: var(--star-x); display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 1px solid transparent; border-radius: 50%; background: transparent; color: var(--star-dot); cursor: pointer; transform: translate(-50%, -50%); -webkit-tap-highlight-color: transparent; }
.explore__star:disabled { cursor: default; }
.explore__coordinate { position: absolute; z-index: 2; top: var(--star-y); left: var(--star-x); display: grid; place-items: center; width: 1.15rem; height: 1.15rem; border: 1px dashed rgba(255,241,191,.78); border-radius: 50%; background: rgba(30,24,52,.82); color: #fff1bf; font-size: .62rem; line-height: 1; text-decoration: none; transform: translate(.72rem, -.95rem) rotate(-10deg); transition: opacity var(--bs-dur-quick) ease, transform var(--bs-dur-quick) var(--bs-ease-pop); }
.explore__coordinate.is-hydrated { opacity: 0; pointer-events: none; }
.explore__coordinate:focus-visible { outline: 2px solid #fff1bf; outline-offset: 3px; opacity: 1; }
.explore__star-core { display: block; font-size: var(--star-size); line-height: 1; filter: drop-shadow(0 0 8px currentColor); animation: atlas-wake 480ms var(--bs-ease-pop) var(--star-delay) both; transition: transform var(--bs-dur-quick) var(--bs-ease-pop); }
.explore__star:hover .explore__star-core, .explore__star.is-selected .explore__star-core { transform: scale(1.2) rotate(8deg); }
.explore__star:focus-visible { outline: 2px solid #fff1bf; outline-offset: 3px; }
.explore__star.is-selected { border-color: rgba(255,241,191,.65); background: rgba(255,241,191,.07); }
.atlas__number { position: absolute; bottom: -4px; color: #d8cee8; font-size: .52rem; letter-spacing: .06em; }
.explore__star-label { position: absolute; z-index: 4; top: calc(100% + .6rem); left: 50%; width: max-content; max-width: 8.5rem; padding: .3rem .5rem; border: 1px solid rgba(216,206,232,.3); border-radius: .5rem; background: #29203f; color: #fffaf5; font-size: .72rem; line-height: 1.5; text-align: center; white-space: normal; overflow-wrap: anywhere; opacity: 0; transform: translate(-50%, -3px); transition: opacity var(--bs-dur-quick) ease; pointer-events: none; }
.explore__star:hover, .explore__star:focus-visible, .explore__star.is-selected { z-index: 5; }
.explore__star:hover .explore__star-label, .explore__star:focus-visible .explore__star-label, .explore__star.is-selected .explore__star-label { opacity: 1; }
.explore__star.is-west .explore__star-label { left: 0; transform: none; }
.explore__star.is-east .explore__star-label { left: auto; right: 0; transform: none; }
.explore__star.is-north .explore__star-label { top: auto; bottom: calc(100% + .35rem); }
.explore__empty { position: absolute; inset: 40% 1rem auto; margin: 0; color: #d8cee8; font-size: .85rem; text-align: center; }
.atlas__help { margin: .65rem .2rem 0; color: var(--bs-ink-muted); font-size: .72rem; line-height: 1.7; }
@media (min-width: 641px) { .explore__canvas-wrap { height: 27rem; } .explore__star { left: var(--star-wide-x); top: var(--star-wide-y); } .explore__lines.is-narrow { display: none; } .explore__lines.is-wide { display: block; } }
@media (min-width: 641px) { .explore__coordinate { left: var(--star-wide-x); top: var(--star-wide-y); } }
@media (min-width: 641px) { .explore__sight { transform: translate(var(--scope-wide-x), var(--scope-wide-y)); } }
.explore__atlas.is-still :is(.explore__sight,.explore__sight-brackets,.explore__lines line,.explore__star-core,.explore__star-label) { transition: none; }
@keyframes atlas-open { from { opacity: .3; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@keyframes atlas-ink { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes atlas-wake { from { opacity: 0; transform: scale(.55) rotate(-18deg); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .explore__canvas-wrap, .explore__lines line, .explore__star-core { animation: none; transition: none; } .explore__star-label { transition: none; } }
html.bs-reduced-motion .explore__canvas-wrap, html.bs-reduced-motion .explore__lines line, html.bs-reduced-motion .explore__star-core { animation: none; transition: none; }
html.bs-reduced-motion .explore__star-label { transition: none; }
@media (prefers-reduced-motion: reduce) { .explore__sight, .explore__sight-brackets, .explore__lines line, .atlas__stepper a { transition: none; } }
html:is(.bs-reduced-motion,.bs-motion-paused) :is(.explore__sight,.explore__sight-brackets,.explore__lines line,.atlas__stepper a) { transition: none; }
html.bs-motion-paused :is(.explore__canvas-wrap,.explore__lines line,.explore__star-core) { animation: none; }
</style>
