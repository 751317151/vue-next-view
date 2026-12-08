<script setup lang="ts">
interface Chapter { id: string; text: string; level: number }
const props = defineProps<{ items: Chapter[]; activeId: string; body: HTMLElement | null }>();
const emit = defineEmits<{ offset: [value: number | null] }>();
const root = ref<HTMLElement | null>(null);
const disclosure = ref<HTMLDetailsElement | null>(null);
const summary = ref<HTMLElement | null>(null);
const ready = ref(false);
const opensAbove = ref(false);
const index = computed(() => props.items.findIndex((item) => item.id === props.activeId));
const current = computed(() => props.items[index.value]);
const previous = computed(() => props.items[index.value - 1]);
const next = computed(() => props.items[index.value + 1]);
const ordinal = (value: number) => String(value).padStart(2, '0');
const destination = (item: Chapter) => `#${encodeURIComponent(item.id)}`;
const marks = computed(() => Math.min(18, props.items.length));
let restoreTabindex: (() => void) | undefined;
let placeFrame = 0;
let layoutObserver: ResizeObserver | null = null;
let lastOffset: number | null | undefined;
const placeChapters = () => {
  if (!disclosure.value?.open || !root.value) return;
  const rect = root.value.getBoundingClientRect();
  const header = document.querySelector('.site-shell__header')?.getBoundingClientRect();
  const top = Math.max(12, (header?.bottom || 0) + 12);
  const below = window.innerHeight - rect.bottom - 12;
  const above = rect.top - top - 12;
  opensAbove.value = below < 160 && above > below;
  root.value.style.setProperty('--waypoint-room', `${Math.max(80, opensAbove.value ? above : below)}px`);
};
const queuePlace = () => {
  if (!disclosure.value?.open || placeFrame) return;
  placeFrame = window.requestAnimationFrame(() => { placeFrame = 0; placeChapters(); });
};
const updateDock = () => {
  if (!root.value) return;
  const header = document.querySelector<HTMLElement>('.site-shell__header');
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  // Use the header's natural height, so its tuck animation cannot move the
  // bookmark. The desktop navigation can wrap at intermediate widths.
  const top = Math.ceil(Math.max(5 * rem, header
    ? (Number.parseFloat(getComputedStyle(header).top) || 0) + header.offsetHeight + 10 : 0));
  root.value.style.setProperty('--waypoint-top', `${top}px`);
  const offset = window.innerHeight >= 480 ? top + root.value.offsetHeight + 20 : null;
  if (offset !== lastOffset) { lastOffset = offset; emit('offset', offset); }
  placeChapters();
};

/** Native anchors own scrolling, history and modified clicks. Only a plain
 * activation closes the paper and hands keyboard focus to the chosen heading. */
const follow = (event: MouseEvent, item: Chapter) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const target = Array.from(props.body?.querySelectorAll<HTMLElement>('h2[id], h3[id]') || [])
    .find((heading) => heading.id === item.id);
  if (!target) return;
  if (disclosure.value) disclosure.value.open = false;
  restoreTabindex?.();
  if (!target.hasAttribute('tabindex')) {
    target.setAttribute('tabindex', '-1');
    const restore = () => {
      target.removeEventListener('blur', restore);
      if (target.getAttribute('tabindex') === '-1') target.removeAttribute('tabindex');
      if (restoreTabindex === restore) restoreTabindex = undefined;
    };
    restoreTabindex = restore;
    target.addEventListener('blur', restore, { once: true });
  }
  target.focus({ preventScroll: true });
};
const onEscape = (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || !disclosure.value?.open) return;
  event.preventDefault();
  event.stopPropagation();
  disclosure.value.open = false;
  summary.value?.focus({ preventScroll: true });
};
const onOutside = (event: PointerEvent) => {
  if (event.target instanceof Node && !root.value?.contains(event.target) && disclosure.value) {
    disclosure.value.open = false;
  }
};
onMounted(() => {
  ready.value = true;
  document.addEventListener('pointerdown', onOutside, { passive: true });
  window.addEventListener('scroll', queuePlace, { passive: true });
  window.addEventListener('resize', updateDock, { passive: true });
  layoutObserver = new ResizeObserver(updateDock);
  if (root.value) layoutObserver.observe(root.value);
  const header = document.querySelector('.site-shell__header');
  if (header) layoutObserver.observe(header);
  updateDock();
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutside);
  window.removeEventListener('scroll', queuePlace);
  window.removeEventListener('resize', updateDock);
  layoutObserver?.disconnect();
  if (placeFrame) window.cancelAnimationFrame(placeFrame);
  restoreTabindex?.();
});
</script>

