<template>
  <div class="site-shell" :class="{ 'site-shell--home': isHome, 'site-shell--tools-ready': toolsReady }">
    <a class="site-shell__skip" href="#main-content">跳到正文</a>
    <ClientOnly>
      <PointerGlow />
    </ClientOnly>

    <!-- Reading progress is global: every page gets the same indicator, not
         only the article template. -->
    <ClientOnly>
      <ReadingProgress />
    </ClientOnly>

    <header
      class="site-shell__header"
      :class="{ 'is-tucked': headerTucked, 'is-scrolled': scrolled }"
    >
      <NuxtLink to="/" class="site-shell__brand" :aria-label="`${siteConfig.author} 首页`">
        <svg class="site-shell__brand-mark" aria-hidden="true" viewBox="0 0 44 40" fill="none" width="40" height="36">
          <path d="M23 3a11 11 0 1 0 11 15A13 13 0 0 1 23 3Z" fill="#ffc96a" />
          <path d="m33 3 1.2 4L38 8.2l-3.8 1L33 13l-1.1-3.8-4-1.1 4-1.1Z" fill="currentColor" />
          <path d="M3 27q5-3.5 10 0t10 0 10 0q4 2.6 8 .4M9 33q4-2.5 8 0t8 0 8 0" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
        <span v-if="!isHome">{{ siteConfig.author }}</span>
      </NuxtLink>
      <nav class="site-shell__desktop-nav" aria-label="主导航">
        <NuxtLink to="/explore" class="site-shell__explore">漫游</NuxtLink>
        <NuxtLink to="/glints" class="site-shell__glints">微光</NuxtLink>
        <NuxtLink to="/archive">归档</NuxtLink>
        <template v-if="!isHome">
          <NuxtLink to="/categories">分类</NuxtLink>
          <NuxtLink to="/tags">标签</NuxtLink>
          <NuxtLink to="/desk" class="site-shell__desk">书桌</NuxtLink>
        </template>
        <NuxtLink to="/about">关于</NuxtLink>
        <NuxtLink to="/message">留言板</NuxtLink>
        <NuxtLink to="/search" class="site-shell__search" aria-label="搜索">
          <svg width="21" height="21" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"><circle cx="10" cy="10" r="7.3"/><path d="m15.5 15.5 6 6"/></svg>
        </NuxtLink>
        <AmbientMotionToggle compact />
        <ThemeToggle />
      </nav>
      <div class="site-shell__actions">
        <div id="mobile-companion-slot" class="site-shell__companion-slot"></div>
        <button type="button" class="site-shell__icon-btn reading-pocket-trigger" :class="{ 'is-bump': pocketBumping }" :disabled="!toolsReady" :aria-label="`随身口袋：${stars.length} 颗星星，${excerpts.length} 句摘抄`" aria-haspopup="dialog" :aria-expanded="pocketOpen" @click="openPocket">
          <svg class="reading-pocket-trigger__bag" width="29" height="30" viewBox="0 0 32 34" fill="none" stroke="#203f50" stroke-linejoin="round" stroke-width="1.6" aria-hidden="true">
            <path d="M10 10V6Q10 3 14 3H18Q22 3 22 6V10" stroke="currentColor" stroke-width="2.3" />
            <path d="M3 12Q3 8 7 8H25Q29 8 29 12V26Q29 31 25 31H7Q3 31 3 26Z" fill="#ffcf7e" />
            <path d="M6 24V26Q6 28 8 28H24Q26 28 26 26V24" stroke="#b66a3e" stroke-width="1.1" stroke-dasharray="2 2" />
            <path class="reading-pocket-trigger__flap" d="M3 9Q16 7 29 9V17L16 21L3 17Z" fill="#8ad0cb" />
            <path :d="JAR_STAR_PATH" transform="translate(16 20)" fill="#fff4cd" stroke-width="1.2" />
          </svg>
          <span v-if="stars.length + excerpts.length" class="reading-pocket-trigger__count" aria-hidden="true">{{ stars.length + excerpts.length }}</span>
        </button>
        <!-- Keep the header controls in the server-rendered layout; their
             handlers become available at hydration and overlays use ClientOnly. -->
        <button
          type="button"
          class="site-shell__icon-btn site-shell__compass-btn"
          aria-label="打开星海罗盘（Ctrl+K 或 ⌘K）"
          aria-haspopup="dialog"
          :aria-expanded="compassOpen"
          aria-keyshortcuts="Control+K Meta+K"
          title="星海罗盘 · Ctrl+K / ⌘K"
          @pointerenter="compassWarm = true"
          @focus="compassWarm = true"
          @click="openCompass()"
        >
          <svg class="site-shell__compass-glyph" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" />
            <path d="M6.7 17.3L10 10L17.3 6.7L14 14Z" /><path d="M10 10L17.3 6.7L14 14Z" fill="currentColor" />
          </svg>
        </button>
        <button
          type="button"
          class="site-shell__icon-btn"
          aria-label="主题与设置"
          aria-haspopup="dialog"
          :aria-expanded="settingsOpen"
          @pointerenter="settingsWarm = true"
          @focus="settingsWarm = true"
          @click="settingsOpen = true"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.75" stroke-linecap="round" aria-hidden="true">
            <path d="M3 6H6M12 6H21M3 17H12M18 17H21" /><circle cx="9" cy="6" r="3" /><circle cx="15" cy="17" r="3" />
          </svg>
        </button>
        <button
          type="button"
          class="site-shell__icon-btn site-shell__menu-btn"
          :aria-expanded="drawerOpen"
          aria-haspopup="dialog"
          aria-label="打开菜单"
          @pointerenter="drawerWarm = true"
          @focus="drawerWarm = true"
          @click="drawerOpen = true"
        >
          <svg width="23" height="23" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 5H21M3 12H21M3 19H16" /></svg>
        </button>
      </div>
    </header>
    <ReadingPocket @compass="openCompass('pocket')" />
    <!-- 星愿瓶刻意放在 ClientOnly 之外：瓶子本身在 SSR 就能画出来（初始为空瓶），
         水合后只是把本地收藏填进去，不会造成布局跳动或首屏空白。 -->
    <StarJar />
    <main id="main-content" class="site-shell__main" tabindex="-1"><slot /></main>
    <ClientOnly>
      <LazyBackToTop v-if="scrolled" />
      <LazyMobileDrawer
        v-if="drawerWarm || drawerOpen"
        v-model="drawerOpen"
        @settings="openSettingsFromDrawer"
        @compass="openCompass('drawer')"
      />
      <LazySettingsSheet
        v-if="settingsWarm || settingsOpen"
        :open="settingsOpen"
        @close="settingsOpen = false"
      />
      <LazyStarCompass
        v-if="compassWarm || compassOpen"
        :open="compassOpen"
        :source="compassSource"
        @close="compassOpen = false"
        @settings="openSettingsFromCompass"
      />
      <ExcerptShelf />
      <!-- 同一只团子：桌面停靠，手机借住导航栏，避免挡住正文底部按钮。 -->
      <MochiCompanion ref="companion" @expanded-change="companionOpen = $event" />
    </ClientOnly>
    <footer class="site-shell__footer">
      <CoastRailway v-if="isHome" />
      <div class="site-shell__footer-inner">
        <div v-if="!isHome" class="site-shell__footer-brand">
          <strong>🌙 {{ siteConfig.name }}</strong>
          <p>把技术、生活和灵感，写成会发光的小故事。</p>
        </div>
        <FooterWayfinder />
        <p class="site-shell__footer-note">
          © 2024–{{ new Date().getFullYear() }} {{ siteConfig.author }}<template v-if="!isHome"> · 用 Vue 与星光写成</template>
          <a href="/sitemap.xml" target="_blank" rel="noopener">站点地图</a>
        </p>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import PointerGlow from '../../src/components/common/PointerGlow.vue';
