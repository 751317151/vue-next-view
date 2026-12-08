<template>
  <Teleport to="#reading-pocket-stars" :disabled="!compact">
  <aside class="star-jar" :class="{ 'star-jar--pocket': compact }" aria-label="星愿瓶">
    <!-- 飞行中的小星星传送到 body 上，否则会被 .star-jar 的层叠上下文困住，
         越过页面顶部的导航栏时会钻到它下面。 -->
    <ClientOnly>
      <Teleport to="body">
        <div ref="flightLayer" class="star-jar__flight" aria-hidden="true"></div>
      </Teleport>
    </ClientOnly>

    <button
      ref="jarButton"
      class="star-jar__jar"
      type="button"
      :class="{ 'is-full': stars.length > 0, 'is-bump': bumping }"
      :aria-expanded="open"
      aria-controls="star-jar-panel"
      :aria-label="(stars.length ? '星愿瓶里有 ' + stars.length + ' 颗星星，点击查看' : '星愿瓶还是空的') + (!persisted || syncIssue ? '，保存状态需要确认' : '')"
      @click="toggleOpen"
    >
      <span class="star-jar__glass" aria-hidden="true">
        <span class="star-jar__shine"></span>
        <span class="star-jar__stars">
          <i v-for="n in Math.min(stars.length, 6)" :key="n" :style="{ '--i': n }">✦</i>
        </span>
      </span>
      <b v-if="stars.length" class="star-jar__count">{{ stars.length }}</b>
      <span v-if="!persisted || syncIssue" class="star-jar__pending" aria-hidden="true">!</span>
      <span v-if="compact" class="star-jar__label"><strong>星愿瓶</strong><small>收好喜欢的故事</small></span>
    </button>

    <Transition name="jar-panel" @after-enter="revealFocusedControl">
      <section v-if="open" id="star-jar-panel" ref="panelEl" class="star-jar__panel">
        <header class="star-jar__head">
          <div>
            <strong>星愿瓶</strong>
            <small>{{ stars.length ? `收好了 ${stars.length} 颗星星` : '把喜欢的故事收进来' }}</small>
          </div>
          <button ref="closeButton" class="star-jar__close" type="button" aria-label="收起星愿瓶" @click="closePanel(true)">×</button>
        </header>

        <p v-if="!persisted || syncIssue" class="star-jar__storage-note" role="status">
          {{ syncIssue === 'changed' ? '另一窗口有了新变化，本页的改动也保留着。' : syncIssue === 'unreadable' ? '暂时无法确认原有记录，本页的星星还在。' : '这些改动暂时只留在本次阅读里，刷新后可能丢失。' }}
          <NuxtLink to="/desk#desk-luggage" @click="followStory">到书桌带走备份 ↗</NuxtLink>
        </p>
        <p v-if="!stars.length" class="star-jar__empty">
          点文章标题旁的星星，收藏会出现在这里。
        </p>

        <ul v-else class="star-jar__list">
          <li v-for="star in stars" :key="star.slug" class="star-jar__item">
            <NuxtLink :to="`/article/${star.slug}`" class="star-jar__link" @click="followStory">
              <span class="star-jar__emoji" aria-hidden="true">{{ star.emoji }}</span>
              <span class="star-jar__meta">
                <strong>{{ star.title }}</strong>
                <small v-if="star.category">{{ star.category }}</small>
              </span>
            </NuxtLink>
            <button class="star-jar__remove" type="button" :aria-label="`从星愿瓶移除《${star.title}》`" @click="removeStar(star.slug)">×</button>
          </li>
        </ul>

        <button v-if="stars.length" class="star-jar__clear" type="button" @click="clearStars">
          倒空瓶子
        </button>
      </section>
    </Transition>
  </aside>
  </Teleport>
</template>

<script setup lang="ts">
import { useStarJar } from '../composables/useStarJar';
import { useReadingPocket } from '../composables/useReadingPocket';
import { useRemovedFocusRecovery } from '../composables/useRemovedFocusRecovery';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';
import { announceDockPanel, DOCK_PANEL_EVENT } from '../utils/dock-panels';