<template>
  <div ref="root" class="waypoint" :class="{ 'is-ready': ready, 'opens-above': opensAbove }" @keydown="onEscape">
    <details ref="disclosure" class="waypoint__paper" @toggle="placeChapters">
      <summary ref="summary" class="waypoint__summary">
        <span class="waypoint__stamp" aria-hidden="true">
          <b :key="index">{{ ordinal(index + 1) }}</b><small>/ {{ ordinal(items.length) }}</small>
        </span>
        <span class="waypoint__copy">
          <small>随读书签 <span aria-hidden="true">·</span> {{ index < 0 ? `${items.length} 个章节` : `第 ${index + 1} / ${items.length} 节` }}</small>
          <strong :title="current?.text">{{ current?.text || '故事从这里开始' }}</strong>
        </span>
        <span class="waypoint__fold" aria-hidden="true">⌄</span>
      </summary>
      <nav class="waypoint__chapters" aria-label="文章章节">
        <p class="waypoint__note">在这一页，挑一处落脚。</p>
        <ol>
          <li v-for="(item, chapterIndex) in items" :key="item.id" :class="{ 'is-subsection': item.level === 3 }">
            <a :href="destination(item)" :aria-current="item.id === activeId ? 'location' : undefined" @click="follow($event, item)">
              <span class="waypoint__chapter-number" aria-hidden="true">{{ ordinal(chapterIndex + 1) }}</span>
              <span>{{ item.text }}</span><span class="waypoint__chapter-pin" aria-hidden="true">{{ item.id === activeId ? '✦' : '↗' }}</span>
            </a>
          </li>
        </ol>
      </nav>
    </details>
    <nav class="waypoint__steps" aria-label="前后章节">
      <a v-if="previous" :href="destination(previous)" :aria-label="`上一节：${previous.text}`" :title="`上一节：${previous.text}`" @click="follow($event, previous)">←</a>
      <span v-else><span aria-hidden="true">←</span><span class="waypoint__sr-only">没有上一节</span></span>
      <a v-if="next" :href="destination(next)" :aria-label="`${index < 0 ? '开始阅读' : '下一节'}：${next.text}`" :title="`${index < 0 ? '开始阅读' : '下一节'}：${next.text}`" @click="follow($event, next)">→</a>
      <span v-else><span aria-hidden="true">→</span><span class="waypoint__sr-only">已经是最后一节</span></span>
    </nav>
    <div class="waypoint__ruler" aria-hidden="true">
      <i v-for="mark in marks" :key="mark" :class="{ 'is-passed': mark / marks <= (index + 1) / items.length }" />
    </div>
  </div>
</template>

