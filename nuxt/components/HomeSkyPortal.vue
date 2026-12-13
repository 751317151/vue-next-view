<template>
  <nav class="sky-portal" aria-label="首页快捷入口">
    <div class="sky-portal__drawing" aria-hidden="true">
      <span class="sky-portal__caption">QUICK LINKS</span>
      <svg class="sky-portal__chart" viewBox="0 0 500 500" fill="none">
        <circle class="sky-portal__rim" cx="250" cy="250" r="205" />
        <circle class="sky-portal__inner" cx="250" cy="250" r="153" />
        <path class="sky-portal__axis" d="M250 24v452M24 250h452" />
        <g class="sky-portal__rotor">
          <circle cx="250" cy="250" r="221" stroke-dasharray="1 13" />
          <path d="M250 23l5 6-5 6-5-6z" />
          <circle cx="250" cy="471" r="4" />
        </g>
        <ellipse class="sky-portal__ellipse" cx="250" cy="250" rx="221" ry="92" transform="rotate(-33 250 250)" />
        <path class="sky-portal__thread sky-portal__thread--1" d="M250 250Q293 191 316 109" />
        <path class="sky-portal__thread sky-portal__thread--2" d="M250 250Q178 251 107 294" />
        <path class="sky-portal__thread sky-portal__thread--3" d="M250 250Q268 329 341 376" />
        <g class="sky-portal__points">
          <circle cx="90" cy="121" r="2" /><circle cx="388" cy="91" r="2.5" />
          <circle cx="437" cy="281" r="2" /><circle cx="223" cy="422" r="2.5" />
          <path d="M66 231v10m-5-5h10M404 363v14m-7-7h14M211 72v10m-5-5h10" />
        </g>
      </svg>
      <span class="sky-portal__core"><i>✦</i><span>BLACKSTAR<br><b>从这里继续</b></span></span>
      <span class="sky-portal__note">挑一条入口 <i>↗</i></span>
    </div>
    <NuxtLink to="/archive" class="sky-portal__link sky-portal__link--1">
      <span class="sky-portal__mark" aria-hidden="true">✦</span>
      <span class="sky-portal__label"><small>01 / LATEST</small><strong>最近文章 <b aria-hidden="true">↗</b></strong><em>按日期挑一篇继续读</em></span>
    </NuxtLink>
    <NuxtLink to="/glints" class="sky-portal__link sky-portal__link--2">
      <span class="sky-portal__mark" aria-hidden="true">✧</span>
      <span class="sky-portal__label"><small>02 / SHORT NOTES</small><strong>短记 <b aria-hidden="true">↗</b></strong><em>看看最近写下的几行</em></span>
    </NuxtLink>
    <NuxtLink to="/desk" class="sky-portal__link sky-portal__link--3">
      <span class="sky-portal__mark" aria-hidden="true">⌑</span>
      <span class="sky-portal__label"><small>03 / READING DESK</small><strong>书桌 <b aria-hidden="true">↗</b></strong><em>收藏、摘抄和接着读</em></span>
    </NuxtLink>
  </nav>
</template>

