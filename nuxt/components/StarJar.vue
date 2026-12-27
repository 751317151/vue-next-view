<template>
  <Teleport to="#reading-pocket-stars" :disabled="!compact">
  <aside class="star-jar" :class="{ 'star-jar--pocket': compact }" aria-label="星愿瓶">
    <!-- 飞行中的小星星传送到 body 上，否则会被 .star-jar 的层叠上下文困住，
         越过页面顶部的导航栏时会钻到它下面。 -->
    <ClientOnly>
      <Teleport to="body">
        <div v-if="incoming" ref="flightLayer" class="star-jar__flight" aria-hidden="true">
          <svg v-for="size in [1, .55, .3]" :key="size" class="star-jar__flyer" viewBox="-8 -8 16 16">
            <path :d="JAR_STAR_PATH" :transform="`scale(${size})`" fill="#ffdb72" stroke="#60451e" stroke-width=".9" stroke-linejoin="round" />
          </svg>
        </div>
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
      <svg class="star-jar__glass" viewBox="0 0 54 64" aria-hidden="true" fill="none" stroke="#1b4051" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
        <path d="M17 15V21Q5 26 6 41Q7 60 27 60Q47 60 48 41Q49 26 37 21V15Z" fill="#e4fcf9" fill-opacity=".86" />
        <path d="M9 39Q16 34 27 39T45 38Q45 57 27 57Q9 57 9 39Z" fill="#91d5d1" stroke="none" />
        <path d="M10 45Q20 48 28 44T44 44Q41 57 27 57Q14 57 10 45Z" fill="#4094a5" stroke="none" />
        <path d="M19 22Q29 24 37 21L42 28M40 25L46 24L47 31L42 32Z" fill="#ffbf6a" stroke-width="1.4" />
        <path d="M13 37Q13 31 19 28M13 41V42" stroke="#fffefa" stroke-width="3" />
        <g class="star-jar__cork">
          <path d="M16 4Q27 1 38 4L36 14H18Z" fill="#ecad70" />
          <path d="M21 7L22 8M27 9L28 8M33 6H34" stroke="#9b553a" stroke-width="1.3" />
        </g>
        <rect x="13" y="12" width="28" height="6" rx="2" fill="#c7efec" />
        <path d="M16 14H22" stroke="#fff" />
        <g class="star-jar__stars" fill="#ffdb72" stroke="#60451e" stroke-width="1">
          <g v-for="(spot, i) in starSpots.slice(0, stars.length - (incoming ? 1 : 0))" :key="i" :transform="spot">
            <path :style="{ '--i': i }" :d="JAR_STAR_PATH" />
          </g>
        </g>
      </svg>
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
import { JAR_STAR_PATH, useStarJar, type StarFlight } from '../composables/useStarJar';
import { useReadingPocket } from '../composables/useReadingPocket';
import { useRemovedFocusRecovery } from '../composables/useRemovedFocusRecovery';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';
import { announceDockPanel, DOCK_PANEL_EVENT } from '../utils/dock-panels';

// Fixed positions keep existing stars in place when one is added or removed.
const starSpots = [
  'translate(27 42) scale(1.4)', 'translate(18 49) scale(.76)', 'translate(36 48) scale(.81)',
  'translate(34 33) scale(.75)', 'translate(22 31) scale(.69)', 'translate(27 53) scale(.52)',
];
const { stars, persisted, syncIssue, hydrate, remove, clear } = useStarJar();
const { compact, open: pocketOpen, restoreFocus: pocketRestoreFocus } = useReadingPocket();
const route = useRoute();
const open = ref(false);
const bumping = ref(false);
const jarButton = ref<HTMLElement | null>(null);
const panelEl = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
const flightLayer = ref<HTMLElement | null>(null);
const incoming = shallowRef<StarFlight | null>(null);
let flights: Animation[] = [];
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

const stopJarMotion = () => {
  for (const animation of flights) {
    animation.onfinish = null;
    animation.cancel();
  }
  flights = [];
  incoming.value = null;
  window.clearTimeout(bumpTimer);
  bumping.value = false;
};

const onArrival = () => {
  stopJarMotion();
  if (compact.value && !pocketOpen.value) {
    window.dispatchEvent(new Event('star-jar:arrive'));
    return;
  }
  bumping.value = true;
  bumpTimer = window.setTimeout(() => { bumping.value = false; }, 420);
};

const launchFlyingStar = ({ x, y }: StarFlight) => {
  const bag = compact.value && !pocketOpen.value;
  const target = bag ? document.querySelector('.reading-pocket-trigger__bag') : jarButton.value?.querySelector('.star-jar__glass');
  const sparks = flightLayer.value?.querySelectorAll<SVGElement>('.star-jar__flyer');
  if (!target || !sparks?.length || typeof sparks[0]?.animate !== 'function') return stopJarMotion();
  const rect = target.getBoundingClientRect();
  if (!rect.width || !rect.height) return stopJarMotion();
  // 手机页头可能还在滑入。用它展开后的实际位置计算袋扣的落点。
  const header = target.closest<HTMLElement>('.site-shell__header');
  const reveal = header ? header.offsetTop - header.getBoundingClientRect().top : 0;
  const dx = rect.left + rect.width / 2 - x;
  const dy = rect.top + rect.height * (bag ? 20 / 34 : 42 / 64) + reveal - y;
  const distance = Math.hypot(dx, dy);
  const duration = Math.min(820, 480 + distance * .35);
  const lift = Math.min(155, distance * .22, Math.max(0, y - 20));
  // 竖向飞往口袋时向屏内弯，横向飞往玻璃瓶时向上拱。小星沿同一条弧线跟随。
  const bend = (x > window.innerWidth / 2 ? -1 : 1) * Math.min(84, Math.abs(dy) * .2);
  const curve = Array.from({ length: 25 }, (_, i) => {
    const t = i / 24;
    const arc = 4 * t * (1 - t);
    const left = x + dx * t + bend * arc;
    const top = y + dy * t - lift * (bag ? .22 : 1) * arc;
    return {
      transform: `translate(${left}px, ${top}px) rotate(${t * 180}deg) scale(${1 + .65 * arc - .5 * t})`,
      opacity: Math.min(1, (1 - t) * 12),
    };
  });
  flights = Array.from(sparks, (spark, index) => spark.animate(curve, {
    delay: 48 * index,
    duration: duration - 48 * index,
    easing: 'cubic-bezier(.33,.05,.42,1)',
    fill: 'both',
  }));
  flights[0]!.onfinish = onArrival;
};

