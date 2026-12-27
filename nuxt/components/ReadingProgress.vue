<template>
  <div v-if="ready" class="reading-progress" aria-hidden="true">
    <span class="reading-progress__fill" :style="{ transform: `scaleX(${progress})` }"></span>
    <b
      v-if="progress > 0.02"
      class="reading-progress__star"
      :style="{ left: `${Math.round(progress * 100)}%` }"
    >✦</b>
  </div>
</template>

<script setup lang="ts">
const ready = ref(false);
const progress = ref(0);
let frame = 0;

const update = () => {
  const doc = document.documentElement;
  const max = doc.scrollHeight - window.innerHeight;
  progress.value = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
};

const onScroll = () => {
  if (frame) return;
  frame = window.requestAnimationFrame(() => {
    update();
    frame = 0;
  });
};

onMounted(() => {
  ready.value = true;
  update();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
});

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll);
  window.removeEventListener('resize', onScroll);
  if (frame) window.cancelAnimationFrame(frame);
});
</script>

<style scoped>
.reading-progress {
  position: fixed;
  top: 0;
  right: 0;
  left: 0;
  z-index: 60;
  height: 3px;
  pointer-events: none;
}

.reading-progress__fill {
  display: block;
  height: 100%;
  border-radius: 0 999px 999px 0;
  background: linear-gradient(90deg, #34788e, #78c3c6 73%, #efae64);
  transform-origin: 0 50%;
  transition: transform 80ms linear;
}

.reading-progress__star {
  position: absolute;
  top: 5px;
  font-size: 0.95rem;
  line-height: 1;
  color: #efae64;
  filter: drop-shadow(0 1px 3px #b16d3244);
  transform: translate(-50%, -58%);
  animation: reading-star-wiggle 1.8s ease-in-out infinite;
}

@keyframes reading-star-wiggle {
  0%, 100% { transform: translate(-50%, -58%) rotate(-10deg) scale(1); }
  50% { transform: translate(-50%, -58%) rotate(16deg) scale(1.18); }
}

@media (prefers-reduced-motion: reduce) {
  .reading-progress__star { animation: none; }
  .reading-progress__fill { transition: none; }
}
</style>