<style scoped>
.sky-portal { position: relative; width: 100%; max-width: 34rem; aspect-ratio: 1; justify-self: center; color: #fff4df; isolation: isolate; }
.sky-portal__drawing { position: absolute; inset: 0; pointer-events: none; }
.sky-portal__drawing::before { position: absolute; inset: 14%; border-radius: 50%; background: radial-gradient(circle, rgba(28,25,46,.66), rgba(28,25,46,.22) 56%, transparent 72%); content: ''; }
.sky-portal__chart { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; stroke: currentColor; stroke-width: .75; }
.sky-portal__rim { opacity: .38; }
.sky-portal__inner { opacity: .24; stroke-dasharray: 3 8; }
.sky-portal__ellipse { stroke: #ffe3a7; opacity: .55; }
.sky-portal__axis { stroke-dasharray: 1 7; opacity: .4; }
.sky-portal__rotor { transform-origin: 250px 250px; animation: sky-orbit 80s linear infinite; animation-play-state: paused; opacity: .65; }
.sky-portal__rotor path { fill: #ffe3a7; }
.home-hero.is-running .sky-portal__rotor { animation-play-state: running; }
.sky-portal__thread { stroke: #ffe3a7; stroke-dasharray: 3 6; opacity: .38; transition: opacity var(--bs-dur-base) ease, stroke-width var(--bs-dur-base) ease; }
.sky-portal__points { opacity: .85; stroke-width: 1; }
.sky-portal__points circle { fill: currentColor; }
.sky-portal__caption, .sky-portal__note { position: absolute; font-size: .62rem; letter-spacing: .18em; text-shadow: 0 2px 8px #191327; }
.sky-portal__caption { top: 7%; left: 9%; transform: rotate(-10deg); }
.sky-portal__note { right: 1%; bottom: 3%; letter-spacing: .1em; }
.sky-portal__note i { display: inline-block; margin-left: .4rem; color: #ffe3a7; font-size: 1.1rem; font-style: normal; }
.sky-portal__core { position: absolute; top: 50%; left: 50%; display: grid; justify-items: center; gap: .8rem; transform: translate(-50%,-50%); text-align: center; }
.sky-portal__core > i { display: grid; place-items: center; width: 3.6rem; height: 3.6rem; border: 1px solid rgba(255,227,167,.6); border-radius: 25% 0 25% 0; background: rgba(38,30,49,.55); color: #ffe3a7; font-size: 2.3rem; font-style: normal; box-shadow: 0 0 35px rgba(255,227,167,.12), inset 0 0 20px rgba(255,227,167,.08); transform: rotate(12deg); }
.sky-portal__core > span { color: #fff4df; font-size: .7rem; line-height: 1.8; letter-spacing: .2em; text-shadow: 0 2px 8px #191327; }
.sky-portal__core b { font-weight: 400; }
.sky-portal__link { position: absolute; z-index: 1; display: flex; align-items: center; gap: .65rem; min-height: 4.8rem; padding: .65rem .9rem .65rem .65rem; border: 1px solid rgba(255,242,220,.5); border-radius: .45rem 1rem 1rem 1rem; background: rgba(32,26,45,.86); color: #fff4df; text-align: left; text-decoration: none; box-shadow: 0 10px 24px rgba(12,9,23,.16); transition: transform var(--bs-dur-base) var(--bs-ease-soft), border-color var(--bs-dur-base) ease, background-color var(--bs-dur-base) ease; }
.sky-portal__link--1 { top: 15%; left: 54%; --star-color: #ffe3a7; transform: rotate(3deg); }
.sky-portal__link--2 { top: 55%; left: 1%; --star-color: #ffb8cc; transform: rotate(-5deg); }
.sky-portal__link--3 { top: 72%; left: 57%; --star-color: #bceee0; transform: rotate(4deg); }
.sky-portal__mark { position: relative; display: grid; place-items: center; flex: 0 0 auto; width: 2.7rem; height: 2.7rem; border: 1px solid var(--star-color); border-radius: 50%; color: var(--star-color); font-size: 1.5rem; transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.sky-portal__mark::after { position: absolute; inset: -.25rem; border: 1px dashed var(--star-color); border-radius: 50%; opacity: .4; content: ''; }
.sky-portal__label { display: grid; gap: .15rem; white-space: nowrap; }
.sky-portal__label small { color: var(--star-color); font-family: ui-monospace, monospace; font-size: .49rem; letter-spacing: .08em; }
.sky-portal__label strong { color: #fff4df; font-size: 1rem; font-weight: 550; line-height: 1.5; }
.sky-portal__label strong b { display: inline-block; margin-left: .4rem; color: var(--star-color); font-size: .8rem; font-weight: 400; transition: transform var(--bs-dur-quick) ease; }
.sky-portal__label em { color: #ded1df; font-size: .62rem; font-style: normal; }
.sky-portal__link:is(:hover,:focus-visible) { z-index: 2; border-color: var(--star-color); background: rgba(45,34,59,.97); transform: translateY(-5px) rotate(0); }
.sky-portal__link:is(:hover,:focus-visible) .sky-portal__mark { transform: rotate(16deg); }
.sky-portal__link:is(:hover,:focus-visible) .sky-portal__label strong b { transform: translate(2px,-2px); }
.sky-portal__link:focus-visible { outline: 3px solid var(--star-color); outline-offset: 5px; }
.sky-portal:has(.sky-portal__link--1:is(:hover,:focus-visible)) .sky-portal__thread--1,
.sky-portal:has(.sky-portal__link--2:is(:hover,:focus-visible)) .sky-portal__thread--2,
.sky-portal:has(.sky-portal__link--3:is(:hover,:focus-visible)) .sky-portal__thread--3 { opacity: 1; stroke-width: 1.5; }
@keyframes sky-orbit { to { transform: rotate(360deg); } }
@media (max-width: 900px) {
  .sky-portal { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: .5rem; max-width: 36rem; aspect-ratio: auto; }
  .sky-portal__drawing { display: none; }
  .sky-portal__link { position: relative; inset: auto; justify-content: center; gap: .4rem; min-width: 0; min-height: 3.8rem; padding: .55rem .4rem; border-radius: .4rem .7rem .7rem .7rem; transform: none; }
  .sky-portal__mark { width: 1.5rem; height: 1.5rem; font-size: .9rem; }
  .sky-portal__label small { font-size: .42rem; }
  .sky-portal__label strong { font-size: .8rem; }
  .sky-portal__label strong b { display: none; }
  .sky-portal__label em { display: none; }
}
@media (max-width: 400px) {
  .sky-portal { gap: .4rem; }
  .sky-portal__mark { display: none; }
  .sky-portal__label { gap: .1rem; }
  .sky-portal__label strong { font-size: .78rem; }
}
html.bs-motion-paused .sky-portal__rotor { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) {
  .sky-portal__rotor { animation: none; }
  .sky-portal__link, .sky-portal__mark, .sky-portal__label strong b { transition: none; transform: none; }
  .sky-portal__link:is(:hover,:focus-visible), .sky-portal__link:is(:hover,:focus-visible) :is(.sky-portal__mark,.sky-portal__label strong b) { transform: none; }
}
html.bs-reduced-motion .sky-portal__rotor { animation: none; }
html.bs-reduced-motion :is(.sky-portal__link, .sky-portal__mark, .sky-portal__label strong b),
html.bs-reduced-motion .sky-portal__link:is(:hover,:focus-visible),
html.bs-reduced-motion .sky-portal__link:is(:hover,:focus-visible) :is(.sky-portal__mark,.sky-portal__label strong b) { transition: none; transform: none; }
</style>
