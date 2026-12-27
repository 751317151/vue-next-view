<template>
  <!-- A little second-hand computer for the Composition API migration note. -->
  <svg class="worktop" viewBox="0 0 324 178" fill="none" stroke="#254357" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.6" aria-hidden="true">
    <path d="M47 149C27 107 66 34 130 22S241 51 264 102Q275 132 261 149Z" fill="#a9deda" stroke="none" />
    <path d="M30 154q115-8 254 0M157 161q63 3 137-1M60 161l54 1" stroke="currentColor" opacity=".57" />
    <g transform="rotate(-3 151 90)">
      <path d="M108 101h101v38H108z" fill="#b67453" />
      <path d="M90 111h102v27H90z" fill="#f8dab4" />
      <path d="M187 31l36 7q9 2 8 12l-5 61q-1 9-12 9l-30 1Z" fill="#da946c" />
      <rect x="83" y="29" width="123" height="92" rx="12" fill="#ffecca" />
      <rect x="91" y="36" width="108" height="70" rx="9" fill="#d1a383" />
      <rect x="96" y="41" width="99" height="63" rx="9" fill="#203e54" />
      <path d="M103 57q-2-12 13-11h30" stroke="#50809a" />
      <g class="code" stroke="#91e6c6" stroke-width="4"><path d="m130 61-12 11 12 10m27-21 12 11-12 10M149 55l-11 33" /></g>
      <path class="cursor" d="M173 86h9" stroke="#ffce72" stroke-width="4" />
      <path d="M94 113h22m70 0h5M214 63l-2 21m9-19-2 20M146 129h33" />
      <circle cx="177" cy="113" r="2.8" fill="#f89662" stroke-width="1.4" />
      <path d="m82 138 104 1 9 12-130-1Z" fill="#fff1d5" />
      <path d="M65 150h130l-2 5H66Z" fill="#c07a5a" />
      <path stroke-dasharray="5 5" d="M87 142h89M80 146h32m38 0h29"/><path d="M118 146h24" />
    </g>
    <path d="M56 131q-1-22-19-32m21 26q-2-27 4-38m-5 44q5-18 15-20" />
    <path d="M49 112q-22 3-24-20 22-1 24 20M58 99q-13-19 8-30 5 19-8 30M65 117q-2-18 15-19 2 16-15 19Z" fill="#6fae7f" />
    <path d="M38 126h36l-5 26H43Z" fill="#e28153" /><path d="M36 122h40v7H36Z" fill="#ffb878" />
    <path d="M267 124q21-9 15 8-3 7-16 7" stroke-width="5" /><path d="M235 118h35l-2 22q0 11-10 11h-11q-10 0-10-10Z" fill="#fff9d8" />
    <ellipse cx="252.5" cy="118" rx="17.5" ry="3.5" fill="#ac704c" />
    <path class="steam" d="M249 108c-10-10 6-12-1-22m11 19c-6-7 5-9 1-15" stroke="currentColor" />
    <path d="M71 47l-16-9m20 1-9-17m177 38q2 10 12 11-10 0-12 11-2-11-12-11 10-1 12-11ZM211 14l3-9m5 14 10-8" stroke="currentColor" />
  </svg>
</template>

<style scoped>
.worktop { width: min(100%, 21rem); color: var(--bs-ink-soft); }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) a:is(:hover,:focus-visible) .code { animation: typing .8s ease-out; stroke-dasharray: 45; }
  html:not(.bs-reduced-motion,.bs-motion-paused) a:is(:hover,:focus-visible) .steam { animation: steam 1.5s ease-out; }
  html:not(.bs-reduced-motion,.bs-motion-paused) a:is(:hover,:focus-visible) .cursor { animation: cursor .36s steps(2) 4; }
}
@keyframes typing { from { stroke-dashoffset: 45; } }
@keyframes cursor { 50% { opacity: 0; } }
@keyframes steam { 60% { translate: 3px -13px; opacity: 0; } 61% { translate: 0 4px; opacity: 0; } }
</style>
