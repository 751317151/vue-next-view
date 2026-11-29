<script setup lang="ts">
import { siteConfig } from '../../src/config/site';

const title = `社区小约定 | ${siteConfig.name}`;
const description = '一起照看这片温柔的小角落：友善交流、尊重隐私、适度分享；遇到不舒服的内容，可以悄悄递交举报。';

const questions = [
  { question: '怎样报告一条评论或留言？', answer: '在对应的评论或留言旁选择“报告这条”，选一个原因即可；补充说明是可选的。' },
  { question: '举报内容会公开吗？', answer: '不会。举报只供站主查看和处理，不会作为公开留言显示。' },
  { question: '举报后内容会马上消失吗？', answer: '不会自动消失。站主会根据情况检查并决定是否隐藏内容；举报数量本身不会决定处理结果。' },
];

usePageSeo({
  path: '/community-guidelines',
  title,
  description,
  jsonLd: {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        name: title,
        description,
        dateModified: '2026-11-29',
        inLanguage: siteConfig.locale,
        isPartOf: { '@type': 'WebSite', name: siteConfig.name },
        about: { '@type': 'Thing', name: '友善交流与个人信息保护' },
      },
      {
        '@type': 'FAQPage',
        mainEntity: questions.map(({ question, answer }) => ({
          '@type': 'Question',
          name: question,
          acceptedAnswer: { '@type': 'Answer', text: answer },
        })),
      },
    ],
  },
});

const promises = [
  { mark: '☁', index: '01', title: '把话说给人听', text: '分享观点时请留一点余地。不同的经历可以并排放在桌上，不必把谁推下桌。', tone: 'peach' },
  { mark: '✉', index: '02', title: '让内容有自己的位置', text: '请勿发布广告刷屏、恶意骚扰、仇恨攻击或与他人无关的推广链接。', tone: 'mint' },
  { mark: '◇', index: '03', title: '替隐私留一道门', text: '不要公开自己或他人的密码、联系方式、住址、账号凭据等敏感信息。', tone: 'lilac' },
  { mark: '✧', index: '04', title: '一起照看这片角落', text: '评论和留言会公开展示。发布前读一遍，确认它适合留在这里；需要时也可以收回自己的内容。', tone: 'yellow' },
];

</script>

<template>
  <MigrationPage title="社区小约定" description="让每一张路过的纸条，都能放心地落在这里。">
    <div class="guidelines">
      <section class="guidelines__welcome" aria-labelledby="guidelines-welcome-title">
        <div class="guidelines__orbit" aria-hidden="true"><i>✦</i><b>✧</b><span>☾</span></div>
        <p class="guidelines__eyebrow">BLACKSTAR · COMMUNITY NOTE</p>
        <h2 id="guidelines-welcome-title">把话轻轻放下，<br><em>我们在这里坐一会儿。</em></h2>
        <p class="guidelines__welcome-copy">不需要很正式的规矩，只想把彼此照顾好一点。下面几张小纸条，是我们共同留在这里的约定。</p>
        <span class="guidelines__stamp" aria-hidden="true">温柔<br>同行</span>
      </section>

      <section class="guidelines__rules" aria-labelledby="guidelines-rules-title">
        <div class="guidelines__section-heading"><span aria-hidden="true">✦</span><h2 id="guidelines-rules-title">四张放在桌边的小纸条</h2><span aria-hidden="true">✦</span></div>
        <ol class="guidelines__list">
          <li v-for="(promise, index) in promises" :key="promise.index" class="guideline-note" :class="`guideline-note--${promise.tone}`" :style="{ '--note-enter': `${index * 90}ms` }">
            <span class="guideline-note__mark" aria-hidden="true">{{ promise.mark }}</span>
            <span class="guideline-note__number">{{ promise.index }}</span>
            <div><h3>{{ promise.title }}</h3><p>{{ promise.text }}</p></div>
          </li>
        </ol>
      </section>

      <section class="guidelines__report" aria-labelledby="guidelines-report-title">
        <span class="guidelines__report-mochi" aria-hidden="true">(｡•ᴗ•｡)</span>
        <div>
          <p class="guidelines__eyebrow">需要帮忙时</p>
          <h2 id="guidelines-report-title">悄悄递一张提醒笺</h2>
          <p>在评论或留言旁点“报告这条”，选择原因就可以。可以补充最多 500 字的说明，但请不要写入密码、电话、住址等敏感信息。举报不会公开，站主会查看后决定如何处理。</p>
          <NuxtLink to="/message">去留言墙看看 <span aria-hidden="true">↗</span></NuxtLink>
        </div>
      </section>

      <section class="guidelines__faq" aria-labelledby="guidelines-faq-title">
        <h2 id="guidelines-faq-title"><span aria-hidden="true">☾</span> 常见的小问题</h2>
        <details v-for="item in questions" :key="item.question" class="guidelines__question">
          <summary>{{ item.question }} <span aria-hidden="true">＋</span></summary>
          <p>{{ item.answer }}</p>
        </details>
      </section>

      <p class="guidelines__signoff">谢谢你来这里，也谢谢你愿意一起把灯留着。 <span aria-hidden="true">✧</span></p>
    </div>
  </MigrationPage>
