<script setup lang="ts">
import type { PublicArticleListItem } from '../../src/types/article';
import { atlasLines, atlasNeighbour, atlasPoints } from '../utils/explore-atlas';

const props = defineProps<{ items: PublicArticleListItem[]; selected: string; interactive: boolean; offset: number; coordinateBase: string }>();
const emit = defineEmits<{ select: [slug: string] }>();
const canvas = ref<HTMLElement | null>(null);
const hydrated = ref(false);
onMounted(() => { hydrated.value = true; });
const points = computed(() => atlasPoints(props.items.map((item) => item.slug)));
const narrowLines = computed(() => atlasLines(points.value));
const wideLines = computed(() => atlasLines(points.value, true));
const tones = ['var(--bs-pink)', 'var(--bs-lilac)', 'var(--bs-mint)', 'var(--bs-yellow)', 'var(--bs-peach)'];
const select = (slug: string) => {
  if (!hydrated.value) return;
  emit('select', slug);
};
const coordinateHref = (slug: string) => props.coordinateBase + (props.coordinateBase.includes('?') ? '&' : '?') + 'star=' + encodeURIComponent(slug);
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
  <div class="explore__atlas">
    <div ref="canvas" class="explore__canvas-wrap" role="group" aria-label="故事星图" aria-describedby="atlas-keyboard-help">
      <span class="atlas__compass" aria-hidden="true">N<br>╵</span>
      <span class="atlas__bearing" aria-hidden="true">✧ STORY OBSERVATORY ✧</span>
      <svg v-for="[name, lines] in [['narrow', narrowLines], ['wide', wideLines]] as const" :key="name" class="explore__lines" :class="'is-' + name" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <line v-for="line in lines" :key="line.key" :x1="line.x1" :y1="line.y1" :x2="line.x2" :y2="line.y2" pathLength="1" />
      </svg>
      <button v-for="(point, index) in points" :key="point.slug" type="button" class="explore__star" :class="{ 'is-selected': selected === point.slug, 'is-west': point.x < 34, 'is-east': point.x > 66, 'is-north': point.y > 70 }" :style="{ '--star-x': point.x + '%', '--star-y': point.y + '%', '--star-wide-x': point.wideX + '%', '--star-wide-y': point.wideY + '%', '--star-size': point.size + 'rem', '--star-dot': tones[point.tone], '--star-delay': index * 35 + 'ms' }" :disabled="!interactive || !hydrated" :aria-label="'查看《' + items[index]!.articleTitle + '》'" :aria-pressed="selected === point.slug" @click="select(point.slug)" @keydown="move($event, index)">
        <span class="explore__star-core" aria-hidden="true">✦</span>
        <span class="atlas__number" aria-hidden="true">{{ String(offset + index + 1).padStart(2, '0') }}</span>
        <span class="explore__star-label">{{ items[index]!.articleTitle }}</span>
      </button>
      <a v-for="(point, index) in points" :key="point.slug + '-coordinate'" class="explore__coordinate" :class="{ 'is-hydrated': hydrated }" :href="coordinateHref(point.slug)" :style="{ '--star-x': point.x + '%', '--star-y': point.y + '%', '--star-wide-x': point.wideX + '%', '--star-wide-y': point.wideY + '%' }" :tabindex="hydrated ? -1 : 0" :aria-hidden="hydrated ? 'true' : undefined" :aria-label="'打开《' + items[index]!.articleTitle + '》的星图坐标'">↗</a>
      <p v-if="!points.length" class="explore__empty">这一片天区，留给下一颗故事。</p>
    </div>
    <p id="atlas-keyboard-help" class="atlas__help">{{ interactive ? '点星星拾起明信片；方向键挪动观测镜，Enter 打开。' : '每颗星都有下方的故事入口，沿着清单也能出发。' }}</p>
  </div>
</template>

<style scoped>
.explore__canvas-wrap { position: relative; isolation: isolate; height: 24rem; margin-top: .75rem; overflow: hidden; border: 1px solid rgba(215,197,255,.25); border-radius: 1.15rem; background: radial-gradient(ellipse at 30% 20%, rgba(185,167,255,.2), transparent 48%), radial-gradient(ellipse at 80% 75%, rgba(255,143,179,.12), transparent 45%), #1e1834; animation: atlas-open 500ms var(--bs-ease-soft) both; }
.explore__canvas-wrap::before { position: absolute; inset: 0; z-index: -1; border-radius: inherit; content: ''; background-image: radial-gradient(circle, rgba(255,250,245,.4) .8px, transparent 1px); background-size: 29px 31px; opacity: .5; }
.atlas__compass { position: absolute; top: .55rem; left: .8rem; color: #cbbbea; font-size: .6rem; line-height: 1.1; text-align: center; }
.atlas__bearing { position: absolute; bottom: .45rem; left: 0; width: 100%; color: #bfb0d4; font-size: .5rem; letter-spacing: .15em; text-align: center; }
.explore__lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.explore__lines.is-wide { display: none; }
.explore__lines line { stroke: #dcca9e; stroke-opacity: .38; stroke-width: .7px; vector-effect: non-scaling-stroke; stroke-dasharray: 1; animation: atlas-ink 650ms var(--bs-ease-soft) both; }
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
@keyframes atlas-open { from { opacity: .3; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@keyframes atlas-ink { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes atlas-wake { from { opacity: 0; transform: scale(.55) rotate(-18deg); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .explore__canvas-wrap, .explore__lines line, .explore__star-core { animation: none; transition: none; } .explore__star-label { transition: none; } }
html.bs-reduced-motion .explore__canvas-wrap, html.bs-reduced-motion .explore__lines line, html.bs-reduced-motion .explore__star-core { animation: none; transition: none; }
html.bs-reduced-motion .explore__star-label { transition: none; }
</style>