// The Nuxt copy supersedes the legacy one: it reacts to the star jar and fixes
// the orb/card layout. Auto-import would pick this up, but the explicit import
// of the legacy path was shadowing it.
import MochiCompanion from '../components/MochiCompanion.vue';
import { siteConfig } from '../../src/config/site';
import { COMPACT_READING_QUERY, useReadingPocket } from '../composables/useReadingPocket';
import { JAR_STAR_PATH } from '../composables/useStarJar';
import { announceDockPanel } from '../utils/dock-panels';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';
import { installResponsiveNavigationFocusHandoff } from '../utils/responsive-navigation';

const drawerOpen = ref(false);
const drawerWarm = ref(false);
const settingsOpen = ref(false);
const settingsWarm = ref(false);
const compassOpen = ref(false);
const compassWarm = ref(false);
const companionOpen = ref(false);
const companion = ref<InstanceType<typeof MochiCompanion> | null>(null);
const compassSource = ref<'menu' | 'drawer' | 'pocket'>('menu');
const { compact: compactTools, open: pocketOpen, restoreFocus: pocketRestoreFocus } = useReadingPocket();
const { stars } = useStarJar();
const { items: excerpts } = useExcerpts();
const pocketBumping = ref(false);
const toolsReady = ref(false);
let pocketTimer = 0;
let toolsViewport: MediaQueryList | null = null;
let stopPocketMotion: (() => void) | undefined;
let stopNavigationFocusHandoff: (() => void) | undefined;
const openPocket = () => { pocketRestoreFocus.value = true; pocketOpen.value = true; };
const stopPocketBump = () => { window.clearTimeout(pocketTimer); pocketBumping.value = false; };
const bumpPocket = () => {
  if (!compactTools.value || prefersReducedMotion()) return;
  stopPocketBump();
  pocketBumping.value = true;
  pocketTimer = window.setTimeout(() => { pocketBumping.value = false; }, 480);
};
const moveReadingTools = async (matches: boolean) => {
  const focused = document.activeElement;
  const jarFocused = focused instanceof Element && Boolean(focused.closest('.star-jar'));
  const excerptFocused = focused instanceof Element && Boolean(focused.closest('.excerpt-shelf'));
  const jumpFocused = focused instanceof Element && Boolean(focused.closest('.to-top'));
  const pocketFocused = focused instanceof Element && Boolean(focused.closest('.reading-pocket, .reading-pocket-trigger'));
  pocketRestoreFocus.value = false;
  pocketOpen.value = false;
  announceDockPanel('navigation');
  compactTools.value = matches;
  await nextTick();
  toolsReady.value = true;
  if (!(jarFocused || excerptFocused || jumpFocused || pocketFocused)) return;
  const selector = matches ? '.reading-pocket-trigger' : excerptFocused ? '.excerpt-shelf__book' : jumpFocused ? '.to-top' : '.star-jar__jar';
  document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
};
const onToolsViewportChange = (event: MediaQueryListEvent) => { void moveReadingTools(event.matches); };
const route = useRoute();
const isHome = computed(() => route.path === '/');

