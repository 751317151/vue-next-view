<script setup lang="ts">
import { useExcerpts, pingExcerptShelf } from '../composables/useExcerpts';
import { useReadingPocket } from '../composables/useReadingPocket';
import { DOCK_PANEL_EVENT } from '../utils/dock-panels';
import { positionExcerptToolbar, type ExcerptPosition, type ExcerptRect } from '../utils/excerpt-position';

const props = defineProps<{ body: HTMLElement | null; slug: string; title: string }>();
const { add, persisted } = useExcerpts();
const { compact } = useReadingPocket();
const helpId = useId();
const toolbar = ref<HTMLElement | null>(null);
const visible = ref(false);
const position = ref<ExcerptPosition | null>(null);
const availableWidth = ref(296);
const activeButton = ref(0);
const copying = ref(false);
const note = ref('');
let selectedRange: Range | null = null;
let dismissedRange: Range | null = null;
let selectedText = '';
let revision = 0;
let selectionFrame = 0;
let positionFrame = 0;
let noteTimer = 0;
let observer: ResizeObserver | null = null;
let restoreTabindex: (() => void) | null = null;

const sameRange = (a: Range | null, b: Range | null) => Boolean(a && b
  && a.startContainer === b.startContainer && a.startOffset === b.startOffset
  && a.endContainer === b.endContainer && a.endOffset === b.endOffset);

const focusSource = () => {
  const start = selectedRange?.startContainer;
  const element = start instanceof Element ? start : start?.parentElement;
  const source = element?.closest<HTMLElement>('p, li, blockquote, pre, td, h2, h3, h4') || props.body;
  if (!source?.isConnected) return;
  restoreTabindex?.();
  if (!source.hasAttribute('tabindex')) {
    source.setAttribute('tabindex', '-1');
    const restore = () => {
      source.removeEventListener('blur', restore);
      if (source.getAttribute('tabindex') === '-1') source.removeAttribute('tabindex');
      if (restoreTabindex === restore) restoreTabindex = null;
    };
    restoreTabindex = restore;
    source.addEventListener('blur', restore, { once: true });
  }
  source.focus({ preventScroll: true });
};

const dismiss = (returnFocus = false) => {
  if (returnFocus) focusSource();
  dismissedRange = selectedRange?.cloneRange() || null;
  visible.value = false;
  position.value = null;
  copying.value = false;
  revision += 1;
  if (selectionFrame) window.cancelAnimationFrame(selectionFrame);
  if (positionFrame) window.cancelAnimationFrame(positionFrame);
  selectionFrame = positionFrame = 0;
};

const viewportBounds = (): ExcerptRect => {
  const viewport = window.visualViewport;
  const left = viewport?.offsetLeft || 0;
  const top = viewport?.offsetTop || 0;
  const style = toolbar.value ? getComputedStyle(toolbar.value) : null;
  const safe = (edge: string) => Number.parseFloat(style?.getPropertyValue('--excerpt-safe-' + edge) || '') || 0;
  const bounds = {
    left: left + 12 + safe('left'),
    right: left + (viewport?.width || document.documentElement.clientWidth) - 12 - safe('right'),
    top: top + 12 + safe('top'),
    bottom: top + (viewport?.height || window.innerHeight) - 12 - safe('bottom'),
  };
  const header = document.querySelector<HTMLElement>('.site-shell__header')?.getBoundingClientRect();
  if (header && header.bottom > bounds.top && header.top < bounds.bottom) {
    bounds.top = header.bottom + 12;
  }
  const bookmark = document.querySelector<HTMLElement>('.waypoint.is-ready');
  if (bookmark && getComputedStyle(bookmark).position === 'sticky') {
    const rect = bookmark.getBoundingClientRect();
    const dockTop = Number.parseFloat(getComputedStyle(bookmark).top);
    if (Math.abs(rect.top - dockTop) <= 1 && rect.bottom > bounds.top) bounds.top = rect.bottom + 12;
  }
  return bounds;
};

const place = async () => {
  if (!visible.value || !selectedRange || !toolbar.value) return;
  const current = revision;
  const bounds = viewportBounds();
  availableWidth.value = Math.max(0, bounds.right - bounds.left);
  await nextTick();
  if (!visible.value || current !== revision || !toolbar.value || !selectedRange) return;
  const rects = Array.from(selectedRange.getClientRects(), (rect) => ({
    left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
  }));
  const point = positionExcerptToolbar(rects, {
    width: toolbar.value.offsetWidth, height: toolbar.value.offsetHeight,
  }, bounds);
  if (!point) { dismiss(toolbar.value.contains(document.activeElement)); return; }
  position.value = point;
};