const onFly = (event: Event) => {
  const detail = (event as CustomEvent<StarFlight>).detail;
  if (!detail || prefersReducedMotion()) return;
  stopJarMotion();
  incoming.value = detail;
  void nextTick(() => {
    if (incoming.value === detail) launchFlyingStar(detail);
  });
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

watch(stars, (items) => {
  if (incoming.value && !items.some(item => item.slug === incoming.value?.slug)) stopJarMotion();
});
watch(() => route.fullPath, () => {
  closePanel();
  if (mounted) stopJarMotion();
});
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

.star-jar__flight { position: fixed; inset: 0; overflow: hidden; z-index: 120; pointer-events: none; }
.star-jar__flyer { position: absolute; top: -15px; left: -15px; width: 30px; height: 30px; filter: drop-shadow(0 1px 4px #ffcd76cc); }

.star-jar__jar { position: relative; display: grid; place-items: center; width: 3.4rem; height: 3.9rem; padding: 0; border: 0; background: transparent; cursor: pointer; transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.star-jar__jar:focus-visible { outline: 3px solid var(--bs-accent-strong); outline-offset: 4px; border-radius: .5rem; }
.star-jar__jar.is-bump { animation: jar-bump var(--bs-dur-mid) var(--bs-ease-pop); }
.star-jar__glass { display: block; width: 2.55rem; height: 3.05rem; overflow: visible; filter: drop-shadow(0 3px 2px #0d36452e); }
.star-jar__cork { transform-origin: 27px 13px; }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion) :is(.star-jar__glass,.star-jar__cork) { transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
  html:not(.bs-reduced-motion) .star-jar__jar:is(:hover,:focus-visible,[aria-expanded=true]) .star-jar__glass { transform: translateY(-2px) rotate(-5deg); }
  html:not(.bs-reduced-motion) .star-jar__jar:is(:hover,:focus-visible,[aria-expanded=true]) .star-jar__cork { transform: translate(-3px,-6px) rotate(-15deg); }
}
.star-jar__stars path { animation: jar-twinkle 2.6s ease-in-out infinite; animation-delay: calc(var(--i) * -.44s); }
.star-jar__count { position: absolute; top: -.1rem; right: -.15rem; min-width: 1.1rem; height: 1.1rem; padding: 0 .25rem; border-radius: 999px; background: #ffcf79; color: #17394a; font-size: .68rem; font-weight: 700; line-height: 1.1rem; text-align: center; box-shadow: 0 1px 3px #1b405133; }
.star-jar__pending { position: absolute; bottom: .05rem; right: -.1rem; display: grid; place-items: center; width: 1.15rem; height: 1.15rem; border: 1px solid var(--bs-ink-line); border-radius: 50%; background: var(--bs-yellow); color: var(--bs-ink-on-accent); font: 700 .75rem/1 ui-monospace, monospace; }

/* Keep the other dock control clickable, even with a full jar. */
.star-jar__panel {
  box-sizing: border-box;
  position: absolute;
  left: calc(100% + .65rem);
  bottom: 0;
  width: min(20rem, calc(100vw - 2rem));
  max-height: min(24rem, calc(100dvh - var(--bs-dock-edge) - 5.3rem));
  overflow: auto;
  overflow-wrap: anywhere;
  padding: 1rem 1.05rem 1.1rem;
  border: 1px solid var(--bs-border);
  border-radius: .4rem;
  background: var(--bs-paper);
  box-shadow: var(--bs-shadow);
  transform-origin: left bottom;
}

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
.star-jar--pocket .star-jar__jar { box-sizing: border-box; grid-row: 1; grid-column: 1; grid-template-columns: auto minmax(0, 1fr); gap: .7rem; align-content: center; width: 100%; min-width: 0; height: auto; min-height: 5.6rem; padding: .8rem .7rem; border: 1px solid var(--bs-border); border-radius: .4rem; background: var(--bs-paper-strong); text-align: left; }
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
@keyframes jar-twinkle { 0%, 100% { opacity: .76; transform: scale(.93); } 50% { opacity: 1; transform: scale(1.07); } }

@media (prefers-reduced-motion: reduce) {
  .star-jar__jar, .star-jar__jar.is-bump, .star-jar__close, .star-jar__remove, .star-jar__clear, .star-jar__item { animation: none; transition: none; }
  .star-jar__jar:hover, .star-jar--pocket .star-jar__jar:hover, .star-jar__close:hover, .star-jar__remove:hover { transform: none; }
  .star-jar__stars path { animation: none; opacity: 0.9; }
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
html.bs-reduced-motion .star-jar__stars path { animation: none; opacity: .9; }
html.bs-reduced-motion .star-jar__jar:hover,
html.bs-reduced-motion .star-jar__close:hover,
html.bs-reduced-motion .star-jar__remove:hover { transform: none; }
</style>
