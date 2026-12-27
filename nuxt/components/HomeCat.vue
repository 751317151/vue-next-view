<template>
  <!-- A ten-div preview of the CSS article. The link provides the title. -->
  <div class="cat" aria-hidden="true">
    <div class="tail"></div>
    <div class="body"></div>
    <div class="head">
      <div class="ear left"></div>
      <div class="ear right"></div>
      <div class="eyes"></div>
      <div class="muzzle"></div>
      <div class="whiskers"></div>
    </div>
    <div class="paws"></div>
  </div>
</template>

<style scoped>
.cat {
  --fur: #253947;
  --cream: #fff0ce;
  float: right; position: relative; width: 9.5em; height: 7.5em; margin: 0 0 .4rem 1.4rem;
  background: radial-gradient(circle at 50% 54%, #ffdca4 0 50%, transparent 51%);
  font-size: 1rem; pointer-events: none;
}
.cat div, .cat::before, .cat::after, .cat div::before, .cat div::after { position: absolute; }
.cat::before, .cat::after, .cat div::before, .cat div::after { content: ''; }
.cat::before { inset: auto 0 .6em; height: 1.05em; border-radius: 50%; background: #9d6546; opacity: .28; }
.cat::after { left: 6.8em; top: 1.7em; width: .7em; height: .7em; background: #fff8df; clip-path: polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%); }
.tail { left: 6.6em; bottom: 1em; width: 2.8em; height: 3.6em; box-sizing: border-box; border: .63em solid var(--fur); border-left: 0; border-top: 0; border-radius: 0 0 2.5em 0; transform-origin: left bottom; transform: rotate(-9deg); }
.tail::before { right: -.63em; top: -.15em; width: .63em; height: 1em; border-radius: 1em 1em 0 0; background: var(--cream); }
.body { left: 2.6em; bottom: .96em; width: 5.4em; height: 3.55em; border-radius: 58% 53% 31% 22% / 80% 78% 30% 23%; background: var(--fur); }
.body::after { left: .55em; bottom: .15em; width: 1.8em; height: 2.1em; border-radius: 50%; background: var(--cream); }
.head { top: 2em; left: 1.38em; width: 4.6em; height: 3.6em; border-radius: 46% 46% 50% 50%; background: var(--fur); transform: rotate(-6deg); }
.ear { top: -.9em; width: 2.1em; height: 2.4em; background: var(--fur); border-radius: .5em; transform: rotate(13deg) skew(10deg, 20deg); }
.ear::after { inset: .44em .45em .85em; background: #f29675; clip-path: polygon(0 0,100% 73%,5% 95%); }
.ear.left { left: .06em; }
.ear.right { right: .06em; transform: scaleX(-1) rotate(13deg) skew(10deg, 20deg); }
.eyes { top: 1.35em; left: 1em; width: .58em; height: .78em; border-radius: 50%; background: #ffd27f; box-shadow: 2em 0 #ffd27f; }
.eyes::before { top: .12em; left: .14em; width: .21em; height: .54em; border-radius: 50%; background: var(--fur); box-shadow: 2em 0 var(--fur); }
.muzzle { left: 1.65em; top: 2.18em; width: .72em; height: .52em; border-radius: 50%; background: var(--cream); box-shadow: .52em 0 var(--cream); }
.muzzle::before { left: .4em; top: -.1em; width: .45em; height: .32em; background: #f19b87; border-radius: 50% 50% 70% 70%; }
.whiskers { width: 1.2em; height: 1px; top: 2.23em; left: -.65em; background: var(--fur); box-shadow: 0 .3em var(--fur), 4.75em 0 var(--fur), 4.75em .3em var(--fur); }
.paws { left: 2.6em; bottom: .85em; width: 1.23em; height: .62em; background: var(--cream); box-shadow: 1.4em 0 var(--cream); border-radius: .8em .8em .3em .3em; }
@keyframes blink { 0%, 38%, 55%, 100% { transform: scaleY(1); } 42%, 50% { transform: scaleY(.1); } }
@keyframes wag { 0%, 100% { transform: rotate(-9deg); } 38% { transform: rotate(-26deg); } 72% { transform: rotate(0); } }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) a:is(:hover,:focus-visible) .eyes { animation: blink .9s steps(2); }
  html:not(.bs-reduced-motion,.bs-motion-paused) a:is(:hover,:focus-visible) .tail { animation: wag 1.1s ease-in-out; }
}
@media (max-width: 600px) { .cat { margin: .25rem 0 .6rem .95rem; font-size: .72rem; } }
@media (max-width: 360px) { .cat { font-size: .6rem; } }
</style>