const queuePosition = () => {
  if (positionFrame || !visible.value) return;
  positionFrame = window.requestAnimationFrame(() => { positionFrame = 0; void place(); });
};

const modalIsOpen = () => Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"]'))
  .some((element) => element.getClientRects().length > 0);

const readSelection = async () => {
  if (visible.value && (copying.value || toolbar.value?.contains(document.activeElement))) return;
  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  if (!range || selection?.isCollapsed) {
    dismiss();
    dismissedRange = null;
    return;
  }
  const text = range.toString().replace(/\s+/g, ' ').trim();
  if (!props.body?.contains(range.commonAncestorContainer) || text.length < 6
    || sameRange(range, dismissedRange) || modalIsOpen()) { dismiss(); return; }
  if (!sameRange(range, selectedRange)) { revision += 1; activeButton.value = 0; }
  selectedRange = range.cloneRange();
  selectedText = text.slice(0, 400);
  visible.value = true;
  await nextTick();
  await place();
};

const onSelectionChange = () => {
  if (selectionFrame) return;
  selectionFrame = window.requestAnimationFrame(() => { selectionFrame = 0; void readSelection(); });
};

const showNote = (text: string) => {
  note.value = text;
  window.clearTimeout(noteTimer);
  noteTimer = window.setTimeout(() => { note.value = ''; }, 4200);
};

const finish = (message: string) => {
  dismiss(Boolean(toolbar.value?.contains(document.activeElement)));
  window.getSelection()?.removeAllRanges();
  showNote(message);
};

const save = () => {
  if (!visible.value || copying.value || !selectedRange || !selectedText) return;
  // The nearest preceding heading belongs to the selection, even when the
  // selected text starts in an ordinary paragraph rather than a heading.
  let heading: HTMLElement | undefined;
  for (const candidate of props.body?.querySelectorAll<HTMLElement>('h2[id], h3[id], h4[id]') || []) {
    if (selectedRange.comparePoint(candidate, 0) > 0) break;
    heading = candidate;
  }
  const saved = add({
    slug: props.slug, title: props.title, text: selectedText,
    headingId: heading?.id, headingText: heading?.textContent?.trim().slice(0, 48) || undefined,
  });
  if (!saved) return;
  pingExcerptShelf();
  finish(!persisted.value ? '✦ 本次先替你夹好，浏览器暂时没能保存，刷新后可能丢失'
    : compact.value ? '✦ 夹好啦，在「随身口袋 → 摘抄本」里等你' : '✦ 夹好啦，在左下角的摘抄本里等你');
};

const copy = async () => {
  if (copying.value || !visible.value) return;
  const current = revision;
  const text = selectedText;
  copying.value = true;
  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    // Permission denial or an older browser may require the native fallback.
    // Do not let a delayed clipboard result act on a newer selection or route.
    if (current !== revision) return;
    const active = document.activeElement;
    const area = document.createElement('textarea');
    area.value = text;
    area.readOnly = true;
    area.style.cssText = 'position:fixed;left:0;top:0;opacity:0;pointer-events:none';
    document.body.appendChild(area);
    try { area.select(); copied = document.execCommand('copy'); } catch { /* Keep the selected words available. */ }
    finally {
      area.remove();
      if (current === revision) {
        if (active instanceof HTMLElement && active.isConnected) active.focus({ preventScroll: true });
        if (selectedRange) {
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(selectedRange);
        }
      }
    }
  }
  if (current !== revision) return;
  copying.value = false;
  if (copied) finish('✂ 复制好啦，把这句话带走吧');
  else showNote('暂时没能复制，请重试或用浏览器的复制功能');
};

