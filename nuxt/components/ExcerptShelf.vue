<template>
  <Teleport to="#reading-pocket-excerpts" :disabled="!compact">
  <aside class="excerpt-shelf" :class="{ 'excerpt-shelf--pocket': compact }" aria-label="摘抄本">
    <button
      ref="shelfButton"
      class="excerpt-shelf__book"
      :class="{ 'is-bump': bumping, 'has-items': items.length > 0 }"
      type="button"
      :aria-expanded="open"
      aria-controls="excerpt-shelf-panel"
      :aria-label="(items.length ? '摘抄本里有 ' + items.length + ' 句话，点击查看' : '摘抄本还是空的') + (!persisted || syncIssue ? '，保存状态需要确认' : '')"
      @click="toggleOpen"
    >
      <span class="excerpt-shelf__cover" aria-hidden="true">
        <i class="excerpt-shelf__ribbon"></i>
        <b>“</b>
      </span>
      <span v-if="items.length" class="excerpt-shelf__count">{{ items.length }}</span>
      <span v-if="!persisted || syncIssue" class="excerpt-shelf__pending" aria-hidden="true">!</span>
      <span v-if="compact" class="excerpt-shelf__label"><strong>摘抄本</strong><small>夹住心动的句子</small></span>
    </button>

    <Transition name="shelf-panel" @after-enter="revealFocusedControl">
      <section v-if="open" id="excerpt-shelf-panel" ref="panelEl" class="excerpt-shelf__panel">
        <header class="excerpt-shelf__head">
          <div>
            <strong>摘抄本</strong>
            <small>{{ items.length ? `夹着 ${items.length} 句喜欢的话` : '在文章里划一句，就夹进来' }}</small>
          </div>
          <button ref="closeButton" class="excerpt-shelf__close" type="button" aria-label="收起摘抄本" @click="closePanel(true)">×</button>
        </header>

        <p v-if="!persisted || syncIssue" class="excerpt-shelf__storage-note" role="status">
          {{ syncIssue === 'changed' ? '另一窗口有了新变化，本页的摘抄也保留着。' : syncIssue === 'unreadable' ? '暂时无法确认原有记录，本页的摘抄还在。' : '浏览器暂时没能保存，这些改动只留在本次阅读里。刷新后可能丢失，可先复制喜欢的句子。' }}
          <NuxtLink to="/desk#desk-luggage" @click="followDesk">到书桌带走备份 ↗</NuxtLink>
        </p>
        <p v-if="!items.length" class="excerpt-shelf__empty">
          读到喜欢的句子时，用鼠标选中它，会浮出一枚「夹进摘抄本 ✦」。<br />
          以后想找回来，就掀开这页。✧
        </p>

        <ul v-else class="excerpt-shelf__list">
          <li v-for="item in items" :key="item.id" class="excerpt-shelf__item">
            <blockquote class="excerpt-shelf__quote">{{ item.text }}</blockquote>
            <div class="excerpt-shelf__meta">
              <NuxtLink
                class="excerpt-shelf__source"
                :to="sourceLink(item)"
                @click.capture="followSource(item, $event)"
              >
                <span aria-hidden="true">❝</span>
                {{ item.title }}
                <template v-if="item.headingText"> · {{ item.headingText }}</template>
              </NuxtLink>
              <div class="excerpt-shelf__actions">
                <button type="button" :aria-label="`复制这句摘抄：${item.text.slice(0, 20)}`" @click="copy(item, $event)">
                  {{ copiedId === item.id ? '复制好了 ✨' : '复制' }}
                </button>
                <button type="button" :aria-label="`删除这句摘抄：${item.text.slice(0, 20)}`" @click="removeExcerpt(item.id)">删除</button>
              </div>
            </div>
          </li>
        </ul>

        <button v-if="items.length" class="excerpt-shelf__clear" type="button" @click="clearExcerpts">
          合上这本（清空）
        </button>
      </section>
    </Transition>
  </aside>
  </Teleport>
</template>

<script setup lang="ts">
import { useExcerpts, type ExcerptItem } from '../composables/useExcerpts';
import { useExcerptJump } from '../composables/useExcerptJump';
import { useReadingPocket } from '../composables/useReadingPocket';
import { useRemovedFocusRecovery } from '../composables/useRemovedFocusRecovery';
import { announceDockPanel, DOCK_PANEL_EVENT } from '../utils/dock-panels';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';

