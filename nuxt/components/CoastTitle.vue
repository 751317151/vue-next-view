<template>
  <!-- Original brush lettering for 生活倒影. Keep the site name as real text in the heading. -->
  <svg class="coast-title" viewBox="0 0 538 164" fill="currentColor" aria-hidden="true" focusable="false">
    <g transform="translate(9 22) skewX(-7)">
      <g class="ink">
        <path d="M43 13Q49 12 48 20Q41 38 20 54L14 56Q32 34 36 17Q36 11 43 13M31 41Q32 37 37 36L100 24Q111 22 112 29Q114 33 102 33L40 43Q33 45 31 41M69 0Q76 1 76 8L73 103L66 103Q65 54 65 8Q62 0 69 0M30 70Q25 67 32 64L91 53Q103 52 103 58Q104 61 93 62L36 72Q32 73 30 70M8 111Q2 107 10 105Q82 91 121 90Q131 90 132 95Q132 101 124 100Q77 97 18 112Q11 114 8 111" />
      </g>
      <g class="ink" transform="translate(138 4)">
        <path d="M4 16Q-1 9 7 10Q29 16 24 25Q22 30 16 25ZM0 44Q-3 38 5 40Q26 45 20 53Q18 58 12 53ZM26 62Q31 54 30 64Q21 92 13 108Q9 115 5 108Q1 100 5 95Q14 87 26 62M99 -2Q111 -2 105 5Q91 15 48 24Q36 26 43 21Q78 8 95 0M37 53Q28 48 37 46Q82 36 118 32Q128 31 128 38Q128 41 118 41Q90 41 42 53Q39 54 37 53M77 16Q85 11 85 19L82 68L74 70Q73 17 77 16M48 69Q52 67 56 71L61 110Q58 117 54 111Q50 94 46 76Q44 70 48 69M51 71Q75 64 100 61Q113 60 111 68L104 103Q101 113 96 106L95 101L101 70Q78 72 54 79M57 101L96 94Q105 95 101 102L58 109" />
      </g>
      <g class="ink" transform="translate(275 -8)">
        <path d="M34 3Q43 3 39 12Q21 48 1 59Q-4 61 0 55Q22 29 29 8Q29 2 34 3M21 38Q28 34 28 43L26 111Q25 121 20 117Q16 113 17 104ZM43 26Q35 20 43 18L79 11Q87 11 87 16Q87 20 78 20L49 26ZM57 24Q66 17 65 26L50 52L77 44L70 33Q69 27 75 31Q91 43 87 53Q84 58 79 51L46 61Q37 62 39 55Q49 44 57 24M56 56Q62 52 64 60L63 95L55 98ZM39 76Q33 71 41 69L76 62Q85 62 81 69L45 77ZM37 109Q31 105 37 101L81 84Q88 82 83 88Q63 102 43 110ZM95 26Q101 23 101 31L99 80Q96 87 92 81L91 32Q90 27 95 26M115 1Q124 -2 124 9Q126 77 121 109Q119 121 112 119L93 104Q89 99 96 101L111 106Q117 67 112 8Q110 3 115 1" />
      </g>
      <g class="ink" transform="translate(412 -14)">
        <path d="M15 15Q17 10 23 14L27 49Q25 55 21 51Q18 48 15 15M20 14Q35 8 61 6Q69 6 68 14L63 45Q61 50 56 44L59 14L21 21ZM23 29L58 22L59 28L23 35ZM24 44L59 37L60 44L24 50ZM36 50Q41 46 46 52L49 59L40 61ZM4 69Q-3 65 5 62L70 52Q80 51 79 58L9 70ZM18 75Q21 69 26 76L28 91Q25 98 21 92ZM25 74L58 68Q65 68 63 75L59 88L25 94L24 88L52 83L54 76L25 81ZM38 91L46 90L45 116Q45 124 38 121L26 113Q24 110 31 111L37 112ZM20 96Q26 95 23 102Q14 111 1 114Q-4 113 2 109ZM54 95Q57 91 63 95L72 102Q77 113 66 108ZM107 5Q116 3 114 11Q97 33 76 37Q71 38 76 33Q99 16 107 5M111 40Q121 36 118 45Q98 67 76 72Q70 74 75 68Q98 53 111 40M116 74Q127 69 124 79Q105 106 65 120Q56 123 60 118Q94 98 116 74" />
      </g>
    </g>
    <path class="wake" d="M30 149C167 123 184 160 335 132S461 136 517 123M134 153Q197 159 276 147" fill="none" stroke="#ffda80" stroke-width="3.3" stroke-linecap="round" pathLength="1" />
  </svg>
</template>

<style scoped>
.coast-title { display: block; width: 100%; overflow: visible; transform: rotate(-3deg); filter: drop-shadow(1px 4px 9px #092f5266); }
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) .ink { animation: ink .65s cubic-bezier(.16,1,.3,1) backwards; }
  .ink:nth-child(2) { animation-delay: .085s !important; }
  .ink:nth-child(3) { animation-delay: .17s !important; }
  .ink:nth-child(4) { animation-delay: .255s !important; }
  html:not(.bs-reduced-motion,.bs-motion-paused) .wake { stroke-dasharray: 1; animation: wake .84s .45s ease-out backwards; }
}
@keyframes ink { from { opacity: 0; translate: -8px 18px; rotate: 3deg; } }
@keyframes wake { from { stroke-dashoffset: 1; } }
</style>
