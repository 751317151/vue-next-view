<template>
  <Teleport to="#mobile-companion-slot" :disabled="!mobileDocked">
  <aside ref="companionEl" class="mochi-companion" :class="{ 'mochi-companion--header': mobileDocked }" aria-label="小星星陪伴">
    <!-- DOM 里按钮在前，键盘 Tab 先到开关；CSS 用 row-reverse 让气泡视觉上展开在左边。 -->
    <button
      ref="orbEl"
      class="mochi-companion__orb"
      :class="{ 'is-reacting': reacting }"
      type="button"
      :aria-expanded="!collapsed"
      :aria-label="collapsed ? '打开小星星的悄悄话' : '收起小星星的悄悄话'"
      @click="toggle"
    >
      <svg class="mochi-companion__orb-inner" viewBox="0 0 64 64" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
        <path d="M18 23C23 20 24 6 32 6S42 20 46 22C51 24 60 22 60 29S50 39 49 43C48 47 53 56 47 58C42 60 36 53 31 53S19 60 14 57C9 54 15 46 13 41C11 37 3 33 4 27C5 21 14 24 18 23Z" fill="#ffdd80" stroke="#204255" stroke-width="2.1" />
        <path d="M7 30Q11 33 16 33Q14 38 19 42Q20 46 15 55Q14 53 15 48Q17 41 11 36ZM19 55C26 52 28 46 36 49Q49 52 45 41Q45 37 50 35Q58 31 58 27C60 34 46 38 48 45Q52 63 39 54Q30 48 19 55Z" fill="#efa257" />
        <path d="M26 17Q30 8 33 11M11 27L16 27" stroke="#fff6d1" stroke-width="3.2" />
        <g class="mochi-companion__face">
          <ellipse cx="18.5" cy="38" rx="4" ry="2.2" fill="#f58b67" />
          <ellipse cx="45" cy="38" rx="4" ry="2.2" fill="#f58b67" />
          <g class="mochi-companion__eyes" stroke="#183b4d" stroke-width="2.6">
            <path v-if="reacting || mood === 'morning'" d="M20 34Q23 28 26 34M37 34Q40 28 43 34" />
            <path v-else-if="mood === 'lateNight' || mood === 'night'" d="M20 32Q23 36 26 32M37 32Q40 36 43 32" />
            <g v-else fill="#183b4d" stroke="none">
              <ellipse cx="23" cy="32" rx="2.6" ry="3.7" />
              <ellipse cx="40" cy="32" rx="2.6" ry="3.7" />
              <path d="M22.5 30.7H22.6M39.5 30.7H39.6" stroke="#fff" stroke-width="1.45" />
            </g>
          </g>
          <g v-if="mood === 'reading' && !reacting" stroke="#29536a" stroke-width="1.6">
            <circle cx="23" cy="32" r="6.8" /><circle cx="40" cy="32" r="6.8" /><path d="M30 32Q31.5 30 33 32M12 29L16 31M47 31L51 29" />
          </g>
          <path v-if="reacting || !collapsed" d="M27 38Q31 40 36 38Q31.5 48 27 38Z" fill="#d75e4c" stroke="#183b4d" stroke-width="1.7" />
          <path v-else-if="mood === 'lateNight'" d="M30 39Q31 35 33 39Q32 42 30 39Z" fill="#183b4d" />
          <path v-else d="M28.7 38Q31.6 41.6 34.4 38" stroke="#183b4d" stroke-width="2" />
        </g>
        <path v-if="unread" class="mochi-companion__pip" d="M53 2Q54 10 61 11Q54 12 53 20Q52 12 45 11Q52 10 53 2Z" fill="#ffba56" stroke="#fff4d4" stroke-width="1.2" />
      </svg>
    </button>

    <!-- 桌面悬停或键盘聚焦时，提示和小星星都能打开对话。 -->
    <button
      v-if="collapsed && !mobileDocked && route.path !== '/'"
      class="mochi-companion__whisper"
      type="button"
      :aria-label="`${label}，打开小星星的悄悄话`"
      @click="openFromWhisper"
    >
      <span class="mochi-companion__whisper-text" aria-hidden="true">{{ label }}</span>
    </button>

    <!-- 刻意不用 <Transition>：离场节点会保留到 transitionend，和全局减少动效规则打架，
         容易出现卡片卡在展开状态。普通 v-if 配一个入场动画更可控。 -->
    <div
      v-if="!collapsed"
      ref="cardEl"
      class="mochi-companion__card"
      @keydown.esc="collapse"
    >
      <button ref="closeEl" class="mochi-companion__close" type="button" aria-label="收起陪伴提示" @click="collapse">×</button>
      <small>{{ label }}</small>
      <p aria-live="polite">{{ message }}</p>
      <div class="mochi-companion__actions">
        <button class="mochi-companion__refresh" type="button" @click="nextMessage">换一句 ✨</button>
        <button class="mochi-companion__quiet" type="button" @click="collapse">安静一会儿</button>
      </div>
    </div>
  </aside>
  </Teleport>
