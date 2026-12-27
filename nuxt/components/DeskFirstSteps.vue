<script setup lang="ts">
const props = defineProps<{
  shelf: 'trail' | 'stars' | 'excerpts';
}>();

const emit = defineEmits<{ choose: [shelf: 'trail' | 'stars' | 'excerpts'] }>();

const STEPS = [
  {
    shelf: 'trail',
    title: '先翻开一篇文章',
    text: '书签会停在上次读到的地方。',
    note: '读几行就会自动记下',
    action: '去挑一篇',
    to: '/archive',
  },
  {
    shelf: 'stars',
    title: '把喜欢的文章收进瓶子',
    text: '点一下文章标题旁的星星，下次来这里找它。',
    note: '收进星愿瓶',
    action: '按方向找文章',
    to: '/explore',
  },
  {
    shelf: 'excerpts',
    title: '留下一句喜欢的话',
    text: '在正文里选中它，点「夹进摘抄本」，句子就留下来了。',
    note: '选中正文就能夹',
    action: '翻一篇文章',
    to: '/archive',
  },
] as const;

const active = computed(() => STEPS.find((step) => step.shelf === props.shelf) || STEPS[0]!);
</script>

<template>
  <div class="first-steps">
    <div class="first-steps__copy">
      <h2>{{ active.title }}</h2>
      <p class="first-steps__text">{{ active.text }}</p>
      <NuxtLink :to="active.to" class="first-steps__action">
        {{ active.action }} <span aria-hidden="true">→</span>
      </NuxtLink>
    </div>

    <ol class="first-steps__track" aria-label="点亮书桌的三步">
      <li v-for="(step, index) in STEPS" :key="step.shelf">
        <button
          type="button"
          class="first-steps__dot"
          :class="{ 'is-active': step.shelf === shelf }"
          :aria-pressed="step.shelf === shelf"
          :aria-label="step.title"
          @click="emit('choose', step.shelf)"
        >
          <span class="first-steps__number" aria-hidden="true">0{{ index + 1 }}</span>
          <span class="first-steps__dot-label">{{ step.note }}</span>
        </button>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.first-steps { display: grid; grid-template-columns: minmax(0,1.35fr) minmax(13rem,1fr); gap: 1.5rem; align-items: center; padding: clamp(1.4rem,4vw,3rem) 0; }
.first-steps__copy h2 { margin: 0; color: var(--bs-ink); font-size: clamp(1.32rem,2.1vw,1.65rem); line-height: 1.5; }
.first-steps__text { margin: .65rem 0; color: var(--bs-ink-soft); font-size: 1.03rem; line-height: 1.9; }
.first-steps__action { display: inline-flex; align-items: center; gap: .65rem; min-height: 44px; color: var(--bs-link-strong); text-underline-offset: .38em; }
.first-steps__action span { transition: transform var(--bs-dur-quick) ease; }
.first-steps__action:hover span { transform: translateX(4px); }
.first-steps__track { display: grid; margin: 0; padding: 0; list-style: none; }
.first-steps__dot { display: flex; align-items: center; gap: 1rem; min-height: 44px; width: 100%; padding: .4rem 0; background: transparent; border: 0; border-bottom: 1px dotted var(--bs-border-accent); color: var(--bs-ink-soft); font: inherit; font-size: .94rem; cursor: pointer; }
.first-steps__number { font-size: 1.14rem; font-style: italic; color: var(--bs-accent-ink); }
.first-steps__dot.is-active { font-weight: 700; color: var(--bs-ink); }
.first-steps__dot.is-active .first-steps__dot-label { background: linear-gradient(transparent 65%,var(--bs-tint-yellow) 65%); }
.first-steps__dot:hover { color: var(--bs-link); }
.first-steps :is(button,a):focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }
@media (max-width: 640px) { .first-steps { grid-template-columns: 1fr; gap: .9rem; padding-block: 1rem .2rem; } }
@media (prefers-reduced-motion: reduce) { .first-steps__action span { transition: none; } }
html.bs-reduced-motion .first-steps__action span, html.bs-motion-paused .first-steps__action span { transition: none; }
</style>