const onKeydown = (event: KeyboardEvent) => {
  if (!visible.value || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
  const active = document.activeElement;
  const inside = Boolean(toolbar.value?.contains(active));
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    dismiss(inside);
    return;
  }
  if (inside) {
    if (event.key === 'Tab') {
      // Resume the document's natural tab order at the selected paragraph.
      dismiss(true);
      return;
    }
    const buttons = Array.from(toolbar.value!.querySelectorAll<HTMLButtonElement>('button'));
    const index = buttons.indexOf(active as HTMLButtonElement);
    const next = event.key === 'ArrowRight' ? (index + 1) % buttons.length
      : event.key === 'ArrowLeft' ? (index + buttons.length - 1) % buttons.length
        : event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : -1;
    if (next >= 0) { event.preventDefault(); buttons[next]?.focus({ preventScroll: true }); }
    return;
  }
  const inArticle = active === document.body || active === props.body
    || Boolean(active && props.body?.contains(active)) || active?.id === 'main-content';
  if (event.key === 'Tab' && !event.shiftKey && inArticle
    && !(active instanceof Element && active.closest('button, input, textarea, select, [contenteditable="true"]'))) {
    event.preventDefault();
    toolbar.value?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  }
};

const onPointerDown = (event: PointerEvent) => {
  if (!(event.target instanceof Node) || toolbar.value?.contains(event.target)) return;
  if (visible.value) dismiss();
  // A fresh pointer gesture can select the same words again. Its intermediate
  // collapsed selection may be coalesced before our next animation frame.
  dismissedRange = null;
};
const onFocusIn = (event: FocusEvent) => {
  if (visible.value && !copying.value && event.target instanceof Node
    && !toolbar.value?.contains(event.target) && !props.body?.contains(event.target)) dismiss();
};
const onScroll = () => { if (visible.value) dismiss(Boolean(toolbar.value?.contains(document.activeElement))); };
const onPanel = () => { dismiss(); note.value = ''; };
const onBodyLoad = (event: Event) => {
  if (event.target instanceof HTMLImageElement && props.body?.contains(event.target)) queuePosition();
};

watch(toolbar, (element, previous) => {
  if (previous) observer?.unobserve(previous);
  if (element) observer?.observe(element);
}, { flush: 'post' });
watch(() => props.body, (element, previous) => {
  if (previous) observer?.unobserve(previous);
  if (element) observer?.observe(element);
  queuePosition();
}, { flush: 'post' });

onMounted(() => {
  observer = new ResizeObserver(queuePosition);
  if (props.body) observer.observe(props.body);
  document.addEventListener('selectionchange', onSelectionChange);
  document.addEventListener('keydown', onKeydown);
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('focusin', onFocusIn);
  document.addEventListener('load', onBodyLoad, true);
  document.fonts?.addEventListener('loadingdone', queuePosition);
  window.addEventListener('scroll', onScroll, { capture: true, passive: true });
  window.addEventListener('resize', queuePosition);
  window.visualViewport?.addEventListener('resize', queuePosition);
  window.visualViewport?.addEventListener('scroll', onScroll);
  window.addEventListener(DOCK_PANEL_EVENT, onPanel);
});

onBeforeUnmount(() => {
  dismiss();
  restoreTabindex?.();
  window.clearTimeout(noteTimer);
  observer?.disconnect();
  document.removeEventListener('selectionchange', onSelectionChange);
  document.removeEventListener('keydown', onKeydown);
  document.removeEventListener('pointerdown', onPointerDown, true);
  document.removeEventListener('focusin', onFocusIn);
  document.removeEventListener('load', onBodyLoad, true);
  document.fonts?.removeEventListener('loadingdone', queuePosition);
  window.removeEventListener('scroll', onScroll, true);
  window.removeEventListener('resize', queuePosition);
  window.visualViewport?.removeEventListener('resize', queuePosition);
  window.visualViewport?.removeEventListener('scroll', onScroll);
  window.removeEventListener(DOCK_PANEL_EVENT, onPanel);
});
</script>

<template>
  <Teleport v-if="visible || note" to="body">
    <div
      v-if="visible"
      ref="toolbar"
      class="reading__excerpt-bar"
      :style="{ left: (position?.left || 0) + 'px', top: (position?.top || 0) + 'px', maxWidth: availableWidth + 'px', visibility: position ? 'visible' : 'hidden' }"
      :data-side="position?.side"
      role="toolbar"
      aria-label="摘抄工具栏"
      :aria-describedby="helpId"
      @pointerdown.prevent
    >
      <span :id="helpId" class="excerpt-help">方向键切换，Esc 收起并回到原文</span>
      <button type="button" class="is-primary" :tabindex="activeButton === 0 ? 0 : -1" :aria-disabled="copying || undefined" @focus="activeButton = 0" @click="save">夹进摘抄本 ✦</button>
      <button type="button" :tabindex="activeButton === 1 ? 0 : -1" :aria-busy="copying || undefined" :aria-disabled="copying || undefined" @focus="activeButton = 1" @click="copy">{{ copying ? '复制中…' : '复制' }}</button>
      <button type="button" class="excerpt-close" aria-label="收起摘抄工具栏" :tabindex="activeButton === 2 ? 0 : -1" @focus="activeButton = 2" @click="dismiss(Boolean(toolbar?.contains($event.target as Node)))">×</button>
    </div>
    <p v-if="note" class="reading__excerpt-toast" role="status">{{ note }}</p>
  </Teleport>