</template>

<script setup lang="ts">
import { announceDockPanel, DOCK_PANEL_EVENT } from '../utils/dock-panels';
import { useReadingPocket } from '../composables/useReadingPocket';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';

const emit = defineEmits<{ 'expanded-change': [expanded: boolean] }>();
const { compact: compactTools } = useReadingPocket();
const { ambientMotion } = useAppearance();
const mobileDocked = ref(false);
const companionEl = ref<HTMLElement | null>(null);
let disposed = false;

type Mood = 'night' | 'morning' | 'afternoon' | 'lateNight' | 'reading';

const LABELS: Record<Mood, string> = {
  lateNight: '夜深了 · 该休息啦',
  night: '晚上好 · 陪你一会儿',
  morning: '早安 · 今天也要加油',
  afternoon: '下午好 · 记得休息',
  reading: '读到好句子了吗',
};

const LINES: Record<Mood, string[]> = {
  lateNight: [
    '很晚了，把这篇文章看到这里就够啦。明天再看也不迟。',
    '凌晨的灵感很珍贵，但你的睡眠更珍贵。',
    '夜猫子模式启动——记得把屏幕亮度调低一点。',
  ],
  night: [
    '晚上好呀。泡杯热的东西，慢慢看。',
    '夜晚适合把白天的想法写成文字。',
    '欢迎回来，愿这里给你一点柔软的勇气。',
  ],
  morning: [
    '早安！今天想先从哪一篇开始读呢？',
    '新的一天，慢慢写，写清楚就好。',
    '早上好，先喝口水再开始吧。',
  ],
  afternoon: [
    '下午的光最适合读一点轻松的东西。',
    '把一个小想法写下来，它可能会长成一颗星星。',
    '来看看有没有新的故事吧 ✧',
  ],
  reading: [
    '读到这里，有想记下来的句子吗？',
    '好文章值得慢一点读。',
    '要不要把这一篇分享给某个朋友？',
  ],
};

const collapsed = ref(true);
watch([mobileDocked, collapsed], ([docked, quiet]) => emit('expanded-change', docked && !quiet));
const unread = ref(false);
const mood = ref<Mood>('afternoon');
const messageIndex = ref(0);
/** 收藏文章时团子临时插一句，和左下角的星愿瓶联动。 */
const bonusMessage = ref('');
/** 收到星星时团子弹一下，给跨组件的联动一个明确反馈。 */
const reacting = ref(false);

const orbEl = ref<HTMLButtonElement | null>(null);
const cardEl = ref<HTMLDivElement | null>(null);
const closeEl = ref<HTMLButtonElement | null>(null);
const label = computed(() => LABELS[mood.value]);
const lines = computed(() => LINES[mood.value]);
const message = computed(() => bonusMessage.value || lines.value[messageIndex.value % lines.value.length]);

const moodFromClock = (): Mood => {
  const hour = new Date().getHours();
  if (hour < 6) return 'lateNight';
  if (hour < 12) return 'morning';
  if (hour >= 18) return 'night';
  return 'afternoon';
};

