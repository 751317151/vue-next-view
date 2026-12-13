<template>
  <ClientOnly>
    <!-- No <Transition> wrapper: Vue keeps a leaving node mounted until
         transitionend, and this project's global reduced-motion rules force
         transition-duration to 0.01ms, which can leave the node stuck covering
         the page after the visitor taps a link. A plain v-if plus a mount
         animation is deterministic. -->
    <div v-if="modelValue" class="drawer-scrim" @click.self="close">
        <div
          ref="drawerEl"
          class="drawer"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-title"
          tabindex="-1"
        >
          <span class="drawer__spark drawer__spark--one" aria-hidden="true">✦</span>
          <span class="drawer__spark drawer__spark--two" aria-hidden="true">✧</span>

          <header class="drawer__head">
            <h2 id="drawer-title" class="drawer__brand">🌙 生活倒影</h2>
            <button ref="closeButton" type="button" class="drawer__close" aria-label="关闭菜单" @click="close">×</button>
          </header>

          <div class="drawer__ambient"><AmbientMotionToggle /></div>

          <nav aria-label="移动端导航">
            <ul class="drawer__list">
              <li
                v-for="(item, index) in items"
                :key="item.to"
                :style="{ '--i': index }"
              >
                <NuxtLink :to="item.to" class="drawer__link" :class="{ 'is-navigating': navigatingTo === item.to }" :aria-busy="navigatingTo === item.to || undefined" @click="navigate(item.to, $event)">
                  <span class="drawer__emoji" aria-hidden="true">{{ item.emoji }}</span>
                  <span class="drawer__text">
                    <strong>{{ item.label }}</strong>
                    <small>{{ item.hint }}</small>
                  </span>
                  <span class="drawer__arrow" aria-hidden="true">→</span>
                </NuxtLink>
              </li>
            </ul>
          </nav>

          <footer class="drawer__foot">
            <button type="button" class="drawer__compass" @click="openCompass">
              <span aria-hidden="true">✦</span>
              星海罗盘
              <small>Ctrl K</small>
            </button>
            <button type="button" class="drawer__settings" @click="openSettings">
              <span aria-hidden="true">⚙</span> 主题与设置
            </button>
            <p class="drawer__note">把技术、生活和灵感，写成会发光的小故事。</p>
          </footer>
        </div>
    </div>
  </ClientOnly>
</template>

<script setup lang="ts">
import { useFocusTrap } from '../composables/useFocusTrap';
import { trackSiteSignal } from '../composables/useSiteSignals';
import { drawerDestinations } from '../../src/config/navigation';
import { getResponsiveNavigationReturnTarget } from '../utils/responsive-navigation';

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [boolean]; settings: []; compass: [] }>();

const drawerEl = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);

const items = drawerDestinations;

const restoreFocus = ref(true);
const navigatingTo = ref('');
const route = useRoute();
const router = useRouter();
const close = () => {
  navigatingTo.value = '';
  emit('update:modelValue', false);
};
const openCompass = () => {
  // The compass owns focus after this handoff. Do not let the drawer's trap
  // restore the menu trigger while its lazy panel is still mounting.
  restoreFocus.value = false;
  emit('compass');
  close();
};
const openSettings = () => {
  // Settings is lazy-loaded in the same tick that the drawer closes. Mark the
  // handoff before emitting so the drawer cannot race the new modal's focus.
  restoreFocus.value = false;
  emit('settings');
  close();
};

/**
 * Keep the drawer mounted until the next route is actually ready.
 *
 * On a slow connection, give the visitor feedback while route data is loading.
 * The route watcher closes the panel once navigation lands; a same-route tap
 * closes immediately. Modified clicks keep the current panel untouched.
 */
const navigate = (to: string, event: MouseEvent) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  restoreFocus.value = false;
  if (route.fullPath === to) {
    close();
    return;
  }
  navigatingTo.value = to;
};

watch(() => route.fullPath, () => {
  if (props.modelValue) close();
});

// A cancelled navigation or failed chunk load must leave the link retryable.
const resetNavigation = () => {
  navigatingTo.value = '';
  restoreFocus.value = true;
};
const stopAfterEach = router.afterEach((_to, _from, failure) => {
  if (failure) resetNavigation();
});
const stopOnError = router.onError(resetNavigation);
onBeforeUnmount(() => {
  stopAfterEach();
  stopOnError();
});

const isOpen = computed(() => props.modelValue);
useFocusTrap(isOpen, drawerEl, {
  onEscape: close,
  initialFocus: () => closeButton.value,
  returnFocus: getResponsiveNavigationReturnTarget,
  shouldReturnFocus: () => restoreFocus.value,
});

watch(() => props.modelValue, (open) => {
  if (open) {
    restoreFocus.value = true;
    trackSiteSignal('drawer:open');
  }
});
</script>

<style scoped>
.drawer-scrim { position: fixed; inset: 0; z-index: 95; display: flex; justify-content: flex-end; background: rgba(40, 30, 55, 0.4); backdrop-filter: blur(6px); }

.drawer { position: relative; box-sizing: border-box; display: flex; flex-direction: column; width: min(20rem, 86vw); height: 100%; overflow: auto; padding: 1.2rem 1.2rem 1.6rem; background: var(--bs-paper-strong); box-shadow: -20px 0 60px rgba(45, 32, 64, 0.3); backdrop-filter: blur(24px) saturate(1.1); color: var(--bs-ink); }
.drawer::before { position: absolute; inset: 0 auto 0 0; width: 3px; background: linear-gradient(180deg, var(--bs-pink), var(--bs-peach), var(--bs-lilac), var(--bs-mint)); content: ""; }

