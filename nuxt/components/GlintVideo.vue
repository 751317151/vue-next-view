<script setup lang="ts">
import type { PublicGlint } from '../types/public';

const props = withDefaults(defineProps<{ video: NonNullable<PublicGlint['video']>; active?: boolean }>(), { active: true });

const player = ref<HTMLVideoElement>();
const showPoster = ref(false);
const failed = ref(false);
watch(() => props.active, (active) => {
  if (!active) player.value?.pause();
});

// Keep the native player if playback or keyboard navigation began before hydration.
onMounted(() => {
  const clip = player.value;
  failed.value = Boolean(clip?.error);
  showPoster.value = Boolean(clip?.paused && !failed.value && !clip.currentTime && document.activeElement !== clip);
});

const play = async () => {
  const clip = player.value;
  if (!clip) return;
  showPoster.value = false;
  if (failed.value) {
    failed.value = false;
    clip.load();
  }
  // Start within the activation event. Policy rejections keep native controls,
  // while media errors below expose a separate way to reload the source.
  void clip.play().catch(() => {});
  await nextTick();
  clip.focus({ preventScroll: true });
};
</script>

<template>
  <div class="glint-video">
    <video
      ref="player"
      :src="video.src"
      :poster="video.poster"
      :aria-label="'无声短片。' + video.description"
      :aria-hidden="showPoster || undefined"
      :controls="!showPoster"
      preload="none"
      playsinline
      muted
      width="1280"
      height="720"
      @play="showPoster = false"
      @error="failed = true; showPoster = false"
      @playing="failed = false"
    >{{ video.description }}</video>
    <button v-if="showPoster" class="glint-video__play" type="button" :aria-label="'播放无声短片。' + video.description" @click="play">
      <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
        <circle cx="22" cy="22" r="21" fill="#fffdf6" />
        <path d="M18 14 31 22 18 30Z" fill="#172e38" />
      </svg>
    </button>
    <div v-if="failed" class="glint-video__error">
      <span role="status">短片暂时无法播放。</span>
      <button type="button" @click="play">重新播放</button>
    </div>
  </div>
</template>

<style scoped>
.glint-video { position: relative; margin-top: 1rem; }
video { display: block; width: 100%; height: auto; aspect-ratio: 16 / 9; object-fit: contain; background: #172e38; border-radius: .3rem; }
button { background: transparent; border: 0; cursor: pointer; }
.glint-video__play { position: absolute; inset: 0; display: grid; place-items: end start; padding: .8rem; }
.glint-video__error { display: flex; align-items: center; flex-wrap: wrap; gap: 0 .6rem; font-size: .9rem; color: var(--bs-ink-body); }
.glint-video__error button { min-height: 44px; padding: 0; font: inherit; color: var(--bs-link-strong); text-decoration: underline; text-underline-offset: .2em; }
svg { filter: drop-shadow(0 2px 6px #112f425c); }
:is(button,video):focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) svg { transition: transform .24s ease; }
  html:not(.bs-reduced-motion,.bs-motion-paused) button:is(:hover,:focus-visible) svg { transform: scale(1.1); }
}
</style>
