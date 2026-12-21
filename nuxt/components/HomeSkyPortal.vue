<template>
  <nav class="sky-portal" aria-label="首页快捷入口">
    <header class="sky-portal__head">
      <p class="sky-portal__eyebrow">BLACKSTAR · 路边指示牌</p>
      <h2>常走的三条路</h2>
      <p class="sky-portal__intro">从最近写下的，到还没读完的。</p>
    </header>

    <div class="sky-portal__routes">
      <span class="sky-portal__rail" aria-hidden="true"></span>
      <span class="sky-portal__route-ink" aria-hidden="true"></span>
      <NuxtLink to="/archive" class="sky-portal__link sky-portal__link--1">
        <span class="sky-portal__stop" aria-hidden="true">01</span>
        <span class="sky-portal__label"><small>ARCHIVE</small><strong>最近文章</strong><em>按日期翻到下一篇</em></span>
        <span class="sky-portal__arrow" aria-hidden="true">↗</span>
      </NuxtLink>
      <NuxtLink to="/glints" class="sky-portal__link sky-portal__link--2">
        <span class="sky-portal__stop" aria-hidden="true">02</span>
        <span class="sky-portal__label"><small>SMALL NOTES</small><strong>短记</strong><em>一些不必长成文章的事</em></span>
        <span class="sky-portal__arrow" aria-hidden="true">↗</span>
      </NuxtLink>
      <NuxtLink to="/desk" class="sky-portal__link sky-portal__link--3">
        <span class="sky-portal__stop" aria-hidden="true">03</span>
        <span class="sky-portal__label"><small>READING DESK</small><strong>书桌</strong><em>收藏、摘抄，或者接着读</em></span>
        <span class="sky-portal__arrow" aria-hidden="true">↗</span>
      </NuxtLink>
    </div>
  </nav>
</template>

