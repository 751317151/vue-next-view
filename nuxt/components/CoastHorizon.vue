<template>
  <!-- Part of the initial HTML. The crossing and water stay visible even if
       the high resolution artwork cannot be fetched or JavaScript is off. -->
  <svg class="coast-horizon" aria-hidden="true" viewBox="0 0 1440 810" preserveAspectRatio="xMidYMid slice">
    <g fill="var(--cloud)">
      <path opacity=".35" d="M-5 424q28-20 75-18 31-92 134-76 10-52 74-46 74-143 163-52 34-25 70 10 40-8 60 41 72-26 123 78 52-20 84 31l58 24-331-12-274 29Z"/>
      <path opacity=".68" d="M620 422q42-25 99-26 22-48 69-36 5-72 92-66 40-104 121-78 53-89 119-13 73-16 78 67 55-4 77 55 62-53 119-5l55 6v99l-352-21-171 17-108-12Z"/>
      <path opacity=".4" d="M879 265q26-67 114-62 45-115 151-39-94-52-138 52-73-6-127 49M660 435l145-4 89 6-114 2Zm-316-244 106-6 104 6-117 4Zm751 271 161-9 121 5-130 9Z"/>
    </g>
    <circle cx="924" cy="484" r="74" fill="#fff8bf" opacity=".17"/>
    <circle cx="924" cy="484" r="53" fill="#fff7d8"/>
    <path fill="var(--far)" d="M0 540l131-55 106 34 74-16 70 21 81-30 84 43 72-21 85 47 63-39 88 27 36-29 32 9 55-28 71 40 143-94 91 56 70 12 68-28v153H0Z"/>
    <path fill="var(--near)" d="M0 510l91 26 78-12 84 39 99-18 42 17 38-8 110 41 63-18 81 23 62-7 48 11 93-27 56 6 74-38 42 11 114-45 44 11 72-39 69 20v133H0Z"/>
    <path fill="var(--water)" d="M0 629h1440v181H0z"/>
    <path fill="var(--cloud)" opacity=".58" d="m761 635 200-3 113 3-141 2-119-1zm84 10 93-3 74 2-53 2zm-20 8 90-2 29 3zm88 12 95-3 48 3-110 2zm-116 10 126-3 39 3zm23 23 75-5 113 3-132 4zm-330-43 55-3 87 2-112 3zm33 33 118-3 39 2-38 3zM26 652l291-4-24 5zm1042-7 230-3 83 3-199 3z"/>
    <g fill="currentColor" stroke="currentColor" stroke-linejoin="round">
      <path d="M0 736l471-5 237 3 732-10v86H0Z"/>
      <path d="M0 704h604m227 0h610M165 702v38m112-38v38m110-38v38m126-38v38m388-38v38m116-38v38m110-38v38m110-38v38m110-38v38" fill="none" stroke-width="6"/>
      <g id="coast-signal">
        <path d="M867 738V502m-32 9 64-42m0 42-64-42m4 78h56" fill="none" stroke-width="10"/>
        <circle cx="847" cy="546" r="15"/><circle cx="887" cy="546" r="15"/>
        <circle cx="847" cy="546" r="8" fill="#ff9e69"/>
        <path d="M879 561v172m-12-139h12m-12 28h12m-12 28h12m-12 28h12m-12 28h12" fill="none" stroke-width="3"/>
      </g>
      <use href="#coast-signal" transform="translate(-525 -110) scale(1.14)"/>
      <path d="m594 738-28-283m430 270 36-411" fill="none" stroke-width="6"/>
      <path d="M698 732l4-35h-15l9-43-9-11 5-10 9-4q-1-27 18-17 6 3 5 14 7 8 23 3-6 12-22 12l6 14-10 4 11 38h-15l1 35h-6l-3-35-6 35Z"/>
    </g>
  </svg>
</template>

<style scoped>
.coast-horizon {
  --cloud: #edfcff; --far: #79b5bf; --near: #507f90; --water: #459cb9;
  position: absolute; inset: -1%; width: 102%; height: 102%; color: #193e55;
  background: linear-gradient(#1264a3, #58c1e6 44%, #ffe8bc 74%, #267197);
}
html.bs-dark .coast-horizon {
  --cloud: #ffca98; --far: #9e7894; --near: #64577f; --water: #866794;
  color: #302b4c; background: linear-gradient(#242859, #976eae 42%, #ff9b77 63%, #ffce91 77%, #573f70);
}
</style>
