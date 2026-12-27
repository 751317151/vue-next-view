<script setup lang="ts">
const id = useId();
</script>

<template>
  <g>
    <defs>
      <linearGradient :id="id + '-morning'" x2="0" y2="1">
        <stop stop-color="#58b0dd"/><stop offset="1" stop-color="#ffefc4"/>
      </linearGradient>
      <linearGradient :id="id + '-ocean'" x2="0" y2="1">
        <stop stop-color="#66bdcd"/><stop offset="1" stop-color="#206984"/>
      </linearGradient>
    </defs>
    <path :fill="'url(#' + id + '-morning)'" d="M0 0h640v160H0z"/>
    <g fill="#fffdeb">
      <path d="M-5 120q27-17 54-14 8-39 50-32 34-64 81-15 38-10 49 28 37-4 46 17l53 6-179-2-66 11Z"/>
      <path opacity=".82" d="M283 90q20-9 49-6 30-34 65-20 23-43 61-30 36-42 78 6 25-10 41 20 44-6 63 25l-166-3-86 9Zm-25 34 156-6-71 8Z"/>
    </g>
    <path fill="#80afaf" d="m0 122 103-13 35 8 29-4 47 17 42-2 28 9 70 2 46-17 48 6 88-34 91 24 13-4v46H0Z"/>
    <path :fill="'url(#' + id + '-ocean)'" d="M0 139h640v87H0z"/>
    <path fill="#fff6cc" d="m188 145 116-2-66 4zm68 12 94-2-27 3zm109 4 77-1-43 3zm-170 7 65-2-18 3zm284-22 79-2-31 3z"/>
    <g class="sail" fill="#fffadf">
      <path d="M410 146v-34l-18 33zm4-26 11 26h-11zM392 148h36l-8 5h-23Z"/>
      <path stroke="#ffedcb" d="m370 155 36-1m-7 3 21-1"/>
    </g>
    <g fill="#e8d7b1">
      <path d="m0 210 203-34 84 28 28-5 79 10 88-34 158 18v78H0z"/>
      <path fill="#c9774d" d="m356 208 34-33 95-2 44 27-102-1-33 14Zm-218-12 16-29h89l40 28H175Z"/>
      <path fill="#56859a" d="m170 218 57-32 76 3 36 26-61-2-44 15zm283 9 22-29h82l19 24zM0 212l71-35 52 9 31 30z"/>
      <path fill="#466271" d="M398 180h10v24h-10zM215 195h10v16h-10zm240 12h8v13h-8zm-29 2h16v12h-16z"/>
    </g>
    <g stroke="#30556a" fill="none" stroke-linecap="round">
      <path stroke-width="1.7" d="M-4 54Q169 106 414-6M0 67Q180 109 459-4M470 12q74 42 177 45"/>
      <path stroke-width="2.4" d="M296 70q7-4 12 4 5-6 14-5m-41 12q6-2 10 4 4-4 10-4"/>
    </g>
    <path fill="#294e66" d="M0 0h56v223h584v36H0zm134 0h22v223h-22zm355 0h20v223h-20z"/>
    <path fill="#fff9dc" d="M56 219h582v6H56zm101-219h7v219h-7zm349 0h7v220h-7z"/>
    <path fill="#e5a667" d="M0 250h640v110H0z"/>
    <path fill="#ffe4a0" d="M0 242h640v17H0zm150 17h249L251 360H0Zm294 0h160l-84 101H300Z"/>
    <path stroke="#b17d55" opacity=".68" d="M0 312h642M24 268h222m235 7h153m-92 51h76M0 343h260"/>
    <path fill="#896051" opacity=".55" d="M283 270h135l-139 85H64Zm-190 8h71L0 356v-51Z"/>
    <!-- Water glass and a wandering pothos. -->
    <path d="M98 181v16q-16 13-15 29l5 58q30 12 65-1l3-64q-1-15-17-25v-14z" fill="#99d8cb" fill-opacity=".66" stroke="#426e71" stroke-width="3"/>
    <path d="M87 226q36-5 66-1l-3 55q-27 9-60 0Z" fill="#5baaa8" opacity=".77"/>
    <path d="M96 210q-6 10 2 57m43-41v36m-44-77h39" stroke="#fff7cf" stroke-width="4" fill="none"/>
    <path d="M115 264Q103 148 188 69m-62 174Q117 96 12 78m96 86q76-41 113-21" stroke="#376642" fill="none" stroke-width="4"/>
    <path fill="#38785c" d="M169 94q-7-62 70-63-5 49-70 63m-53 67q-12-24-40-23-50-1-58 27 36 16 98-4M105 106Q70 39 5 59q13 42 100 47m69 31q29 62 78 19-19-36-78-19"/>
    <path fill="#82a952" d="M119 110Q76 50 122 13q33 53-3 97m27 8q40 6 62-26-42-8-62 26M67 162q-46 14-18 66 34-14 18-66"/>
    <g class="steam" stroke="#fffce6" stroke-linecap="round" stroke-width="5" fill="none">
      <path d="M317 176c-24-27 24-31 3-58m25 54c-17-16 19-36 7-54"/>
    </g>
    <g stroke="#204e69" stroke-width="4">
      <path fill="none" stroke-width="14" d="M387 206c77-27 55 65-4 48"/>
      <path fill="none" stroke-width="9" d="M387 206c77-27 55 65-4 48" stroke="#ffeec5"/>
      <path fill="#fff6db" d="M263 189q0 72 20 89 50 18 92 0 16-10 19-89Z"/>
      <ellipse cx="328.5" cy="189" rx="65.5" ry="12" fill="#ffe8bf"/>
    </g>
    <ellipse cx="328" cy="193" rx="54" ry="6" fill="#996341"/>
    <path fill="#6d9db1" opacity=".38" d="M266 195q17 9 52 9-11 60 48 76-57 12-82-4-15-24-18-81"/>
    <path fill="#1c6185" d="M316 240q21-21 42-3-19 23-42 6l-13 10v-24Z"/>
    <circle cx="347" cy="237" r="2" fill="#fff5c9"/>
    <path fill="#fff9e4" d="m395 300 126-22 91 10 63 94H334Z"/>
    <path fill="#b68962" d="m519 278-9 82h-5Z"/>
    <path fill="none" stroke="#788284" stroke-width="1.7" d="m414 314 70-14m-75 30 62-12m-81 31 95-17m54-31 46 5m-47 8 63 6"/>
    <path fill="#fff8e0" class="curtain" opacity=".88" d="M508-4q39 74 14 128-26 54-17 107l37-13q11-38 25-51-17 55-5 93l23-13q8 1 22-8 10-50 32-58L664-4Z"/>
  </g>
</template>

<style scoped>
.sail { animation: sail 17s ease-in-out infinite alternate; }
.curtain { transform-origin: 560px 0; animation: breeze 5.5s ease-in-out infinite alternate; }
.steam { animation: steam 3.2s ease-in-out infinite; }
@keyframes sail { to { transform: translateX(-67px); } }
@keyframes breeze { to { transform: skewX(-8deg); } }
@keyframes steam { 0% { opacity: 0; transform: translateY(8px); } 35% { opacity: .8; } 100% { opacity: 0; transform: translate(5px,-27px); } }
</style>