<style scoped>
.sky-portal {
  position: relative;
  width: min(100%, 30rem);
  justify-self: center;
  padding: 1.15rem 1.25rem 1rem 1.5rem;
  border-left: 1px solid rgba(247, 239, 218, .38);
  color: #f7f0e2;
  isolation: isolate;
}
.sky-portal::before {
  position: absolute;
  z-index: -1;
  inset: -.5rem -1.5rem -.5rem -.35rem;
  background: linear-gradient(90deg, rgba(13, 30, 37, .1), rgba(13, 30, 37, .35) 22%, rgba(13, 30, 37, .16));
  content: '';
  pointer-events: none;
  mask-image: linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent);
}
.sky-portal__head { margin: 0 0 .45rem .05rem; }
.sky-portal__eyebrow { margin: 0 0 .55rem; color: #e6d3ad; font: .58rem/1.5 ui-monospace, monospace; letter-spacing: .16em; }
.sky-portal__head h2 { margin: 0; color: #fff8e9; font-size: clamp(1.35rem, 2.3vw, 1.8rem); font-weight: 500; letter-spacing: .03em; line-height: 1.35; text-shadow: 0 2px 14px rgba(10, 23, 28, .5); }
.sky-portal__intro { margin: .35rem 0 0; color: rgba(247, 240, 226, .82); font-size: .75rem; line-height: 1.7; }
.sky-portal__routes { position: relative; display: grid; margin-top: .75rem; }
.sky-portal__rail { position: absolute; top: 1.7rem; bottom: 1.75rem; left: .62rem; width: 1px; background: linear-gradient(rgba(230, 211, 173, .1), rgba(230, 211, 173, .65) 18%, rgba(230, 211, 173, .26) 84%, rgba(230, 211, 173, .08)); }
.sky-portal__route-ink { position: absolute; z-index: 1; top: 1.45rem; left: .36rem; width: .55rem; height: .55rem; border: 1px solid #fff4dc; border-radius: 50%; background: #e8c98c; box-shadow: 0 0 0 4px rgba(232, 201, 140, .15), 0 0 14px rgba(255, 230, 177, .46); animation: route-ink-travel 12s cubic-bezier(.45, 0, .35, 1) infinite; animation-play-state: paused; pointer-events: none; }
.home-hero.is-running .sky-portal__route-ink { animation-play-state: running; }
.sky-portal__link { position: relative; display: grid; grid-template-columns: 2rem minmax(0, 1fr) 1.25rem; gap: .75rem; align-items: center; min-height: 4.55rem; padding: .5rem .3rem .5rem .02rem; border-bottom: 1px solid rgba(247, 239, 218, .2); color: inherit; text-decoration: none; transition: padding-left 260ms cubic-bezier(.2, .75, .25, 1), border-color 260ms ease, background-color 260ms ease; }
.sky-portal__link:last-child { border-bottom-color: transparent; }
.sky-portal__stop { position: relative; z-index: 2; display: grid; place-items: center; width: 1.28rem; height: 1.28rem; border: 1px solid rgba(230, 211, 173, .66); border-radius: 50%; background: #283a3f; color: #f1dfb8; font: .48rem ui-monospace, monospace; transition: background-color 240ms ease, color 240ms ease, transform 360ms cubic-bezier(.2, .8, .25, 1); }
.sky-portal__label { display: grid; gap: .08rem; min-width: 0; }
.sky-portal__label small { color: #e6d3ad; font: .49rem/1.5 ui-monospace, monospace; letter-spacing: .12em; }
.sky-portal__label strong { color: #fff8e9; font-size: 1rem; font-weight: 500; letter-spacing: .04em; line-height: 1.45; }
.sky-portal__label em { color: rgba(247, 240, 226, .74); font-size: .66rem; font-style: normal; line-height: 1.55; }
.sky-portal__arrow { color: #e6d3ad; opacity: .7; font-size: .95rem; transform: translate(-2px, 2px); transition: opacity 240ms ease, transform 360ms cubic-bezier(.2, .8, .25, 1); }
.sky-portal__link:is(:hover, :focus-visible) { padding-left: .35rem; border-bottom-color: rgba(255, 244, 220, .56); background: linear-gradient(90deg, rgba(255, 246, 225, .08), transparent 78%); }
.sky-portal__link:is(:hover, :focus-visible) .sky-portal__stop { transform: scale(1.12); background: #f1dfb8; color: #26373c; }
.sky-portal__link:is(:hover, :focus-visible) .sky-portal__arrow { opacity: 1; transform: translate(2px, -2px); }
.sky-portal__link:focus-visible { outline: 2px solid #f1dfb8; outline-offset: 3px; }
.sky-portal__link--2 .sky-portal__stop { border-radius: 4px 50% 50%; }
.sky-portal__link--3 .sky-portal__stop { border-radius: 3px; }
@keyframes route-ink-travel {
  0%, 8% { transform: translateY(0); opacity: .55; }
  24%, 39% { transform: translateY(4.05rem); opacity: 1; }
  56%, 72% { transform: translateY(8.6rem); opacity: .9; }
  92%, 100% { transform: translateY(0); opacity: .55; }
}
@media (max-width: 900px) {
  .sky-portal { width: auto; max-width: 36rem; margin-inline: auto; padding: .85rem 0 0; border-top: 1px solid rgba(247, 239, 218, .28); border-left: 0; }
  .sky-portal::before { inset: -.35rem -1rem -.25rem; mask-image: linear-gradient(180deg, transparent, #000 16%, #000 82%, transparent); }
  .sky-portal__head { margin-bottom: .35rem; }
  .sky-portal__eyebrow { margin-bottom: .3rem; }
  .sky-portal__head h2 { font-size: 1.12rem; }
  .sky-portal__intro { margin-top: .2rem; font-size: .68rem; }
  .sky-portal__routes { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .25rem; margin-top: .5rem; }
  .sky-portal__rail, .sky-portal__route-ink { display: none; }
  .sky-portal__link { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: .4rem; min-height: 3.35rem; padding: .4rem .45rem; border: 1px solid rgba(247, 239, 218, .22); border-radius: .2rem .55rem .25rem .4rem; background: rgba(16, 31, 37, .46); }
  .sky-portal__link:last-child { border-bottom-color: rgba(247, 239, 218, .22); }
  .sky-portal__label small { font-size: .42rem; }
  .sky-portal__label strong { font-size: .78rem; }
  .sky-portal__label em { display: none; }
  .sky-portal__arrow { font-size: .75rem; }
  .sky-portal__link:is(:hover, :focus-visible) { padding-left: .55rem; }
}
@media (max-width: 400px) {
  .sky-portal__link { grid-template-columns: minmax(0, 1fr) auto; gap: .25rem; padding-inline: .35rem; }
  .sky-portal__stop { display: none; }
}
html.bs-motion-paused .sky-portal__route-ink { animation-play-state: paused; }
@media (prefers-reduced-motion: reduce) {
  .sky-portal__route-ink { animation: none; }
  .sky-portal__link, .sky-portal__stop, .sky-portal__arrow { transition: none; transform: none; }
  .sky-portal__link:is(:hover, :focus-visible) { padding-left: .02rem; }
}
html.bs-reduced-motion .sky-portal__route-ink { animation: none; }
html.bs-reduced-motion :is(.sky-portal__link, .sky-portal__stop, .sky-portal__arrow) { transition: none; transform: none; }
html.bs-reduced-motion .sky-portal__link:is(:hover, :focus-visible) { padding-left: .02rem; }
</style>
