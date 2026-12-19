<script setup lang="ts">
import { siteConfig } from '../../src/config/site';

const title = `制作说明 | ${siteConfig.name}`;
const description = '这张页面记下 BlackStar 如何制作和维护这个个人博客：用到的技术、视觉选择，以及动效的边界。';

usePageSeo({
  path: '/colophon',
  title,
  description,
  jsonLd: {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description,
    inLanguage: siteConfig.locale,
    isPartOf: { '@type': 'WebSite', name: siteConfig.name },
    about: { '@type': 'CreativeWork', name: '个人网站的设计与制作' },
  },
});

const samples = [
  { id: 'paper', label: '晒过的信纸', note: '暖白纸面 · 桃子色小记号', paper: '#fff3df', ink: '#43364b', accent: '#d87891', mark: '✿' },
  { id: 'night', label: '窗边夜色', note: '墨紫底色 · 蜜糖色标记', paper: '#30283b', ink: '#fff0d4', accent: '#f5cc78', mark: '☾' },
  { id: 'mint', label: '薄荷书签', note: '淡绿纸边 · 灰蓝色记号', paper: '#e9f1e8', ink: '#354a49', accent: '#718aaf', mark: '⌑' },
] as const;

const selectedId = ref<(typeof samples)[number]['id']>('paper');
const selectedSample = computed(() => samples.find((sample) => sample.id === selectedId.value) || samples[0]);
</script>

<template>
  <MigrationPage title="制作说明" description="写在站点边角的一页：这张纸怎么来的，打算怎么继续改。">
    <div class="colophon">
      <section class="colophon__opening" aria-labelledby="colophon-opening-title">
        <div class="colophon__opening-copy">
          <p class="colophon__eyebrow">COL·01 / MADE BY ONE PERSON</p>
          <h2 id="colophon-opening-title">我是 {{ siteConfig.author }}。<br />这是一张还在修改的桌面。</h2>
          <p>我做前端，也在这里写技术、生活和那些还没整理成结论的事。博客从旧站迁到 Nuxt 4；有些地方先搬稳，再一点点换成更顺手的样子。</p>
          <NuxtLink class="colophon__about-link" to="/about">认识写字的人 <span aria-hidden="true">↗</span></NuxtLink>
        </div>
        <div class="colophon__desk-doodle" aria-hidden="true">
          <span class="colophon__doodle-orbit"></span>
          <span class="colophon__doodle-paper"><i>VUE</i><b>Nuxt<br />4</b><small>还在打磨</small></span>
          <span class="colophon__doodle-star">✦</span>
          <span class="colophon__doodle-spark">✧</span>
        </div>
      </section>

      <section class="colophon__section" aria-labelledby="colophon-materials-title">
        <div class="colophon__section-heading">
          <span class="colophon__section-number" aria-hidden="true">01</span>
          <div><h2 id="colophon-materials-title">桌上常用的几样东西</h2><p>不是技术清单，是它们各自负责什么。</p></div>
        </div>
        <div class="colophon__materials">
          <article class="colophon__material colophon__material--vue">
            <span class="colophon__material-mark" aria-hidden="true">⌘</span>
            <h3>Vue · TypeScript</h3>
            <p>页面和小交互尽量拆成各自有名字的部件，改按钮时不用把整间屋子翻一遍。</p>
            <small>用来写：文章、书桌、留言和那些会回应的纸片。</small>
          </article>
          <article class="colophon__material colophon__material--nuxt">
            <span class="colophon__material-mark" aria-hidden="true">↗</span>
            <h3>Nuxt 4</h3>
            <p>迁移不只是换框架。我也在梳理页面入口、服务端数据和分享时该出现的内容。</p>
            <small>目前的工作：让新旧页面在同一套路由里好好相处。</small>
          </article>
          <article class="colophon__material colophon__material--css">
            <span class="colophon__material-mark" aria-hidden="true">✦</span>
            <h3>CSS · 一点点手作</h3>
            <p>纸张边、邮戳、星轨和小表情，尽量直接用样式画出来，不额外搬一整套动效舞台。</p>
            <small>用来做：能看出性格，但不挡着读文章。</small>
          </article>
        </div>
      </section>

      <section class="colophon__sample" aria-labelledby="colophon-sample-title">
        <div class="colophon__section-heading">
          <span class="colophon__section-number" aria-hidden="true">02</span>
          <div><h2 id="colophon-sample-title">挑一张纸样看看</h2><p>只切换这块小样，不会改变整站主题。</p></div>
        </div>
        <div class="colophon__sample-layout">
          <div class="colophon__sample-controls" role="group" aria-label="选择纸样">
            <button
              v-for="sample in samples"
              :key="sample.id"
              type="button"
              :aria-pressed="selectedId === sample.id"
              @click="selectedId = sample.id"
            >
              <span aria-hidden="true">{{ sample.mark }}</span>
              <span>{{ sample.label }}</span>
              <i aria-hidden="true">{{ selectedId === sample.id ? '✓' : '＋' }}</i>
            </button>
          </div>
          <div class="colophon__sample-preview" :style="{ '--sample-paper': selectedSample.paper, '--sample-ink': selectedSample.ink, '--sample-accent': selectedSample.accent }" aria-live="polite" aria-atomic="true">
            <span class="colophon__sample-stamp">BLACKSTAR<br />PERSONAL SITE</span>
            <span class="colophon__sample-flower" aria-hidden="true">{{ selectedSample.mark }}</span>
            <div><small>今天桌上铺着</small><strong>{{ selectedSample.label }}</strong><p>{{ selectedSample.note }}</p></div>
            <span class="colophon__sample-corner" aria-hidden="true">✦</span>
          </div>
        </div>
      </section>

      <section class="colophon__section colophon__section--motion" aria-labelledby="colophon-motion-title">
        <div class="colophon__section-heading">
          <span class="colophon__section-number" aria-hidden="true">03</span>
          <div><h2 id="colophon-motion-title">动画也要知道什么时候停</h2><p>动起来是为了让操作更清楚，不是为了让页面一直忙着。</p></div>
        </div>
        <ul class="colophon__motion-list">
          <li><span aria-hidden="true">01</span><p>纸片微微抬起，是告诉你“这里可以打开”。</p></li>
          <li><span aria-hidden="true">02</span><p>筛选后给内容一个短暂转场，视线能跟上结果变化。</p></li>
          <li><span aria-hidden="true">03</span><p>站内可以暂停环境动效；系统开启减少动态效果时，装饰动画也会安静下来。</p></li>
        </ul>
      </section>

      <footer class="colophon__ending">
        <span class="colophon__ending-mark" aria-hidden="true">✎</span>
        <p>首页的短句和这里的说明都是我自己改的。以后换了做法，我会回来把这张纸也改掉。</p>
        <NuxtLink to="/archive">回去翻文章 <span aria-hidden="true">→</span></NuxtLink>
      </footer>
    </div>
  </MigrationPage>
