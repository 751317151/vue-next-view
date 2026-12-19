<script setup lang="ts">
import { relatedReadingAffinity } from '../../src/utils/related-reading';
import type { PublicArticle } from '../types/public';
import { articleArt, formatDate } from '../utils/article-art';

const props = defineProps<{
  current: Pick<PublicArticle, 'category' | 'tags'>;
  recommendations?: PublicArticle['recommendations'];
}>();

const books = computed(() => (props.recommendations || []).slice(0, 4).map((article) => {
  const affinity = relatedReadingAffinity(props.current, article);
  return {
    ...article,
    ...affinity,
    art: articleArt(article),
  };
}));
</script>

<template>
  <section v-if="books.length" class="next-books" aria-labelledby="recommendations-title">
    <header class="next-books__head">
      <div>
        <p class="next-books__eyebrow">RELATED ARTICLES</p>
        <h2 id="recommendations-title">相关文章</h2>
        <p class="next-books__intro">根据当前文章的标签和分类，挑一篇接着读。</p>
      </div>
      <svg class="next-books__keeper" viewBox="0 0 100 85" fill="none" aria-hidden="true">
        <path d="M19 50C15 16 77 10 80 49L77 65H22Z" fill="var(--bs-tint-pink)" stroke="var(--bs-ink-line)" stroke-width="1.4"/>
        <path d="M27 30 23 23M74 28 79 20" stroke="var(--bs-pink)" stroke-width="2" stroke-linecap="round"/>
        <ellipse cx="39" cy="41" rx="1.6" ry="2" fill="var(--bs-ink)"/><ellipse cx="60" cy="41" rx="1.6" ry="2" fill="var(--bs-ink)"/>
        <path d="M45 46Q50 51 54 45" stroke="var(--bs-ink)" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M17 55 49 59 79 50 82 68 50 77 18 72Z" fill="var(--bs-yellow)" stroke="var(--bs-ink-on-accent)" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M49 59 50 77M23 60 43 63M56 62 74 57M56 67 71 63" stroke="var(--bs-ink-on-accent)" stroke-opacity=".45" stroke-linecap="round"/>
        <path d="M28 53 24 59M72 51 75 56" stroke="var(--bs-ink)" stroke-width="2" stroke-linecap="round"/>
        <path d="m85 31 2-5 2 5 5 2-5 2-2 5-2-5-5-2Z" fill="var(--bs-mint)"/>
      </svg>
    </header>
    <ol class="next-books__shelf">
      <li v-for="(book, index) in books" :key="book.slug" class="next-books__book">
        <span class="next-books__binding" aria-hidden="true"></span>
        <div class="next-books__label"><span>VOL. {{ String(index + 1).padStart(2, '0') }}</span><span class="next-books__reason"><template v-if="book.sharedTags.length">也在写 {{ book.sharedTags[0] }}</template><template v-else-if="book.sameCategory">同在「{{ book.category }}」</template><template v-else>换个话题逛逛</template></span></div>
        <div class="next-books__cover">
          <span class="next-books__art" :style="book.art.style" aria-hidden="true"><b>{{ book.art.emoji }}</b><i>✦</i></span>
          <div class="next-books__story">
            <h3><NuxtLink class="next-books__title" :to="'/article/' + encodeURIComponent(book.slug)">{{ book.articleTitle }}</NuxtLink></h3>
            <p class="next-books__date">写于 <time :datetime="book.createTime">{{ formatDate(book.createTime) }}</time></p>
          </div>
        </div>
        <!-- Native state is intentionally unbound: early clicks and no-JS reading stay native. -->
        <details class="next-books__peek">
          <summary>
            <span class="next-books__leaf" aria-hidden="true">⌑</span>
            <span class="next-books__when-closed">翻看简介</span><span class="next-books__when-open">合上简介</span><span class="next-books__sr">：{{ book.articleTitle }}</span>
            <span class="next-books__fold" aria-hidden="true">⌄</span>
          </summary>
          <div class="next-books__page">
            <p class="next-books__description">{{ book.summary?.trim() || '这页还没有简介，可以直接翻进故事里。' }}</p>
            <div v-if="book.sharedTags.length" class="next-books__shared-tags"><span>共同标签</span><ul><li v-for="tag in book.sharedTags" :key="tag">{{ tag }}</li></ul></div>
            <p v-if="book.sameCategory" class="next-books__category">同在「{{ book.category }}」里散步</p>
          </div>
        </details>
      </li>
    </ol>
    <p class="next-books__foot"><span aria-hidden="true">✦</span> 也可以回到归档，按年份继续找。</p>
  </section>