let bonusTimer = 0;
let reactTimer = 0;
let pointerMedia: MediaQueryList | null = null;
let stopReducedMotion: (() => void) | undefined;
let lookFrame = 0;
let lookX = 0;
let lookY = 0;

const resetLook = () => {
  if (lookFrame) window.cancelAnimationFrame(lookFrame);
  lookFrame = 0;
  lookX = 0;
  lookY = 0;
  orbEl.value?.style.setProperty('--mochi-look-x', '0px');
  orbEl.value?.style.setProperty('--mochi-look-y', '0px');
};
const canLook = () => Boolean(pointerMedia?.matches)
  && !mobileDocked.value
  && ambientMotion.value !== 'paused'
  && !prefersReducedMotion()
  && !document.hidden;
const onPointerLook = (event: PointerEvent) => {
  if (event.pointerType === 'touch' || !canLook() || !orbEl.value) {
    if (lookFrame || lookX || lookY) resetLook();
    return;
  }
  lookX = event.clientX;
  lookY = event.clientY;
  if (lookFrame) return;
  lookFrame = window.requestAnimationFrame(() => {
    lookFrame = 0;
    if (!canLook() || !orbEl.value) { resetLook(); return; }
    const rect = orbEl.value.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const clamp = (value: number) => Math.max(-1, Math.min(1, value));
    const dx = clamp((lookX - (rect.left + rect.width / 2)) / (window.innerWidth / 2));
    const dy = clamp((lookY - (rect.top + rect.height / 2)) / (window.innerHeight / 2));
    orbEl.value.style.setProperty('--mochi-look-x', `${dx * 2}px`);
    orbEl.value.style.setProperty('--mochi-look-y', `${dy * 1.5}px`);
  });
};

/** 星愿瓶或摘抄本展开时，团子把位置让出来。 */
const onOtherPanel = (event: Event) => {
  const detail = (event as CustomEvent<string>).detail;
  if (detail !== 'companion') collapse();
};

// Leave the reader's view clear until they explicitly open the companion.
const MOBILE_VIEWPORT_QUERY = '(max-width: 768px)';
let mobileViewport: MediaQueryList | null = null;
const route = useRoute();

const collapse = () => {
  const restoreFocus = cardEl.value?.contains(document.activeElement);
  collapsed.value = true;
  unread.value = true;
  // 键盘收起气泡后把焦点交回入口，避免被移除的按钮丢掉焦点。
  if (restoreFocus) orbEl.value?.focus({ preventScroll: true });
};
defineExpose({ collapse });

const onViewportChange = (event: MediaQueryListEvent) => {
  const hadFocus = companionEl.value?.contains(document.activeElement);
  // Moving the same companion between header and desktop dock preserves its
  // mood and timers. Close the card before moving its keyboard entry point.
  collapse();
  mobileDocked.value = event.matches;
  resetLook();
  if (hadFocus) nextTick(() => { if (!disposed) orbEl.value?.focus({ preventScroll: true }); });
};

watch(() => route.fullPath, collapse);
watch(() => route.path, () => {
  articleDepthReached = false;
  mood.value = moodFromClock();
});
watch(ambientMotion, resetLook);
watch(mobileDocked, resetLook);

const toggle = () => {
  collapsed.value = !collapsed.value;
  unread.value = false;
  // 展开时让星愿瓶 / 摘抄本收起，底部只留一个面板说话。
  if (!collapsed.value) announceDockPanel('companion');
};

/** 从小标签展开时，标签本身会被移除；把焦点交给关闭按钮，键盘用户不会迷路。 */
const openFromWhisper = () => {
  toggle();
  nextTick(() => closeEl.value?.focus({ preventScroll: true }));
};

/** 同一心情下连点"换一句"不重复上一句，台词才像真的在聊天。 */
const advance = () => {
  const total = lines.value.length;
  messageIndex.value = (messageIndex.value + 1 + (Math.random() < 0.15 && total > 1 ? 1 : 0)) % total;
};
const nextMessage = () => {
  bonusMessage.value = '';
  advance();
  mood.value = mood.value === 'reading' ? moodFromClock() : mood.value;
};

