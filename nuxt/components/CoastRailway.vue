<script setup lang="ts">
const shore = ref<SVGSVGElement | null>(null);
const passing = ref(false);
let observer: IntersectionObserver | undefined;
let inView = false;
const update = () => { passing.value = inView && !document.hidden; };
onMounted(() => {
  if (!shore.value || !('IntersectionObserver' in window)) return;
  observer = new IntersectionObserver(([entry]) => { inView = Boolean(entry?.isIntersecting); update(); });
  observer.observe(shore.value);
  document.addEventListener('visibilitychange', update);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  document.removeEventListener('visibilitychange', update);
});
</script>

<template>
  <svg ref="shore" class="coast-rail" :class="{ 'is-passing': passing }" preserveAspectRatio="xMidYMax slice" viewBox="0 0 1600 308" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="rail-sky" x2="0" y2="1">
        <stop stop-color="var(--bs-page-bottom)" />
        <stop offset=".55" stop-color="var(--rail-cloud)" />
        <stop offset="1" stop-color="var(--rail-sun)" />
      </linearGradient>
      <linearGradient id="rail-sea" x2="0" y2="1">
        <stop stop-color="var(--rail-water)" />
        <stop offset="1" stop-color="#397689" />
      </linearGradient>
      <pattern id="rail-waves" width="180" height="28" patternUnits="userSpaceOnUse">
        <path d="M0 9h26m18 11h31m11-4h8m38-9h29m8 14h11M62 4h18m24 22h54" stroke="#e4ffff" stroke-width="1.6" stroke-linecap="round" opacity=".55" />
        <path d="M18 14h45m38-4h33m-9 12h33M4 24h19" stroke="#254459" opacity=".5" />
      </pattern>
      <pattern id="rail-windows" width="23" height="22" patternUnits="userSpaceOnUse">
        <rect x="0" y="2" width="19" height="16" rx="2" fill="#234858" />
        <rect x="2" y="4" width="15" height="12" rx="1" fill="#ffe6a1" />
        <path d="M6 16l6-12h5l-6 12Z" fill="#fffff1" opacity=".6" />
        <path d="M9 3v13" stroke="#506875" />
      </pattern>
      <g id="rail-car">
        <path d="M3 9Q5 2 12 2H164Q173 3 173 12V37H3Z" fill="#f8e7bd" stroke="#233e4b" stroke-width="2.5" />
        <path d="M10 3H167M32 1h28m42 0h30" stroke="#294553" stroke-width="4" stroke-linecap="round" />
        <path d="M3 27H173V37H3ZM3 6H173V9H3Z" fill="#cf663d" />
        <path d="M2 37H174V41H2Z" fill="#1d3a49" />
        <path d="M15 42h27m96 0h22" stroke="#132d40" stroke-width="6" stroke-linecap="round" />
        <path d="M2 31H173" stroke="#ffca75" stroke-width="1.6" />
        <rect x="7" y="9" width="162" height="18" fill="url(#rail-windows)" transform="translate(0 -1)" />
        <g v-for="x in [28,120]" :key="x" :transform="'translate(' + x + ',0)'">
          <rect x="0" y="8" width="24" height="28" rx="1.5" fill="#d2c4ac" stroke="#375362" stroke-width="1.8" />
          <path d="M12 8v28M5 12v11m14-11v11" stroke="#254859" stroke-width="2" />
          <path d="M3 14h7v9H3Zm12 0h6v9h-6Z" fill="#ffd67c" />
        </g>
        <path d="M0 29h3m170 0h6" stroke="#223c4b" stroke-width="9" />
      </g>
      <g id="rail-pole" stroke="#244556" stroke-linecap="round">
        <path d="M0 0V139" stroke-width="6" />
        <path d="M-21 12H34M0 41l29-29M-16 4v7M18 4v7" stroke-width="3" />
        <path d="M-19 5h6m28 0h6" stroke-width="4" />
      </g>
      <path id="rail-grass" d="M0 0Q-4-28-27-43Q-12-41-2-23Q-8-58-24-74Q-3-60 4-24Q14-55 25-55Q12-41 9-18Q22-37 43-41Q16-22 12 0Z" />
    </defs>
    <path d="M0 0H1600V222H0Z" fill="url(#rail-sky)" />
    <circle cx="988" cy="136" r="54" fill="#fff7d2" opacity=".27" />
    <circle cx="988" cy="136" r="41" fill="#fff9db" />
    <path fill="#fff8df" opacity=".7" d="M8 111q96-6 120-24 13-7 42-8 15-41 62-26 23 5 41 29 37-6 55 15l98 9-206 6ZM1036 84l58-13q24-22 66-17 32-38 75-21 30 6 42 26 32-8 60 10l141 9-232 9ZM631 129l124-7 91 6ZM480 62l43-7 53 5Z" />
    <path fill="var(--rail-hill)" d="M0 98 73 116l124-13 72 21 47-2 108 38 65-22 68 13 56-2 94 26 78-6 110 18h171l115-20 163-44 111 16 73-21 72 10v91H0Z" />
    <path fill="var(--rail-headland)" d="M0 102Q134 93 313 181L426 199 0 219ZM1103 195L1202 166 1276 171 1343 141 1450 149 1600 91V206Z" />
    <g transform="translate(1230 94)" stroke="#285168" stroke-width="2.5">
      <path d="M-11 84-5 18H10l6 66Z" fill="#fff4cd" />
      <path d="m-7 42 19-8 2 16-22 9Z" fill="#d9613b" stroke="none" />
      <path d="M-7 5h18v14H-7Z" fill="#ffcf62" /><path d="M-11 6 2-4 16 6ZM-12 20H16" fill="#b4523d" />
    </g>
    <path d="M0 195H1600V300H0Z" fill="url(#rail-sea)" />
    <path d="M0 195H1600V300H0Z" fill="url(#rail-waves)" />
    <path d="M956 200h67m-96 4h79m-29 6h67m-105 5h66m-18 7h68m-115 6h79m-109 8h59m34 0h37m-73 6h57m-108 9h69m-39 8h98m-134 11h79" stroke="#fff7c7" stroke-width="2.6" opacity=".83" />
    <path d="M1091 112q11-5 18 5 7-14 22-14M1048 84q10-4 16 5 4-9 13-10M1152 96q5-3 12 2 6-8 13-7" stroke="#365466" stroke-width="2.5" stroke-linecap="round" />
    <g class="coast-rail__train">
      <g transform="translate(0 211)">
        <use href="#rail-car" /><use href="#rail-car" x="178" /><use href="#rail-car" x="356" />
        <path d="m211 0-10-9 12-8 12 8-14 9m-12-17h31M463 1l-12-10 12-8 12 8-12 9m-13-18h30" stroke="#233f50" stroke-width="2.6" />
        <path d="M527 7q10 2 11 17v12h-11Z" fill="#f1c16d" stroke="#1f414e" stroke-width="2.5" />
        <path d="M530 11q6 0 7 12h-7Z" fill="#193444" />
        <circle cx="536" cy="29" r="3" fill="#fffcc0" />
      </g>
    </g>
    <path d="M0 152Q112 185 335 149T777 149Q1022 180 1219 149T1658 149M0 140Q112 173 335 137T777 137Q1022 170 1219 137T1658 137" stroke="#244556" stroke-width="1.8" />
    <path d="M0 194H1600" stroke="#244556" stroke-width="1.3" />
    <g v-for="pole in [335,777,1219]" :key="pole" :transform="'translate('+pole+',131)'">
      <use href="#rail-pole" /><path d="M1 45 28 63H-20" stroke="#244556" stroke-width="2.7" />
    </g>
    <path d="M0 257H1600V276H0Z" fill="#23495a" /><path d="M0 262H1600" stroke="#6399a1" stroke-width="3" />
    <path d="M0 233q250 52 502 43l188-9q304 24 549 0 189-5 361-41v82H0Z" fill="var(--home-harbour)" />
    <g fill="var(--home-harbour)">
      <use href="#rail-grass" x="111" y="264" /><use href="#rail-grass" transform="translate(269 277) scale(-1.5 1.15)" />
      <use href="#rail-grass" transform="translate(385 294) scale(1.12 .86)" /><use href="#rail-grass" x="529" y="294" />
      <use href="#rail-grass" transform="translate(1127 298) scale(-1.3 .86)" /><use href="#rail-grass" x="1341" y="270" />
      <use href="#rail-grass" transform="translate(1478 286) scale(-1.9 1.6)" />
    </g>
  </svg>
</template>

<style scoped>
.coast-rail {
  --rail-cloud: #ffe9c2; --rail-sun: #f4aa83; --rail-hill: #7ba7b4; --rail-headland: #4b7f90; --rail-water: #84cdce;
  display: block; width: 100%; height: max(11rem, 19.25vw); overflow: hidden;
}
html.bs-dark .coast-rail { --rail-cloud: #554461; --rail-sun: #bb6d6e; --rail-hill: #545275; --rail-headland: #3b4667; --rail-water: #705377; }
.coast-rail__train { transform: translateX(380px); }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) .coast-rail__train { animation: pass 19s -7.5s linear infinite paused; }
  html:not(.bs-reduced-motion,.bs-motion-paused) .is-passing .coast-rail__train { animation-play-state: running; }
}
@keyframes pass { from { transform: translateX(-565px); } to { transform: translateX(1650px); } }
</style>