/** 打开罗盘时收起其它弹层，保证同一时间只有一个 aria-modal 接管焦点。 */
const openCompass = (source: 'menu' | 'drawer' | 'pocket' = 'menu') => {
  drawerOpen.value = false;
  settingsOpen.value = false;
  compassWarm.value = true;
  compassSource.value = source;
  compassOpen.value = true;
};

/** 罗盘里的"主题与设置"：先收起罗盘，再打开设置面板。 */
const openSettingsFromCompass = () => {
  compassOpen.value = false;
  settingsWarm.value = true;
  settingsOpen.value = true;
};
const openSettingsFromDrawer = () => {
  settingsWarm.value = true;
  settingsOpen.value = true;
};

/** Ctrl/⌘+K 是桌面用户的主入口，`/` 则照顾习惯 Vim 式搜索的人。 */
const isEditableTarget = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
};

const onCompassShortcut = (event: KeyboardEvent) => {
  if (event.defaultPrevented || event.isComposing) return;
  const key = event.key.toLowerCase();
  const combo = (event.metaKey || event.ctrlKey) && !event.altKey && key === 'k';
  const slash = key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !isEditableTarget(event.target);
  if (!combo && !slash) return;
  event.preventDefault();
  openCompass();
};

// Apply the stored theme as soon as the client takes over. The inline boot
// script already set the class before paint; this hydrates the reactive state
// so the Settings sheet shows the correct selection.
const { init } = useAppearance();
onMounted(init);

