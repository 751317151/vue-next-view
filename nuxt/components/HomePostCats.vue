<script setup lang="ts">
// The front cat takes the letter. The next four advance exactly one place.
// The initial render and reduced motion both show the settled queue.
const props = defineProps<{ delivery: number }>();
const emit = defineEmits<{ complete: [] }>();
function finish(event: AnimationEvent) {
  if (event.target instanceof Element && event.target.matches('.courier')) emit('complete');
}
const coats = [
  ['#ef9952', '#bd5336', '#d45436'], ['#34435a', '#172538', '#e39230'],
  ['#ffedcc', '#bb7552', '#218c86'], ['#a6b8cb', '#5d738d', '#ae4640'],
  ['#ffcc8d', '#d28052', '#4269a1'],
] as const;
const queue = computed(() => Array.from({ length: 5 }, (_, slot) => {
  const id = slot + props.delivery - 1;
  const [fur, patch, scarf] = coats[(id + coats.length) % coats.length]!;
  return { slot, id, fur, patch, scarf };
}));
</script>

<template>
  <g :key="delivery" :class="{ 'has-letter': delivery }" class="queue" stroke="#242b43" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"
    @animationend="finish" @animationcancel="finish">
    <g v-for="cat in queue" :key="cat.id" :transform="'translate(' + (166 + cat.slot * 136) + ', 290)'">
      <g v-if="delivery || cat.slot" :class="cat.slot ? 'waiter' : 'courier'" :style="{ '--delay': 115 * cat.slot + 'ms', '--fur': cat.fur, '--patch': cat.patch, '--scarf': cat.scarf }">
        <ellipse cx="39" cy="106" rx="54" ry="7" fill="#1f193c" opacity=".36" stroke="none" />
        <g class="walk">
          <path class="tail" d="M65 79C98 86 77 52 100 47Q114 46 109 60C94 63 117 106 64 97Z" fill="var(--patch)" />
          <path class="paw" d="M50 82v21h20q3-10-5-10V80" fill="#fff2d8" />
          <path d="M19 48Q5 61 15 90Q3 94 9 103H29L34 92Q59 102 74 90Q81 62 55 49Z" fill="var(--fur)" />
          <path d="M26 61q-6 10 1 24l17 6 3-23Z" fill="#ffefcf" stroke="none" />
          <path d="M23 62l27 27m-7 2 4-25 24 5 1 20-6 5Z" fill="var(--scarf)" />
          <path d="M48 72l10 11 13-6" fill="none" /><circle cx="58" cy="82" r="3" fill="#ffd466" stroke-width="1.8" />
          <g class="face">
            <path d="M8 54Q-7 47 3 22L5 1Q6-4 26 10Q35 8 46 11L62 0Q69-2 69 25C83 60 50 64 8 54Z" fill="var(--fur)" />
            <path d="M10 9l9 8-11 3Zm51-1-11 10 13 3Z" fill="#f88773" stroke="none" />
            <path v-if="cat.id % 2" d="M25 12q0 13 9 15 20-14 29 2Q50 11 25 12" stroke="none" fill="var(--patch)" />
            <path v-else d="M26 13v6m9-6v8m10-7v5" stroke="var(--patch)" stroke-width="4" />
            <ellipse cx="25" cy="44" rx="20" ry="11" fill="#fff2d9" stroke="none" />
            <path d="M12 31v5m26-5v5" stroke-width="6" :stroke="cat.id % 5 === 1 ? '#ffd978' : '#192234'" />
            <path d="M20 44q3 4 6-1 3 5 6 1M24 40h4m19 1 9-2m-9 7 9 2M2 40l-8-2m9 7-8 2" fill="none" stroke-width="2" />
            <path d="M16 57q26 8 43-2l4 8q-28 9-49 2Z" fill="var(--scarf)" />
            <path v-if="cat.id % 3 === 1" d="M14 11C6-1 44-14 52 0l2 8Z" fill="var(--scarf)" />
          </g>
          <g v-if="cat.slot === 0" class="packet">
            <rect x="-14" y="53" width="54" height="34" rx="3" fill="#fffbdc" />
            <path d="m-12 55 25 18 25-18" fill="#ffe2ad" /><circle cx="13" cy="72" r="5" fill="#e24d38" stroke-width="2" />
          </g>
          <path d="M33 70q-13 7-5 14 6 3 15-7" fill="#fff3de" />
        </g>
      </g>
    </g>
  </g>
</template>

<style scoped>
.courier { opacity: 0; }
.tail { transform-origin: 68px 89px; }
.face { transform-origin: 36px 56px; }
.queue:not(.has-letter) { transform: translateX(calc((1 - var(--arrival)) * 410px)); }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) [data-in-frame] .waiter .tail { animation: swish 3s ease-in-out var(--delay) infinite; }
  html:not(.bs-reduced-motion,.bs-motion-paused) [data-in-frame] .waiter .face { animation: peek 4s ease-in-out var(--delay) infinite; }
  html:not(.bs-reduced-motion,.bs-motion-paused) [data-in-frame].is-delivering {
    .waiter { animation: advance .72s cubic-bezier(.35,0,.2,1) var(--delay) backwards; }
    .walk { animation: hop .24s ease-in-out var(--delay) 3; }
    .paw { animation: step .24s ease-in-out var(--delay) 3; }
    .courier { animation: leave 1.24s cubic-bezier(.35,0,.55,1) both; }
    .packet { animation: receive .56s ease-in-out both; }
  }
}
@keyframes receive {
  0%, 32% { transform: translate(-85px,-88px) rotate(-18deg); }
  75%, 94% { transform: none; opacity: 1; }
  100% { opacity: 0; }
}
@keyframes advance { from { transform: translateX(136px); } }
@keyframes hop { 50% { transform: translateY(-9px); } }
@keyframes step { 50% { transform: translate(-9px,3px); } }
@keyframes leave {
  0%, 28% { transform: translateX(136px); opacity: 1; }
  45% { transform: translateX(55px); opacity: 1; }
  80% { opacity: 1; }
  100% { transform: translateX(-235px); opacity: 0; }
}
@keyframes swish { 50% { transform: rotate(22deg); } }
@keyframes peek { 55%, 80% { transform: rotate(0deg); } 68% { transform: rotate(-8deg); } }
</style>