/** 星愿瓶收进一颗星时的联动。星星从卡片飞向瓶子，团子跟着冒一句话。 */
const onStarCollected = () => {
  bonusMessage.value = compactTools.value
    ? '又收好一颗星 ✦ 想再看的时候，打开页头的随身口袋。'
    : '又收好一颗星 ✦ 想再看的时候，点左下角的瓶子。';
  unread.value = true;
  reacting.value = true;
  window.clearTimeout(bonusTimer);
  window.clearTimeout(reactTimer);
  bonusTimer = window.setTimeout(() => { bonusMessage.value = ''; }, 5200);
  reactTimer = window.setTimeout(() => { reacting.value = false; }, 700);
};

/** 读深了就切到更安静的阅读心情。 */
let articleDepthReached = false;
const onScroll = () => {
  if (articleDepthReached || !route.path.startsWith('/article/')) return;
  if (window.scrollY > window.innerHeight * 1.6) {
    articleDepthReached = true;
    mood.value = 'reading';
    messageIndex.value = 0;
    if (collapsed.value) unread.value = true;
  }
};

let idleTimer = 0;
/** 静置一会儿自己换句台词，像在等你继续聊。 */
const onIdle = () => {
  if (collapsed.value) return;
  window.clearTimeout(idleTimer);
  idleTimer = window.setTimeout(() => {
    if (!collapsed.value && !bonusMessage.value) advance();
  }, 60_000);
};

onMounted(() => {
  // 旧的关闭记录只收起气泡，入口始终保留；移除标记，避免整会话消失。
  try { window.localStorage.removeItem('mochi-companion-dismissed'); } catch { /* 忽略存储异常 */ }
  try {
    window.sessionStorage.removeItem('mochi-companion-hidden');
  } catch { /* 存储不可用时照常出现 */ }

  mood.value = moodFromClock();
  messageIndex.value = Math.floor(Math.random() * lines.value.length);
  unread.value = true;
  mobileViewport = window.matchMedia(MOBILE_VIEWPORT_QUERY);
  mobileDocked.value = mobileViewport.matches;
  mobileViewport.addEventListener('change', onViewportChange);
  pointerMedia = window.matchMedia('(any-hover: hover) and (any-pointer: fine)');
  pointerMedia.addEventListener('change', resetLook);
  stopReducedMotion = onReducedMotionChange(resetLook);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('pointermove', onPointerLook, { passive: true });
  window.addEventListener('pointermove', onIdle, { passive: true });
  window.addEventListener('star-jar:fly', onStarCollected);
  window.addEventListener(DOCK_PANEL_EVENT, onOtherPanel);
});

onBeforeUnmount(() => {
  disposed = true;
  emit('expanded-change', false);
  mobileViewport?.removeEventListener('change', onViewportChange);
  pointerMedia?.removeEventListener('change', resetLook);
  pointerMedia = null;
  stopReducedMotion?.();
  mobileViewport = null;
  window.removeEventListener('scroll', onScroll);
  window.removeEventListener('pointermove', onPointerLook);
  window.removeEventListener('pointermove', onIdle);
  window.removeEventListener('star-jar:fly', onStarCollected);
  window.removeEventListener(DOCK_PANEL_EVENT, onOtherPanel);
  window.clearTimeout(idleTimer);
  window.clearTimeout(bonusTimer);
  window.clearTimeout(reactTimer);
  resetLook();
});
</script>

<style scoped>
/* 右下角停靠：叠在回到顶部上方，两者共用 --bs-dock-* 坐标，不会再互相盖住。 */
.mochi-companion {
  position: fixed;
  right: var(--bs-dock-edge);
  bottom: calc(var(--bs-dock-edge) + var(--bs-dock-size) + var(--bs-dock-gap));
  z-index: var(--bs-dock-z);
  display: flex;
  /* DOM 顺序是按钮在前，反转后气泡在左、团子在右。 */
  flex-direction: row-reverse;
  align-items: flex-end;
  gap: .65rem;
  pointer-events: none;
}
.mochi-companion__orb,
.mochi-companion__card,
.mochi-companion__close,
.mochi-companion__refresh,
.mochi-companion__quiet { pointer-events: auto; }