.drawer__spark { position: absolute; color: var(--bs-peach); pointer-events: none; }
.drawer__spark--one { top: 5.5rem; right: 1.6rem; font-size: 1rem; animation: drawer-twinkle 3.4s ease-in-out infinite; }
.drawer__spark--two { top: 8.5rem; right: 3.2rem; font-size: .75rem; color: var(--bs-lilac); animation: drawer-twinkle 4.1s ease-in-out infinite .7s; }

.drawer__head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.drawer__brand { margin: 0; font-weight: 700; color: var(--bs-ink); }
.drawer__close { width: 2rem; height: 2rem; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--bs-ink-soft); font-size: 1.3rem; line-height: 1; cursor: pointer; transition: var(--bs-dur-quick) ease; }
.drawer__close:hover { background: rgba(255, 143, 179, 0.18); color: var(--bs-ink); transform: rotate(90deg); }

.drawer__ambient { position: relative; margin-top: 1rem; }
.drawer__list { display: grid; gap: .35rem; margin: .75rem 0 0; padding: 0; list-style: none; }
.drawer__list li { animation: drawer-item-in 380ms cubic-bezier(.2, .9, .3, 1.2) forwards; animation-delay: calc(var(--i) * 45ms + 90ms); opacity: 0; }

.drawer__link { display: grid; grid-template-columns: auto 1fr auto; gap: .75rem; align-items: center; padding: .7rem .8rem; border-radius: 1rem; color: var(--bs-ink); text-decoration: none; transition: var(--bs-dur-quick) var(--bs-ease-pop); }
.drawer__link:hover, .drawer__link:focus-visible { background: var(--bs-surface-soft); transform: translateX(4px); }
.drawer__emoji { display: grid; place-items: center; width: 2.3rem; height: 2.3rem; border-radius: .85rem; background: linear-gradient(150deg, rgba(255, 228, 138, .5), rgba(255, 182, 200, .38)); font-size: 1.05rem; }
.drawer__text { display: grid; gap: .1rem; min-width: 0; }
.drawer__text strong { font-size: .95rem; font-weight: 600; }
.drawer__text small { color: var(--bs-ink-soft); font-size: .74rem; }
.drawer__arrow { color: var(--bs-lilac); opacity: 0; transform: translateX(-4px); transition: var(--bs-dur-quick) ease; }
.drawer__link:hover .drawer__arrow { opacity: 1; transform: translateX(0); }
.drawer__link.is-navigating { background: var(--bs-tint-yellow); pointer-events: none; }
.drawer__link.is-navigating .drawer__arrow { opacity: 1; transform: none; animation: drawer-arrow-spin .9s linear infinite; }
@keyframes drawer-arrow-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .drawer__link.is-navigating .drawer__arrow { animation: none; } }

.drawer__foot { margin-top: auto; padding-top: 1.4rem; }
.drawer__compass { display: inline-flex; align-items: center; justify-content: center; gap: .4rem; width: 100%; margin-bottom: .5rem; padding: .65rem 1rem; border: 1.5px solid var(--bs-ink-line); border-radius: 999px; background: linear-gradient(135deg, var(--bs-yellow), var(--bs-pink)); color: var(--bs-ink-on-accent); font-family: inherit; font-size: .86rem; font-weight: 700; cursor: pointer; box-shadow: var(--bs-sticker-shadow); transition: transform var(--bs-dur-quick) var(--bs-ease-pop); }
.drawer__compass small { padding: .05rem .3rem; border: 1px solid rgba(57, 45, 79, .35); border-radius: .3rem; font-size: .62rem; font-weight: 500; opacity: .72; }
.drawer__compass:hover { transform: translate(-1px, -2px) rotate(-.6deg); }
.drawer__settings { display: inline-flex; align-items: center; gap: .4rem; width: 100%; justify-content: center; padding: .65rem 1rem; border: 1px dashed var(--bs-hairline); border-radius: 999px; background: transparent; color: var(--bs-ink); font-family: inherit; font-size: .86rem; cursor: pointer; transition: var(--bs-dur-quick) ease; }
.drawer__settings:hover { background: var(--bs-surface-soft); border-color: var(--bs-pink); }
.drawer__note { margin: .9rem 0 0; color: var(--bs-ink-soft); font-size: .74rem; line-height: 1.7; }

/* Mount-only entrance: the panel slides in and the scrim fades, with no exit
   animation to wait on. */
.drawer-scrim { animation: drawer-scrim-in var(--bs-dur-base) ease; }
.drawer { animation: drawer-panel-in var(--bs-dur-mid) var(--bs-ease-pop); }

@keyframes drawer-scrim-in { from { opacity: 0; } to { opacity: 1; } }
@keyframes drawer-panel-in { from { transform: translateX(100%); } to { transform: translateX(0); } }

@keyframes drawer-item-in { from { opacity: 0; transform: translateX(14px); } to { opacity: 1; transform: translateX(0); } }
@keyframes drawer-twinkle { 0%, 100% { opacity: .3; transform: scale(.8) rotate(0); } 50% { opacity: 1; transform: scale(1.2) rotate(18deg); } }

@media (prefers-reduced-motion: reduce) {
  .drawer, .drawer-scrim, .drawer__link, .drawer__close, .drawer__compass { transition: none; animation: none; }
  .drawer__spark { animation: none; }
  .drawer__list li { animation: none; opacity: 1; }
}
</style>