/**
 * Hide the header while scrolling down and bring it back on the way up, so a
 * phone screen is not permanently spending 60px on navigation. The threshold
 * stops a jittery finger from flickering it in and out.
 */
const headerTucked = ref(false);
const scrolled = ref(false);
let lastY = 0;
let frame = 0;
let downTravel = 0;
let upTravel = 0;

const revealPocket = () => {
  if (!compactTools.value) return;
  downTravel = 0;
  headerTucked.value = false;
};

const onScroll = () => {
  if (frame) return;
  frame = window.requestAnimationFrame(() => {
    const y = window.scrollY;
    scrolled.value = y > 8;
    const delta = y - lastY;
    // Accumulate direction instead of comparing single frames: a slow phone
    // scroll moves only 1–2px per frame, and a per-frame threshold would make
    // the bar wait several hundred milliseconds before tucking.
    if (delta > 0) {
      downTravel += delta;
      upTravel = 0;
    } else if (delta < 0) {
      upTravel -= delta;
      downTravel = 0;
    }
    if (y <= 16 || upTravel >= 4) headerTucked.value = false;
    else if (downTravel >= 4) headerTucked.value = true;
    if (drawerOpen.value || settingsOpen.value || compassOpen.value || companionOpen.value || pocketOpen.value) headerTucked.value = false;
    lastY = y;
    frame = 0;
  });
};

onMounted(() => {
  stopNavigationFocusHandoff = installResponsiveNavigationFocusHandoff();
  lastY = window.scrollY;
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('keydown', onCompassShortcut);
  toolsViewport = window.matchMedia(COMPACT_READING_QUERY);
  void moveReadingTools(toolsViewport.matches);
  toolsViewport.addEventListener('change', onToolsViewportChange);
  window.addEventListener('star-jar:fly', revealPocket);
  window.addEventListener('star-jar:arrive', bumpPocket);
  window.addEventListener('excerpt-shelf:bump', bumpPocket);
  stopPocketMotion = onReducedMotionChange((reduced) => { if (reduced) stopPocketBump(); });
});

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll);
  window.removeEventListener('keydown', onCompassShortcut);
  if (frame) window.cancelAnimationFrame(frame);
  toolsViewport?.removeEventListener('change', onToolsViewportChange);
  window.removeEventListener('star-jar:fly', revealPocket);
  window.removeEventListener('star-jar:arrive', bumpPocket);
  window.removeEventListener('excerpt-shelf:bump', bumpPocket);
  stopPocketMotion?.();
  stopNavigationFocusHandoff?.();
  stopPocketBump();
});

// Opening a panel must always reveal the header underneath it.
watch([drawerOpen, settingsOpen, compassOpen, companionOpen, pocketOpen], (panels) => {
  if (panels.some(Boolean)) headerTucked.value = false;
  if (panels.slice(0, 3).some(Boolean)) {
    pocketOpen.value = false;
    announceDockPanel('navigation');
  }
  if (pocketOpen.value) announceDockPanel('reading-pocket');
  if (panels.slice(0, 3).some(Boolean) || pocketOpen.value) companion.value?.collapse();
});
</script>

<style scoped>
.site-shell { display: flex; min-height: 100vh; flex-direction: column; padding: 1rem clamp(1rem, 4vw, 4rem) 0; position: relative; }

