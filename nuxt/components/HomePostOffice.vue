<script setup lang="ts">
import type { PublicGlint } from '../types/public';

const props = defineProps<{ notes: PublicGlint[]; category: string }>();
const ready = ref(false);
// Keep the letter on a trip to its permalink and back. Only a new handoff
// plays the queue animation, never the restoration of a previous letter.
const delivery = defineModel<number>({ required: true });
const handingOver = ref(false);
const wharf = ref<SVGSVGElement | null>(null);
const message = ref<HTMLElement | null>(null);
const letter = computed(() => delivery.value ? props.notes[(delivery.value - 1) % props.notes.length] : undefined);
const destination = computed(() => letter.value && ({
  path: letter.value.path || '/glints/' + encodeURIComponent(letter.value.slug),
  state: { postOffice: { slug: letter.value.slug, delivery: delivery.value, category: props.category } },
}));
// Preserve Vue Router's own keys (including the scroll position) on the
// current entry. The permalink receives a copy through NuxtLink.
watch(destination, target => {
  if (target) window.history.replaceState({ ...window.history.state, ...target.state }, '');
});
const collect = async (event: MouseEvent) => {
  // The scene observer is inactive for reduced motion and ambient pause.
  const animate = event.detail !== 0 && wharf.value?.closest('[data-in-frame]');
  handingOver.value = Boolean(animate);
  delivery.value++;
  await nextTick();
  if (!message.value || !wharf.value) return;
  if (!event.detail || props.notes.length === 1) {
    message.value.querySelector('a')?.focus({ preventScroll: true });
  }
  // The button can still be visible after the paper has scrolled behind the
  // fixed header. Reveal only the missing part, using the stationary wrapper.
  message.value.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: animate ? 'smooth' : 'instant' });
  if (!animate) return;
  // At 45% of the courier's walk the packet is at (234, 362) in the
  // 800 × 438 wharf. Measure once, after the new title has taken its space.
  const dock = wharf.value.getBoundingClientRect();
  const paper = message.value.getBoundingClientRect();
  message.value.style.setProperty('--from-x', (dock.left + dock.width * 234 / 800 - paper.left - paper.width / 2) + 'px');
  message.value.style.setProperty('--from-y', (dock.top + dock.height * 362 / 438 - paper.top - paper.height / 2) + 'px');
};
onMounted(() => { ready.value = true; });
</script>

