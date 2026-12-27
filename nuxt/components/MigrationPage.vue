<script setup lang="ts">
withDefaults(defineProps<{
  title: string;
  description?: string;
  showSeal?: boolean;
}>(), {
  description: '',
  showSeal: true,
});
</script>

<template>
  <section class="migration-page">
    <header class="migration-page__head">
      <div class="migration-page__title">
        <h1>{{ title }}</h1>
        <svg v-if="showSeal" viewBox="0 0 125 65" fill="none" aria-hidden="true" class="migration-page__seal">
          <path d="M1 53C28 57 55 22 31 22S35 82 85 32" stroke="var(--bs-link)" stroke-width="1.8" stroke-dasharray="4 4" stroke-linecap="round"/>
          <g class="migration-page__plane" stroke="currentColor" stroke-linejoin="round" stroke-width="2.2">
            <path d="m67 21 54-18-21 44-13-16z" fill="#fff5df" stroke="#234859"/>
            <path d="m85 29-1 14 8-7-5-5 34-28z" fill="#77bccb" stroke="#234859"/>
            <path d="m97 40 9-10-6 13z" fill="#f5a658" stroke="none"/>
          </g>
          <path fill="#edac52" d="m53 5 2 7 6 2-6 2-2 7-3-7-6-2 6-2z"/>
        </svg>
      </div>
      <p v-if="description" class="migration-page__description">{{ description }}</p>
    </header>
    <div class="migration-page__slot"><slot /></div>
  </section>
</template>

<style scoped>
.migration-page { max-width: 54rem; margin: 0 auto; padding: clamp(1rem,3vw,2.6rem) 0 6rem; color: var(--bs-ink-body); }
.migration-page__title { display: flex; gap: clamp(.5rem,2vw,1.5rem); align-items: center; }
.migration-page__seal { width: clamp(4rem,11vw,6.6rem); flex: none; overflow: visible; }
.migration-page__plane { transform-origin: center; transform-box: fill-box; }
.migration-page h1 { margin: 0; color: var(--bs-ink); font: 600 clamp(2rem,4vw,3rem)/1.35 var(--bs-font-hand-rich); letter-spacing: .02em; text-wrap: balance; overflow-wrap: anywhere; }
.migration-page__description { max-width: 37em; margin: .7rem 0 0; color: var(--bs-ink-soft); font-size: 1.05rem; line-height: 1.8; text-wrap: pretty; }
.migration-page__slot { margin-top: clamp(1.5rem,3vw,2.5rem); line-height: 1.85; }
@media (max-width: 600px) { .migration-page { padding-inline: .5rem; } .migration-page__description { font-size: 1rem; } }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-motion-paused,.bs-reduced-motion) .migration-page__plane { animation: paper-flight .95s cubic-bezier(.2,.6,.28,1) both; }
}
@keyframes paper-flight { from { transform: translate(-54px,20px) rotate(16deg); opacity: .1; } 60% { transform: translate(-11px,-4px) rotate(-8deg); } to { transform: none; opacity: 1; } }
</style>
