<script setup lang="ts">
import { navigationGroups, siteDestinations } from '../../src/config/navigation';
import { navigationLocation } from '../../src/utils/navigation-location';

const route = useRoute();
const location = computed(() => navigationLocation(route.path));
const home = computed(() => route.path === '/');
const mapOpen = ref(true);
const mapHydrated = ref(false);
onBeforeMount(() => {
  const existing = document.getElementById('walking-route-map');
  if (existing) mapOpen.value = existing.hasAttribute('open');
});
onMounted(() => { mapHydrated.value = true; });
const mapLabel = computed(() => mapHydrated.value
  ? mapOpen.value ? '三条纸路已展开' : '三条纸路已收好'
  : '三条纸路已展开');
const adoptMapState = (event: Event) => {
  mapOpen.value = (event.currentTarget as HTMLDetailsElement).open;
};
const lanes = navigationGroups.map((group) => ({
  ...group,
  destinations: siteDestinations.filter((item) => item.group === group.id),
}));
</script>

<template>
  <nav class="station" :class="{ 'station--home': home }" aria-label="页脚导航">
    <div v-if="!home" class="station__heading">
      <div>
        <p class="station__eyebrow">BLACKSTAR · LITTLE WANDER</p>
        <h2 id="walking-station-title">散步车站</h2>
        <p class="station__intro">页面翻到这里，可以从下面选下一站。</p>
      </div>
      <div class="station__train" aria-hidden="true">
        <span class="station__engine"><i class="station__mochi">• ᴗ •<b class="station__hand">ノ</b></i><b>✦</b></span>
        <span class="station__carriage station__carriage--pink"><i>♡</i></span>
        <span class="station__carriage station__carriage--mint"><i>✉</i></span>
        <span class="station__rail"></span>
      </div>
    </div>

    <p v-if="!home" class="station__location"><span aria-hidden="true">⌖</span> 此刻停靠 · {{ location.label }}</p>
    <!-- Adopt a native early fold before Vue compares the boolean attribute.
         Open by default keeps every existing footer route visible. -->
    <details id="walking-route-map" class="station__map" :open="mapOpen" @toggle="adoptMapState">
      <summary>
        <span v-if="!home" class="station__fold-mark" aria-hidden="true">⌑</span>
        <span class="station__fold-label">{{ home ? '下一站，去哪儿？' : mapLabel }}</span>
        <span class="station__fold-hint" aria-hidden="true"><i class="station__when-open">收起</i><i class="station__when-closed">展开</i><template v-if="!home">地图</template> <b>⌃</b></span>
      </summary>
      <div class="station__routes">
        <section v-for="lane in lanes" :key="lane.id" class="station__lane" :class="'station__lane--' + lane.tone" :aria-labelledby="'station-lane-' + lane.id">
          <header class="station__lane-head">
            <span v-if="!home" class="station__lane-mark" aria-hidden="true">{{ lane.mark }}</span>
            <div><h3 :id="'station-lane-' + lane.id">{{ lane.title }}</h3><p v-if="!home">{{ lane.note }}</p></div>
          </header>
          <ul>
            <li v-for="item in lane.destinations" :key="item.id">
              <NuxtLink
                :to="item.to"
                :aria-label="item.label"
                :aria-describedby="'station-note-' + item.id"
                :aria-current="location.destinationId === item.id ? location.exact ? 'page' : 'location' : undefined"
              >
                <span v-if="!home" class="station__stop" aria-hidden="true"></span>
                <span class="station__destination"><strong>{{ item.label }}</strong><small :id="'station-note-' + item.id">{{ item.hint }}</small></span>
                <span v-if="!home" class="station__arrow" aria-hidden="true">{{ location.destinationId === item.id ? '✦' : '↗' }}</span>
              </NuxtLink>
            </li>
          </ul>
        </section>
      </div>
    </details>
    <p v-if="!home" class="station__signoff">不赶末班车，随时欢迎你回来。<span aria-hidden="true">✧</span></p>
  </nav>