const { items, persisted, syncIssue, hydrate, remove, clear } = useExcerpts();
const { request: requestExcerptJump } = useExcerptJump();
const { compact, open: pocketOpen, restoreFocus: pocketRestoreFocus } = useReadingPocket();
const route = useRoute();
const open = ref(false);
const bumping = ref(false);
const copiedId = ref('');
const shelfButton = ref<HTMLButtonElement | null>(null);
const panelEl = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
let mounted = false;
let focusRequest = 0;
let copyRequest = 0;
let stopWatchingMotion: (() => void) | undefined;
let bumpTimer = 0;
let copyTimer = 0;

const panelIsVisible = () => mounted && open.value && (!compact.value || pocketOpen.value);

const revealControl = (button: HTMLElement | null, scroller: HTMLElement | null | undefined) => {
  if (!button || !scroller) return;
  const viewport = scroller.getBoundingClientRect();
  const control = button.getBoundingClientRect();
  // Adjust only this scroll region, keeping the article behind the pocket still.
  if (control.top < viewport.top) scroller.scrollTop += control.top - viewport.top - 8;
  else if (control.bottom > viewport.bottom) scroller.scrollTop += control.bottom - viewport.bottom + 8;
};

const focusPanelClose = () => {
  const request = ++focusRequest;
  void nextTick(() => {
    if (request !== focusRequest || !panelIsVisible()) return;
    const button = closeButton.value;
    button?.focus({ preventScroll: true });
    const scroller = compact.value ? button?.closest<HTMLElement>('.reading-pocket__body') : panelEl.value;
    revealControl(button, scroller);
  });
};

useRemovedFocusRecovery(items, () => panelEl.value, focusPanelClose);

const revealFocusedControl = () => {
  if (!panelIsVisible()) return;
  const panel = panelEl.value;
  const control = document.activeElement;
  if (!(control instanceof HTMLElement) || !panel?.contains(control)) return;
  const scroller = compact.value ? panel.closest<HTMLElement>('.reading-pocket__body') : panel;
  revealControl(control, scroller);
};

const cancelCopyFeedback = () => {
  copyRequest++;
  window.clearTimeout(copyTimer);
  copiedId.value = '';
};

const closePanel = (returnFocus = false) => {
  const request = ++focusRequest;
  open.value = false;
  if (mounted) cancelCopyFeedback();
  if (!returnFocus) return;
  void nextTick(() => {
    if (!mounted || request !== focusRequest || open.value || (compact.value && !pocketOpen.value)) return;
    const button = shelfButton.value;
    button?.focus({ preventScroll: true });
    if (compact.value) revealControl(button, button?.closest<HTMLElement>('.reading-pocket__body'));
  });
};

const followSource = (item: ExcerptItem, event: MouseEvent) => {
  if (!requestExcerptJump({
    slug: item.slug, text: item.text,
    ...(typeof item.headingId === 'string' && item.headingId ? { headingId: item.headingId } : {}),
  }, event)) return;
  closePanel();
  if (compact.value) {
    pocketRestoreFocus.value = false;
    pocketOpen.value = false;
  }
};

const followDesk = (event: MouseEvent) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  closePanel();
  if (compact.value) { pocketRestoreFocus.value = false; pocketOpen.value = false; }
};

const removeExcerpt = (id: string) => {
  const restoreClose = panelEl.value?.contains(document.activeElement);
  cancelCopyFeedback();
  remove(id);
  if (restoreClose) focusPanelClose();
};

const clearExcerpts = () => {
  const restoreClose = panelEl.value?.contains(document.activeElement);
  cancelCopyFeedback();
  clear();
  if (restoreClose) focusPanelClose();
};

/** 回到原处：带 headingId 的锚点由文章页负责滚动，这里只负责导航。 */
const sourceLink = (item: ExcerptItem) => {
  if (typeof item.headingId !== 'string' || !item.headingId) return `/article/${encodeURIComponent(item.slug)}`;
  return `/article/${encodeURIComponent(item.slug)}#${encodeURIComponent(item.headingId)}`;
};

const copy = async (item: ExcerptItem, event: Event) => {
  const trigger = event.currentTarget instanceof HTMLButtonElement ? event.currentTarget : null;
  const request = ++copyRequest;
  window.clearTimeout(copyTimer);
  copiedId.value = '';
  const canFeedback = () => request === copyRequest && panelIsVisible() && items.value.some((entry) => entry.id === item.id);
  const value = `「${item.text}」\n—— ${item.title}${item.headingText ? ` · ${item.headingText}` : ''}`;
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    if (!canFeedback()) return;
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    let copied = false;
    try {
      area.select();
      copied = document.execCommand('copy');
    } catch {
      // Clipboard access may be blocked; keep the original control usable.
    } finally {
      area.remove();
      if (canFeedback() && trigger?.isConnected) trigger.focus({ preventScroll: true });
    }
    if (!copied) return;
  }
  if (!canFeedback()) return;
  copiedId.value = item.id;
  window.clearTimeout(copyTimer);
  copyTimer = window.setTimeout(() => {
    if (canFeedback()) copiedId.value = '';
  }, 1600);
};

