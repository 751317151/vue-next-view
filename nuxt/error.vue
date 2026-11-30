<script setup lang="ts">
import { siteConfig } from '../src/config/site';
import { MAX_SEARCH_LENGTH } from '../src/utils/search';
import { getRecoveryCopy, getRecoveryStatus, getSafeRecoveryPath } from './utils/error-recovery';
const props = defineProps<{ error: { status?: number; statusCode?: number } }>();
const status = computed(() => getRecoveryStatus(props.error));
const copy = computed(() => getRecoveryCopy(status.value));
const ready = ref(false);
const cheered = ref(false);
const previousPath = ref('');
const main = ref<HTMLElement | null>(null);
useHead(() => ({
  htmlAttrs: { lang: siteConfig.locale },
  title: [status.value, copy.value.title, siteConfig.name].join(' · '),
  titleTemplate: null,
  meta: [{ name: 'robots', content: 'noindex, nofollow' }, { name: 'description', content: copy.value.hint }],
}));
onMounted(() => {
  ready.value = true;
  previousPath.value = getSafeRecoveryPath(window.history.state?.back, window.location.href);
  main.value?.focus({ preventScroll: true });
});
// Reload clears Nuxt's fatal-error state and retries the exact current URL.
const retry = () => { if (ready.value) window.location.reload(); };
</script>

<template>
  <main id="main-content" ref="main" class="recovery-page" tabindex="-1">
    <header class="recovery-heading">
      <p>BLACKSTAR · 星间来信</p><strong>迷路星星收容所</strong><span aria-hidden="true">✦ · · · ✧</span>
    </header>
    <div class="recovery-paper" :class="{ 'is-cheered': cheered }">
      <aside class="recovery-companion" aria-label="陪你歇一会儿的小星星">
        <span class="recovery-ticket">临时停靠 · {{ status }}</span>
        <LostSprite :cheered="cheered" />
        <p class="recovery-note">先歇一会儿，再一起找路。</p>
        <button type="button" class="recovery-cheer" :aria-pressed="cheered" :disabled="!ready" @click="cheered = !cheered">给小星星一点鼓励</button>
        <p class="recovery-reply" role="status" aria-live="polite">{{ cheered ? '收到鼓励啦。路还没修好，但有你在，就没那么慌张。' : '它把一盏小灯留给你，慢慢来就好。' }}</p>
        <span class="recovery-stamp" aria-hidden="true">{{ cheered ? '温暖已签收' : '小灯常亮' }}</span>
      </aside>
      <section class="recovery-directions" aria-labelledby="recovery-title">
        <p class="recovery-kicker">寻路便笺 / {{ status }}</p>
        <h1 id="recovery-title">{{ copy.title }}</h1>
        <p class="recovery-hint">{{ copy.hint }}</p>
        <div class="recovery-actions">
          <a href="/" class="recovery-button recovery-button--home">回到首页 <span aria-hidden="true">↗</span></a>
          <button v-if="copy.retry" type="button" class="recovery-button" :disabled="!ready" @click="retry">再试一次</button>
          <a v-if="previousPath" :href="previousPath" class="recovery-previous">回到刚才那一页</a>
        </div>
        <!-- Native exits work even when application JavaScript fails. -->
        <form action="/search" method="get" class="recovery-search" role="search">
          <label for="recovery-query">记得一点线索吗</label>
          <p id="recovery-search-hint">一个词、一点灵感，都可以试试。</p>
          <div class="recovery-search-row">
            <input id="recovery-query" type="search" name="q" :maxlength="MAX_SEARCH_LENGTH" placeholder="找一篇故事…" aria-describedby="recovery-search-hint" />
            <button type="submit">出发寻星 <span aria-hidden="true">→</span></button>
          </div>
        </form>
        <nav class="recovery-paths" aria-label="还可以去这些地方">
          <a href="/archive"><span aria-hidden="true">01 /</span> 翻翻故事归档 <span aria-hidden="true">↗</span></a>
          <a href="/glints"><span aria-hidden="true">02 /</span> 看看小小微光 <span aria-hidden="true">↗</span></a>
        </nav>
      </section>
    </div>
    <p class="recovery-footer">走错一小段路，也可以遇见一点温柔。</p>
  </main>