.mochi-companion__orb {
  position: relative;
  width: 3.4rem;
  height: 3.4rem;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  cursor: pointer;
}
.mochi-companion__orb:focus-visible { outline: 2px solid var(--bs-accent-strong); outline-offset: 3px; }
.mochi-companion__orb-inner {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  filter: drop-shadow(0 3px 2px #173b4930);
  animation: mochi-float var(--bs-dur-drift) var(--bs-ease-breathe) infinite;
}
.mochi-companion__orb.is-reacting .mochi-companion__orb-inner { animation: mochi-react var(--bs-dur-mid) var(--bs-ease-pop); }
.mochi-companion__face { transform: translate3d(var(--mochi-look-x, 0px), var(--mochi-look-y, 0px), 0); transition: transform var(--bs-dur-quick) var(--bs-ease-soft); }
.mochi-companion__eyes { transform-origin: 31px 32px; animation: mochi-blink 6.4s linear infinite; }
.mochi-companion__pip { transform-origin: 53px 11px; animation: mochi-pip 2.7s var(--bs-ease-breathe) infinite; }
@keyframes mochi-blink {
  0%, 45%, 49%, 92%, 96%, 100% { transform: scaleY(1); }
  47%, 94% { transform: scaleY(.08); }
}

/* 只在靠近小星星或键盘聚焦时展开提示，给正文让位。 */
.mochi-companion__whisper {
  display: inline-flex;
  align-items: center;
  min-height: 2.2rem;
  max-width: min(11rem, calc(100vw - 8rem));
  overflow: hidden;
  align-self: center;
  padding: .22rem .6rem;
  border: 1px solid var(--bs-border-accent);
  border-radius: .3rem;
  background: var(--bs-paper);
  color: var(--bs-accent-ink);
  font-size: .7rem;
  font-family: inherit;
  letter-spacing: .08em;
  text-overflow: ellipsis;
  white-space: nowrap;
  box-shadow: var(--bs-shadow-soft);
  cursor: pointer;
  pointer-events: auto;
}

.mochi-companion:not(:hover,:focus-within) .mochi-companion__whisper { opacity: 0; pointer-events: none; }

/* 让文字呼吸，而不是让可点击的按钮整体漂移：移动的点击目标在触屏上很难点准，
   也会让自动化与辅助技术判定元素"不稳定"。 */
.mochi-companion__whisper-text {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  animation: mochi-whisper 4.4s var(--bs-ease-breathe) infinite;
}
@keyframes mochi-whisper {
  0%, 100% { opacity: .72; transform: translateX(0); }
  50% { opacity: 1; transform: translateX(-.18rem); }
}
@media (max-width: 640px) {
  /* 手机上保留这枚小提示，它比整张卡片轻得多，也不挡正文。 */
  .mochi-companion__whisper { max-width: min(9.5rem, calc(100vw - 7.5rem)); font-size: .66rem; }
}

.mochi-companion__card {
  position: relative;
  z-index: var(--bs-dock-z-panel);
  text-shadow: none;
  width: min(17rem, calc(100vw - 6rem));
  padding: 1rem 1.1rem .85rem;
  border: 1px solid var(--bs-hairline);
  border-radius: .5rem .5rem .1rem .5rem;
  color: var(--bs-ink);
  background: var(--bs-paper);
  box-shadow: var(--bs-shadow);
  border-top: 3px solid #edb363;
  animation: mochi-card-in var(--bs-dur-mid) var(--bs-ease-soft);
}
.mochi-companion__close { position: absolute; top: .2rem; right: .3rem; display: grid; place-items: center; width: 2.2rem; height: 2.2rem; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--bs-ink-soft); font-size: 1.15rem; line-height: 1; cursor: pointer; transition: var(--bs-dur-quick) ease; }
.mochi-companion__close:hover { color: var(--bs-ink); background: var(--bs-tint-pink); transform: rotate(90deg); }
.mochi-companion__card small { color: var(--bs-accent-ink); letter-spacing: .08em; }
.mochi-companion__card p { margin: .35rem 0 0; color: var(--bs-ink); font-size: .9rem; line-height: 1.65; }
.mochi-companion__actions { display: flex; flex-wrap: wrap; gap: .4rem; margin-top: .55rem; }
/* 用 padding 撑到 44px 舒适点击区，别让细小的文字标签在触屏上难点。 */
.mochi-companion__refresh,
.mochi-companion__quiet { display: inline-flex; align-items: center; min-height: 2.75rem; padding: .3rem .7rem; border: 1px solid transparent; border-radius: 999px; background: transparent; font-family: inherit; font-size: .82rem; cursor: pointer; transition: var(--bs-dur-quick) ease; }
.mochi-companion__refresh { color: var(--bs-link); }
.mochi-companion__quiet { color: var(--bs-ink-soft); }
.mochi-companion__refresh:hover,
.mochi-companion__quiet:hover { background: var(--bs-surface-soft); border-color: var(--bs-hairline); }
.mochi-companion__refresh:focus-visible,
.mochi-companion__quiet:focus-visible,
.mochi-companion__close:focus-visible { outline: 3px solid var(--bs-accent-strong); outline-offset: 2px; }