/** 打开时告诉其它底部面板让位；别人打开时自己也收起。 */
const toggleOpen = () => {
  if (open.value) {
    closePanel(true);
    return;
  }
  open.value = true;
  announceDockPanel('excerpt-shelf');
  focusPanelClose();
};

const onOtherPanel = (event: Event) => {
  const detail = (event as CustomEvent<string>).detail;
  if (detail !== 'excerpt-shelf') closePanel();
};

/** 夹进新句子时轻轻一跳：操作发生在正文区，反馈要落在本子上。 */
const onBump = () => {
  if (prefersReducedMotion()) return;
  bumping.value = true;
  window.clearTimeout(bumpTimer);
  bumpTimer = window.setTimeout(() => { bumping.value = false; }, 520);
};

const stopShelfMotion = () => {
  window.clearTimeout(bumpTimer);
  bumping.value = false;
};

const onKeydown = (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || !open.value || compact.value) return;
  event.preventDefault();
  closePanel(true);
};

watch(() => route.fullPath, () => closePanel());
watch(pocketOpen, (value) => { if (!value) closePanel(); });
watch(compact, () => {
  closePanel();
  if (mounted) stopShelfMotion();
});

onMounted(() => {
  mounted = true;
  hydrate();
  stopWatchingMotion = onReducedMotionChange((reduced) => { if (reduced) stopShelfMotion(); });
  window.addEventListener('excerpt-shelf:bump', onBump);
  window.addEventListener(DOCK_PANEL_EVENT, onOtherPanel);
  window.addEventListener('keydown', onKeydown);
});

onBeforeUnmount(() => {
  mounted = false;
  focusRequest++;
  cancelCopyFeedback();
  stopWatchingMotion?.();
  window.removeEventListener('excerpt-shelf:bump', onBump);
  window.removeEventListener(DOCK_PANEL_EVENT, onOtherPanel);
  window.removeEventListener('keydown', onKeydown);
  stopShelfMotion();
});
</script>

<style scoped>
/* 左下角：星愿瓶在上面，本子叠在它上方；两者共用停靠 token。 */
.excerpt-shelf {
  position: fixed;
  left: var(--bs-dock-edge);
  bottom: calc(var(--bs-dock-edge) + 4.2rem + var(--bs-dock-gap));
  z-index: var(--bs-dock-z);
}

.excerpt-shelf__book {
  position: relative;
  display: grid;
  place-items: center;
  width: 2.7rem;
  height: 3rem;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  transform: rotate(4deg);
  transition: transform var(--bs-dur-base) var(--bs-ease-pop);
}
.excerpt-shelf__book:hover { transform: rotate(-3deg) translateY(-3px); }
.excerpt-shelf__book:focus-visible { outline: 3px solid rgba(185, 167, 255, 0.72); outline-offset: 4px; border-radius: .8rem; }
.excerpt-shelf__book.is-bump { animation: shelf-bump var(--bs-dur-mid) var(--bs-ease-pop); }