const { stars, persisted, syncIssue, hydrate, remove, clear } = useStarJar();
const { compact, open: pocketOpen, restoreFocus: pocketRestoreFocus } = useReadingPocket();
const route = useRoute();
const open = ref(false);
const bumping = ref(false);
const jarButton = ref<HTMLElement | null>(null);
const panelEl = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
const flightLayer = ref<HTMLElement | null>(null);
const flights = new Map<Animation, HTMLElement>();
let stopWatchingMotion: (() => void) | undefined;
let bumpTimer = 0;
let mounted = false;
let focusRequest = 0;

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

useRemovedFocusRecovery(stars, () => panelEl.value, focusPanelClose);

const revealFocusedControl = () => {
  if (!panelIsVisible()) return;
  const panel = panelEl.value;
  const control = document.activeElement;
  if (!(control instanceof HTMLElement) || !panel?.contains(control)) return;
  const scroller = compact.value ? panel.closest<HTMLElement>('.reading-pocket__body') : panel;
  revealControl(control, scroller);
};

const closePanel = (returnFocus = false) => {
  const request = ++focusRequest;
  open.value = false;
  if (!returnFocus) return;
  void nextTick(() => {
    if (!mounted || request !== focusRequest || open.value || (compact.value && !pocketOpen.value)) return;
    const button = jarButton.value;
    button?.focus({ preventScroll: true });
    if (compact.value) revealControl(button, button?.closest<HTMLElement>('.reading-pocket__body'));
  });
};

const followStory = (event: MouseEvent) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  closePanel();
  if (compact.value) {
    pocketRestoreFocus.value = false;
    pocketOpen.value = false;
  }
};

const removeStar = (slug: string) => {
  const restoreClose = panelEl.value?.contains(document.activeElement);
  remove(slug);
  if (restoreClose) focusPanelClose();
};

const clearStars = () => {
  const restoreClose = panelEl.value?.contains(document.activeElement);
  clear();
  if (restoreClose) focusPanelClose();
};

/** 从点击坐标生成一颗小星星，用 Web Animations API 把它送进瓶子。 */
const launchFlyingStar = (x: number, y: number, emoji: string) => {
  const layer = flightLayer.value;
  let jar = jarButton.value;
  if (!layer || !jar || typeof layer.animate !== 'function') return;

  let target = jar.getBoundingClientRect();
  const jarIsVisible = target.width > 0 && target.height > 0
    && target.bottom > 0 && target.top < window.innerHeight
    && target.right > 0 && target.left < window.innerWidth
    && window.getComputedStyle(jar).visibility !== 'hidden'
    && jar.contains(document.elementFromPoint(target.left + target.width / 2, target.top + target.height / 2));
  if (compact.value && (!pocketOpen.value || !jarIsVisible)) {
    jar = document.querySelector<HTMLElement>('.reading-pocket-trigger');
    if (!jar) return;
    target = jar.getBoundingClientRect();
  }
  if (!target.width || !target.height) return;
  const star = document.createElement('span');
  star.className = 'star-jar__flyer';
  star.textContent = emoji || '✦';
  star.style.left = `${x}px`;
  star.style.top = `${y}px`;
  layer.appendChild(star);

  const dx = target.left + target.width / 2 - x;
  const dy = target.top + target.height / 2 - y;
  const anim = star.animate(
    [
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 - 40}px)) scale(1.3)`, opacity: 1, offset: 0.55 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.2)`, opacity: 0 },
    ],
    { duration: 720, easing: 'cubic-bezier(.2,.9,.3,1.2)' },
  );
  flights.set(anim, star);
  anim.onfinish = () => {
    star.remove();
    flights.delete(anim);
  };
};

const stopJarMotion = () => {
  for (const [flight, star] of flights) {
    flight.cancel();
    star.remove();
  }
  flights.clear();
  window.clearTimeout(bumpTimer);
  bumping.value = false;
};

const onFly = (event: Event) => {
  const detail = (event as CustomEvent<{ x: number; y: number; emoji: string }>).detail;
  if (!detail || prefersReducedMotion()) return;
  launchFlyingStar(detail.x, detail.y, detail.emoji);
  // 瓶子被"投喂"时轻轻一跳。
  bumping.value = true;
  window.clearTimeout(bumpTimer);
  bumpTimer = window.setTimeout(() => { bumping.value = false; }, 420);
};

