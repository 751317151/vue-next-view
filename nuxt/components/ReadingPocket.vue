<template>
  <!-- Slots stay mounted while closed: the original tools move here once,
       keeping their collections, event ownership and animation targets. -->
  <div v-show="active" class="reading-pocket-scrim" :class="{ 'is-open': active }" @click.self="close">
    <section ref="panel" class="reading-pocket" role="dialog" :aria-modal="active ? 'true' : undefined" aria-label="随身口袋" tabindex="-1">
      <header class="reading-pocket__head">
        <div><p>一起带在身边的喜欢</p><h2>随身口袋 <span aria-hidden="true">✧</span></h2></div>
        <button ref="closeButton" class="reading-pocket__close" type="button" aria-label="收起随身口袋" @click="close">×</button>
      </header>
      <div class="reading-pocket__body">
        <p class="reading-pocket__intro">一颗星、一句话，都替你收好。</p>
        <div class="reading-pocket__objects">
          <div id="reading-pocket-stars" class="reading-pocket__slot"></div>
          <div id="reading-pocket-excerpts" class="reading-pocket__slot"></div>
        </div>
        <p class="reading-pocket__note">点开瓶子或小册子，看看一路拾到的喜欢。<br>收藏和摘抄只留在这台设备上。</p>
      </div>
      <footer class="reading-pocket__foot">
        <div id="reading-pocket-jump" class="reading-pocket__slot"></div>
        <NuxtLink to="/desk" @click="leaveForDesk"><span aria-hidden="true">✎</span> 去我的书桌</NuxtLink>
        <button class="reading-pocket__compass" type="button" @click="emit('compass')"><span aria-hidden="true">⌖</span> 星海罗盘 <small>搜索文章、短记或页面 ↗</small></button>
      </footer>
    </section>
  </div>
</template>

<script setup lang="ts">
import { useFocusTrap } from '../composables/useFocusTrap';
import { useReadingPocket } from '../composables/useReadingPocket';

const emit = defineEmits<{ compass: [] }>();
const { compact, open, restoreFocus } = useReadingPocket();
const active = computed(() => compact.value && open.value);
const panel = ref<HTMLElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
const close = () => { open.value = false; };
const leaveForDesk = (event: MouseEvent) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  restoreFocus.value = false;
  close();
};
const route = useRoute();
watch(() => route.fullPath, () => { restoreFocus.value = false; close(); });
useFocusTrap(active, panel, {
  onEscape: close,
  initialFocus: () => closeButton.value,
  returnFocus: () => document.querySelector<HTMLElement>('.reading-pocket-trigger'),
  shouldReturnFocus: () => restoreFocus.value,
});
</script>

<style scoped>
.reading-pocket-scrim { position:fixed; inset:0; z-index:88; display:grid; place-items:center; padding:max(.75rem,env(safe-area-inset-top)) max(.75rem,env(safe-area-inset-right)) max(.75rem,env(safe-area-inset-bottom)) max(.75rem,env(safe-area-inset-left)); background:rgba(40,30,55,.43); backdrop-filter:blur(6px); }
.reading-pocket { box-sizing:border-box; display:flex; flex-direction:column; width:min(29rem,100%); max-height:calc(100vh - 1.5rem); max-height:calc(100dvh - max(.75rem,env(safe-area-inset-top)) - max(.75rem,env(safe-area-inset-bottom))); border:1px solid var(--bs-border); border-radius:1.45rem 1.45rem 1.8rem 1.8rem; background:var(--bs-paper-strong); color:var(--bs-ink); box-shadow:var(--bs-shadow); overflow:hidden; }
.is-open .reading-pocket { animation:pocket-unfold var(--bs-dur-mid) var(--bs-ease-pop); transform-origin:75% 0; }
.reading-pocket__head { position:relative; display:flex; flex:none; align-items:center; justify-content:space-between; gap:.6rem; padding:.85rem 1rem .7rem; border-bottom:1px dashed var(--bs-border); background:linear-gradient(135deg,var(--bs-tint-yellow),var(--bs-tint-pink)); }
.reading-pocket__head::before { position:absolute; inset:.28rem .8rem auto; height:2px; background:repeating-linear-gradient(90deg,var(--bs-border) 0 4px,transparent 4px 8px); content:''; }
.reading-pocket__head p { margin:0 0 .12rem; color:var(--bs-ink-muted); font-size:.7rem; letter-spacing:.09em; }
.reading-pocket h2 { margin:0; font-size:1.15rem; }
.reading-pocket h2 span { color:var(--bs-accent-strong); }
.reading-pocket__close { display:grid; place-items:center; flex:none; width:2.75rem; height:2.75rem; padding:0; border:1px solid var(--bs-border); border-radius:50%; background:var(--bs-surface-strong); color:var(--bs-ink); font:inherit; font-size:1.25rem; cursor:pointer; }
.reading-pocket__body { min-height:0; padding:.75rem 1rem; overflow:auto; overscroll-behavior:contain; scrollbar-gutter:stable; }
.reading-pocket__intro { margin:0 0 .8rem; color:var(--bs-ink-body); font-size:.83rem; }
.reading-pocket__objects { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:.75rem; align-items:start; }
.reading-pocket__slot { display:contents; }
.reading-pocket__note { margin:.8rem 0 .1rem; color:var(--bs-ink-muted); font-size:.73rem; line-height:1.8; }
.reading-pocket__foot { display:grid; flex:none; grid-template-columns:repeat(2,minmax(0,1fr)); align-items:stretch; gap:.45rem; padding:.65rem 1rem max(.8rem,env(safe-area-inset-bottom)); border-top:1px dashed var(--bs-border); background:var(--bs-surface-soft); }
.reading-pocket__foot > a, .reading-pocket__compass { display:flex; align-items:center; justify-content:center; gap:.4rem; min-height:2.75rem; padding:.3rem .5rem; border:1px solid var(--bs-border); border-radius:.8rem; background:var(--bs-surface-strong); color:var(--bs-link); font:inherit; font-size:.78rem; text-decoration:none; cursor:pointer; }
.reading-pocket__compass { grid-column:1/-1; border-style:dashed; }
.reading-pocket__foot:not(:has(.to-top)) > a { grid-column:1/-1; }
.reading-pocket__compass small { color:var(--bs-ink-muted); font-size:.7rem; }
.reading-pocket button:focus-visible, .reading-pocket a:focus-visible { outline:3px solid var(--bs-lilac); outline-offset:2px; }
@keyframes pocket-unfold { from { opacity:0; transform:translateY(-.65rem) rotate(-1.4deg) scale(.96); } to { opacity:1; transform:none; } }
@media (max-height:440px) { .reading-pocket__head { padding:.45rem .8rem; } .reading-pocket__head p { display:none; } .reading-pocket__foot { padding:.45rem .8rem; } .reading-pocket__body { padding:.65rem .8rem; } }
@media (prefers-reduced-motion:reduce) { .is-open .reading-pocket { animation:none; } }
html.bs-reduced-motion .is-open .reading-pocket { animation:none; }
</style>