</template>

<style scoped>
.guidelines { display: grid; gap: 2rem; }
.guidelines__welcome { position: relative; isolation: isolate; min-height: 13rem; padding: 1rem 1.15rem 1.35rem; border-bottom: 1px dashed var(--bs-border-accent); overflow: hidden; }
.guidelines__welcome::before { position: absolute; z-index: -1; top: -4rem; right: 4%; width: 15rem; aspect-ratio: 1; border: 1px dashed rgba(185,167,255,.45); border-radius: 50%; box-shadow: 0 0 0 1.8rem rgba(185,167,255,.06), 0 0 0 3.8rem rgba(255,143,179,.05); content: ''; }
.guidelines__eyebrow { margin: 0 0 .45rem; color: var(--bs-accent-strong); font-size: .66rem; font-weight: 700; letter-spacing: .16em; }
.guidelines__welcome h2 { max-width: 34rem; margin: 0; color: var(--bs-ink); font-size: clamp(1.45rem, 4vw, 2.15rem); line-height: 1.5; }
.guidelines__welcome h2 em { color: var(--bs-accent-strong); font-family: inherit; font-style: normal; }
.guidelines__welcome-copy { max-width: 35rem; margin: .8rem 0 0; color: var(--bs-ink-soft); font-size: .88rem; line-height: 1.8; }
.guidelines__orbit { position: absolute; z-index: -1; top: .15rem; right: 10%; width: 6.8rem; aspect-ratio: 1; border: 1px dashed rgba(185,167,255,.55); border-radius: 50%; color: var(--bs-accent-strong); animation: orbit-drift 15s linear infinite; }
.guidelines__orbit > * { position: absolute; display: grid; place-items: center; width: 1.35rem; height: 1.35rem; border-radius: 50%; background: var(--bs-surface); font-size: .95rem; font-style: normal; }
.guidelines__orbit i { top: -.55rem; left: 2.5rem; color: var(--bs-pink); }
.guidelines__orbit b { right: -.55rem; top: 2.6rem; color: var(--bs-lilac); }
.guidelines__orbit span { bottom: -.45rem; left: 1.1rem; color: var(--bs-accent-strong); }
.guidelines__stamp { position: absolute; right: 1.25rem; bottom: 1rem; display: grid; place-content: center; width: 3.3rem; height: 3.3rem; border: 1.5px solid var(--bs-pink); border-radius: 50%; color: var(--bs-accent-strong); font-size: .7rem; line-height: 1.25; text-align: center; transform: rotate(11deg); opacity: .82; }
.guidelines__section-heading { display: flex; align-items: center; justify-content: center; gap: .65rem; margin-bottom: .9rem; color: var(--bs-accent-strong); }
.guidelines__section-heading h2 { margin: 0; color: var(--bs-ink); font-size: 1rem; }
.guidelines__section-heading > span { font-size: .8rem; }
.guidelines__list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; margin: 0; padding: 0; list-style: none; }
.guideline-note { position: relative; display: grid; grid-template-columns: 2rem 1fr; gap: .55rem .7rem; min-height: 8.2rem; padding: .95rem; border: 1px solid var(--bs-border); border-radius: 1rem .75rem 1.1rem .8rem; background: var(--bs-surface-strong); box-shadow: var(--bs-shadow-soft); transform: rotate(-.5deg); animation: note-arrive var(--bs-dur-base) var(--bs-ease-pop) both; animation-delay: var(--note-enter); transition: transform var(--bs-dur-quick) var(--bs-ease-pop), box-shadow var(--bs-dur-quick) ease; }
.guideline-note:nth-child(even) { transform: rotate(.65deg); }
.guideline-note:hover { z-index: 1; transform: translateY(-3px) rotate(0); box-shadow: var(--bs-shadow); }
.guideline-note--peach { background: linear-gradient(145deg, var(--bs-surface-strong), var(--bs-tint-pink)); }
.guideline-note--mint { background: linear-gradient(145deg, var(--bs-surface-strong), rgba(158,230,208,.14)); }
.guideline-note--lilac { background: linear-gradient(145deg, var(--bs-surface-strong), var(--bs-tint-lilac)); }
.guideline-note--yellow { background: linear-gradient(145deg, var(--bs-surface-strong), var(--bs-tint-yellow)); }
.guideline-note__mark { grid-row: span 2; display: grid; place-items: center; width: 2rem; height: 2rem; border: 1px solid var(--bs-border); border-radius: 50%; background: var(--bs-surface); color: var(--bs-accent-strong); font-size: .95rem; }
.guideline-note__number { position: absolute; top: .95rem; right: .95rem; color: var(--bs-ink-subtle); font-size: .64rem; letter-spacing: .08em; }
.guideline-note h3 { margin: .05rem 1.7rem .25rem 0; color: var(--bs-ink); font-size: .88rem; }
.guideline-note p { grid-column: 2; margin: 0; color: var(--bs-ink-soft); font-size: .78rem; line-height: 1.7; }
.guidelines__report { position: relative; display: grid; grid-template-columns: auto minmax(0,1fr); gap: .9rem; align-items: center; padding: 1.1rem; border: 1px dashed var(--bs-border-accent); border-radius: 1.2rem; background: radial-gradient(circle at 6% 22%, rgba(255,228,138,.25), transparent 34%), var(--bs-surface-strong); }
.guidelines__report-mochi { display: grid; place-items: center; width: 3.2rem; height: 3.2rem; border-radius: 48% 52% 46% 54%; background: var(--bs-tint-yellow); color: var(--bs-accent-strong); font-size: .78rem; white-space: nowrap; animation: mochi-breathe 3.5s ease-in-out infinite; }
.guidelines__report h2 { margin: 0; color: var(--bs-ink); font-size: 1rem; }
.guidelines__report p:not(.guidelines__eyebrow) { margin: .35rem 0 .5rem; color: var(--bs-ink-soft); font-size: .8rem; line-height: 1.75; }
.guidelines__report a { display: inline-flex; align-items: center; gap: .25rem; min-height: 2.6rem; color: var(--bs-link); font-size: .78rem; text-decoration: underline; text-decoration-style: dotted; text-underline-offset: 3px; }
.guidelines__report a span { transition: transform var(--bs-dur-quick) ease; }
.guidelines__report a:hover span { transform: translate(2px,-2px); }
.guidelines__faq { display: grid; gap: .5rem; }
.guidelines__faq > h2 { display: flex; align-items: center; gap: .5rem; margin: 0 0 .2rem; color: var(--bs-ink); font-size: .95rem; }
.guidelines__faq > h2 span { color: var(--bs-accent-strong); }
.guidelines__question { padding: .2rem .8rem; border: 1px solid var(--bs-border); border-radius: .85rem; background: var(--bs-surface-strong); }
.guidelines__question summary { display: flex; align-items: center; justify-content: space-between; gap: .75rem; min-height: 2.8rem; color: var(--bs-ink); font-size: .8rem; font-weight: 600; cursor: pointer; list-style: none; }
.guidelines__question summary::-webkit-details-marker { display: none; }
.guidelines__question summary > span { color: var(--bs-accent-strong); font-size: 1.1rem; transition: transform var(--bs-dur-quick) var(--bs-ease-pop); }
.guidelines__question[open] summary > span { transform: rotate(45deg); }
.guidelines__question summary:focus-visible { outline: 2px solid var(--bs-lilac); outline-offset: 2px; border-radius: .3rem; }
.guidelines__question p { margin: 0; padding: 0 0 .75rem; color: var(--bs-ink-soft); font-size: .78rem; line-height: 1.7; }
.guidelines__signoff { margin: 0; color: var(--bs-ink-muted); font-size: .75rem; text-align: center; }
.guidelines__signoff span { color: var(--bs-pink); }
@keyframes orbit-drift { to { transform: rotate(360deg); } }
@keyframes note-arrive { from { opacity: 0; translate: 0 .55rem; } to { opacity: 1; translate: 0 0; } }
@keyframes mochi-breathe { 0%,100% { transform: translateY(0) rotate(-4deg); } 50% { transform: translateY(-3px) rotate(4deg); } }
@media (max-width: 620px) { .guidelines__welcome { padding-inline: .35rem; } .guidelines__orbit { top: 1rem; right: -1.4rem; width: 5.5rem; } .guidelines__stamp { right: .5rem; bottom: .3rem; width: 2.8rem; height: 2.8rem; } .guidelines__list { grid-template-columns: 1fr; } .guideline-note { min-height: 0; } .guidelines__report { grid-template-columns: 1fr; } .guidelines__report-mochi { width: 2.7rem; height: 2.7rem; } }
@media (prefers-reduced-motion: reduce) { .guidelines__orbit, .guideline-note, .guidelines__report-mochi { animation: none; } .guideline-note, .guidelines__report a span, .guidelines__question summary > span { transition: none; } .guideline-note:hover { transform: none; } }
html.bs-reduced-motion .guidelines__orbit, html.bs-reduced-motion .guideline-note, html.bs-reduced-motion .guidelines__report-mochi { animation: none; }
html.bs-reduced-motion .guideline-note, html.bs-reduced-motion .guidelines__report a span, html.bs-reduced-motion .guidelines__question summary > span { transition: none; }
</style>
