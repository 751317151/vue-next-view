<script setup lang="ts">
defineProps<{ compact?: boolean }>();

const { ambientMotion, setAmbientMotion } = useAppearance();
const paused = computed(() => ambientMotion.value === 'paused');
const toggle = () => setAmbientMotion(paused.value ? 'on' : 'paused');
</script>

<template>
  <button
    type="button"
    class="ambient-toggle"
    :class="{ 'ambient-toggle--compact': compact }"
    aria-label="暂停环境动效"
    :aria-pressed="paused"
    :title="paused ? '恢复环境动效' : '暂停环境动效'"
    @click="toggle"
  >
    <span class="ambient-toggle__icon" aria-hidden="true"><i></i><span>{{ paused ? 'Ⅱ' : '✦' }}</span></span>
    <span class="ambient-toggle__copy">
      <strong>{{ paused ? '动效已暂停' : '环境动效' }}</strong>
      <small v-if="!compact">{{ paused ? '让星尘与轨道歇一会儿' : '星尘与轨道，随心启停' }}</small>
    </span>
    <span v-if="!compact" class="ambient-toggle__state" aria-hidden="true">{{ paused ? '恢复' : '暂停' }}</span>
  </button>
</template>

<style scoped>
.ambient-toggle { box-sizing: border-box; display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: .6rem; width: 100%; min-height: 44px; padding: .65rem .7rem; border: 1px dashed var(--bs-border-accent); border-radius: .7rem 1.1rem .8rem 1rem; background: var(--bs-surface-soft); color: var(--bs-ink); font: inherit; text-align: left; cursor: pointer; transition: transform var(--bs-dur-quick) var(--bs-ease-pop), background var(--bs-dur-quick) ease, border-color var(--bs-dur-quick) ease; }
.ambient-toggle:hover { border-color: var(--bs-pink); background: var(--bs-tint-pink); transform: translateY(-2px); }
.ambient-toggle:focus-visible { outline: 3px solid var(--bs-lilac); outline-offset: 3px; }
.ambient-toggle[aria-pressed='true'] { border-color: var(--bs-pink); background: var(--bs-tint-pink); }
.ambient-toggle__icon { position: relative; display: grid; place-items: center; width: 2rem; height: 2rem; color: var(--bs-accent-ink); }
.ambient-toggle__icon i { position: absolute; inset: 0; border: 1px dashed currentColor; border-radius: 50%; opacity: .55; transform: rotate(-25deg) scaleY(.65); }
.ambient-toggle__icon > span { font-size: 1.1rem; }
.ambient-toggle__copy { display: grid; gap: .12rem; min-width: 0; }
.ambient-toggle__copy strong { font-size: .84rem; font-weight: 600; line-height: 1.4; }
.ambient-toggle__copy small { color: var(--bs-ink-soft); font-size: .67rem; line-height: 1.5; overflow-wrap: anywhere; }
.ambient-toggle__state { padding: .18rem .4rem; border: 1px solid var(--bs-hairline); border-radius: 999px; background: var(--bs-paper); color: var(--bs-accent-ink); font-size: .66rem; white-space: nowrap; }
.ambient-toggle--compact { display: inline-flex; gap: .3rem; width: auto; padding: .35rem .6rem; border-radius: 999px; color: var(--bs-ink-soft); }
.ambient-toggle--compact .ambient-toggle__icon { width: 1rem; height: 1rem; }
.ambient-toggle--compact .ambient-toggle__icon i { display: none; }
.ambient-toggle--compact .ambient-toggle__icon > span { font-size: .85rem; }
.ambient-toggle--compact .ambient-toggle__copy strong { font-size: .72rem; font-weight: 400; white-space: nowrap; }
@media (prefers-reduced-motion: reduce) { .ambient-toggle { transition: none; } .ambient-toggle:hover { transform: none; } }
html.bs-reduced-motion .ambient-toggle { transition: none; }
html.bs-reduced-motion .ambient-toggle:hover { transform: none; }
</style>
