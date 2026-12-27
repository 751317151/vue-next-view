<template>
  <div
    v-if="enabled && visible"
    class="pointer-glow"
    :class="{ 'is-interactive': interactive }"
    :style="{ '--pointer-x': `${position.x}px`, '--pointer-y': `${position.y}px` }"
    aria-hidden="true"
  >
    <span class="pointer-glow__core"></span>
    <span class="pointer-glow__ring"></span>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { onReducedMotionChange, prefersReducedMotion } from '../../utils/motion';

const enabled = ref(false);
const visible = ref(false);
const interactive = ref(false);
const position = reactive({ x: -100, y: -100 });
const POINTER_QUERY = '(any-hover: hover) and (any-pointer: fine)';
const INTERACTIVE_TARGETS = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [role="button"], [role="link"], [role="radio"]';
let pointerMedia: MediaQueryList | undefined;
let stopWatchingMotion: (() => void) | undefined;
let frame = 0;
let pendingX = -100;
let pendingY = -100;
let pendingInteractive = false;

const hidePointer = () => {
  if (frame) window.cancelAnimationFrame(frame);
  frame = 0;
  visible.value = false;
  interactive.value = false;
};

const handlePointerMove = (event: PointerEvent) => {
  // A hybrid device may have both a mouse and a touch screen. The glow belongs
  // to the precise pointer; a finger must not leave a stationary dot behind.
  if (event.pointerType === 'touch') {
    hidePointer();
    return;
  }
  pendingX = event.clientX;
  pendingY = event.clientY;
  pendingInteractive = event.target instanceof Element && Boolean(event.target.closest(INTERACTIVE_TARGETS));
  if (frame) return;
  frame = window.requestAnimationFrame(() => {
    position.x = pendingX;
    position.y = pendingY;
    interactive.value = pendingInteractive;
    visible.value = true;
    frame = 0;
  });
};

const handlePointerOut = (event: PointerEvent) => {
  if (!event.relatedTarget) hidePointer();
};

const syncAvailability = () => {
  const next = Boolean(pointerMedia?.matches) && !prefersReducedMotion() && !document.hidden;
  if (next === enabled.value) return;
  enabled.value = next;
  if (next) {
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerout', handlePointerOut, { passive: true });
  } else {
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerout', handlePointerOut);
    hidePointer();
  }
};

onMounted(() => {
  pointerMedia = window.matchMedia(POINTER_QUERY);
  pointerMedia.addEventListener('change', syncAvailability);
  stopWatchingMotion = onReducedMotionChange(syncAvailability);
  document.addEventListener('visibilitychange', syncAvailability);
  window.addEventListener('blur', hidePointer);
  syncAvailability();
});

onBeforeUnmount(() => {
  stopWatchingMotion?.();
  pointerMedia?.removeEventListener('change', syncAvailability);
  document.removeEventListener('visibilitychange', syncAvailability);
  window.removeEventListener('blur', hidePointer);
  window.removeEventListener('pointermove', handlePointerMove);
  window.removeEventListener('pointerout', handlePointerOut);
  hidePointer();
});
</script>

<style scoped>
.pointer-glow {
  position: fixed;
  inset: 0;
  /* Above page content but below the settings sheet (90) and drawer (95).
     The old 9998 forced every later overlay to out-bid it, and a full-viewport
     layer at that depth also trips automation tooling into reporting an
     occlusion that does not actually block clicks. */
  z-index: 60;
  pointer-events: none;
}

.pointer-glow__core,
.pointer-glow__ring {
  position: absolute;
  top: 0;
  left: 0;
  display: block;
  border-radius: 50%;
  transform: translate3d(var(--pointer-x), var(--pointer-y), 0) translate(-50%, -50%);
}

.pointer-glow__core {
  width: 7px;
  height: 7px;
  background: #ff8fb3;
  box-shadow: 0 0 18px 6px rgba(255, 143, 179, 0.42);
}

.pointer-glow__ring {
  width: 34px;
  height: 34px;
  border: 1px solid rgba(185, 167, 255, 0.62);
  opacity: 0.7;
  transition: width 220ms ease, height 220ms ease, border-color 220ms ease;
}

.pointer-glow.is-interactive .pointer-glow__ring {
  width: 48px;
  height: 48px;
  border-color: rgba(255, 228, 138, 0.8);
}

/* The coastal canvas already paints a trail in the hero. Keep text and
   artwork under the actual pointer clear, especially during selection. */
:global(body.bs-blog .pointer-glow__core) {
  width: 4px;
  height: 4px;
  background: #ffc26a;
  box-shadow: 0 0 8px #efa64080;
}
:global(body.bs-blog .pointer-glow__ring) { border-color: #4196a576; }
:global(body.bs-blog .pointer-glow.is-interactive .pointer-glow__ring) { border-color: #efa640bd; }
:global(.site-shell--home:has(.home-hero.is-running:hover) .pointer-glow:not(.is-interactive)) { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .pointer-glow { display: none; }
}

html.bs-reduced-motion .pointer-glow { display: none; }
</style>