<template>
  <section id="home-post-office" class="post" :class="{ 'is-delivering': handingOver }"
    aria-labelledby="post-title" data-home-scene @scene-exit="handingOver = false">
    <div class="twilight" aria-hidden="true">
      <i v-for="n in 29" :key="n" :style="{ left: (n * 73 % 101) + '%', top: (n * n * 19 % 53) + '%', '--n': n }" />
      <div class="sun"></div>
      <svg viewBox="0 0 1440 330" preserveAspectRatio="none" class="bay" fill="none">
        <path fill="#85546b" opacity=".56" d="M0 72 78 36 193 64 254 52 310 83 411 68 479 84 527 64 579 77 658 83 783 34 882 58 993 5 1123 49 1298 31 1440 55V145H0Z" />
        <path fill="#494663" d="M0 88 96 58 228 99 289 83 407 114H529L740 79 806 92 971 41 1064 81 1142 63 1440 101V140H0Z" />
        <path fill="#514765" d="M0 122H1440V330H0Z" />
        <path stroke="#fcab7f" stroke-width="2.5" opacity=".6" d="M0 124H1440M115 136h155m240 0h190m-680 28h320m163 4h304M0 191h205m44 0h40m266 10h263m-700 12h190" />
        <path stroke="#ffe3a2" stroke-width="4" stroke-linecap="round" d="M379 129h118m-96 6h106m-132 9h103m-58 9h96m-146 9h84m-40 12h91m-128 12h97m-55 13h93m-156 12h124m-68 15h98" />
        <path fill="#27354f" d="M0 99 39 125V92L69 73 97 93V136L131 129V110H143V88H156V140L229 156 258 197 359 224 484 225 581 195 648 175 741 146 953 163 1017 122 1440 98V330H0Z" />
        <path fill="#ffd47b" d="M54 99h9v14h-9Zm20 0h9v14h-9Zm65 18h10v10h-10Zm47 40h10v10h-10Z" />
        <path fill="#18283d" d="M0 209 140 221 276 213 424 245 567 215 775 199 962 231 1161 198 1440 184V330H0Z" />
        <path stroke="#15263b" stroke-width="5" d="M0 247h1440M0 229h1440M88 218v80m187-80v80m187-80v80m187-80v80m187-80v80m187-80v80m187-80v80m187-80v80" />
      </svg>
    </div>
    <div class="post__wrap">
      <div class="post__copy">
        <h2 id="post-title">黄昏邮局</h2>
        <div ref="message" aria-live="polite" aria-atomic="true" class="post__message">
          <NuxtLink v-if="letter && destination" :key="delivery" class="post__letter" :to="destination" :aria-label="'拆信，阅读《' + letter.title + '》'">
            <time :datetime="letter.date">{{ letter.date.replaceAll('-', '.') }} · 短记 {{ (delivery - 1) % notes.length + 1 }} / {{ notes.length }}</time>
            <strong>{{ letter.title }} <span aria-hidden="true">↗</span></strong>
          </NuxtLink>
          <p v-else>太阳快落山了。<br />猫咪们捎来了我最近写的短记。</p>
        </div>
        <div class="post__actions">
          <button v-if="ready && (!letter || notes.length > 1)" type="button" @click="collect">
            <svg viewBox="0 0 26 20" width="22" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <rect x="1" y="2" width="24" height="16" rx="2" /><path d="m2 3 11 9L24 3M2 17l8-7m6 0 8 7" />
            </svg>{{ letter ? '再收一封' : '收一封信' }}
          </button>
          <a href="#home-glints-title">看短记 <span aria-hidden="true">↓</span></a>
        </div>
      </div>
      <svg ref="wharf" class="wharf" viewBox="0 0 800 438" aria-hidden="true" fill="none" stroke="#202d45" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
        <defs>
          <path id="post-flight" pathLength="1" d="M-86 81C26 20 149 118 308 62C441 20 483 152 393 138C320 126 405 26 526 70S565 233 247 199" />
          <linearGradient id="window-light" x2="0" y2="1"><stop stop-color="#f68b47"/><stop offset="1" stop-color="#ffefa8"/></linearGradient>
        </defs>
        <!-- The dashed trajectory and the aircraft share one path and one clock. -->
        <use href="#post-flight" stroke="#fff1c4" stroke-width="2" stroke-dasharray=".004 .008" opacity=".54" />
        <use class="wake" href="#post-flight" stroke="#fff5c9" stroke-width="3" stroke-dasharray=".14 1" />
        <g class="incoming">
          <path d="M-34-18 40 0-30 20-15 0Z" fill="#fffbdf" stroke-width="2.2" />
          <path d="M-15 0 40 0-16 10-26 23Z" fill="#91d9e0" stroke-width="2.2" />
        </g>
        <g class="kiosk">
          <path d="M58 159H262V390H58Z" fill="#126172" />
          <path d="M72 166H248V281H72Z" fill="url(#window-light)" />
          <path d="M82 192h48m-48 32h45m-36-45v13m9-13v13m12-13v13m6-13v13m-27 14v14m10-14v14m11-14v14" stroke="#c56337" />
          <path d="M230 180v24m-12 0q10-23 24 0Z" fill="#136674" />
          <circle class="lamp" cx="230" cy="210" r="19" fill="#ffef88" stroke="none" />
          <circle cx="230" cy="210" r="6" fill="#fffec8" stroke="none" />
          <path d="M66 145V99Q146 52 254 99V145Z" fill="#237e86" />
          <path d="M75 122v-17q77-39 170 0v17" stroke="#ffd18a" stroke-width="2" />
          <text x="161" y="121" fill="#ffefbb" stroke="none" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" letter-spacing="4" font-size="22">POST</text>
          <g v-for="i in 10" :key="i" :transform="'translate(' + (i * 25 + 10) + ',130)'">
            <path d="M0 0h25v31q0 24-25 0Z" :fill="i % 2 ? '#ed5644' : '#fff2c7'" stroke-width="2.2" />
            <path d="M3 27h19" stroke="#6b3142" opacity=".18" />
          </g>
          <g :key="delivery" :class="{ stamping: delivery }">
            <path d="M124 280C121 254 147 237 169 237Q217 237 211 280Z" fill="#1d667e" />
            <path d="M127 214 126 185 151 197Q170 194 184 199L205 186 203 217C222 268 101 259 127 214Z" fill="#fff1cc" />
            <path d="M130 207q13 5 23-7l-25-11Z" stroke="none" fill="#eb8851" />
            <path d="M151 222v4m32-4v4m-22 7q4 6 8 0 5 6 9 0m-10-4h3m-30 3h-10m61 0h11" stroke-width="3" />
            <path d="M143 200q-21-19 25-19t22 19l-4 4h-39Z" fill="#258697" />
            <path d="M143 200h51q10 13-34 9Z" fill="#1e405a" stroke-width="3" />
            <circle cx="167" cy="192" r="5" fill="#ffcc51" stroke-width="2" />
            <path d="M208 269l4-11q-12-16 4-17t3 18l5 10Zm-4 1h24v8h-24Z" fill="#d64930" stroke-width="3" />
            <ellipse cx="205" cy="261" rx="12" ry="9" fill="#fff4cd" stroke-width="3" />
          </g>
          <path d="M43 277H278V292H43Z" fill="#ffb86c" />
          <path d="M69 297V377H250V297M93 303V368M223 303V368" stroke="#378991" stroke-width="6" />
          <path d="M118 311h81v48h-81Z" fill="#fff6cc"/><path d="m119 312 40 31 39-31m-78 46 27-24m50 24-27-24" stroke-width="3"/><circle cx="159" cy="338" r="9" fill="#ee6746" stroke-width="2" />
          <path d="M48 386H271V399H48Z" fill="#174556" />
        </g>
        <HomePostCats :delivery="delivery" @complete="handingOver = false" />
      </svg>
    </div>
  </section>