</template>

<style scoped>
.next-books { margin-top: 3.4rem; color: var(--bs-ink-body); }
.next-books *, .next-books *::before, .next-books *::after { box-sizing: border-box; }
.next-books__head { display: flex; align-items: center; justify-content: space-between; gap: .7rem; padding: 0 .15rem; }
.next-books__eyebrow { margin: 0 0 .4rem; color: var(--bs-accent-ink); font: .6rem/1.6 ui-monospace, monospace; letter-spacing: .12em; }
.next-books__head h2 { margin: 0; color: var(--bs-ink); font-size: clamp(1.4rem, 3vw, 1.75rem); font-weight: 500; letter-spacing: .06em; }
.next-books__intro { margin: .5rem 0 0; color: var(--bs-ink-soft); font-size: .84rem; line-height: 1.8; }
.next-books__keeper { width: 92px; height: 82px; flex: 0 0 auto; align-self: flex-end; }
.next-books__shelf { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 1.2rem; margin: 1.25rem 0 0; padding: 0; list-style: none; }
.next-books__book { position: relative; min-width: 0; padding: 1rem 1rem .4rem 1.55rem; border: 1px solid var(--bs-border-accent); border-radius: .3rem 1rem 1rem .3rem; background: var(--bs-paper); box-shadow: 3px 4px 0 var(--bs-tint-yellow), 5px 6px 0 var(--bs-ink-faint); }
.next-books__book:nth-child(even) { --book-accent: var(--bs-tint-lilac); }
.next-books__binding { position: absolute; inset: -1px auto -1px -1px; width: .6rem; border: 1px solid var(--bs-border-accent); border-radius: .3rem 0 0 .3rem; background: var(--book-accent, var(--bs-tint-pink)); }
.next-books__binding::after { position: absolute; top: 18%; bottom: 18%; left: .22rem; border-left: 1px dashed var(--bs-ink-faint); content: ''; }
.next-books__label { display: flex; align-items: baseline; gap: .55rem; margin-bottom: .9rem; }
.next-books__label > span:first-child { flex: 0 0 auto; color: var(--bs-ink-soft); font: .58rem/1.5 ui-monospace, monospace; letter-spacing: .08em; }
.next-books__reason { min-width: 0; margin-left: auto; color: var(--bs-accent-ink); font-size: .75rem; line-height: 1.6; text-align: right; overflow-wrap: anywhere; }
.next-books__cover { display: grid; grid-template-columns: 3.8rem minmax(0, 1fr); align-items: start; gap: .9rem; }
.next-books__art { position: relative; display: grid; place-items: center; height: 5.1rem; border: 1px solid var(--bs-ink-line); border-radius: .15rem .5rem .5rem .15rem; box-shadow: 2px 2px 0 var(--bs-paper), 3px 3px 0 var(--bs-ink-faint); transform: rotate(-4deg); transition: transform var(--bs-dur-quick) var(--bs-ease-soft); }
.next-books__art::before { position: absolute; inset: 0 auto 0 .28rem; width: 1px; background: rgba(57,45,79,.18); content: ''; }
.next-books__art b { font-size: 1.6rem; font-weight: 400; }
.next-books__art i { position: absolute; bottom: .3rem; font-style: normal; color: var(--bs-ink-on-accent); font-size: .65rem; }
.next-books__story { min-width: 0; }
.next-books__story h3 { margin: 0; font-size: 1rem; font-weight: 500; }
.next-books__title { display: flex; align-items: center; min-height: 44px; color: var(--bs-ink); line-height: 1.7; text-decoration: underline; text-decoration-color: transparent; text-underline-offset: .22em; overflow-wrap: anywhere; transition: text-decoration-color var(--bs-dur-quick) ease; }
.next-books__title:hover { text-decoration-color: var(--bs-pink); }
.next-books__book:focus-within .next-books__art { transform: rotate(0); }
@media (hover: hover) and (pointer: fine) { .next-books__book:hover .next-books__art { transform: rotate(0) translateY(-2px); } }
.next-books__date { margin: .45rem 0 0; color: var(--bs-ink-soft); font-size: .68rem; line-height: 1.6; }
.next-books__peek { margin-top: 1rem; border-top: 1px dashed var(--bs-border-accent); }
.next-books__peek summary { display: flex; align-items: center; gap: .5rem; min-height: 44px; padding: .5rem 0; color: var(--bs-ink-body); font-size: .78rem; list-style: none; cursor: pointer; }
.next-books__peek summary::-webkit-details-marker { display: none; }
.next-books__title:focus-visible, .next-books__peek summary:focus-visible { outline: 2px solid var(--bs-link); outline-offset: 4px; border-radius: .25rem; }
.next-books__leaf { display: inline-grid; place-items: center; width: 1.3rem; height: 1.4rem; border: 1px solid var(--bs-ink-faint); border-radius: 1px 4px 4px 1px; background: var(--bs-tint-yellow); color: var(--bs-ink-body); transform-origin: left center; }
.next-books__fold { margin-left: auto; color: var(--bs-accent-ink); font-size: 1rem; }
.next-books__when-open { display: none; }
.next-books__peek[open] .next-books__when-open { display: inline; }
.next-books__peek[open] .next-books__when-closed { display: none; }
.next-books__peek[open] .next-books__fold { transform: rotate(180deg); }
.next-books__peek[open] .next-books__leaf { animation: next-book-turn var(--bs-dur-mid) var(--bs-ease-glide); }
.next-books__page { padding: .75rem .1rem .8rem; border-top: 1px solid var(--bs-border-accent); animation: next-book-unfold var(--bs-dur-base) var(--bs-ease-glide); }
.next-books__description { margin: 0; color: var(--bs-ink-body); font-size: .86rem; line-height: 1.95; overflow-wrap: anywhere; }
.next-books__shared-tags { margin-top: .85rem; color: var(--bs-ink-soft); font-size: .67rem; line-height: 1.6; }
.next-books__shared-tags ul { display: flex; flex-wrap: wrap; gap: .35rem; margin: .3rem 0 0; padding: 0; list-style: none; }
.next-books__shared-tags li { min-width: 0; max-width: 100%; padding: .1rem .4rem; border: 1px solid var(--bs-border-accent); border-radius: .25rem; color: var(--bs-ink-body); background: var(--book-accent, var(--bs-tint-pink)); overflow-wrap: anywhere; }
.next-books__category { margin: .65rem 0 0; color: var(--bs-ink-soft); font-size: .7rem; line-height: 1.7; overflow-wrap: anywhere; }
.next-books__foot { display: flex; justify-content: center; align-items: center; gap: .6rem; margin: 1.4rem 0 0; color: var(--bs-ink-soft); font-size: .74rem; line-height: 1.8; }
.next-books__foot::before, .next-books__foot::after { width: 2rem; border-top: 1px solid var(--bs-border-accent); content: ''; }
.next-books__foot > span { color: var(--bs-accent-ink); }
.next-books__sr { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@keyframes next-book-turn { 0% { transform: perspective(100px) rotateY(0); } 55% { transform: perspective(100px) rotateY(-65deg); } 100% { transform: perspective(100px) rotateY(0); } }
@keyframes next-book-unfold { from { opacity: .25; transform: translate(4px, 3px); } to { opacity: 1; transform: translate(0, 0); } }
@media (max-width: 640px) { .next-books__shelf { grid-template-columns: minmax(0, 1fr); gap: 1.1rem; } .next-books__keeper { width: 72px; height: 68px; } .next-books__book { padding-right: .9rem; padding-left: 1.35rem; } .next-books__cover { grid-template-columns: 3.2rem minmax(0, 1fr); gap: .75rem; } .next-books__art { height: 4.4rem; } .next-books__intro { font-size: .79rem; } .next-books__foot { gap: .4rem; font-size: .69rem; } .next-books__foot::before, .next-books__foot::after { width: 1rem; } }
@media (prefers-reduced-motion: reduce) { .next-books *, .next-books *::before, .next-books *::after { animation: none !important; transition: none !important; } }
:global(html.bs-reduced-motion .next-books *), :global(html.bs-motion-paused .next-books *) { animation: none !important; transition: none !important; }
@media print { .next-books { display: none; } }
</style>
