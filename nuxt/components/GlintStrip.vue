<script setup lang="ts">
import type { PublicGlint } from '../types/public';
import { prefersReducedMotion } from '../utils/motion';
import { linkedGlintSlug } from '../utils/glint-hash';

const props = withDefaults(defineProps<{
  glints: PublicGlint[];
  /** 首页只露出最近几张，站内页展示全部。 */
  limit?: number;
}>(), {
  limit: 3,
});

const openedSlug = ref('');
let pendingHashSlug = '';
const route = useRoute();
const visible = computed(() => props.glints.slice(0, props.limit));

// Mount only on demand. Keep the paused frame through the height transition
// so that closing a video note does not drop the next note by a whole frame.
const videoFolds = ref(new Set<string>());
watch(openedSlug, (slug) => {
  if (slug && visible.value.some((note) => note.slug === slug && note.video)) videoFolds.value.add(slug);
});
// The CSS state follows inert even when an opening animation is reversed in
// the same frame. A cancelled transition must never hide a reopened paper.
const settleFold = async (slug: string, opening: boolean) => {
  const body = document.getElementById(slug)?.querySelector('.glint__body');
  if (!body) return;
  if (!opening) body.querySelector('video')?.pause();
  const transitions = body.getAnimations();
  if (transitions.length) await Promise.allSettled(transitions.map((animation) => animation.finished));
  if (!body.isConnected || body.getAnimations().some((animation) => animation.playState === 'running')) return;
  if (opening) scrollLinkedGlint(slug);
  else if (openedSlug.value !== slug) videoFolds.value.delete(slug);
};
watch(openedSlug, (current, previous) => {
  if (previous) void settleFold(previous, false);
  if (current) void settleFold(current, true);
}, { flush: 'post' });

const toggle = (slug: string) => {
  pendingHashSlug = '';
  openedSlug.value = openedSlug.value === slug ? '' : slug;
};
const scrollLinkedGlint = (slug: string) => {
  if (pendingHashSlug !== slug || openedSlug.value !== slug) return;
  pendingHashSlug = '';
  document.getElementById(slug)?.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
};

/**
 * 微光条目本身就是锚点：从 RSS、llms.txt 或别人分享的链接进来时，
 * 直接展开对应的一条并滚到视野中间，而不是让读者自己在长列表里找。
 */
const openFromHash = () => {
  if (typeof window === 'undefined') return;
  const slug = linkedGlintSlug(window.location.hash, visible.value);
  if (!slug) { pendingHashSlug = ''; return; }

  pendingHashSlug = slug;
  if (openedSlug.value === slug) {
    void nextTick(() => scrollLinkedGlint(slug));
    return;
  }
  openedSlug.value = slug;
  // The fold changes the card height. Position a shared link after it opens,
  // using the final geometry rather than the collapsed paper's header.
};

onMounted(openFromHash);
// Vue Router can change a fragment with pushState, without native hashchange.
// Scoped watchers cover those links and dispose automatically with the strip.
watch([() => route.hash, visible], openFromHash, { flush: 'post' });

/** 日期只显示「11 月 18 日」：年份在微光这种短记录里是噪音。 */
const dayLabel = (value: string) => {
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  return `${Number(match[1])} 月 ${Number(match[2])} 日`;
};
</script>

<template>
  <div v-if="visible.length" class="glint-strip">
    <article
      v-for="(glint, index) in visible"
      :key="glint.id"
      :id="glint.slug"
      class="glint"
      :class="{ 'is-open': openedSlug === glint.slug }"
      :style="{ '--glint-tilt': `${((index % 3) - 1) * 0.5}deg`, '--glint-i': index }"
    >
      <span class="glint__head">
        <button
          type="button"
          class="glint__toggle-hit"
          :aria-expanded="openedSlug === glint.slug"
          :aria-controls="`glint-body-${glint.id}`"
          @click="toggle(glint.slug)"
        >
          <span class="glint__stamp" aria-hidden="true">{{ glint.emoji }}</span>
          <span class="glint__copy">
            <time class="glint__date" :datetime="glint.date">{{ dayLabel(glint.date) }}</time>
            <strong>{{ glint.title }}</strong>
            <span class="glint__summary">{{ glint.summary || glint.text }}</span>
          </span>
          <span class="glint__toggle" aria-hidden="true"></span>
        </button>
        <NuxtLink :to="glint.path || `/glints/${encodeURIComponent(glint.slug)}`" class="glint__open-page">单独看这条 ↗</NuxtLink>
      </span>
      <div :id="`glint-body-${glint.id}`" class="glint__body" :inert="openedSlug !== glint.slug">
        <div class="glint__body-clip">
          <div class="glint__body-content">
            <div v-html="glint.html"></div>
            <GlintVideo v-if="glint.video && videoFolds.has(glint.slug)" :video="glint.video" />
            <NuxtLink :to="glint.path || `/glints/${encodeURIComponent(glint.slug)}`" class="glint__permalink">
              这条短记 <span aria-hidden="true">→</span>
            </NuxtLink>
          </div>
        </div>
      </div>
    </article>
  </div>