</template>

<style scoped>
.post {
  position: relative; isolation: isolate; width: 100vw; margin-inline: calc(50% - 50vw); overflow: clip;
  scroll-margin-top: 5rem;
  color: #fffae3; --arrival: 1; --passage: .5;
  background: linear-gradient(178deg,#132c47 4%,#4f4266 37%,#da7467 57%,#ffba72 69%,#ffce8d 88%);
  clip-path: polygon(0 0,24% 3%,57% .8%,80% 2%,100% 0,100% 98%,73% 100%,48% 98%,20% 100%,0 98%);
}
.post::before { content: ''; position: absolute; inset: 0; z-index: -1; background: linear-gradient(165deg,#0a1937 12%, #23385f 45%,#744764 72%,#f69767); opacity: calc(var(--passage) * .8); }
html.bs-dark .post::before { opacity: calc(.42 + var(--passage) * .58); }
.post__wrap { position: relative; width: min(84%, 67rem); margin: auto; min-height: clamp(31rem, 44vw, 38rem); display: flow-root; }
.twilight, .twilight::after, .bay { position: absolute; inset: 0; z-index: -1; pointer-events: none; }
.twilight::after { content: ''; z-index: 1; background: radial-gradient(ellipse 52% 50% at 16% 35%,#15203eaa,transparent); }
.bay { width: 100%; height: 46%; top: auto; }
.twilight i { position: absolute; width: 3px; height: 3px; border-radius: 50%; background: #fff9d3; box-shadow: 0 0 7px #ffd892; opacity: var(--arrival); }
.twilight i:nth-child(6n) { width: 2px; height: 14px; }
.twilight i:nth-child(6n)::before { content: ''; display: block; width: 14px; height: 2px; translate: -6px 6px; background: inherit; }
.sun { position: absolute; bottom: 30%; left: 31%; width: clamp(4rem,9vw,10rem); aspect-ratio: 1; border-radius: 50%; background: #ffe4a4; box-shadow: 0 0 35px #ffb657b0,0 0 0 20px #ffc76626,0 0 0 50px #ff9f5c18; transform: translate(-50%,calc(var(--passage) * 130% - 34%)); }
.wharf { position: absolute; bottom: 2%; width: 67%; right: -4%; overflow: visible; pointer-events: none; }
.incoming { offset-path: url(#post-flight); offset-distance: calc(var(--arrival) * 100%); offset-anchor: 0 0; opacity: clamp(0, (1 - var(--arrival)) * 10, 1); }
.wake { stroke-dashoffset: calc(.14 - var(--arrival)); opacity: clamp(0, (1 - var(--arrival)) * 7, 1); }
.lamp { opacity: clamp(0, var(--arrival) * 9 - 8, .75); }
.kiosk { transform: translateY(calc((1 - var(--arrival)) * 55px)); }
.post__copy { position: relative; z-index: 1; width: 38%; margin-top: clamp(4.6rem,7vw,7rem); text-shadow: 0 2px 9px #29193369; }
@media (min-width: 980px) and (max-width: 1160px) {
  .post__actions { gap: .9rem; }
  .sun { left: 35%; }
}
h2 { margin: 0; font: 600 clamp(2.55rem,5.2vw,4.8rem)/1.25 var(--bs-font-hand); letter-spacing: .07em; }
.post__message { width: min(100%,22rem); margin: 1rem 0; min-height: 5.4rem; scroll-margin-block: 6rem 1.25rem; display: grid; grid-template-columns: minmax(0,1fr); align-items: center; }
p { font-size: clamp(1rem,1.4vw,1.24rem); line-height: 1.9; margin: 0; text-wrap: pretty; }
.post__letter { position: relative; display: grid; gap: .32rem; box-sizing: border-box; padding: .8rem 1.15rem; background: #fff5d9; color: #192e43; text-shadow: none; text-decoration: none; transform: rotate(-2deg); box-shadow: 0 6px 0 #efbf8c, 2px 14px 22px -8px #27132d91; }
.post__letter::before { content: ''; position: absolute; right: .65rem; top: .6rem; width: 1.5rem; height: 1.5rem; border: 3px double #d76c48; border-radius: 50%; background: repeating-linear-gradient(-26deg,transparent 0 4px,#d76c4899 4px 5px); }
time { font-size: .84rem; color: #86472d; padding-right: 1.75rem; }
strong { font: 600 1.25rem/1.45 var(--bs-font-hand); overflow-wrap: anywhere; }
.post__actions { display: flex; gap: 1.3rem; align-items: center; margin-top: 1.4rem; }
button, .post__actions a { cursor: pointer; display: inline-flex; align-items: center; gap: .55rem; min-height: 46px; font: inherit; text-decoration: none; }
button { background: #ffda7f; border: 2px solid #222a40; color: #1c2d43; padding-inline: 1.1rem; border-radius: 2rem; box-shadow: 0 4px #222a40; font-weight: 600; }
button:hover { background: #ffedab; }
button:active { translate: 0 3px; box-shadow: 0 1px #222a40; }
.post__actions a { color: inherit; text-shadow: 0 1px 4px #311932, 0 1px 8px #311932; }
a:hover { text-decoration: underline; text-underline-offset: .25rem; }
.post :is(button,a):focus-visible { outline: 3px solid white; outline-offset: 5px; }
@media (max-width: 979px) {
  .post__wrap { min-height: 0; width: min(84%, 38rem); padding-bottom: min(57vw,23rem); }
  .post__copy { margin-top: 4rem; width: 100%; }
  .wharf { width: 120%; right: -12%; bottom: 0; }
  .sun { left: 76%; bottom: 42%; width: 6rem; }
  .twilight::after { background: radial-gradient(ellipse 85% 43% at 28% 32%,#192040be,transparent); }
  .post__message { margin: .6rem 0; min-height: 5rem; }
  .post__actions { margin-top: 1rem; }
}
@media (max-width: 540px) {
  .post__wrap { padding-bottom: 68vw; }
  .wharf { width: 137%; right: -31%; }
  .post__copy { margin-top: 3.2rem; }
  .sun { width: 4rem; bottom: 38%; }
  .post__actions { gap: 1rem; }
}
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) .post[data-in-frame] {
    .twilight i:nth-child(3n) { animation: blink 3.6s ease-in-out calc(var(--n) * -.4s) infinite alternate; }
    &.is-delivering .stamping { animation: stamp .42s ease-out; transform-origin: 176px 276px; }
    &.is-delivering .post__letter:not(:focus-visible) { animation: unfold .54s cubic-bezier(.18,.7,.32,1) .52s backwards; }
    &.is-delivering .post__letter::before { animation: seal .28s ease-in .92s backwards; }
    &.is-delivering .post__letter::after {
      content: ''; position: absolute; inset: 0; pointer-events: none;
      background: radial-gradient(circle at 50% 62%, #d94e35 5%, transparent 5.5%), #ffe5ae;
      clip-path: polygon(0 0,100% 0,100% 15%,50% 88%,0 15%);
      animation: flap .35s ease-in .67s both;
    }
  }
}
@keyframes blink { to { opacity: .28; } }
@keyframes stamp { 40% { transform: translateY(-10px) rotate(-6deg); } 70% { transform: scaleY(.88); } }
@keyframes unfold {
  0% { transform: translate(var(--from-x),var(--from-y)) scale(.1,.26); opacity: 0; }
  8% { opacity: 1; }
  55% { transform: translate(calc(var(--from-x) * .33),calc(var(--from-y) * .2 - 2rem)) rotate(8deg) scale(.68); }
  85% { transform: translateY(-.35rem) rotate(-4deg) scale(1.025); }
}
@keyframes flap { 0% { opacity: 1; } 100% { opacity: 0; transform: translateY(-35%) scaleY(.2); } }
@keyframes seal { from { scale: 2; opacity: 0; } 75% { scale: .85; opacity: 1; } }
</style>
