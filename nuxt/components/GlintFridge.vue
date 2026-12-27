<script setup lang="ts">
const id = useId();
</script>

<template>
  <g>
    <defs>
      <linearGradient :id="id + '-door'" x2=".35" y2="1">
        <stop stop-color="#235a64"/><stop offset=".5" stop-color="#70b4ad"/><stop offset="1" stop-color="#529098"/>
      </linearGradient>
      <linearGradient :id="id + '-note'" x2=".75" y2="1">
        <stop stop-color="#ffd575"/><stop offset=".48" stop-color="#fff3ba"/><stop offset="1" stop-color="#ffdd82"/>
      </linearGradient>
    </defs>
    <path fill="#fbcb87" d="M0 0h640v360H0z"/>
    <path fill="#ffecba" d="M446 27h190v167H446z"/>
    <path fill="#f9b376" d="M456 119h179v68H456z"/>
    <circle cx="571" cy="117" r="36" fill="#fffbe0"/>
    <path fill="#c7805a" d="m459 97 42 33 29-9 82 23 28-25v68H459z"/>
    <path d="M472 102h165m-93-71v157m-66 12h162" stroke="#b46749" stroke-width="8"/>
    <path fill="#b57954" d="M449 234h191v126H449z"/>
    <path fill="#74404b" d="M455 254h185v27H455z"/>
    <path fill="#fcf0bf" d="M493 222h93v12h-93zm8-21h83v16h-83z"/>
    <path fill="#315564" d="M4 0h478q14 0 15 19v341H4z"/>
    <path fill="#183e4e" d="M0 48h465v18H0z"/>
    <path :fill="'url(#' + id + '-door)'" d="M0 0h452q16 0 16 16v38H0zm0 65h452q16 0 16 17v278H0z"/>
    <path d="M10 70h435q15 0 15 13v258M3 47h440" fill="none" stroke="#b4d8bf" stroke-width="3.5"/>
    <path fill="#ffe7a9" opacity=".32" d="M78 65h165L0 277V136ZM283 65h162L134 360H0v-44Z"/>
    <g class="reflection" fill="#fff0af" opacity=".24">
      <path d="m393 0-61 53h112l24-27V0ZM126 360 443 65q25-6 24 16v32L247 360Z"/>
    </g>
    <g transform="translate(-8 148) rotate(-12)">
      <path fill="#214551" opacity=".35" d="M-14 3h160v138H-14z"/>
      <path fill="#fff4d3" d="M-9 0h154v132H-9z"/>
      <path fill="#91d4e0" d="M-4 8h141v100H-4z"/>
      <path fill="#57827a" d="M-3 63 26 37l24 22 9-5 17 18 40-12 21-16v41H-3Z"/>
      <path fill="#2d7a99" d="M-4 74h141v35H-4Z"/>
      <path fill="#ffefb8" d="M82 78V40L64 75zm6-24 12 23-13 1zM60 81h44l-9 6H67z"/>
      <circle cx="73" cy="6" r="14" fill="#ec854b" stroke="#ce5546" stroke-width="3"/>
      <circle cx="69" cy="2" r="4" fill="#ffdb7a"/>
    </g>
    <path opacity=".4" fill="#143445" d="m159 110 221 27-22 183-78 1-134-12Z"/>
    <g transform="rotate(5 269 205)">
      <path :fill="'url(#' + id + '-note)'" d="M157 114h224l-2 169-37 28H151Z"/>
      <path d="m343 311 1-35 35 7Z" fill="#db9c45"/>
      <path d="m343 311 8-36 28 8Z" fill="#fff3b7"/>
      <g fill="#4a4740" text-anchor="middle" font-size="30" letter-spacing="3">
        <text x="267" y="191">记得给自己</text>
        <text x="267" y="240">买点甜的</text>
      </g>
      <path d="M196 255q72 4 134-4m-84 12 59-5m5 15q-11-12-17-6-7 9 20 21 19-26 8-24-6 0-11 9Z" fill="none" stroke="#c95e43" stroke-linecap="round" stroke-width="3"/>
    </g>
    <g stroke-linecap="round" stroke-linejoin="round">
      <path fill="#933e36" opacity=".54" d="M244 103q3-22 25-15 32-3 25 23-12 33-26 30-18-4-24-38"/>
      <path fill="#ed5c40" stroke="#773d36" stroke-width="3" d="M244 99q3-22 25-15 32-3 25 23-12 33-26 30-18-4-24-38Z"/>
      <path d="M268 82q-16-18-27-10l15 14-15 7 23 1 9 12 5-13 20 4-15-13 7-11-17 8 3-16Z" fill="#55945b" stroke="#2c5c50" stroke-width="2"/>
      <path d="M252 99v4m7 7 1 3m9 8v4m1-17v3m13-10v3m-4 9v2" stroke="#fff6bb" stroke-width="3"/>
    </g>
    <path fill="#244853" d="M419 128q29-6 28 14v150q0 16-30 10Z"/>
    <rect x="411" y="115" width="26" height="173" rx="10" fill="#b4b9aa" stroke="#34555c" stroke-width="3"/>
    <path d="M418 130v134m13-125v87" fill="none" stroke="#f9edd0" stroke-width="5" stroke-linecap="round"/>
    <g fill="#22535a">
      <path d="M612 255q-21-94 7-137l4 3q-27 40-6 134m2-83q-52-4-46-32 28 2 46 32m-4 17q23-38 37-30l-8 22z"/>
      <path d="M582 213h70l-9 61h-49Z" fill="#c5533a"/>
      <path d="M579 205h70v16h-70Z" fill="#eb8151"/>
    </g>
    <g class="motes" fill="#fffad4"><circle cx="395" cy="105" r="3"/><circle cx="530" cy="128" r="2"/><circle cx="552" cy="210" r="3"/><circle cx="155" cy="145" r="2"/></g>
  </g>
</template>

<style scoped>
.reflection { animation: sun 8s ease-in-out infinite alternate; }
.motes { animation: dust 6s ease-in-out infinite alternate; }
@keyframes sun { to { opacity: .04; } }
@keyframes dust { to { transform: translate(-23px,-37px); opacity: .15; } }
</style>