@keyframes mochi-card-in { from { opacity: 0; transform: translateY(.5rem) scale(.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes mochi-float { 0%, 100% { transform: translateY(0) rotate(-8deg); } 50% { transform: translateY(-.2rem) rotate(5deg); } }
@keyframes mochi-pip { 0%, 100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.25); opacity: .75; } }
@keyframes mochi-react { 0%, 100% { transform: translateY(0) rotate(-8deg) scale(1); } 45% { transform: translateY(-.6rem) rotate(10deg) scale(1.12); } }

@media (max-width: 640px) {
  .mochi-companion__orb { width: 3rem; height: 3rem; }
  .mochi-companion__card { box-sizing: border-box; width: min(15rem, calc(100vw - 5.5rem)); }
}
.mochi-companion--header {
  position: static;
  display: flex;
  flex: none;
  align-items: center;
  gap: 0;
}
.mochi-companion--header .mochi-companion__orb {
  flex: none;
  width: 2.75rem;
  height: 2.75rem;
}
.mochi-companion--header .mochi-companion__orb-inner { inset: 6%; width: 88%; height: 88%; }
.mochi-companion--header .mochi-companion__card {
  position: absolute;
  top: calc(100% + .65rem);
  right: 0;
  bottom: auto;
  box-sizing: border-box;
  width: min(19rem, calc(100vw - 2rem));
  max-height: calc(100dvh - 6.5rem);
  overflow-y: auto;
  border-radius: .5rem .1rem .5rem .5rem;
}
@media (prefers-reduced-motion: reduce) {
  .mochi-companion__orb-inner,
  .mochi-companion__eyes,
  .mochi-companion__pip,
  .mochi-companion__whisper-text,
  .mochi-companion__card,
  .mochi-companion__face { animation: none; transition: none; transform: none; }
}
/* 应用内的"减少动效"开关也要管到团子，和系统的 reduce 行为一致。 */
html.bs-reduced-motion .mochi-companion__orb,
html.bs-reduced-motion .mochi-companion__orb-inner,
html.bs-reduced-motion .mochi-companion__eyes,
html.bs-reduced-motion .mochi-companion__pip,
html.bs-reduced-motion .mochi-companion__whisper-text,
html.bs-reduced-motion .mochi-companion__card,
html.bs-reduced-motion .mochi-companion__face { animation: none; transition: none; transform: none; }
:global(html.bs-motion-paused .mochi-companion__face) { transition: none; transform: none; }
</style>