.site-shell > main,
.site-shell > footer { position: relative; z-index: 1; }

.site-shell__header {
  position: fixed;
  top: .6rem;
  left: 50%;
  transform: translateX(-50%);
  z-index: 70;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .3rem;
  box-sizing: border-box;
  width: calc(100% - 2 * clamp(1rem, 4vw, 4rem));
  max-width: 70rem;
  padding: .7rem 1.1rem;
  border: 1px solid transparent;
  border-radius: .5rem;
  color: var(--bs-ink);
  background: transparent;
  transition: transform var(--bs-dur-base) var(--bs-ease-glide), box-shadow var(--bs-dur-base) ease, background-color var(--bs-dur-base) ease;
}
.site-shell__header.is-scrolled {
  background: var(--bs-page-bottom);
  border-color: var(--bs-hairline);
  box-shadow: 0 6px 22px #082b3f14;
}

/* Scrolling down tucks it above the viewport; scrolling up drops it back. */
.site-shell__header.is-tucked { transform: translateX(-50%) translateY(calc(-100% - .8rem)); }

/* Content pages clear the fixed bar; the home hero sits underneath it. */
.site-shell__main { padding-top: 3.9rem; }
.site-shell--home .site-shell__main { padding-top: 0; }

.site-shell__brand { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; gap: .6rem; color: inherit; font-size: 1.05rem; font-weight: 600; letter-spacing: .02em; text-decoration: none; }
.site-shell__brand-mark { flex: none; transition: transform var(--bs-dur-base) ease; }
.site-shell__brand:hover .site-shell__brand-mark { transform: rotate(-10deg) scale(1.09); }
.site-shell__header nav { display: flex; align-items: center; gap: .3rem; margin-left: auto; justify-content: flex-end; }
.site-shell__header nav a { position: relative; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 44px; min-height: 44px; padding-inline: clamp(.55rem, 1.08vw, .86rem); color: inherit; font-size: 1rem; text-decoration: none; }
.site-shell__skip { position: fixed; top: .45rem; left: 1rem; z-index: 130; padding: .48rem .8rem; border: 1.5px solid var(--bs-ink-line); border-radius: 999px; background: var(--bs-yellow); color: var(--bs-ink-on-accent); font-size: .8rem; font-weight: 700; text-decoration: none; box-shadow: var(--bs-sticker-shadow); transform: translateY(-.4rem); opacity: 0; pointer-events: none; transition: opacity var(--bs-dur-quick) ease, transform var(--bs-dur-quick) var(--bs-ease-pop); }
.site-shell__skip:focus-visible { opacity: 1; pointer-events: auto; transform: none; outline: 3px solid rgba(185, 167, 255, .72); outline-offset: 3px; }
.site-shell__main:focus { outline: none; }
.site-shell__header nav a::after { content: ''; position: absolute; inset: auto .64rem .28rem; height: .3rem; background: var(--home-pen); clip-path: polygon(0% 60%,25% 10%,66% 4%,100% 45%,49% 58%,0% 100%); transform: scaleX(0); transform-origin: left; transition: transform var(--bs-dur-base) ease; }
.site-shell__header nav a:is(:hover,.router-link-active)::after { transform: scaleX(1); }
.site-shell__header nav a.site-shell__search { margin-left: .65rem; padding: 0; }
.site-shell__header nav :deep(button) { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; background: transparent; border-color: transparent; text-shadow: inherit; color: inherit; padding: 0; backdrop-filter: none; }
.site-shell__header :deep(.ambient-toggle__copy), .site-shell__header :deep(.theme-toggle__label) { display: none; }
.site-shell__header :deep(.ambient-toggle__icon) { color: inherit; }
.site-shell__header :deep(.ambient-toggle__icon > span) { font-size: 1.2rem; line-height: 1; }
.site-shell__header :deep(.ambient-toggle__icon i) { display: block; inset: -.25rem; }
.site-shell__header :deep(.theme-toggle .theme-toggle__sky) { background: none; box-shadow: none; }
.site-shell__header :deep(.theme-toggle__sun), .site-shell__header :deep(.theme-toggle__moon) { color: inherit; font-size: 1.22rem; }
.site-shell__header :deep(.theme-toggle__stars) { color: inherit; }
.site-shell__actions { display: flex; align-items: center; gap: .15rem; }
/* Keep teleported content visible until the media-query handler moves it.
   display:none would blur a focused card before that handler can capture it. */
