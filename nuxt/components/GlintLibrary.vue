<script setup lang="ts">
const id = useId();
const spines = ['#a85545', '#b68d5d', '#517a7a', '#d1b488', '#384958', '#bf704f', '#709998'];
</script>

<template>
  <g>
    <defs>
      <linearGradient :id="id + '-rain'" x2=".15" y2="1"><stop stop-color="#739eab"/><stop offset="1" stop-color="#e5e6cd"/></linearGradient>
      <radialGradient :id="id + '-lamp'"><stop stop-color="#ffe99e"/><stop offset="1" stop-color="#ffe894" stop-opacity="0"/></radialGradient>
      <pattern :id="id + '-drops'" patternUnits="userSpaceOnUse" width="81" height="98">
        <path d="m11 3-4 32M56 58l-3 21m20-46-1 6M24 83l-1 8" fill="none" stroke="#fcfffd" opacity=".69" stroke-linecap="round" stroke-width="1.7"/>
        <path d="m38 30-1 8m3 22-1 6M66 19l-1 6" stroke="#48838e" opacity=".8" stroke-width="2.4"/>
      </pattern>
    </defs>
    <path :fill="'url(#' + id + '-rain)'" d="M0 0h640v260H0z"/>
    <path fill="#829bab" d="M166 172V83h85v36h60V62h27V41h40v20h59v80h57V90h92v46h54v115H178Z"/>
    <path fill="#eed8a5" d="M321 89h12v12h-12zm16 0h11v12h-11zm52-8h29v14h-29zm-17 35h35v14h-35zm142-15h19v9h-19zm0 15h19v8h-19z"/>
    <path fill="#476e72" d="M120 232V90q37-33 69 0 80-16 73 47 38-9 58 41 50-28 101 23 16-59 63-36 3-57 58-49 21-63 64-38 24-61 48-32v190Z"/>
    <path fill="#659895" d="M432 176q11-27 48-17 9-64 62-53 16-45 53-36 14 0 18 20-16-7-35 15-22 42-47 22-5 19-32 27l-11 18ZM169 80q37-25 55 10 45-3 42 38l-22-10-27 4-9-16-49-1Z"/>
    <path class="rain" :fill="'url(#' + id + '-drops)'" d="M75-115h610v406H75Z"/>
    <path fill="#23404e" d="M225 0h16v224h-16zm222 0h22v225h-22zm163 0h30v246h-30zM90 219h550v49H90zM95 49h524v9H95Z"/>
    <path fill="#587e80" d="M241 0h5v224h-5zm228 0h6v224h-6zM160 220h480v8H160Z"/>
    <!-- Repeating shelves are offset so the worn bindings do not line up. -->
    <path d="M0 0h180v306H0z" fill="#1c3443"/>
    <g v-for="row in 3" :key="row" :transform="'translate(0 ' + (row * 91 - 15) + ')'">
      <g v-for="n in 11" :key="n" :transform="'translate(' + (n * 15 - 14) + ' 0)'">
        <rect width="14" :height="52 + (n * row * 13) % 29" :y="-52 - (n * row * 13) % 29" :fill="spines[(n * 3 + row) % spines.length]"/>
        <path d="M1-7h12M1-42h12M4-35h6v16H4Z" fill="#f1dfbd" stroke="#eed7a8" opacity=".7"/>
      </g>
      <path fill="#764549" d="M0 0h179v12H0Z"/><path stroke="#c17b53" d="M0 0h179" stroke-width="4"/>
    </g>
    <path d="M165 0h21v280h-21z" fill="#794e43"/>
    <path fill="#573e3d" d="M0 281 501 226l139 36v98H0Z"/>
    <path fill="#a06549" d="m0 328 549-88 91 32v88H0Z"/>
    <path class="glow" :fill="'url(#' + id + '-lamp)'" d="M82 2h489v398H82Z"/>
    <path fill="#74432c" opacity=".42" d="m68 350 492-106-473 108zm248 14 286-108-264 108z"/>
    <ellipse fill="#5e4338" cx="265" cy="270" rx="66" ry="12"/>
    <path stroke="#704139" fill="none" d="M265 261V122q0-15 15-15h62" stroke-width="13"/>
    <path stroke="#ffcb6f" fill="none" d="M268 261V122q0-15 15-15h61" stroke-width="5"/>
    <path d="M207 267q31-30 57-26 28-2 56 26-66 13-113 0" fill="#9c5733" stroke="#503831" stroke-width="4"/>
    <path d="M239 249q29-14 57 4l-51 2Z" fill="#ffcd68"/>
    <ellipse cx="338" cy="146" rx="68" ry="15" fill="#fff8c2"/>
    <path d="M263 143q4-55 39-57h78q28 2 31 57Z" fill="#0c554c" stroke="#21464c" stroke-width="4"/>
    <path d="M286 127q7-34 22-34h61q-21 14-15 34Z" fill="#26816a"/><path d="M308 97h33l-15 8h-25Z" fill="#a8cca0"/>
    <path d="M273 148v50" stroke="#e3ad56" stroke-width="2"/><circle cx="273" cy="199" r="4" fill="#f3bf65"/>
    <!-- An open spread catches the warmest part of the pool of light. -->
    <path fill="#542f31" d="M195 331 326 250l211 7 59 76-196 19Z"/>
    <path d="m209 318 88-56q47-21 98 5 45-22 115-6l67 58-174 21Z" fill="#e3ab68" stroke="#5a3f34" stroke-width="4"/>
    <path fill="#ffebaf" d="m211 314 84-60q48-14 101 9l7 71q-51-33-192-20Z"/>
    <path fill="#fff6ce" d="M396 263q35-23 111-12l68 62q-97-16-172 21Z"/>
    <path d="M392 264q10 6 21-6l-9 73Z" fill="#cc885a"/>
    <path d="m294 270q29-11 80 1m-88 8q53-8 87 3m-106 7q50-8 103 5m55-21q17-10 80-6m-76 15q27-10 76-8m-72 22q50-15 92-10" fill="none" stroke="#a87a57" stroke-width="2"/>
    <path d="M409 262q12 42 61 80l-11-1 1 10q-51-50-55-87Z" fill="#c3422e"/>
  </g>
</template>

<style scoped>
.rain { animation: rain 1.55s linear infinite; }
.glow { animation: glow 5s ease-in-out infinite alternate; }
@keyframes rain { to { transform: translateY(98px); } }
@keyframes glow { to { opacity: .77; } }
</style>
