<script setup lang="ts">
import type { PublicGlint } from '../types/public';

const props = defineProps<{ glints: PublicGlint[] }>();
// Keep the contact sheet small; the calendar below retains the whole collection.
const frames = computed(() => [...props.glints]
  .sort((left, right) => right.date.localeCompare(left.date))
  .slice(0, 5));
const nuxtApp = useNuxtApp();
const initialChoice = ref(frames.value[0]?.slug || '');
onBeforeMount(() => {
  if (!nuxtApp.isHydrating) return;
  // A reader can choose a native radio before the entry script arrives.
  // Hydrate its real selection instead of patching it back to the first frame.
  const selected = document.querySelector<HTMLInputElement>('.glint-projector__choice:checked')?.value;
  if (selected && frames.value.some((frame) => frame.slug === selected)) initialChoice.value = selected;
});
const number = (index: number) => String(index + 1).padStart(2, '0');
const destination = (glint: PublicGlint) => glint.path || `/glints/${encodeURIComponent(glint.slug)}`;
</script>

<template>
  <section v-if="frames.length" class="glint-projector" aria-label="最近写下的短记">
    <fieldset class="glint-projector__stage" aria-describedby="glint-projector-help">
      <legend class="glint-projector__sr">选择一条短记</legend>
      <div class="glint-projector__film" :style="{ '--frame-count': frames.length }">
        <template v-for="(glint, index) in frames" :key="glint.slug">
          <input :id="'glint-film-' + (index + 1)" v-model="initialChoice" class="glint-projector__choice" type="radio" name="glint-film" :value="glint.slug" :aria-label="'第 ' + (index + 1) + ' 格：' + glint.date + ' · ' + glint.title">
          <label :for="'glint-film-' + (index + 1)" class="glint-projector__thumb" :title="glint.title">
            <span class="glint-projector__still" aria-hidden="true">
              <img v-if="glint.video" :src="glint.video.poster" alt="" width="160" height="90">
              <img v-else-if="glint.illustration" :src="'/glints-media/' + glint.illustration + '.webp'" alt="" width="160" height="90">
              <span v-else>{{ glint.emoji }}</span>
            </span>
            <span class="glint-projector__thumb-title">{{ glint.title }}</span>
          </label>
          <article class="glint-projector__frame" :aria-labelledby="'glint-film-title-' + (index + 1)">
            <div class="glint-projector__scene">
              <GlintVideo v-if="glint.video" :video="glint.video" :active="initialChoice === glint.slug" />
              <GlintIllustration v-else-if="glint.illustration" :kind="glint.illustration" />
              <div v-else class="glint-projector__fallback" aria-hidden="true">{{ glint.emoji }}</div>
            </div>
            <div class="glint-projector__story">
              <p class="glint-projector__meta"><time :datetime="glint.date">{{ glint.date.replaceAll('-', '.') }}</time><span>{{ number(index) }} / {{ String(frames.length).padStart(2, '0') }}</span></p>
              <h2 :id="'glint-film-title-' + (index + 1)">{{ glint.title }}</h2>
              <p class="glint-projector__excerpt">{{ glint.summary || glint.text }}</p>
              <NuxtLink :to="destination(glint)" class="glint-projector__open">打开这条短记 <span aria-hidden="true">↗</span></NuxtLink>
            </div>
          </article>
        </template>
      </div>
    </fieldset>
    <p class="glint-projector__sr" id="glint-projector-help">轻触胶片选择短记，也可以用方向键切换。</p>
  </section>
</template>