</template>

<style scoped>
.reading__excerpt-bar {
  --excerpt-safe-top: env(safe-area-inset-top, 0px);
  --excerpt-safe-right: env(safe-area-inset-right, 0px);
  --excerpt-safe-bottom: env(safe-area-inset-bottom, 0px);
  --excerpt-safe-left: env(safe-area-inset-left, 0px);
  position: fixed; z-index: 80; display: flex; flex-wrap: wrap; gap: .25rem;
  width: max-content; padding: .3rem; border: 1px solid var(--bs-hairline); border-radius: 1.5rem;
  background: var(--bs-paper-strong); box-shadow: 0 12px 32px rgba(57, 45, 79, .22);
  backdrop-filter: blur(16px) saturate(1.1);
  animation: excerpt-bar-in var(--bs-dur-base) var(--bs-ease-pop);
}
.reading__excerpt-bar button {
  min-height: 44px; min-width: 44px; padding: .38rem .72rem; border: 1px solid transparent;
  border-radius: 999px; background: transparent; color: var(--bs-ink-soft); font-family: inherit;
  font-size: .8rem; cursor: pointer;
  transition: transform var(--bs-dur-quick) var(--bs-ease-pop), box-shadow var(--bs-dur-quick) ease, background-color var(--bs-dur-quick) ease;
}
.reading__excerpt-bar button:hover { background: var(--bs-surface-soft); color: var(--bs-ink); }
.reading__excerpt-bar button.is-primary {
  border-color: var(--bs-ink-line); background: linear-gradient(135deg, var(--bs-yellow), var(--bs-pink));
  color: var(--bs-ink-on-accent); font-weight: 700; box-shadow: 2px 2px 0 var(--bs-ink-line);
}
.reading__excerpt-bar button.is-primary:hover { transform: translate(-1px, -1px); box-shadow: 3px 3px 0 var(--bs-ink-line); }
.reading__excerpt-bar button:focus-visible { outline: 3px solid var(--bs-accent-ink); outline-offset: 2px; }
.reading__excerpt-bar button[aria-disabled="true"] { cursor: progress; }
.reading__excerpt-bar .excerpt-close { font-size: 1.3rem; line-height: 1; }
.excerpt-help { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.reading__excerpt-toast {
  position: fixed; left: 50%; bottom: calc(var(--bs-dock-edge) + 4.8rem); z-index: 80;
  width: max-content; max-width: calc(100vw - 2rem); margin: 0; padding: .65rem 1rem;
  border: 1.5px dashed rgba(158, 230, 208, .8); border-radius: 1rem; background: var(--bs-paper-strong);
  color: var(--bs-ink); font-size: .82rem; text-align: center; box-shadow: var(--bs-shadow);
  backdrop-filter: blur(16px); transform: translateX(-50%);
  animation: excerpt-toast-in var(--bs-dur-mid) var(--bs-ease-pop);
}
@keyframes excerpt-bar-in { from { opacity: 0; transform: translateY(5px) scale(.96) rotate(-.5deg); } to { opacity: 1; transform: none; } }
@keyframes excerpt-toast-in { from { opacity: 0; transform: translate(-50%, .6rem); } to { opacity: 1; transform: translate(-50%, 0); } }
@media (prefers-reduced-motion: reduce) {
  .reading__excerpt-bar, .reading__excerpt-toast { animation: none; }
  .reading__excerpt-bar button { transition: none; }
  .reading__excerpt-bar button.is-primary:hover { transform: none; }
}
html.bs-reduced-motion .reading__excerpt-bar, html.bs-reduced-motion .reading__excerpt-toast { animation: none; }
html.bs-reduced-motion .reading__excerpt-bar button { transition: none; }
html.bs-reduced-motion .reading__excerpt-bar button.is-primary:hover { transform: none; }
</style>
