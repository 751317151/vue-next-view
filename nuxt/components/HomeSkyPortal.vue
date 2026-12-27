<template>
  <nav class="sky-portal" aria-label="首页快捷入口">
    <NuxtLink to="/archive">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M4 8Q10 5 16 9Q22 5 28 8V25Q22 22 16 26Q11 22 4 25ZM16 9V26M8 12L12 13M8 16L12 17M20 13L24 12M20 17L24 16" />
      </svg>最近文章
    </NuxtLink>
    <NuxtLink to="/glints">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M13 4Q14 15 24 16Q14 17 13 28Q12 17 2 16Q12 15 13 4ZM24 3L25 7L29 8L25 9L24 13L23 9L19 8L23 7Z" />
      </svg>短记
    </NuxtLink>
    <NuxtLink to="/desk">
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M4 25H28M6 25V22L15 10M14 9L11 6L16 2L19 5M14 9Q21 2 27 9L17 18Q13 15 14 9ZM20 16Q25 19 26 12M12 22H23" />
      </svg>书桌
    </NuxtLink>
  </nav>
</template>

<style scoped>
.sky-portal { display: flex; flex-wrap: wrap; gap: .2rem clamp(1.15rem, 2.7vw, 2.5rem); margin-top: 1.2rem; width: fit-content; color: #fffdf4; text-shadow: 0 1px 5px #142c36; }
a { display: inline-flex; align-items: center; gap: .35rem; min-height: 44px; min-width: 44px; color: inherit; text-decoration: none; }
svg { width: 1.52em; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 1px 3px #0a2a43a1); }
a:is(:hover,:focus-visible) { color: #ffdf8a; }
a:focus-visible { outline: 2px solid; outline-offset: 3px; }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) a:is(:hover,:focus-visible) svg { animation: sketch .55s ease-out; }
}
@keyframes sketch { 30% { transform: translateY(-4px) rotate(-13deg); } 65% { transform: rotate(9deg); } }
@media (max-width: 380px), (max-height: 680px) {
  .sky-portal { font-size: .88rem; column-gap: .9rem; margin-top: .35rem; }
  a { gap: .2rem; }
}
@media (min-width: 520px) and (max-height: 510px) {
  .sky-portal { column-gap: .65rem; }
  svg { width: 1.15em; }
}
@media (min-width: 520px) and (max-width: 639px) and (max-height: 510px) {
  .sky-portal { font-size: .84rem; column-gap: .8rem; }
  svg { display: none; }
}
</style>