<style scoped>
.glint-projector { margin: 1.4rem 0 clamp(3rem,6vw,5rem); }
.glint-projector * { box-sizing: border-box; }
.glint-projector__stage { min-width: 0; margin: 0; padding: 0; border: 0; }
.glint-projector__film {
  display: grid; position: relative; min-width: 0; grid-template-columns: repeat(var(--frame-count),minmax(0,1fr));
  gap: clamp(1.2rem, 3vw, 2rem) .65rem; padding-bottom: 1.15rem; isolation: isolate;
}
.glint-projector__film::before {
  content: ''; position: absolute; inset: -1rem 0 -1.15rem; grid-area: 2 / 1 / 3 / -1; z-index: -1; border-radius: .18rem;
  background: repeating-linear-gradient(90deg,#f4edcf 0 8px,transparent 8px 17px) .5rem .35rem / calc(100% - 1rem) .34rem no-repeat,
    repeating-linear-gradient(90deg,#f4edcf 0 8px,transparent 8px 17px) .5rem calc(100% - .35rem) / calc(100% - 1rem) .34rem no-repeat, #1b313d;
  box-shadow: 0 .8rem 1rem -.6rem #0e2c424a;
}
.glint-projector__sr, .glint-projector__choice { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.glint-projector__thumb { position: relative; display: grid; grid-row: 2; align-content: center; min-width: 0; min-height: 52px; color: #ebf2e9; cursor: pointer; border: 2px solid transparent; border-radius: .22rem; overflow: hidden; }
.glint-projector__thumb:first-of-type { margin-left: .8rem; }
.glint-projector__thumb:last-of-type { margin-right: .8rem; }
.glint-projector__still { width: 100%; height: clamp(4rem,8vw,5.7rem); display: grid; place-items: center; background: #384e57; font-size: 2rem; overflow: hidden; }
.glint-projector__still img { display: block; width: 100%; height: 100%; object-fit: cover; min-width: 0; min-height: 0; opacity: .76; transition: opacity .35s ease; }
.glint-projector__thumb-title { position: absolute; inset: auto 0 0; padding: 1.4rem .45rem .4rem; color: inherit; background: linear-gradient(transparent, #122432f5); white-space: nowrap; text-overflow: ellipsis; overflow: hidden; font-size: .86rem; }
.glint-projector__choice:checked + .glint-projector__thumb { border-color: #ffd279; color: #fff1c4; }
.glint-projector__thumb:hover .glint-projector__still > *, .glint-projector__choice:checked + .glint-projector__thumb .glint-projector__still > * { opacity: 1; }
.glint-projector__choice:focus-visible + .glint-projector__thumb { outline: 2px solid #fff; outline-offset: 2px; }
.glint-projector__frame { display: grid; grid-template-columns: minmax(0,1.6fr) minmax(0,1fr); align-items: center; grid-area: 1 / 1 / 2 / -1; gap: 5%; min-width: 0; padding-bottom: 1rem; }
.glint-projector__choice:not(:checked) + .glint-projector__thumb + .glint-projector__frame { display: none; }
.glint-projector__scene { min-width: 0; overflow: hidden; border-radius: .25rem; animation: glint-develop .55s ease-out both; background: var(--bs-paper); }
.glint-projector__scene .glint-video { margin: 0; }
.glint-projector__scene :deep(.glint-video__play) { place-items: center; }
.glint-projector__scene :deep(.glint-video__play svg) { width: clamp(2.75rem,5vw,4rem); height: auto; }
.glint-projector__scene :deep(.glint-video :focus-visible) { outline-offset: -4px; outline-color: #ffe29a; }
.glint-projector__fallback { display: grid; place-items: center; aspect-ratio: 16/9; font-size: clamp(3rem,7vw,5.6rem); background: radial-gradient(circle, var(--home-highlight), transparent 50%), var(--home-wash); }
.glint-projector__story { min-width: 0; padding: .3rem .1rem; }
.glint-projector__meta { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .3rem 1rem; margin: 0 0 .95rem; color: var(--bs-ink-soft); font-size: .9rem; font-variant-numeric: tabular-nums; }
.glint-projector__meta span { color: var(--bs-accent-ink); }
.glint-projector__story h2 { margin: 0; color: var(--bs-ink); font-size: clamp(1.5rem,2.6vw,2.1rem); font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; text-wrap: balance; }
.glint-projector__excerpt { margin: .85rem 0; color: var(--bs-ink-body); font-size: 1.1rem; line-height: 1.95; overflow-wrap: anywhere; }
.glint-projector__open { display: inline-flex; align-items: center; gap: .7rem; min-height: 44px; color: var(--bs-link); font-size: 1rem; text-decoration: underline; text-underline-offset: .33em; }
.glint-projector__open > span { transition: transform .2s ease; }
.glint-projector__open:focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }
.glint-projector__open:is(:hover,:focus-visible) > span { transform: translate(2px,-2px); }
@keyframes glint-develop { from { opacity: .42; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@media (max-width: 740px) {
  .glint-projector__film { column-gap: .2rem; }
  .glint-projector__frame { grid-template-columns: 1fr; gap: .9rem; }
  .glint-projector__story { padding-inline: .5rem; }
  .glint-projector__meta { margin-bottom: .55rem; }
  .glint-projector__excerpt { margin: .5rem 0 .25rem; font-size: 1.03rem; }
  .glint-projector__thumb-title { display: none; }
  .glint-projector__still { height: clamp(3rem,13vw,4.5rem); }
  .glint-projector__thumb:first-of-type { margin-left: .34rem; }
  .glint-projector__thumb:last-of-type { margin-right: .34rem; }
}
@media (prefers-reduced-motion: reduce) {
  .glint-projector__scene { animation: none; }
  .glint-projector *, .glint-projector *::before, .glint-projector *::after { transition: none; }
  .glint-projector__open > span { transition: none; }
  .glint-projector__open:is(:hover,:focus-visible) > span { transform: none; }
}
html:is(.bs-reduced-motion,.bs-motion-paused) .glint-projector__scene { animation: none; }
html:is(.bs-reduced-motion,.bs-motion-paused) .glint-projector *,
html:is(.bs-reduced-motion,.bs-motion-paused) .glint-projector *::before,
html:is(.bs-reduced-motion,.bs-motion-paused) .glint-projector *::after { transition: none; }
html:is(.bs-reduced-motion,.bs-motion-paused) .glint-projector__open > span { transform: none; }
</style>