</template>

<style scoped>
.glint-strip { display: grid; gap: .55rem; }

/* 一条条横向展开的纸带：左端是日期邮戳，右侧可展开全文。
   和常见的等宽卡片网格区分开，也更像手账里贴上去的小条。 */
.glint {
  position: relative;
  scroll-margin-top: 6rem;
  border: 1px solid var(--bs-border);
  border-left: 3px solid var(--bs-peach);
  border-radius: .35rem 1rem 1rem .35rem;
  background: var(--bs-surface);
  transform: rotate(var(--glint-tilt));
  transition: transform var(--bs-dur-base) var(--bs-ease-pop), box-shadow var(--bs-dur-base) ease, background var(--bs-dur-base) ease;
}
.glint:nth-child(3n + 2) { border-left-color: var(--bs-mint); }
.glint:nth-child(3n + 3) { border-left-color: var(--bs-lilac); }
.glint:hover { background: var(--bs-surface-strong); box-shadow: var(--bs-shadow-soft); transform: rotate(0) translateX(2px); }
.glint.is-open { background: var(--bs-surface-strong); box-shadow: var(--bs-shadow-soft); transform: rotate(0); }

.glint__head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: .35rem;
  align-items: stretch;
  padding: .18rem .35rem .18rem .18rem;
}
.glint__toggle-hit {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: .7rem;
  align-items: center;
  min-width: 0;
  padding: .62rem .8rem .62rem .7rem;
  border: 0;
  border-radius: inherit;
  background: transparent;
  color: inherit;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}
.glint__toggle-hit:focus-visible { outline: 3px solid rgba(185, 167, 255, .7); outline-offset: 2px; }
.glint__open-page { display: inline-flex; align-items: center; justify-content: center; align-self: center; min-height: 44px; box-sizing: border-box; padding: .25rem .6rem; border-radius: 999px; color: var(--bs-ink-muted); font-size: .65rem; text-decoration: none; white-space: nowrap; transition: color var(--bs-dur-quick) ease, background var(--bs-dur-quick) ease; }
.glint__open-page:hover { background: var(--bs-tint-yellow); color: var(--bs-accent-ink); }
.glint__open-page:focus-visible { outline: 3px solid rgba(185, 167, 255, .7); outline-offset: 2px; }

.glint__stamp {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  flex: 0 0 auto;
  border: 1px dashed var(--bs-border-accent);
  border-radius: 50%;
  background: var(--bs-paper-strong);
  font-size: .95rem;
  line-height: 1;
  transition: transform var(--bs-dur-mid) var(--bs-ease-soft), background var(--bs-dur-mid) ease;
}
.glint.is-open .glint__stamp { background: var(--bs-tint-yellow); transform: rotate(-9deg); }