/** 和摘抄本、团子互斥展开，避免几个底部面板叠成一团。 */
const toggleOpen = () => {
  if (open.value) {
    closePanel(true);
    return;
  }
  open.value = true;
  announceDockPanel('star-jar');
  focusPanelClose();
};

const onOtherPanel = (event: Event) => {
  const detail = (event as CustomEvent<string>).detail;
  if (detail !== 'star-jar') closePanel();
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
  if (mounted) stopJarMotion();
});

onMounted(() => {
  mounted = true;
  hydrate();
  stopWatchingMotion = onReducedMotionChange((reduced) => { if (reduced) stopJarMotion(); });
  window.addEventListener('star-jar:fly', onFly);
  window.addEventListener(DOCK_PANEL_EVENT, onOtherPanel);
  window.addEventListener('keydown', onKeydown);
});

onBeforeUnmount(() => {
  mounted = false;
  focusRequest++;
  stopWatchingMotion?.();
  window.removeEventListener('star-jar:fly', onFly);
  window.removeEventListener(DOCK_PANEL_EVENT, onOtherPanel);
  window.removeEventListener('keydown', onKeydown);
  stopJarMotion();
});
</script>

<style scoped>
.star-jar { position: fixed; left: var(--bs-dock-edge); bottom: var(--bs-dock-edge); z-index: var(--bs-dock-z); }

.star-jar__flight { position: fixed; inset: 0; z-index: 120; pointer-events: none; }
.star-jar__flight :deep(.star-jar__flyer) { position: fixed; font-size: 1.3rem; line-height: 1; filter: drop-shadow(0 4px 10px rgba(255, 143, 179, 0.6)); }