/* 一本立着的小书：书脊 + 封面 + 书签带，用纯 CSS 画出来。 */
.excerpt-shelf__cover {
  position: relative;
  display: grid;
  place-items: center;
  width: 2.2rem;
  height: 2.8rem;
  border: 2px solid var(--bs-ink-line, #392d4f);
  border-radius: .25rem .6rem .6rem .25rem;
  background: linear-gradient(135deg, var(--bs-mint), var(--bs-lilac));
  box-shadow: var(--bs-sticker-shadow, 3px 3px 0 var(--bs-ink-line, #392d4f));
}
.excerpt-shelf__cover::before {
  position: absolute;
  inset: 0 auto 0 .3rem;
  width: 2px;
  border-radius: 999px;
  background: rgba(57, 45, 79, .35);
  content: '';
}
.excerpt-shelf__cover b {
  margin-left: .3rem;
  color: var(--bs-ink-on-accent, #392d4f);
  font-family: Georgia, serif;
  font-size: 1.2rem;
  line-height: 1;
}
/* 书签带从头里垂下来一点，像夹着读到一半的那页。 */
.excerpt-shelf__ribbon {
  position: absolute;
  top: -.35rem;
  right: .35rem;
  width: .42rem;
  height: 1.15rem;
  background: var(--bs-pink);
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 74%, 0 100%);
}

.excerpt-shelf__count {
  position: absolute;
  top: -.15rem;
  right: -.25rem;
  min-width: 1.1rem;
  height: 1.1rem;
  padding: 0 .25rem;
  border-radius: 999px;
  background: linear-gradient(135deg, var(--bs-yellow), var(--bs-peach));
  color: #392d4f;
  font-size: .68rem;
  font-weight: 700;
  line-height: 1.1rem;
  text-align: center;
  box-shadow: 0 3px 8px rgba(255, 179, 143, .5);
}

.excerpt-shelf__panel {
  box-sizing: border-box;
  position: absolute;
  left: 0;
  bottom: calc(100% + .7rem);
  width: min(23rem, calc(100vw - 2rem));
  max-height: min(30rem, calc(100vh - var(--bs-dock-edge) - var(--bs-dock-gap) - 8.6rem));
  max-height: min(30rem, calc(100dvh - var(--bs-dock-edge) - var(--bs-dock-gap) - 8.6rem));
  overflow: auto;
  overflow-wrap: anywhere;
  padding: 1rem 1.05rem 1.1rem;
  border: 1px solid var(--bs-border);
  border-radius: 1.3rem;
  background: var(--bs-paper-strong);
  box-shadow: var(--bs-shadow);
  backdrop-filter: blur(20px) saturate(1.1);
}

.excerpt-shelf__head { display: flex; align-items: flex-start; justify-content: space-between; gap: .6rem; margin-bottom: .8rem; }
.excerpt-shelf__head strong { display: block; color: var(--bs-ink); font-size: 1rem; }
.excerpt-shelf__head small { color: var(--bs-ink-muted); font-size: .76rem; }
.excerpt-shelf__close { flex: 0 0 auto; width: 1.8rem; height: 1.8rem; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--bs-ink-soft); font-size: 1.1rem; line-height: 1; cursor: pointer; transition: var(--bs-dur-quick) ease; }
.excerpt-shelf__close:hover { background: var(--bs-tint-pink); color: var(--bs-ink); transform: rotate(90deg); }

.excerpt-shelf__empty { margin: 0; padding: .5rem .2rem .3rem; color: var(--bs-ink-soft); font-size: .84rem; line-height: 1.9; }
.excerpt-shelf__storage-note { margin: 0 0 .7rem; padding: .6rem .7rem; border: 1px dashed var(--bs-ink-line); border-radius: .7rem; background: var(--bs-tint-yellow); color: var(--bs-ink); font-size: .78rem; line-height: 1.7; }
.excerpt-shelf__pending { position: absolute; bottom: .05rem; right: -.1rem; display: grid; place-items: center; width: 1.15rem; height: 1.15rem; border: 1px solid var(--bs-ink-line); border-radius: 50%; background: var(--bs-yellow); color: var(--bs-ink-on-accent); font: 700 .75rem/1 ui-monospace, monospace; }
.excerpt-shelf__storage-note a { display: inline-flex; align-items: center; min-height: 44px; color: var(--bs-link-strong); }

.excerpt-shelf__list { display: grid; gap: .65rem; margin: 0; padding: 0; list-style: none; }
.excerpt-shelf__item { padding: .7rem .8rem .6rem; border: 1px solid var(--bs-hairline); border-left: 3px solid var(--bs-mint); border-radius: .35rem .9rem .9rem .35rem; background: var(--bs-surface); }
.excerpt-shelf__quote { margin: 0; color: var(--bs-ink-body); font-size: .85rem; line-height: 1.8; }
.excerpt-shelf__quote::before { color: var(--bs-accent-ink); content: '「'; }
.excerpt-shelf__quote::after { color: var(--bs-accent-ink); content: '」'; }

.excerpt-shelf__meta { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .35rem .6rem; margin-top: .45rem; }
.excerpt-shelf__source { min-width: 0; flex: 1; color: var(--bs-link); font-size: .72rem; text-decoration: none; overflow-wrap: anywhere; }
.excerpt-shelf__source:hover { color: var(--bs-accent-strong); text-decoration: underline; }
.excerpt-shelf__actions { display: flex; flex: 0 0 auto; gap: .1rem; }
.excerpt-shelf__actions button { min-height: 2.4rem; padding: .25rem .55rem; border: 1px solid transparent; border-radius: 999px; background: transparent; color: var(--bs-ink-soft); font-family: inherit; font-size: .72rem; cursor: pointer; transition: var(--bs-dur-quick) ease; }
.excerpt-shelf__actions button:hover { border-color: var(--bs-hairline); background: var(--bs-surface-soft); color: var(--bs-ink); }
.excerpt-shelf__actions button:focus-visible { outline: 3px solid rgba(185, 167, 255, .6); outline-offset: 1px; }

.excerpt-shelf__clear { width: 100%; margin-top: .8rem; padding: .5rem; border: 1px dashed var(--bs-border); border-radius: .9rem; background: transparent; color: var(--bs-ink-muted); font-family: inherit; font-size: .78rem; cursor: pointer; transition: var(--bs-dur-quick) ease; }
.excerpt-shelf__clear:hover { border-color: var(--bs-accent-strong); color: var(--bs-accent-strong); }

.excerpt-shelf--pocket { display: contents; position: static; }
.excerpt-shelf--pocket .excerpt-shelf__book { box-sizing: border-box; grid-row: 1; grid-column: 2; grid-template-columns: auto minmax(0, 1fr); gap: .7rem; align-content: center; width: 100%; min-width: 0; height: auto; min-height: 5.6rem; padding: .8rem .7rem; border: 1px solid var(--bs-border); border-radius: 1.1rem; background: linear-gradient(145deg, var(--bs-paper-strong), var(--bs-tint-lilac)); box-shadow: var(--bs-shadow-soft); text-align: left; transform: none; }
.excerpt-shelf--pocket .excerpt-shelf__book:hover { transform: translateY(-2px) rotate(.6deg); }
.excerpt-shelf__label { display: grid; min-width: 0; gap: .2rem; }
.excerpt-shelf__label strong { color: var(--bs-ink); font-size: .9rem; }
.excerpt-shelf__label small { color: var(--bs-ink-muted); font-size: .68rem; line-height: 1.5; overflow-wrap: anywhere; }
.excerpt-shelf--pocket .excerpt-shelf__cover { width: 1.85rem; height: 2.5rem; transform: rotate(4deg); }
.excerpt-shelf--pocket .excerpt-shelf__count { top: .35rem; right: .35rem; }
.excerpt-shelf--pocket .excerpt-shelf__panel { position: static; grid-row: 2; grid-column: 1 / -1; width: 100%; min-width: 0; max-height: none; overflow: visible; transform-origin: center top; }
/* Keep the close control anchored while a full notebook unfolds below it. */
.excerpt-shelf--pocket .shelf-panel-enter-from, .excerpt-shelf--pocket .shelf-panel-leave-to { transform: translateY(.35rem) scale(.98); }

.shelf-panel-enter-active { transition: opacity var(--bs-dur-base) ease, transform var(--bs-dur-base) var(--bs-ease-pop); }
.shelf-panel-leave-active { transition: opacity var(--bs-dur-quick) ease, transform var(--bs-dur-quick) ease; }
.shelf-panel-enter-from, .shelf-panel-leave-to { opacity: 0; transform: translateY(.6rem) scale(.96); }

@keyframes shelf-bump {
  0%, 100% { transform: rotate(4deg) translateY(0) scale(1); }
  45% { transform: rotate(-8deg) translateY(-.45rem) scale(1.1); }
}

@media (max-width: 1180px), (max-height: 600px) {
  :global(.site-shell:not(.site-shell--tools-ready) .excerpt-shelf:not(.excerpt-shelf--pocket)) { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .excerpt-shelf__book, .excerpt-shelf__book.is-bump, .excerpt-shelf__close, .excerpt-shelf__clear, .excerpt-shelf__actions button { animation: none; transition: none; }
  .excerpt-shelf__book:hover, .excerpt-shelf--pocket .excerpt-shelf__book:hover, .excerpt-shelf__close:hover { transform: none; }
  .shelf-panel-enter-active, .shelf-panel-leave-active { transition: none; }
}
html.bs-reduced-motion .excerpt-shelf__book,
html.bs-reduced-motion .excerpt-shelf__book.is-bump,
html.bs-reduced-motion .excerpt-shelf__close,
html.bs-reduced-motion .excerpt-shelf__clear,
html.bs-reduced-motion .excerpt-shelf__actions button,
html.bs-reduced-motion .shelf-panel-enter-active,
html.bs-reduced-motion .shelf-panel-leave-active { animation: none; transition: none; }
html.bs-reduced-motion .excerpt-shelf__book:hover,
html.bs-reduced-motion .excerpt-shelf__close:hover { transform: none; }
</style>