</template>

<style scoped>
.colophon { display: grid; gap: 2rem; }
.colophon__opening { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) 11rem; gap: 1rem; align-items: center; min-height: 13rem; padding: 1.1rem 1.2rem; overflow: hidden; border: 1px dashed var(--bs-border-accent); border-radius: 1.1rem 1.5rem 1rem 1.4rem; background: linear-gradient(135deg, var(--bs-paper-strong), var(--bs-tint-yellow)); }
:root.bs-dark .colophon__opening { background: linear-gradient(135deg, var(--bs-paper-strong), rgba(185,167,255,.1)); }
.colophon__opening-copy { position: relative; z-index: 1; }
.colophon__eyebrow { margin: 0 0 .6rem; color: var(--bs-accent-ink); font: .62rem/1.5 ui-monospace, monospace; letter-spacing: .14em; }
.colophon__opening h2 { margin: 0; color: var(--bs-ink); font-size: clamp(1.35rem, 3.2vw, 2rem); line-height: 1.5; }
.colophon__opening-copy > p:not(.colophon__eyebrow) { max-width: 35rem; margin: .65rem 0 0; color: var(--bs-ink-soft); font-size: .88rem; line-height: 1.8; }
.colophon__about-link { display: inline-flex; align-items: center; gap: .4rem; min-height: 44px; margin-top: .55rem; color: var(--bs-link); font-size: .8rem; text-underline-offset: .25em; }
.colophon__about-link span, .colophon__ending a span { display: inline-block; transition: transform var(--bs-dur-quick) ease; }
.colophon__about-link:hover span { transform: translate(2px,-2px); }
.colophon__desk-doodle { position: relative; display: grid; place-items: center; min-height: 10rem; }
.colophon__doodle-orbit { position: absolute; width: 9rem; aspect-ratio: 1; border: 1px dashed var(--bs-border-accent); border-radius: 50%; transform: rotate(-28deg) scaleY(.45); }
.colophon__doodle-orbit::before { position: absolute; inset: 1.2rem; border: 1px solid var(--bs-hairline); border-radius: inherit; content: ''; }
.colophon__doodle-paper { position: relative; display: grid; place-items: center; width: 5.5rem; height: 7rem; padding: .35rem; border: 1px solid var(--bs-ink-line); border-radius: .35rem .9rem .35rem .35rem; background: var(--bs-paper); color: var(--bs-ink); box-shadow: 4px 5px 0 var(--bs-ink-line); transform: rotate(5deg); transition: transform var(--bs-dur-mid) var(--bs-ease-pop); }
.colophon__opening:hover .colophon__doodle-paper { transform: translateY(-3px) rotate(-3deg); }
.colophon__doodle-paper i { color: var(--bs-accent-ink); font: .55rem ui-monospace, monospace; font-style: normal; letter-spacing: .13em; }
.colophon__doodle-paper b { font-size: 1.55rem; line-height: 1.05; text-align: center; }
.colophon__doodle-paper small { color: var(--bs-ink-muted); font-size: .57rem; }
.colophon__doodle-star, .colophon__doodle-spark { position: absolute; color: var(--bs-accent-ink); }
.colophon__doodle-star { top: 1.1rem; right: 1.2rem; font-size: 1.1rem; animation: colophon-twinkle 2.8s ease-in-out infinite; }
.colophon__doodle-spark { bottom: 1.2rem; left: 1.1rem; color: var(--bs-pink); animation: colophon-twinkle 3.4s ease-in-out infinite reverse; }
.colophon__section { display: grid; gap: .9rem; }
.colophon__section-heading { display: flex; align-items: center; gap: .75rem; }
.colophon__section-number { display: grid; place-items: center; flex: 0 0 auto; width: 2.15rem; height: 2.15rem; border: 1px solid var(--bs-ink-line); border-radius: 44% 56% 50% 50%; background: var(--bs-tint-pink); color: var(--bs-ink); font: .67rem ui-monospace, monospace; transform: rotate(-7deg); }
.colophon__section-heading h2 { margin: 0; color: var(--bs-ink); font-size: 1rem; }
.colophon__section-heading p { margin: .13rem 0 0; color: var(--bs-ink-muted); font-size: .72rem; line-height: 1.6; }
.colophon__materials { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: .7rem; }
.colophon__material { position: relative; min-width: 0; padding: .9rem .95rem 1rem; border: 1px solid var(--bs-border); border-radius: .45rem 1rem .8rem .75rem; background: var(--bs-paper-strong); box-shadow: 2px 3px 0 var(--bs-hairline); transition: transform var(--bs-dur-quick) var(--bs-ease-pop), box-shadow var(--bs-dur-quick) ease; }
.colophon__material:nth-child(2) { transform: rotate(.6deg); }
.colophon__material:nth-child(3) { transform: rotate(-.45deg); }
.colophon__material:hover { z-index: 1; transform: translateY(-3px) rotate(0); box-shadow: var(--bs-shadow-soft); }
.colophon__material-mark { display: grid; place-items: center; width: 2rem; height: 2rem; margin-bottom: .55rem; border: 1px dashed var(--bs-border-accent); border-radius: .65rem .45rem .7rem .4rem; background: var(--bs-tint-yellow); color: var(--bs-accent-ink); font-size: 1rem; }
.colophon__material--nuxt .colophon__material-mark { background: var(--bs-tint-mint); }
.colophon__material--css .colophon__material-mark { background: var(--bs-tint-lilac); }
.colophon__material h3 { margin: 0; color: var(--bs-ink); font-size: .85rem; }
.colophon__material p { min-height: 4.4rem; margin: .4rem 0 .6rem; color: var(--bs-ink-soft); font-size: .75rem; line-height: 1.7; }
.colophon__material small { display: block; padding-top: .55rem; border-top: 1px dashed var(--bs-hairline); color: var(--bs-ink-muted); font-size: .64rem; line-height: 1.6; }
.colophon__sample { display: grid; gap: .9rem; padding: 1rem; border: 1px dashed var(--bs-border-accent); border-radius: 1rem; background: var(--bs-surface-soft); }
.colophon__sample-layout { display: grid; grid-template-columns: minmax(10rem, .72fr) minmax(0, 1.3fr); gap: .9rem; align-items: stretch; }
.colophon__sample-controls { display: grid; gap: .45rem; align-content: start; }
.colophon__sample-controls button { display: grid; grid-template-columns: 1.5rem minmax(0,1fr) auto; align-items: center; gap: .45rem; min-height: 44px; padding: .45rem .6rem; border: 1px solid var(--bs-border); border-radius: .7rem .45rem .7rem .55rem; background: var(--bs-paper-strong); color: var(--bs-ink-body); font: inherit; font-size: .76rem; text-align: left; cursor: pointer; transition: transform var(--bs-dur-quick) var(--bs-ease-pop), border-color var(--bs-dur-quick) ease, background var(--bs-dur-quick) ease; }
.colophon__sample-controls button > span:first-child { color: var(--bs-accent-ink); font-size: 1rem; text-align: center; }
.colophon__sample-controls button > i { color: var(--bs-ink-muted); font-size: .65rem; font-style: normal; }
.colophon__sample-controls button[aria-pressed="true"] { border-color: var(--bs-ink-line); background: var(--bs-tint-yellow); box-shadow: 2px 2px 0 var(--bs-ink-line); transform: translateX(3px); }
.colophon__sample-controls button:hover { border-color: var(--bs-border-accent); }
.colophon__sample-controls button:focus-visible, .colophon__about-link:focus-visible, .colophon__ending a:focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 3px; }
.colophon__sample-preview { position: relative; display: flex; min-height: 9rem; align-items: center; gap: .85rem; padding: 1rem 1.1rem; overflow: hidden; border: 1px solid var(--bs-ink-line); border-radius: .35rem .95rem .35rem .35rem; background: var(--sample-paper); color: var(--sample-ink); box-shadow: 3px 4px 0 var(--bs-ink-line); transition: background-color var(--bs-dur-mid) ease, color var(--bs-dur-mid) ease; }
.colophon__sample-preview::before { position: absolute; inset: 0; background: repeating-linear-gradient(0deg, transparent 0 24px, color-mix(in srgb, var(--sample-ink) 7%, transparent) 24px 25px); content: ''; pointer-events: none; }
.colophon__sample-preview > div { position: relative; z-index: 1; display: grid; gap: .2rem; }
.colophon__sample-preview > div small { color: var(--sample-accent); font-size: .66rem; }
.colophon__sample-preview > div strong { font-size: 1.1rem; }
.colophon__sample-preview > div p { margin: 0; color: color-mix(in srgb, var(--sample-ink) 72%, transparent); font-size: .72rem; }
.colophon__sample-stamp { position: absolute; top: .7rem; right: .75rem; padding: .28rem .4rem; border: 1px dashed var(--sample-accent); color: var(--sample-accent); font: .46rem/1.5 ui-monospace, monospace; letter-spacing: .07em; transform: rotate(6deg); }
.colophon__sample-flower { position: relative; z-index: 1; display: grid; place-items: center; flex: 0 0 auto; width: 3.4rem; height: 3.4rem; border: 1px solid color-mix(in srgb, var(--sample-accent) 62%, transparent); border-radius: 44% 56% 48% 52%; background: color-mix(in srgb, var(--sample-paper) 70%, var(--sample-accent)); color: var(--sample-accent); font-size: 1.65rem; transform: rotate(-8deg); transition: transform var(--bs-dur-mid) var(--bs-ease-pop); }
.colophon__sample-preview:hover .colophon__sample-flower { transform: rotate(8deg) scale(1.07); }
.colophon__sample-corner { position: absolute; right: .9rem; bottom: .55rem; color: var(--sample-accent); opacity: .6; }
.colophon__motion-list { display: grid; gap: .5rem; margin: 0; padding: 0; list-style: none; }
.colophon__motion-list li { display: flex; align-items: flex-start; gap: .75rem; padding: .7rem .8rem; border-left: 2px solid var(--bs-border-accent); background: var(--bs-paper-strong); }
.colophon__motion-list li > span { color: var(--bs-accent-ink); font: .62rem ui-monospace, monospace; }
.colophon__motion-list p { margin: 0; color: var(--bs-ink-soft); font-size: .78rem; line-height: 1.7; }
.colophon__ending { display: grid; grid-template-columns: auto minmax(0,1fr) auto; gap: .75rem; align-items: center; padding: .9rem 0 0; border-top: 1px dashed var(--bs-border-accent); }
.colophon__ending-mark { display: grid; place-items: center; width: 2.3rem; height: 2.3rem; border-radius: 45% 55% 52% 48%; background: var(--bs-tint-yellow); color: var(--bs-accent-ink); font-size: 1.1rem; transform: rotate(-8deg); }
.colophon__ending p { margin: 0; color: var(--bs-ink-soft); font-size: .75rem; line-height: 1.7; }
.colophon__ending a { display: inline-flex; align-items: center; gap: .35rem; min-height: 44px; color: var(--bs-link); font-size: .75rem; white-space: nowrap; }
.colophon__ending a:hover span { transform: translateX(3px); }
@keyframes colophon-twinkle { 0%,100% { opacity: .48; scale: .88; } 50% { opacity: 1; scale: 1.08; } }
@media (max-width: 700px) { .colophon__materials { grid-template-columns: 1fr; } .colophon__material p { min-height: 0; } .colophon__material:nth-child(2), .colophon__material:nth-child(3) { transform: none; } }
@media (max-width: 560px) { .colophon__opening { grid-template-columns: minmax(0,1fr) 5rem; min-height: 0; padding: .9rem; } .colophon__doodle-orbit { width: 6rem; } .colophon__doodle-paper { width: 4.3rem; height: 5.8rem; } .colophon__doodle-star { right: -.1rem; top: .5rem; } .colophon__doodle-spark { left: -.1rem; bottom: .4rem; } .colophon__sample { padding: .8rem; } .colophon__sample-layout { grid-template-columns: 1fr; } .colophon__sample-controls { grid-template-columns: repeat(3,minmax(0,1fr)); } .colophon__sample-controls button { grid-template-columns: auto 1fr; justify-items: center; padding-inline: .3rem; font-size: .68rem; text-align: center; } .colophon__sample-controls button > i { display: none; } .colophon__sample-controls button[aria-pressed="true"] { transform: translateY(-2px); } .colophon__sample-preview { min-height: 8rem; padding: .9rem; } .colophon__sample-stamp { top: .4rem; right: .4rem; font-size: .4rem; } .colophon__ending { grid-template-columns: auto minmax(0,1fr); } .colophon__ending a { grid-column: 2; justify-self: start; } }
@media (prefers-reduced-motion: reduce) { .colophon__doodle-star, .colophon__doodle-spark { animation: none; } .colophon__doodle-paper, .colophon__material, .colophon__sample-controls button, .colophon__sample-preview, .colophon__sample-flower, .colophon__about-link span, .colophon__ending a span { transition: none; } .colophon__opening:hover .colophon__doodle-paper, .colophon__material:hover, .colophon__sample-preview:hover .colophon__sample-flower { transform: none; } }
html.bs-reduced-motion :is(.colophon__doodle-star,.colophon__doodle-spark) { animation: none; }
:global(html.bs-motion-paused .colophon__doodle-star), :global(html.bs-motion-paused .colophon__doodle-spark) { animation-play-state: paused; }
html.bs-reduced-motion :is(.colophon__doodle-paper,.colophon__material,.colophon__sample-controls button,.colophon__sample-preview,.colophon__sample-flower,.colophon__about-link span,.colophon__ending a span) { transition: none; }
html.bs-reduced-motion .colophon__opening:hover .colophon__doodle-paper,
html.bs-reduced-motion .colophon__material:hover,
html.bs-reduced-motion .colophon__sample-preview:hover .colophon__sample-flower { transform: none; }
</style>