.star-jar__jar { position: relative; display: grid; place-items: center; width: 3.4rem; height: 3.9rem; padding: 0; border: 0; background: transparent; cursor: pointer; transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.star-jar__jar:hover { transform: translateY(-3px) rotate(-3deg); }
.star-jar__jar:focus-visible { outline: 3px solid rgba(185, 167, 255, 0.72); outline-offset: 4px; border-radius: 1rem; }
.star-jar__jar.is-bump { animation: jar-bump var(--bs-dur-mid) var(--bs-ease-pop); }

/* 玻璃瓶：底部圆、瓶颈细，用 clip-path 切出瓶子轮廓。 */
.star-jar__glass { position: relative; display: block; width: 2.5rem; height: 3.1rem; border: 2px solid var(--bs-ink-line, #392d4f); border-radius: 34% 34% 42% 42% / 28% 28% 54% 54%; background: linear-gradient(180deg, rgba(255, 255, 255, 0.5), rgba(185, 167, 255, 0.28)); box-shadow: var(--bs-sticker-shadow, 3px 3px 0 var(--bs-ink-line, #392d4f)); overflow: hidden; }
.star-jar__glass::before { position: absolute; top: -1px; left: 50%; width: 1.05rem; height: 0.5rem; border: 2px solid var(--bs-ink-line, #392d4f); border-radius: 999px; background: var(--bs-paper, #fffaf5); content: ''; transform: translateX(-50%); }
.star-jar__shine { position: absolute; top: 0.55rem; left: 0.4rem; width: 0.45rem; height: 1.5rem; border-radius: 999px; background: rgba(255, 255, 255, 0.72); transform: rotate(12deg); }
.star-jar__stars { position: absolute; inset: auto 0 0.25rem; display: flex; flex-wrap: wrap; justify-content: center; gap: 0.05rem; padding: 0 0.2rem; }

/* 瓶里的小星星按奇偶错开高度，避免整齐排列显得呆板。
   注意：CSS 的 calc() 没有取模运算，`calc(var(--i) % 2)` 会让整条声明失效，
   所以这里用 nth-child 给每颗星一个 --dy 偏移量。 */
.star-jar__stars i { --dy: 0px; color: var(--bs-yellow); font-size: 0.5rem; font-style: normal; line-height: 1; transform: translateY(var(--dy)); animation: jar-twinkle 2.4s ease-in-out infinite; animation-delay: calc(var(--i) * -0.3s); }
.star-jar__stars i:nth-child(odd) { --dy: -3px; }
.star-jar__stars i:nth-child(3n) { --dy: -1.5px; }

.star-jar__count { position: absolute; top: -0.1rem; right: -0.15rem; min-width: 1.1rem; height: 1.1rem; padding: 0 0.25rem; border-radius: 999px; background: linear-gradient(135deg, var(--bs-pink), var(--bs-peach)); color: #392d4f; font-size: 0.68rem; font-weight: 700; line-height: 1.1rem; text-align: center; box-shadow: 0 3px 8px rgba(255, 143, 179, 0.5); }
.star-jar__pending { position: absolute; bottom: .05rem; right: -.1rem; display: grid; place-items: center; width: 1.15rem; height: 1.15rem; border: 1px solid var(--bs-ink-line); border-radius: 50%; background: var(--bs-yellow); color: var(--bs-ink-on-accent); font: 700 .75rem/1 ui-monospace, monospace; }

.star-jar__panel { box-sizing: border-box; position: absolute; left: 0; bottom: calc(100% + 0.7rem); width: min(20rem, calc(100vw - 2rem)); max-height: min(24rem, calc(100vh - var(--bs-dock-edge) - 5.3rem)); max-height: min(24rem, calc(100dvh - var(--bs-dock-edge) - 5.3rem)); overflow: auto; overflow-wrap: anywhere; padding: 1rem 1.05rem 1.1rem; border: 1px solid var(--bs-border); border-radius: 1.3rem; background: var(--bs-paper-strong); box-shadow: var(--bs-shadow); backdrop-filter: blur(20px) saturate(1.1); }

.star-jar__head { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.6rem; margin-bottom: 0.8rem; }
.star-jar__head strong { display: block; color: var(--bs-ink); font-size: 1rem; }
.star-jar__head small { color: var(--bs-ink-muted); font-size: 0.76rem; }
.star-jar__close { flex: 0 0 auto; width: 1.8rem; height: 1.8rem; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--bs-ink-soft); font-size: 1.1rem; line-height: 1; cursor: pointer; transition: var(--bs-dur-quick) ease; }
.star-jar__close:hover { background: var(--bs-tint-pink); color: var(--bs-ink); transform: rotate(90deg); }

.star-jar__empty { margin: 0; padding: 0.6rem 0.2rem 0.3rem; color: var(--bs-ink-soft); font-size: 0.84rem; line-height: 1.8; }
.star-jar__storage-note { margin: 0 0 .7rem; padding: .6rem .7rem; border: 1px dashed var(--bs-border-accent); border-radius: .7rem; background: var(--bs-tint-yellow); color: var(--bs-ink-soft); font-size: .75rem; line-height: 1.8; }
.star-jar__storage-note a { display: inline-flex; align-items: center; min-height: 44px; color: var(--bs-link-strong); }

.star-jar__list { display: grid; gap: 0.4rem; margin: 0; padding: 0; list-style: none; }
.star-jar__item { display: flex; align-items: center; gap: 0.35rem; border-radius: 0.9rem; background: var(--bs-surface); transition: background var(--bs-dur-quick) ease; }
.star-jar__item:hover { background: var(--bs-tint-yellow); }
.star-jar__link { display: flex; flex: 1; align-items: center; gap: 0.6rem; min-width: 0; padding: 0.5rem 0.4rem 0.5rem 0.6rem; color: inherit; text-decoration: none; }
.star-jar__emoji { flex: 0 0 auto; font-size: 1.15rem; }
.star-jar__meta { display: grid; min-width: 0; }
.star-jar__meta strong { color: var(--bs-ink); font-size: 0.84rem; font-weight: 500; overflow-wrap: anywhere; }
.star-jar__meta small { color: var(--bs-ink-muted); font-size: 0.72rem; }
.star-jar__remove { flex: 0 0 auto; width: 1.6rem; height: 1.6rem; margin-right: 0.35rem; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--bs-ink-faint); font-size: 0.95rem; line-height: 1; cursor: pointer; opacity: 0; transition: var(--bs-dur-quick) ease; }
.star-jar__item:hover .star-jar__remove, .star-jar__remove:focus-visible { opacity: 1; }
.star-jar__remove:hover { background: var(--bs-tint-pink); color: var(--bs-accent-strong); transform: rotate(90deg); }

.star-jar__clear { width: 100%; margin-top: 0.8rem; padding: 0.5rem; border: 1px dashed var(--bs-border); border-radius: 0.9rem; background: transparent; color: var(--bs-ink-muted); font-family: inherit; font-size: 0.78rem; cursor: pointer; transition: var(--bs-dur-quick) ease; }
.star-jar__clear:hover { border-color: var(--bs-accent-strong); color: var(--bs-accent-strong); }

.star-jar--pocket { display: contents; position: static; }
.star-jar--pocket .star-jar__jar { box-sizing: border-box; grid-row: 1; grid-column: 1; grid-template-columns: auto minmax(0, 1fr); gap: .7rem; align-content: center; width: 100%; min-width: 0; height: auto; min-height: 5.6rem; padding: .8rem .7rem; border: 1px solid var(--bs-border); border-radius: 1.1rem; background: linear-gradient(145deg, var(--bs-paper-strong), var(--bs-tint-yellow)); box-shadow: var(--bs-shadow-soft); text-align: left; }
.star-jar--pocket .star-jar__jar:hover { transform: translateY(-2px) rotate(-.6deg); }
.star-jar__label { display: grid; min-width: 0; gap: .2rem; }
.star-jar__label strong { color: var(--bs-ink); font-size: .9rem; }
.star-jar__label small { color: var(--bs-ink-muted); font-size: .68rem; line-height: 1.5; overflow-wrap: anywhere; }
.star-jar--pocket .star-jar__glass { width: 2rem; height: 2.65rem; }
.star-jar--pocket .star-jar__count { top: .35rem; right: .35rem; }
.star-jar--pocket .star-jar__remove { opacity: 1; }
.star-jar--pocket .star-jar__panel { position: static; grid-row: 2; grid-column: 1 / -1; width: 100%; min-width: 0; max-height: none; overflow: visible; transform-origin: center top; }
/* A long pocket list must open from its header, so focus geometry stays stable. */
.star-jar--pocket .jar-panel-enter-from, .star-jar--pocket .jar-panel-leave-to { transform: translateY(.35rem) scale(.98); }

@media (max-width: 1180px), (max-height: 600px) {
  :global(.site-shell:not(.site-shell--tools-ready) .star-jar:not(.star-jar--pocket)) { display: none; }
}

.jar-panel-enter-active { transition: opacity var(--bs-dur-base) ease, transform var(--bs-dur-base) var(--bs-ease-pop); }
.jar-panel-leave-active { transition: opacity var(--bs-dur-quick) ease, transform var(--bs-dur-quick) ease; }
.jar-panel-enter-from, .jar-panel-leave-to { opacity: 0; transform: translateY(0.6rem) scale(0.96); }

@keyframes jar-bump { 0%, 100% { transform: translateY(0) rotate(0); } 40% { transform: translateY(-0.5rem) rotate(-6deg) scale(1.08); } }
@keyframes jar-twinkle { 0%, 100% { opacity: 0.55; transform: translateY(var(--dy)) scale(0.9); } 50% { opacity: 1; transform: translateY(var(--dy)) scale(1.15); } }

@media (prefers-reduced-motion: reduce) {
  .star-jar__jar, .star-jar__jar.is-bump, .star-jar__close, .star-jar__remove, .star-jar__clear, .star-jar__item { animation: none; transition: none; }
  .star-jar__jar:hover, .star-jar--pocket .star-jar__jar:hover, .star-jar__close:hover, .star-jar__remove:hover { transform: none; }
  .star-jar__stars i { animation: none; opacity: 0.9; }
  .jar-panel-enter-active, .jar-panel-leave-active { transition: none; }
}
html.bs-reduced-motion .star-jar__jar,
html.bs-reduced-motion .star-jar__jar.is-bump,
html.bs-reduced-motion .star-jar__close,
html.bs-reduced-motion .star-jar__remove,
html.bs-reduced-motion .star-jar__clear,
html.bs-reduced-motion .star-jar__item,
html.bs-reduced-motion .jar-panel-enter-active,
html.bs-reduced-motion .jar-panel-leave-active { animation: none; transition: none; }
html.bs-reduced-motion .star-jar__stars i { animation: none; opacity: .9; }
html.bs-reduced-motion .star-jar__jar:hover,
html.bs-reduced-motion .star-jar__close:hover,
html.bs-reduced-motion .star-jar__remove:hover { transform: none; }
</style>