.glint__copy { display: grid; gap: .05rem; min-width: 0; }
.glint__date { color: var(--bs-accent-ink); font-size: .66rem; letter-spacing: .08em; }
.glint__copy strong { overflow: hidden; color: var(--bs-ink); font-size: .9rem; font-weight: 600; line-height: 1.5; text-overflow: ellipsis; white-space: nowrap; }
.glint__summary { overflow: hidden; color: var(--bs-ink-soft); font-size: .78rem; line-height: 1.6; text-overflow: ellipsis; white-space: nowrap; }
.glint__toggle { position: relative; display: block; width: 1.4rem; height: 1.4rem; border: 1px dashed var(--bs-border-accent); border-radius: 50%; color: var(--bs-accent-ink); transition: background var(--bs-dur-quick) ease, border-color var(--bs-dur-quick) ease; }
.glint__toggle::before, .glint__toggle::after { position: absolute; inset: 50% auto auto 50%; width: .55rem; height: 1px; background: currentColor; content: ""; transform: translate(-50%, -50%); }
.glint__toggle::after { transform: translate(-50%, -50%) rotate(90deg); transition: transform var(--bs-dur-mid) var(--bs-ease-glide); }
.glint.is-open .glint__toggle { border-style: solid; background: var(--bs-tint-yellow); }
.glint.is-open .glint__toggle::after { transform: translate(-50%, -50%) rotate(0); }
.glint__toggle-hit:hover .glint__toggle { border-color: var(--bs-accent-ink); background: var(--bs-tint-yellow); }

.glint__body {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  visibility: hidden;
  transition: grid-template-rows var(--bs-dur-mid) var(--bs-ease-glide), opacity var(--bs-dur-base) ease, visibility 0s var(--bs-dur-mid);
  color: var(--bs-ink-body);
  font-size: .86rem;
  line-height: 1.9;
}
.glint__body-clip { min-height: 0; overflow: hidden; }
.glint__body-content { position: relative; padding: .75rem 1rem 1rem 3.45rem; overflow-wrap: anywhere; }
.glint__body-content::before { position: absolute; inset: 0 1rem auto 3.45rem; border-top: 1px dashed var(--bs-border-accent); content: ""; }
.glint__body:not([inert]) { grid-template-rows: 1fr; opacity: 1; visibility: visible; transition-delay: 0s; }
.glint__body-content { transition: transform var(--bs-dur-mid) var(--bs-ease-glide); }
.glint__body[inert] .glint__body-content { transform: translateY(-.45rem); }
.glint__body :deep(p) { margin: 0 0 .55rem; }
.glint__body :deep(p:last-child) { margin-bottom: 0; }

.glint__permalink {
  display: inline-flex;
  gap: .3rem;
  align-items: center;
  min-height: 44px;
  box-sizing: border-box;
  margin-top: .45rem;
  padding: .22rem .58rem;
  border: 1px dashed var(--bs-border-accent);
  border-radius: 999px;
  background: var(--bs-tint-yellow);
  color: var(--bs-accent-ink);
  font-size: .72rem;
  font-weight: 600;
  text-decoration: none;
  transition: transform var(--bs-dur-quick) var(--bs-ease-pop), background var(--bs-dur-quick) ease;
}
.glint__permalink span { transition: transform var(--bs-dur-quick) ease; }
.glint__permalink:hover { background: var(--bs-tint-pink); transform: translateY(-2px) rotate(-.6deg); }
.glint__permalink:hover span { transform: translateX(3px); }
.glint__permalink:focus-visible { outline: 3px solid rgba(185, 167, 255, .7); outline-offset: 2px; }

@media (max-width: 560px) {
  .glint__head { grid-template-columns: minmax(0, 1fr); padding-right: .18rem; }
  .glint__open-page { justify-self: end; margin: -.15rem .35rem .3rem 0; }
  .glint__summary { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .glint__body-content { padding-left: .9rem; }
  .glint__body-content::before { left: .9rem; }
}
@media (prefers-reduced-motion: reduce) {
  .glint, .glint__stamp, .glint__toggle, .glint__toggle::after { transition: none; }
  .glint__body, .glint__body-content { transition: none; }
  .glint__permalink, .glint__permalink span, .glint__open-page { transition: none; }
}
html.bs-reduced-motion .glint,
html.bs-reduced-motion .glint__stamp,
html.bs-reduced-motion .glint__toggle,
html.bs-reduced-motion .glint__toggle::after,
html.bs-reduced-motion .glint__body,
html.bs-reduced-motion .glint__body-content { transition: none; }
html.bs-reduced-motion .glint__permalink,
html.bs-reduced-motion .glint__permalink span,
html.bs-reduced-motion .glint__open-page { transition: none; }
</style>
