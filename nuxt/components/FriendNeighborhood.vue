<script setup lang="ts">
import { friendSites } from '../../src/config/friends';

const nuxtApp = useNuxtApp();
const choice = ref<string>(friendSites[0].id);
const ready = ref(false);
const turn = ref(0);
onBeforeMount(() => {
  if (!nuxtApp.isHydrating) return;
  // Only radio state is reactive here; every door stays in the same SSR tree.
  // CSS already follows the native choice while the scripts are still loading.
  const value = document.getElementById('friend-neighborhood')?.querySelector<HTMLInputElement>('input[name="neighbor-window"]:checked')?.value;
  if (friendSites.some((site) => site.id === value)) choice.value = value!;
});
onMounted(() => { ready.value = true; });
</script>

<template>
  <section id="friend-neighborhood" class="neighborhood" aria-labelledby="neighborhood-title">
    <header class="neighborhood__head">
      <div><p class="neighborhood__eyebrow">A SMALL STREET OF GOOD TOOLS</p><h2 id="neighborhood-title">官方资源街</h2><p>亮起一扇窗，直接打开对应的工具或文档。</p></div>
      <span class="neighborhood__street-sign" aria-hidden="true">资源街<br><b>{{ String(friendSites.length).padStart(2, '0') }}</b> 扇窗</span>
    </header>
    <p class="neighborhood__honesty">这里是陪本站成长的官方工具与文档，<br>不是已交换的个人友链。</p>
    <fieldset class="neighborhood__fieldset" :data-neighborhood-ready="ready">
      <legend>挑一扇小窗 <small>选中只预览，拜访才出发</small></legend>
      <div class="neighborhood__windows" :style="{ '--door-row': Math.ceil(friendSites.length / 2) + 1 }">
        <div v-for="(site, index) in friendSites" :key="site.id" class="neighborhood__stop" :class="'neighborhood__stop--' + site.tone" :style="{ '--window-column': index % 2 + 1, '--window-row': Math.floor(index / 2) + 1 }">
          <label class="neighborhood__window">
            <input v-model="choice" type="radio" name="neighbor-window" :value="site.id" :aria-label="site.name" @change="turn++" />
            <span class="neighborhood__address" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}<i>✦</i></span>
            <svg class="neighborhood__house" viewBox="0 0 150 112" fill="none" aria-hidden="true">
              <path d="M15 105c30-4 92-4 120 0" stroke="var(--bs-border-accent)" stroke-width="1.5" stroke-linecap="round" />
              <path d="M32 51h86v50H32z" class="neighborhood__wall" />
              <path v-if="index % 2 === 0" d="m22 52 53-35 53 35Z" class="neighborhood__roof" />
              <path v-else d="M30 31h90l9 22H21z" class="neighborhood__roof" />
              <path d="M106 32V17h8v19M37 61h19v17H37zM94 61h19v17H94z" fill="var(--bs-paper)" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" />
              <path d="M46 61v17m-9-9h19m47-8v17m-9-9h19" stroke="currentColor" stroke-width="1.2" />
              <path d="M62 101V72a13 13 0 0 1 26 0v29" class="neighborhood__lit" />
              <text x="75" y="86" text-anchor="middle" fill="var(--door-ink, currentColor)" font-size="18" font-family="var(--bs-font-hand-rich)">{{ site.mark }}</text>
              <path d="M26 98c-9-3-9-12-7-16 7 0 10 8 7 16Zm99 1c-4-9 2-15 8-14 0 8-2 12-8 14Z" fill="var(--bs-mint)" stroke="currentColor" stroke-width="1.2" />
              <path d="M127 78V68m-4 5h8M18 37v-7m-3 3h6" stroke="var(--bs-accent-ink)" stroke-width="1.2" stroke-linecap="round" />
              <circle cx="70" cy="93" r="1" fill="var(--door-ink, currentColor)" /><circle cx="79" cy="93" r="1" fill="var(--door-ink, currentColor)" /><path d="M73 96q2 2 4 0" stroke="var(--door-ink, currentColor)" stroke-linecap="round" />
            </svg>
            <strong>{{ site.name }}</strong><span class="neighborhood__category">{{ site.category }}</span>
          </label>
          <article class="neighborhood__door">
            <p class="neighborhood__door-top"><span>{{ site.category }}</span><span>官方资源 · 非互链</span></p>
            <h3>{{ site.name }}</h3><p class="neighborhood__description">{{ site.description }}</p>
            <p class="neighborhood__note">{{ site.note }}</p>
            <div class="neighborhood__departure"><span>{{ site.url.replace('https://', '') }}</span><a :href="site.url" target="_blank" rel="noopener noreferrer">拜访 {{ site.name }}<small>（新窗口）</small><span aria-hidden="true">↗</span></a></div>
          </article>
        </div>
      </div>
    </fieldset>
    <span :key="turn" class="neighborhood__ink" :class="{ 'is-fresh': turn > 0 }" aria-hidden="true">✿</span>
    <details class="neighborhood__directory">
      <summary>展开完整地址簿 <span>{{ friendSites.length }} 处<span aria-hidden="true"> ＋</span></span></summary>
      <ul><li v-for="site in friendSites" :key="site.id"><a :href="site.url" target="_blank" rel="noopener noreferrer"><strong>{{ site.name }}</strong><span>{{ site.url.replace('https://', '') }}</span><small>新窗口 ↗</small></a></li></ul>
    </details>
    <p class="neighborhood__foot">没有赶路的任务，只有下一次好奇。<span aria-hidden="true">﹏ ✦ ﹏</span></p>
  </section>