</template>

<style scoped>
.station { margin: 1.35rem 0 1rem; padding-top: 1.25rem; border-top: 1px dashed var(--bs-border-accent); color: var(--bs-ink-body); }
.station *, .station *::before, .station *::after { box-sizing: border-box; }
.station__heading { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.station__eyebrow { margin: 0 0 .25rem; font-size: .6rem; font-weight: 700; letter-spacing: .13em; }
.station h2 { margin: 0; color: var(--bs-ink); font-size: 1.35rem; }
.station__intro { margin: .3rem 0 0; font-size: .8rem; line-height: 1.8; }
.station__location { display: flex; align-items: baseline; gap: .35rem; width: fit-content; max-width: 100%; margin: .9rem 0 .6rem; padding: .3rem .65rem; border: 1px solid var(--bs-border-accent); border-radius: .35rem .65rem .45rem .6rem; background: var(--bs-tint-yellow); font-size: .73rem; overflow-wrap: anywhere; }
.station__location > span { flex: none; }
.station__train { position: relative; flex: none; display: flex; align-items: flex-end; gap: .4rem; width: 11.75rem; height: 4.6rem; padding: 0 .3rem .6rem; color: var(--bs-ink-body); }
.station__engine, .station__carriage { position: relative; display: grid; place-items: center; width: 3.4rem; height: 2.1rem; border: 1.5px solid var(--bs-ink-line); border-radius: .5rem .85rem .3rem .35rem; background: var(--bs-tint-yellow); }
.station__engine { z-index: 1; width: 3.7rem; border-radius: .5rem 1.25rem .35rem .35rem; }
.station__engine > b { font-size: .8rem; font-weight: 400; }
.station__carriage { width: 2.9rem; height: 1.65rem; border-radius: .3rem .3rem .55rem .55rem; }
.station__carriage--pink { background: var(--bs-tint-pink); }
.station__carriage--mint { background: var(--bs-tint-mint, rgba(158, 230, 208, .18)); }
.station__carriage i { font-size: .9rem; font-style: normal; }
.station__carriage::before { position: absolute; left: -.5rem; bottom: .3rem; width: .5rem; border-top: 1.5px solid var(--bs-ink-line); content: ''; }
.station__engine::after, .station__carriage::after { position: absolute; left: .35rem; right: .35rem; bottom: -.35rem; height: .55rem; border-left: .55rem solid var(--bs-ink-body); border-right: .55rem solid var(--bs-ink-body); border-radius: .3rem; content: ''; }
.station__mochi { position: absolute; left: .25rem; top: -1.25rem; display: grid; place-content: center; width: 2.5rem; height: 1.45rem; border: 1.2px solid var(--bs-ink-line); border-radius: 55% 55% 35% 35%; background: var(--bs-surface-strong); font-size: .7rem; font-style: normal; white-space: nowrap; }
.station__hand { position: absolute; top: -.2rem; right: -.35rem; display: block; font-size: 1.1rem; font-weight: 400; transform-origin: bottom left; }
.station:hover .station__hand, .station:focus-within .station__hand { animation: station-wave 680ms var(--bs-ease-soft); }
.station__rail { position: absolute; left: 0; right: 0; bottom: .1rem; height: .2rem; border-block: 1px solid var(--bs-border-accent); }
.station__map > summary { display: flex; align-items: center; gap: .45rem; min-height: 2.75rem; border-radius: .4rem; color: var(--bs-ink-body); font-size: .76rem; cursor: pointer; list-style: none; }
.station__map > summary::-webkit-details-marker { display: none; }
.station__fold-mark { font-size: 1.2rem; }
.station__fold-hint { display: inline-flex; flex: none; align-items: center; gap: .2rem; margin-left: auto; font-size: .68rem; }
.station__fold-hint i { font-style: normal; }
.station__fold-hint b { display: inline-block; font-size: .95rem; font-weight: 400; transition: transform var(--bs-dur-quick) var(--bs-ease-soft); }
.station__map:not([open]) .station__fold-hint b { transform: rotate(180deg); }
.station__when-open, .station__map[open] .station__when-closed { display: none; }
.station__map[open] .station__when-open { display: inline; }
.station__routes { display: grid; grid-template-columns: 1.1fr 1fr 1fr; gap: 1.3rem; padding: 1rem .25rem .4rem; }
.station__map[open] .station__routes { animation: station-unfold 320ms var(--bs-ease-soft); }
.station__lane { --lane-tint: var(--bs-tint-lilac); min-width: 0; }
.station__lane--pink { --lane-tint: var(--bs-tint-pink); }
.station__lane--mint { --lane-tint: var(--bs-tint-mint, rgba(158, 230, 208, .18)); }
.station__lane-head { display: flex; align-items: center; gap: .55rem; }
.station__lane-mark { display: grid; flex: none; place-items: center; width: 2rem; height: 2rem; border: 1px solid var(--bs-border-accent); border-radius: 45% 55% 48% 52%; background: var(--lane-tint); color: var(--bs-ink-body); font-size: .7rem; transform: rotate(-6deg); }
.station__lane--pink .station__lane-mark { transform: rotate(7deg); }
.station h3 { margin: 0; color: var(--bs-ink); font-size: .88rem; line-height: 1.5; }
.station__lane-head p { margin: .12rem 0 0; font-size: .67rem; line-height: 1.6; }
.station__lane ul { position: relative; display: grid; gap: .15rem; margin: .6rem 0 0; padding: 0; list-style: none; }
.station__lane ul::before { position: absolute; top: 1.15rem; bottom: 1.2rem; left: .97rem; border-left: 1px dashed var(--bs-border-accent); content: ''; pointer-events: none; }
.station__lane a { position: relative; display: grid; grid-template-columns: 1.8rem minmax(0, 1fr) 1rem; align-items: center; gap: .2rem; min-height: 3.4rem; padding: .3rem .4rem .3rem .1rem; border-radius: .5rem; color: var(--bs-ink-body); text-decoration: none; transition: background-color var(--bs-dur-quick) ease; }
.station__stop { z-index: 1; justify-self: center; width: .45rem; height: .45rem; border: 1.2px solid var(--bs-ink-body); border-radius: 50%; background: var(--bs-surface-strong); }
.station__destination { min-width: 0; }
.station__destination strong { display: block; color: var(--bs-ink); font-size: .82rem; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
.station__destination small { display: block; margin-top: .15rem; font-size: .67rem; line-height: 1.65; overflow-wrap: anywhere; }
.station__arrow { color: var(--bs-ink-body); font-size: .85rem; opacity: 0; transform: translateX(-3px); transition: transform var(--bs-dur-quick) var(--bs-ease-soft), opacity var(--bs-dur-quick) ease; }
.station__lane a:hover, .station__lane a:focus-visible, .station__lane a[aria-current] { background: var(--lane-tint); }
.station__lane a:hover .station__arrow, .station__lane a:focus-visible .station__arrow, .station__lane a[aria-current] .station__arrow { opacity: 1; transform: none; }
.station__lane a[aria-current] .station__stop { background: var(--bs-ink-body); }
.station :is(a, summary):focus-visible { outline: 2px solid var(--bs-ink-body); outline-offset: 3px; }
.station__signoff { margin: .9rem 0 0; font-size: .72rem; line-height: 1.8; text-align: center; }
.station__signoff span { margin-left: .4rem; }
@keyframes station-wave { 20%, 65% { transform: rotate(22deg); } 40%, 85% { transform: rotate(-12deg); } }
@keyframes station-unfold { from { opacity: .4; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
@media (max-width: 760px) {
  .station__routes { grid-template-columns: 1fr; gap: 1rem; }
  .station__lane { padding-bottom: .85rem; border-bottom: 1px dashed var(--bs-border-accent); }
  .station__lane:last-child { padding-bottom: 0; border: 0; }
  .station__lane ul { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .station__lane ul::before { display: none; }
}
@media (max-width: 480px) {
  .station__heading { align-items: flex-start; gap: .35rem; }
  .station__heading > div:first-child { min-width: 0; }
  .station__train { width: 5.5rem; height: 4rem; margin-top: .6rem; padding-left: .1rem; }
  .station__carriage--mint { display: none; }
  .station__engine { width: 2.8rem; }
  .station__carriage { width: 1.8rem; }
  .station__eyebrow { max-width: 10rem; font-size: .55rem; line-height: 1.7; }
  .station h2 { font-size: 1.2rem; }
  .station__intro { font-size: .73rem; }
  .station__fold-hint { font-size: .62rem; }
  .station__map > summary { flex-wrap: wrap; column-gap: .3rem; font-size: .72rem; }
  .station__lane ul { grid-template-columns: 1fr; }
  .station__lane ul::before { display: block; }
}
.station--home {
  --bs-ink: #fff5d9; --bs-ink-body: #e5f3f2; --bs-link: #d6ebeb;
  margin: 0; padding: .6rem 0 1.9rem; border: none;
}
.station--home .station__map > summary { font-size: 1.5rem; color: var(--bs-ink); letter-spacing: .08em; }
.station--home .station__fold-hint { font-size: .89rem; color: var(--bs-link); }
.station--home .station__routes { grid-template-columns: 1fr 1fr .92fr; padding: 1.6rem 0 .25rem; gap: 2rem; }
.station--home .station__lane { padding: 0; border: none; }
.station--home .station__lane h3 { font-size: 1.07rem; font-weight: 500; color: #ffda90; }
.station--home .station__lane h3::before { content: '✦'; margin-right: .5em; font-size: .8em; }
.station--home .station__lane ul { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); align-items: center; gap: 0 .5rem; margin: .45rem 0 0; }
.station--home .station__lane:last-child ul { grid-template-columns: .65fr 1fr 1.75fr; }
.station--home .station__lane ul::before { display: none; }
.station--home .station__lane a { display: inline-flex; align-items: center; min-width: 44px; min-height: 44px; padding: 0; background: none; color: var(--bs-link); }
.station--home .station__lane a:is(:hover,:focus-visible,[aria-current]) { text-decoration: underline; text-underline-offset: .3em; }
.station--home :is(a,summary):focus-visible { outline: 2px solid #ffdc92; outline-offset: 3px; }
.station--home .station__lane strong { font-size: .95rem; font-weight: 400; color: inherit; }
.station--home .station__lane small { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (max-width: 960px) {
  .station--home .station__routes { grid-template-columns: 1fr; gap: 1rem; padding-top: 1rem; }
  .station--home .station__lane ul { display: flex; flex-wrap: wrap; gap: 0 1.2rem; }
}
@media (max-width: 530px) {
  .station--home .station__lane ul { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 0 .45rem; }
  .station--home .station__lane:last-child ul { grid-template-columns: .63fr 1fr 1.7fr; }
  .station--home .station__lane strong { font-size: .88rem; }
  .station--home .station__map > summary { font-size: 1.25rem; }
}
@media (prefers-reduced-motion: reduce) {
  .station *, .station *::before, .station *::after { animation: none !important; transition: none !important; }
}
:global(html.bs-reduced-motion .station *), :global(html.bs-reduced-motion .station *::before), :global(html.bs-reduced-motion .station *::after),
:global(html.bs-motion-paused .station *), :global(html.bs-motion-paused .station *::before), :global(html.bs-motion-paused .station *::after) { animation: none !important; transition: none !important; }
</style>