<style scoped>
.waypoint { --waypoint-paper: #fffaf2; --waypoint-line: #d9c3b6; --waypoint-ink: #66515b; position: relative; z-index: 8; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0 .7rem; margin: 1.8rem 0 0; padding: .25rem .65rem .35rem .3rem; border: 1px solid var(--waypoint-line); border-radius: .45rem 1rem 1rem .45rem; background: var(--waypoint-paper); box-shadow: 0 7px 0 -4px var(--waypoint-paper), 0 8px 0 -4px var(--waypoint-line), 0 12px 25px rgba(84, 60, 62, .09); color: var(--bs-ink); }
.waypoint.is-ready { position: sticky; top: var(--waypoint-top, 5rem); }
.waypoint::before { position: absolute; top: .65rem; bottom: .8rem; left: -.18rem; width: .35rem; background: radial-gradient(circle, var(--waypoint-line) 1.5px, var(--waypoint-paper) 2px) center / 5px 9px; content: ''; pointer-events: none; }
.waypoint__paper { min-width: 0; }
.waypoint__summary { display: flex; align-items: center; gap: .8rem; min-height: 3.5rem; padding: .1rem .25rem; border-radius: .45rem; cursor: pointer; list-style: none; }
.waypoint__summary::-webkit-details-marker { display: none; }
.waypoint__stamp { display: grid; align-content: center; flex: 0 0 3.5rem; gap: .05rem; align-self: stretch; border-right: 1px dashed var(--waypoint-line); text-align: center; color: var(--waypoint-ink); font-variant-numeric: tabular-nums; }
.waypoint__stamp b { font-family: Georgia, serif; font-size: 1.65rem; font-weight: 500; line-height: 1; animation: waypoint-ink .28s ease-out; }
.waypoint__stamp small { font-size: .6rem; letter-spacing: .1em; }
.waypoint__copy { display: grid; gap: .15rem; min-width: 0; }
.waypoint__copy small { color: var(--waypoint-ink); font-size: .68rem; letter-spacing: .04em; line-height: 1.5; }
.waypoint__copy strong { overflow: hidden; color: var(--bs-ink); font-size: .88rem; font-weight: 600; line-height: 1.5; text-overflow: ellipsis; white-space: nowrap; }
.waypoint__fold { margin-left: auto; padding: 0 .15rem; color: var(--waypoint-ink); font-size: 1.1rem; transition: transform .2s ease; }
.waypoint__paper[open] .waypoint__fold { transform: rotate(180deg); }
.waypoint__steps { display: flex; align-self: start; gap: .25rem; margin-top: .4rem; }
.waypoint__steps a, .waypoint__steps > span { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; box-sizing: border-box; border: 1px solid var(--waypoint-line); border-radius: 50%; color: var(--waypoint-ink); font-size: 1.1rem; text-decoration: none; }
.waypoint__steps a { background: var(--waypoint-paper); transition: background-color .2s ease, transform .2s ease; }
.waypoint__steps a:hover { background: var(--bs-tint-yellow); transform: translateY(-2px); }
.waypoint__steps > span { border-color: transparent; opacity: .35; }
.waypoint__sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.waypoint__ruler { grid-column: 1 / -1; display: flex; gap: .2rem; height: 3px; margin: .2rem .2rem 0 .4rem; }
.waypoint__ruler i { flex: 1; border-radius: 1px; background: var(--waypoint-line); transition: background-color .25s ease; }
.waypoint__ruler .is-passed { background: var(--waypoint-ink); }
.waypoint__chapters { grid-column: 1 / -1; padding: .6rem; border-top: 1px dashed var(--waypoint-line); background: var(--waypoint-paper); }
.waypoint.is-ready .waypoint__chapters { position: absolute; top: calc(100% + .6rem); left: 0; right: 0; max-height: min(55dvh, 25rem, var(--waypoint-room, calc(100dvh - 11rem))); box-sizing: border-box; overflow-y: auto; overscroll-behavior: contain; padding: .75rem; border: 1px solid var(--waypoint-line); border-radius: .8rem; box-shadow: 0 14px 35px rgba(84, 60, 62, .15); animation: waypoint-unfold .2s ease-out; }
.waypoint.is-ready.opens-above .waypoint__chapters { top: auto; bottom: calc(100% + .6rem); }
.waypoint__note { margin: 0 0 .4rem; padding: .25rem .5rem; color: var(--waypoint-ink); font-size: .75rem; }
.waypoint__chapters ol { display: grid; gap: .2rem; margin: 0; padding: 0; list-style: none; }
.waypoint__chapters a { display: flex; align-items: baseline; gap: .65rem; min-height: 2.75rem; box-sizing: border-box; padding: .65rem .5rem; border: 1px solid transparent; border-radius: .45rem; color: var(--bs-ink); font-size: .85rem; line-height: 1.55; text-decoration: none; overflow-wrap: anywhere; }
.waypoint__chapter-number { flex: 0 0 1.4rem; color: var(--waypoint-ink); font-size: .7rem; font-variant-numeric: tabular-nums; }
.waypoint__chapter-pin { flex: 0 0 auto; margin-left: auto; color: var(--waypoint-ink); }
.waypoint__chapters .is-subsection a { padding-left: 1.25rem; }
.waypoint__chapters a[aria-current], .waypoint__chapters a:hover { border-color: var(--waypoint-line); background: var(--bs-tint-yellow); }
.waypoint :is(a, summary):focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 2px; }
:global(html.bs-dark .waypoint) { --waypoint-paper: #302a3b; --waypoint-line: #675363; --waypoint-ink: #e5c3bc; box-shadow: 0 7px 0 -4px var(--waypoint-paper), 0 8px 0 -4px var(--waypoint-line), 0 12px 25px rgba(0, 0, 0, .2); }
@keyframes waypoint-ink { from { opacity: .25; transform: translateY(3px); } to { opacity: 1; transform: none; } }
@keyframes waypoint-unfold { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
@media (max-width: 440px) {
  .waypoint { gap: 0 .25rem; padding-right: .35rem; }
  .waypoint__summary { gap: .45rem; }
  .waypoint__stamp { flex-basis: 2.4rem; }
  .waypoint__stamp b { font-size: 1.45rem; }
  .waypoint__copy strong { font-size: .8rem; }
  .waypoint__copy small { font-size: .62rem; letter-spacing: 0; }
  .waypoint__steps { gap: 0; }
}
@media (max-height: 479px) {
  .waypoint.is-ready { position: relative; top: 0; }
  .waypoint.is-ready .waypoint__chapters { position: static; max-height: 55dvh; padding: .5rem; border: 0; box-shadow: none; }
}
@media (prefers-reduced-motion: reduce) { .waypoint * { animation: none !important; transition: none !important; } }
:global(html.bs-reduced-motion .waypoint *), :global(html.bs-motion-paused .waypoint *) { animation: none !important; transition: none !important; }
</style>
