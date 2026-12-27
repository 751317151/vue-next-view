<script setup lang="ts">
import type { PublicGlint } from '../types/public';

defineProps<{ kind: NonNullable<PublicGlint['illustration']> }>();
const descriptions = {
  window: '窗外的帆船缓缓驶过，小鱼杯里升起热气。',
  fridge: '冰箱的草莓磁贴下压着一张便签，写着“记得给自己买点甜的”。',
  library: '图书馆的雨窗边，绿灯照着一本摊开的书。',
  cat: '树影下的橘猫趴在台阶上，尾巴轻轻摆动。',
};
const drawing = ref<SVGSVGElement>();
const visible = ref(false);
let inView = false;
const updateVisibility = () => { visible.value = inView && !document.hidden; };
let observer: IntersectionObserver | undefined;
onMounted(() => {
  if (!drawing.value) return;
  document.addEventListener('visibilitychange', updateVisibility);
  if (!('IntersectionObserver' in window)) {
    inView = true;
    updateVisibility();
    return;
  }
  observer = new IntersectionObserver(([entry]) => {
    inView = Boolean(entry?.isIntersecting);
    updateVisibility();
  });
  observer.observe(drawing.value);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  document.removeEventListener('visibilitychange', updateVisibility);
});
</script>

<template>
  <svg ref="drawing" class="glint-drawing" :class="{ 'is-visible': visible }" :data-scene="kind"
    role="img" :aria-label="descriptions[kind]" viewBox="0 0 640 360" focusable="false">
    <GlintWindow v-if="kind === 'window'" />
    <GlintFridge v-else-if="kind === 'fridge'" />
    <GlintLibrary v-else-if="kind === 'library'" />
    <GlintCat v-else-if="kind === 'cat'" />
  </svg>
</template>

<style scoped>
.glint-drawing { display: block; width: 100%; aspect-ratio: 16/9; overflow: hidden; isolation: isolate; }
.glint-drawing:not(.is-visible) :deep(*) { animation-play-state: paused; }
html:is(.bs-reduced-motion,.bs-motion-paused) .glint-drawing :deep(*) { animation: none; }
@media (prefers-reduced-motion: reduce) { .glint-drawing :deep(*) { animation: none; } }
</style>
