<template>
  <button
    class="star-toggle"
    :class="{ 'is-collected': collected }"
    type="button"
    :aria-pressed="collected"
    :aria-label="collected ? `把《${item.title}》从星愿瓶取出` : `把《${item.title}》收进星愿瓶`"
    :title="collected ? '已收进星愿瓶' : '收进星愿瓶'"
    @click.prevent.stop="onClick"
  >
    <svg viewBox="-8 -8 16 16" aria-hidden="true" width="27" height="27" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round">
      <path :d="JAR_STAR_PATH" />
    </svg>
  </button>
</template>

<script setup lang="ts">
import { JAR_STAR_PATH, flyStarToJar, useStarJar, type StarItem } from '../composables/useStarJar';

const props = defineProps<{ item: Omit<StarItem, 'savedAt'> }>();

const { has, toggle, hydrate } = useStarJar();
const collected = computed(() => has(props.item.slug));

onMounted(hydrate);

const onClick = (event: MouseEvent) => {
  if (!toggle(props.item)) return;
  // 键盘和触摸都从图案中心起飞，点击热区边缘时星星也不会偏移。
  const rect = (event.currentTarget as HTMLButtonElement).getBoundingClientRect();
  flyStarToJar({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, slug: props.item.slug });
};
</script>

<style scoped>
.star-toggle {
  display: grid;
  place-items: center;
  flex: none;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--bs-ink-soft);
  cursor: pointer;
}
.star-toggle:focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 2px; }
.star-toggle:is(:hover,:focus-visible) svg { fill: var(--bs-tint-yellow); stroke: var(--bs-accent-ink); }
.star-toggle.is-collected svg { fill: #ffdb72; stroke: #60451e; filter: drop-shadow(0 0 3px #ffce6c73); }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion) .star-toggle svg { transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
  html:not(.bs-reduced-motion) .star-toggle:hover svg { transform: translateY(-2px) rotate(-9deg) scale(1.12); }
  html:not(.bs-reduced-motion) .star-toggle.is-collected svg { animation: star-pop var(--bs-dur-mid) var(--bs-ease-pop); }
}
@keyframes star-pop { 0% { transform: scale(.55) rotate(-40deg); } 60% { transform: scale(1.35) rotate(12deg); } }
</style>