</template>

<style scoped>
.recovery-page { box-sizing: border-box; width: min(100%, 64rem); min-height: 100svh; margin-inline: auto; padding: clamp(1.5rem, 5vh, 4rem) clamp(1rem, 4vw, 2.5rem) 2rem; color: var(--bs-ink); font-family: var(--bs-font-hand-rich); }
.recovery-page:focus { outline: none; }
.recovery-heading { position: relative; padding: 0 .4rem 1.4rem; }
.recovery-heading p { margin: 0 0 .35rem; color: var(--bs-ink-soft); font-size: .75rem; letter-spacing: .15em; }
.recovery-heading strong { font-size: 1.2rem; }
.recovery-heading > span { position: absolute; right: .4rem; bottom: 1.4rem; color: var(--bs-link); letter-spacing: .15em; }
.recovery-paper { display: grid; grid-template-columns: minmax(0, .85fr) minmax(0, 1.4fr); border: 1.5px solid var(--bs-ink-faint); border-radius: 1.1rem 2.2rem 1.1rem 1.1rem; background: var(--bs-paper); box-shadow: 7px 9px 0 var(--bs-tint-lilac), var(--bs-shadow-soft); }
.recovery-companion { position: relative; display: flex; flex-direction: column; align-items: center; padding: 2rem 1.4rem 3.5rem; border-right: 1px dashed var(--bs-ink-faint); border-radius: 1.1rem 0 0 1.1rem; background: radial-gradient(circle at 50% 40%, var(--bs-tint-yellow), transparent 72%), var(--bs-tint-lilac); text-align: center; }
.recovery-ticket { align-self: flex-start; margin-bottom: 2.3rem; padding: .3rem .6rem; border: 1px solid var(--bs-ink-faint); border-radius: .25rem; font-size: .8rem; transform: rotate(-4deg); }
.recovery-note { margin: .4rem 0 1rem; font-size: 1rem; line-height: 1.7; }
.recovery-cheer { min-height: 44px; padding: .55rem .9rem; border: 1px solid var(--bs-ink-faint); border-radius: 999px; background: var(--bs-surface); color: var(--bs-ink); font: inherit; cursor: pointer; transition: transform var(--bs-dur-quick) var(--bs-ease-pop), background var(--bs-dur-quick); }
.recovery-cheer[aria-pressed="true"] { background: var(--bs-mint); color: var(--bs-ink-on-accent); }
.recovery-reply { min-height: 5.1em; max-width: 15rem; margin: .9rem 0 0; color: var(--bs-ink-soft); font-size: .9rem; line-height: 1.7; }
.recovery-stamp { position: absolute; bottom: 1.4rem; right: 1rem; padding: .25rem .55rem; border: 2px solid currentColor; border-radius: .35rem; color: var(--bs-link); font-size: .8rem; transform: rotate(-9deg); }
.is-cheered .recovery-stamp { animation: recovery-stamp var(--bs-dur-mid) var(--bs-ease-pop) both; }
.recovery-directions { min-width: 0; padding: clamp(1.4rem, 4vw, 2.5rem); }
.recovery-kicker { margin: 0 0 .7rem; color: var(--bs-ink-soft); font-size: .8rem; letter-spacing: .1em; }
h1 { margin: 0; font-size: clamp(1.5rem, 3.2vw, 2.1rem); line-height: 1.5; text-wrap: balance; }
.recovery-hint { margin: .85rem 0 0; color: var(--bs-ink-body); font-size: 1rem; line-height: 1.9; }
.recovery-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; margin-top: 1.4rem; }
.recovery-button { display: inline-flex; align-items: center; justify-content: center; gap: 1rem; min-height: 44px; box-sizing: border-box; padding: .6rem 1rem; border: 1.5px solid var(--bs-ink-faint); border-radius: .7rem; background: var(--bs-surface); color: var(--bs-ink); text-decoration: none; font: inherit; font-weight: 700; cursor: pointer; transition: transform var(--bs-dur-quick) var(--bs-ease-pop); }
.recovery-button--home { border-color: var(--bs-ink-on-accent); background: var(--bs-yellow); color: var(--bs-ink-on-accent); box-shadow: 3px 3px 0 var(--bs-ink-on-accent); }
.recovery-previous { display: inline-flex; align-items: center; min-height: 44px; color: var(--bs-link); text-underline-offset: .25em; }
.recovery-search { margin-top: 1.6rem; padding-top: 1.3rem; border-top: 1px dashed var(--bs-ink-faint); }
.recovery-search label { display: block; font-weight: 700; }
.recovery-search p { margin: .35rem 0 .8rem; color: var(--bs-ink-soft); font-size: .9rem; line-height: 1.6; }
.recovery-search-row { display: flex; gap: .6rem; }
.recovery-search input { min-width: 0; width: 100%; min-height: 48px; padding: .65rem .8rem; border: 1.5px solid var(--bs-ink-faint); border-radius: .65rem; background: var(--bs-surface); color: var(--bs-ink); font: inherit; font-size: 1rem; }
.recovery-search input::placeholder { color: var(--bs-ink-soft); opacity: 1; }
.recovery-search button { flex-shrink: 0; min-height: 48px; padding: .65rem .85rem; border: 1.5px solid var(--bs-ink-faint); border-radius: .65rem; background: var(--bs-tint-lilac); color: var(--bs-ink); font: inherit; font-weight: 700; cursor: pointer; transition: transform var(--bs-dur-quick) var(--bs-ease-pop); }
.recovery-paths { display: grid; gap: .25rem; margin-top: 1.1rem; }
.recovery-paths a { display: flex; align-items: center; gap: .7rem; min-height: 44px; color: var(--bs-ink-body); text-decoration-thickness: 1px; text-underline-offset: .3em; }
.recovery-paths a > span:first-child { color: var(--bs-ink-soft); font-size: .8rem; }
.recovery-paths a > span:last-child { margin-left: auto; color: var(--bs-link); }
.recovery-footer { margin: 1.4rem 0 0; text-align: center; color: var(--bs-ink-soft); font-size: .85rem; line-height: 1.8; }
a:focus-visible, button:focus-visible, input:focus-visible { outline: 3px solid var(--bs-link); outline-offset: 4px; }
button:disabled { opacity: .5; cursor: default; }
@media (hover: hover) { .recovery-button:hover, .recovery-search button:hover, .recovery-cheer:not(:disabled):hover { transform: translateY(-2px); } .recovery-paths a:hover { color: var(--bs-link); } }
@keyframes recovery-stamp { from { opacity: .3; transform: rotate(-18deg) scale(1.3); } to { opacity: 1; transform: rotate(-9deg) scale(1); } }
@media (max-width: 620px) {
  .recovery-paper { grid-template-columns: minmax(0, 1fr); }
  .recovery-companion { padding: 1.1rem 1rem 2.8rem; border-right: none; border-bottom: 1px dashed var(--bs-ink-faint); border-radius: 1.1rem 2.2rem 0 0; }
  .recovery-ticket { margin-bottom: .7rem; }
  .recovery-companion :deep(.lost-sprite) { margin-bottom: .3rem; }
  .recovery-note { margin-block: .2rem .5rem; }
  .recovery-reply { min-height: 3.4em; max-width: 20rem; margin-top: .5rem; }
  .recovery-stamp { bottom: .7rem; }
  .recovery-directions { padding: 1.3rem 1.1rem; }
  .recovery-search-row { flex-wrap: wrap; }
  .recovery-search button { width: 100%; }
  .recovery-heading > span { display: none; }
}
:global(.bs-reduced-motion .recovery-page *), :global(.bs-reduced-motion .recovery-page *::before), :global(.bs-reduced-motion .recovery-page *::after) { animation: none !important; transition: none !important; }
@media (prefers-reduced-motion: reduce) { .recovery-page *, .recovery-page *::before, .recovery-page *::after { animation: none !important; transition: none !important; } }
</style>