</template>

<style scoped>
.neighborhood { position: relative; min-width: 0; padding: 1.3rem; border: 1px solid var(--bs-border-accent); border-radius: .55rem 1.4rem .7rem 1.1rem; background: radial-gradient(ellipse at 8% 0, var(--bs-tint-mint), transparent 65%), var(--bs-paper-strong); box-shadow: 4px 5px 0 var(--bs-tint-lilac); }
.neighborhood *, .neighborhood *::before, .neighborhood *::after { box-sizing: border-box; }
.neighborhood__head { display: flex; align-items: center; justify-content: space-between; gap: .7rem; }
.neighborhood__eyebrow { margin: 0 0 .35rem; color: var(--bs-ink-body); font: .54rem/1.8 ui-monospace, monospace; letter-spacing: .1em; }
.neighborhood h2 { margin: 0; color: var(--bs-ink); font-size: 1.4rem; letter-spacing: .04em; }
.neighborhood__head p:last-child { margin: .3rem 0 0; color: var(--bs-ink-soft); font-size: .78rem; }
.neighborhood__street-sign { flex: 0 0 auto; padding: .25rem .65rem; border: 1px solid var(--bs-border-accent); border-radius: .2rem .6rem .3rem .4rem; background: var(--bs-tint-yellow); color: var(--bs-accent-ink); text-align: center; font-size: .62rem; line-height: 1.7; transform: rotate(4deg); }
.neighborhood__street-sign b { font: 1.2rem ui-monospace, monospace; }
.neighborhood__honesty { margin: .8rem 0 1rem; padding-left: .7rem; border-left: 2px solid var(--bs-mint); color: var(--bs-ink-soft); font-size: .71rem; line-height: 1.8; }
.neighborhood__fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
.neighborhood__fieldset legend { margin-bottom: .7rem; padding: 0; color: var(--bs-ink-body); font-size: .78rem; }
.neighborhood__fieldset legend small { margin-left: .35rem; color: var(--bs-ink-soft); font-size: .63rem; }
.neighborhood__windows { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .65rem .8rem; min-width: 0; }
.neighborhood__stop { display: contents; --house-accent: var(--bs-pink); --house-tint: var(--bs-tint-pink); }
.neighborhood__stop--mint { --house-accent: var(--bs-mint); --house-tint: var(--bs-tint-mint); }
.neighborhood__stop--lilac { --house-accent: var(--bs-lilac); --house-tint: var(--bs-tint-lilac); }
.neighborhood__stop--yellow { --house-accent: var(--bs-yellow); --house-tint: var(--bs-tint-yellow); }
.neighborhood__window { position: relative; display: grid; justify-items: center; align-content: start; grid-column: var(--window-column); grid-row: var(--window-row); min-width: 0; min-height: 10.7rem; padding: .6rem .45rem .55rem; border: 1px dashed var(--bs-border-accent); border-radius: .65rem .8rem .45rem .75rem; background: var(--bs-surface); color: var(--bs-ink); cursor: pointer; }
.neighborhood__window input { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.neighborhood__window:has(input:checked) { border-style: solid; border-color: var(--bs-accent-ink); background: var(--house-tint); box-shadow: inset 0 -3px 0 var(--house-accent); }
.neighborhood__window:has(input:focus-visible) { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }
.neighborhood__address { display: flex; align-items: center; justify-content: space-between; width: 100%; color: var(--bs-ink-soft); font: .6rem ui-monospace, monospace; }
.neighborhood__address i { font-style: normal; color: var(--bs-accent-ink); opacity: 0; }
.neighborhood__window:has(input:checked) .neighborhood__address i { opacity: 1; }
.neighborhood__house { display: block; width: 8.6rem; max-width: 100%; height: 6.4rem; color: var(--bs-ink-body); }
.neighborhood__wall { fill: var(--bs-paper); stroke: currentColor; stroke-width: 1.4; stroke-linejoin: round; }
.neighborhood__roof { fill: var(--house-accent); stroke: currentColor; stroke-width: 1.4; stroke-linejoin: round; }
.neighborhood__lit { fill: var(--bs-paper-strong); stroke: currentColor; stroke-width: 1.4; transition: fill var(--bs-dur-quick) ease; }
.neighborhood__window:has(input:checked) .neighborhood__lit { fill: var(--bs-yellow); }
.neighborhood__window:has(input:checked) .neighborhood__house { --door-ink: var(--bs-ink-on-accent); }
.neighborhood__window > strong { max-width: 100%; color: var(--bs-ink); font-size: .83rem; font-weight: 600; text-align: center; overflow-wrap: anywhere; }
.neighborhood__category { color: var(--bs-ink-body); font-size: .63rem; }
.neighborhood__door { display: none; grid-column: 1 / -1; grid-row: var(--door-row); min-width: 0; margin-top: .35rem; padding: .85rem 1rem; border: 1px solid var(--bs-border-accent); border-radius: .4rem .8rem .5rem .6rem; background: repeating-linear-gradient(0deg, transparent 0 1.8rem, var(--bs-tint-lilac) 1.8rem calc(1.8rem + 1px)), var(--bs-paper); box-shadow: 3px 4px 0 var(--house-tint); }
.neighborhood__stop:has(input:checked) .neighborhood__door { display: block; }
.neighborhood__door-top { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .25rem .5rem; margin: 0 0 .6rem; color: var(--bs-ink-body); font-size: .63rem; }
.neighborhood h3 { margin: 0; color: var(--bs-ink); font-size: 1.1rem; line-height: 1.5; }
.neighborhood__description { margin: .35rem 0 0; color: var(--bs-ink-body); font-size: .81rem; line-height: 1.85; }
.neighborhood__note { margin: .35rem 0 .8rem; color: var(--bs-ink-soft); font-size: .72rem; line-height: 1.8; }
.neighborhood__departure { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .6rem; padding-top: .6rem; border-top: 1px dashed var(--bs-border-accent); }
.neighborhood__departure > span { min-width: 0; color: var(--bs-ink-soft); font-size: .64rem; overflow-wrap: anywhere; }
.neighborhood__departure a { display: inline-flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: .25rem; min-height: 44px; max-width: 100%; padding: .35rem .6rem; border: 1px solid var(--bs-ink-line); border-radius: .45rem .65rem .4rem .6rem; background: var(--bs-yellow); color: var(--bs-ink-on-accent); font-size: .73rem; text-decoration: none; }
.neighborhood__departure a small { font-size: .6rem; }
.neighborhood__ink { position: absolute; right: .7rem; top: -.75rem; display: grid; place-items: center; width: 2rem; height: 2rem; border: 1px solid var(--bs-border-accent); border-radius: 45% 52% 46% 54%; background: var(--bs-paper); color: var(--bs-accent-ink); font-size: 1.05rem; transform: rotate(12deg); pointer-events: none; }
.neighborhood__ink.is-fresh { animation: neighbor-ink 560ms var(--bs-ease-pop) both; }
@keyframes neighbor-ink { from { opacity: .3; transform: rotate(-12deg) scale(.8); } 65% { opacity: 1; transform: rotate(16deg) scale(1.08); } to { opacity: 1; transform: rotate(12deg) scale(1); } }
.neighborhood__directory { margin-top: 1rem; border-top: 1px dashed var(--bs-border-accent); }
.neighborhood__directory summary { display: flex; align-items: center; justify-content: space-between; gap: .3rem; min-height: 44px; color: var(--bs-ink-body); cursor: pointer; font-size: .74rem; list-style: none; }
.neighborhood__directory summary::-webkit-details-marker { display: none; }
.neighborhood__directory summary > span { color: var(--bs-ink-soft); font-size: .64rem; }
.neighborhood__directory ul { display: grid; gap: .3rem; margin: .2rem 0 .3rem; padding: 0; list-style: none; }
.neighborhood__directory a { display: flex; align-items: baseline; flex-wrap: wrap; gap: .15rem .6rem; min-height: 44px; padding: .4rem .5rem; border: 1px solid var(--bs-border); border-radius: .4rem; background: var(--bs-surface); color: var(--bs-ink-body); text-decoration: none; }
.neighborhood__directory a strong { width: 100%; color: var(--bs-ink); font-size: .76rem; font-weight: 500; }
.neighborhood__directory a span { min-width: 0; color: var(--bs-ink-soft); font-size: .65rem; overflow-wrap: anywhere; }
.neighborhood__directory a small { margin-left: auto; color: var(--bs-ink-body); font-size: .6rem; }
.neighborhood a:hover { text-decoration: underline dotted; text-underline-offset: 4px; }
.neighborhood a:focus-visible, .neighborhood summary:focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }
.neighborhood__foot { margin: 1rem 0 0; color: var(--bs-ink-soft); text-align: center; font-size: .68rem; }
.neighborhood__foot > span { display: block; margin-top: .2rem; color: var(--bs-accent-ink); font-size: .8rem; letter-spacing: .3rem; }
@media (max-width: 420px) { .neighborhood { padding: .95rem .75rem; } .neighborhood__street-sign { display: none; } .neighborhood__eyebrow { font-size: .46rem; letter-spacing: .04em; } .neighborhood__windows { gap: .6rem; } .neighborhood__window { min-height: 9.5rem; padding-inline: .3rem; } .neighborhood__house { height: 5.3rem; } .neighborhood__window > strong { font-size: .73rem; } .neighborhood__door { padding: .75rem; } .neighborhood__fieldset legend small { display: block; margin-left: 0; } }
@media (prefers-reduced-motion: reduce) { .neighborhood__ink.is-fresh { animation: none; } .neighborhood__lit { transition: none; } }
:global(html.bs-reduced-motion .neighborhood__ink.is-fresh), :global(html.bs-motion-paused .neighborhood__ink.is-fresh) { animation: none !important; }
:global(html.bs-reduced-motion .neighborhood__lit), :global(html.bs-motion-paused .neighborhood__lit) { transition: none; }
</style>