.site-shell__companion-slot { display:contents; }
.site-shell__icon-btn { display: grid; place-items: center; width: 2.75rem; height: 2.75rem; padding: 0; border: 0; border-radius: 50%; background: transparent; color: inherit; text-shadow: inherit; font-size: 1.2rem; line-height: 1; cursor: pointer; transition: background-color var(--bs-dur-quick) ease; }
.site-shell__icon-btn:hover, .site-shell__header nav :deep(button:hover) { background: #88afbd33; }
.site-shell__header :is(a,button):focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }
.site-shell__compass-glyph { transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.site-shell__compass-btn:hover .site-shell__compass-glyph { transform: rotate(22deg) scale(1.08); }
/* The drawer is the phone navigation; the hamburger only appears when the
   horizontal nav would wrap into an unreadable stack. */
.site-shell__menu-btn { display: none; }
.site-shell__main { flex: 1; width: 100%; max-width: 1180px; margin: 0 auto; }
.site-shell__footer { width: 100%; margin-top: 5rem; }
.site-shell__footer-inner { max-width: 68rem; margin: 0 auto; padding: 1.6rem 1rem 1.2rem; border-top: 1px solid var(--bs-hairline); }
.site-shell__footer-brand strong { color: var(--bs-ink); }
.site-shell__footer-brand p { margin: .3rem 0 0; color: var(--bs-ink-soft); font-size: .9rem; }
.site-shell__footer-note { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .25rem .75rem; margin: 0; color: var(--bs-ink-soft); font-size: .75rem; }
.site-shell__footer-note a { display: inline-flex; align-items: center; min-height: 2.75rem; color: var(--bs-ink-body); text-underline-offset: 3px; }
.site-shell__footer-note a:focus-visible { outline: 2px solid var(--bs-ink-body); outline-offset: 3px; }

@media (max-width: 1024px) {
  /* Tablet widths use the same compact bar as phones so the fixed header never
     wraps its long story navigation into a second, content-covering row. */
  .site-shell__header { top: .45rem; gap: .5rem; padding: .5rem .7rem .5rem .95rem; }
  .site-shell__header .site-shell__desktop-nav { display: none; }
  .site-shell__header .site-shell__menu-btn { display: grid; }
  .site-shell__actions { gap: .3rem; }
  .site-shell__brand { gap: .35rem; font-size: .95rem; }
  /* Compact navigation controls stay thumb-sized without adding a second row. */
  .site-shell__icon-btn { width: 2.75rem; height: 2.75rem; }
}
@media (max-width: 480px) {
  .site-shell { padding: .5rem .6rem 0; }
  .site-shell__brand span:last-child { font-size: .86rem; }
  .site-shell__header { padding: .45rem .55rem .45rem .85rem; }
  .site-shell__icon-btn { font-size: .92rem; }
}
@media (max-width: 410px) {
  /* Keep all four useful controls visible on 320px phones; the wordmark stays
     available to assistive tech through the link's aria-label. */
  .site-shell__brand { gap: .2rem; }
  .site-shell__brand span:last-child { display: none; }
}
@media (max-width: 768px) {
  .site-shell__companion-slot { display:flex; flex:none; width:2.75rem; height:2.75rem; }
  .site-shell__brand { white-space:nowrap; }
}

/* Keep the artwork flush with the viewport on every breakpoint while the
   navigation keeps its own floating inset. */
.site-shell--home { padding-top: 0; }
.site-shell--home .site-shell__header:not(.is-scrolled) {
  color: #fffdf4;
  text-shadow: 0 1px 6px #0d2d44b3;
  --home-pen: #ffdb80;
}
.site-shell--home .site-shell__footer {
  --home-harbour: #173849;
  width: 100vw; margin: 0 calc(50% - 50vw);
  background: linear-gradient(transparent max(10rem, 19vw), var(--home-harbour) max(10rem, 19vw));
}
html.bs-dark .site-shell--home .site-shell__footer { --home-harbour: #0b1826; }
.site-shell--home .site-shell__footer-inner { box-sizing: border-box; max-width: 68rem; padding: 0 0 1.25rem; border: 0; border-radius: 0; background: transparent; box-shadow: none; backdrop-filter: none; }
.site-shell--home .site-shell__footer-note { font-size: .86rem; color: #c5dadd; border-top: 1px solid #95c1ce40; padding-block: .55rem; }
.site-shell--home .site-shell__footer-note a { color: #eaf7ee; }
@media (max-width: 768px) {
  .site-shell--home .site-shell__footer-inner { padding-inline: 1.65rem; }
}
@media (min-width: 769px) {
  /* Leave the fixed companion and reading tools outside the text columns. */
  .site-shell--home { --home-gutter: calc(var(--bs-dock-edge) + 4.75rem); }
  .site-shell--home :is(.site-shell__main,.site-shell__footer-inner) {
    max-width: min(68rem, calc(100vw - 2 * var(--home-gutter)));
  }
}
@media (max-width: 480px) {
  .site-shell__header { width: calc(100% - 1.2rem); padding-inline: .55rem; }
  .site-shell--home .site-shell__footer-inner { padding-inline: 1.4rem; }
}

@media (prefers-reduced-motion: reduce) {
  .site-shell__header, .site-shell__icon-btn { transition: none; }
  .site-shell__icon-btn:active { transform: none; }
}
html.bs-reduced-motion .site-shell__header,
html.bs-reduced-motion .site-shell__icon-btn { transition: none; }
html.bs-reduced-motion .site-shell__icon-btn:active { transform: none; }
.site-shell__header.is-tucked { pointer-events: none; }
.site-shell__header:focus-within { transform:translateX(-50%); pointer-events:auto; }
.reading-pocket-trigger { position:relative; display:none; }
.reading-pocket-trigger__bag { overflow: visible; filter: drop-shadow(0 2px 2px #14384924); }
.reading-pocket-trigger__flap { transform-origin: 16px 9px; }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion) .reading-pocket-trigger__flap { transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
  html:not(.bs-reduced-motion) .reading-pocket-trigger:is(:hover,:focus-visible,[aria-expanded=true]) .reading-pocket-trigger__flap { transform: scaleY(.6); }
}
.reading-pocket-trigger__count { position:absolute; top:-.1rem; right:-.1rem; min-width:1rem; padding:.05rem .15rem; border-radius:999px; background:#ffcf79; color:#17394a; font-size:.68rem; font-weight:700; line-height:1.1; pointer-events:none; }
.reading-pocket-trigger.is-bump .reading-pocket-trigger__bag { animation:pocket-fed .48s var(--bs-ease-pop); }
@keyframes pocket-fed { 40% { transform:translateY(-3px) rotate(-10deg); } 75% { transform:rotate(6deg); } }
@media (max-width:1180px), (max-height:600px) {
  .site-shell__actions .reading-pocket-trigger { display:grid; width:2.75rem; height:2.75rem; flex:none; }
  .site-shell__actions .site-shell__compass-btn { display:none; }
}
@media (prefers-reduced-motion:reduce) { .reading-pocket-trigger.is-bump .reading-pocket-trigger__bag { animation:none; } }
html.bs-reduced-motion .reading-pocket-trigger.is-bump .reading-pocket-trigger__bag { animation:none; }
</style>
