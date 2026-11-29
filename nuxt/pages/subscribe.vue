<script setup lang="ts">
import { siteConfig } from '../../src/config/site';

const runtimeConfig = useRuntimeConfig();
const requestUrl = useRequestURL();
const origin = String(runtimeConfig.public.siteUrl || requestUrl.origin);
const feedUrl = new URL('/rss.xml', origin).href;
const title = '星光投递所 · RSS 订阅';
const description = '把生活倒影的完整文章和生活微光，放进你喜欢的 RSS 阅读器。复制订阅地址，在阅读器中添加，就能按自己的节奏读到新故事。';

usePageSeo({
  path: '/subscribe', title, description,
  jsonLd: {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title, description, inLanguage: siteConfig.locale,
    dateModified: '2026-11-30',
    mainEntity: {
      '@type': 'DataFeed',
      name: `${siteConfig.name} · 文章与微光`,
      url: feedUrl,
      encodingFormat: 'application/rss+xml',
      description: '完整文章与生活微光的公开 RSS 订阅源。',
    },
  },
});

const address = ref<HTMLInputElement | null>(null);
const ready = ref(false);
const copying = ref(false);
const copied = ref(false);
const copyCount = ref(0);
const message = ref('');
let active = false;
let copyTimer = 0;

const selectAddress = () => {
  address.value?.focus({ preventScroll: true });
  address.value?.select();
  address.value?.setSelectionRange(0, feedUrl.length);
};

const copyAddress = async () => {
  if (!active || copying.value) return;
  copying.value = true;
  copied.value = false;
  message.value = '';
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
    // Permission prompts can remain unanswered. Offer a manual path instead of
    // leaving the only action busy forever; late settlements cannot claim success.
    await Promise.race([
      navigator.clipboard.writeText(feedUrl),
      new Promise<never>((_, reject) => { copyTimer = window.setTimeout(() => reject(new Error('Clipboard timeout')), 3500); }),
    ]);
    if (!active) return;
    copied.value = true;
    copyCount.value += 1;
    message.value = '地址已复制。还差一步：到阅读器中添加并确认订阅。';
  } catch {
    if (!active) return;
    selectAddress();
    message.value = '未能自动复制，已选中地址。请长按复制，或按 Ctrl+C / ⌘C，再到阅读器中添加。';
  } finally {
    window.clearTimeout(copyTimer);
    if (active) copying.value = false;
  }
};

onMounted(() => { active = true; ready.value = true; });
onBeforeUnmount(() => { active = false; window.clearTimeout(copyTimer); });
</script>

<template>
  <MigrationPage title="星光投递所" description="把下一篇故事，寄到你的阅读器。">
    <div class="post-office">
      <section class="post-office__welcome" aria-labelledby="post-office-title">
        <div class="post-office__intro">
          <p class="post-office__eyebrow">BLACKSTAR · SLOW POST</p>
          <h2 id="post-office-title">不必追赶更新，<br><em>让故事慢慢来找你。</em></h2>
          <p>喜欢这里的话，可以留一条回来的小路。用 RSS 订阅，新的文章和微光就会出现在你自己的阅读器里。</p>
          <span class="post-office__clerk"><i aria-hidden="true">(｡•ᴗ•｡)</i> 团子值班中，故事不定期投递</span>
        </div>
        <details class="post-envelope">
          <summary>
            <span class="post-envelope__flap" aria-hidden="true"></span>
            <span class="post-envelope__star" aria-hidden="true">✦</span>
            <span class="post-envelope__to" aria-hidden="true">TO / 正在读这封信的你</span>
            <strong>拆开看看，会收到什么</strong>
            <span class="post-envelope__hint" aria-hidden="true">一封装着全文的小信 ↗</span>
            <span class="post-envelope__postmark" aria-hidden="true">星光<br>慢递</span>
          </summary>
          <div class="post-envelope__letter">
            <p><b>长长的文章</b>技术笔记、写作思考，订阅源里提供完整正文。</p>
            <p><b>短短的微光</b>生活里值得记下的小事，也会一起送到。</p>
            <small>文章里的互动与评论，回到原文就能继续。</small>
          </div>
        </details>
      </section>

      <section class="post-address" aria-labelledby="post-address-title">
        <div class="post-address__heading">
          <div><p class="post-office__eyebrow">你的订阅地址</p><h2 id="post-address-title">把这条星光线路收好</h2></div>
          <span class="post-address__badge" aria-hidden="true">RSS<br>全文</span>
        </div>
        <label for="post-feed-address">生活倒影 · 文章与微光</label>
        <div class="post-address__controls">
          <input id="post-feed-address" ref="address" :value="feedUrl" readonly type="text" inputmode="url" spellcheck="false" aria-describedby="post-feed-help" @click="selectAddress" />
          <button type="button" :disabled="!ready || copying" :aria-busy="copying" aria-label="复制订阅地址" @click="copyAddress">{{ copying ? '正在复制…' : copied ? '再抄一次 ✦' : '复制订阅地址' }}</button>
        </div>
        <p id="post-feed-help" class="post-address__help">复制后，在阅读器里选择“添加订阅”，粘贴这个地址并确认。复制地址本身不会完成订阅。</p>
        <div class="post-address__receipt">
          <p role="status" aria-live="polite" aria-atomic="true">{{ message }}</p>
          <span v-if="copied" :key="copyCount" class="post-address__stamp" aria-hidden="true">地址<br>收好啦</span>
        </div>
        <a :href="feedUrl" class="post-address__raw">查看原始 RSS 文件 <span aria-hidden="true">↗</span></a>
      </section>

      <section class="post-route" aria-labelledby="post-route-title">
        <h2 id="post-route-title">三小步，约好下次见</h2>
        <ol>
          <li><span aria-hidden="true">01</span><div><h3>找一间收信的小屋</h3><p>打开你喜欢的 RSS 阅读器。还没有的话，先选一个支持 RSS 的阅读应用。</p></div></li>
          <li><span aria-hidden="true">02</span><div><h3>把地址交给它</h3><p>在阅读器中找到“添加订阅”或“添加订阅源”，粘贴上方地址，确认添加。</p></div></li>
          <li><span aria-hidden="true">03</span><div><h3>按自己的节奏读</h3><p>新内容会在阅读器刷新订阅源后出现。什么时候打开、先读哪篇，都由你决定。</p></div></li>
        </ol>
      </section>

      <div class="post-questions">
        <details><summary>第一次用 RSS，它是什么？<span aria-hidden="true">＋</span></summary><p>可以把 RSS 想成网站的公开更新清单。阅读器定期来看看，把新文章集中放在一起，你就不用反复打开每个网站。这里的订阅源同时包含文章和微光。</p></details>
        <details><summary>会给我发邮件或推送吗？<span aria-hidden="true">＋</span></summary><p>这里提供 RSS 地址，不发送订阅邮件，也不申请浏览器通知。提醒方式和刷新频率由你使用的阅读器决定；不想再收时，在阅读器里取消订阅即可。</p></details>
        <details><summary>点开是一页代码，正常吗？<span aria-hidden="true">＋</span></summary><p>正常。原始 RSS 是给阅读器识别的 XML 文件。把上面的地址添加到阅读器，而不是把文件内容粘贴进去，就可以阅读了。无需在本站注册账号。</p></details>
      </div>
      <p class="post-office__signoff">在下次见面之前，愿你每天都有一点小小的光。 <span aria-hidden="true">✧</span><NuxtLink to="/glints">先捡一颗微光 →</NuxtLink></p>
    </div>
  </MigrationPage>
</template>

<style scoped>
.post-office { --post-ink-accent: #8d4a64; display: grid; gap: 2rem; }
html.bs-dark .post-office { --post-ink-accent: var(--bs-accent-strong); }
.post-office *, .post-office *::before, .post-office *::after { box-sizing: border-box; }
.post-office__welcome { display: grid; grid-template-columns: 1.2fr 1fr; gap: 1.5rem; align-items: center; padding: .5rem 0 .8rem; }
.post-office__eyebrow { margin: 0 0 .45rem; color: var(--post-ink-accent); font-size: .64rem; font-weight: 700; letter-spacing: .14em; }
.post-office__intro h2 { margin: 0; color: var(--bs-ink); font-size: clamp(1.35rem, 3.4vw, 1.95rem); line-height: 1.6; }
.post-office__intro em { color: var(--post-ink-accent); font-style: normal; }
.post-office__intro > p:not(.post-office__eyebrow) { margin: .7rem 0; color: var(--bs-ink-soft); font-size: .83rem; line-height: 1.9; }
.post-office__clerk { display: flex; align-items: center; flex-wrap: wrap; gap: .4rem; color: var(--bs-ink-soft); font-size: .68rem; }
.post-office__clerk i { padding: .2rem .5rem; border-radius: 60% 60% 45% 45%; background: var(--bs-tint-yellow); color: var(--post-ink-accent); font-size: .8rem; font-style: normal; transform: rotate(-4deg); }
.post-envelope { position: relative; min-width: 0; transform: rotate(3deg); }
.post-envelope summary { position: relative; isolation: isolate; display: flex; flex-direction: column; justify-content: flex-end; min-height: 13.5rem; padding: 4.5rem 1rem 1rem; border: 1.5px solid var(--bs-border-accent); border-radius: .5rem .5rem .9rem .9rem; background: linear-gradient(160deg, var(--bs-surface-strong), var(--bs-tint-pink)); box-shadow: .25rem .4rem 0 var(--bs-tint-lilac), var(--bs-shadow-soft); color: var(--bs-ink); cursor: pointer; list-style: none; transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.post-envelope summary::-webkit-details-marker { display: none; }
.post-envelope summary::after { position: absolute; inset: .4rem; z-index: -1; border: 1px dashed var(--bs-border-accent); border-radius: .4rem; content: ''; pointer-events: none; }
.post-envelope__flap { position: absolute; z-index: -1; inset: 0 0 auto; height: 6.5rem; border-radius: .45rem; background: var(--bs-tint-lilac); clip-path: polygon(0 0,100% 0,50% 100%); transform-origin: top; transition: transform var(--bs-dur-slow) var(--bs-ease-soft); }
.post-envelope__star { position: absolute; left: calc(50% - 1.05rem); top: 4.5rem; display: grid; place-items: center; width: 2.1rem; height: 2.1rem; border: 1px solid var(--bs-border-accent); border-radius: 50%; background: var(--bs-surface-strong); color: var(--post-ink-accent); transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.post-envelope__to { margin-bottom: .2rem; color: var(--bs-ink-soft); font-size: .6rem; letter-spacing: .06em; }
.post-envelope strong { padding-right: 1.1rem; font-size: .86rem; }
.post-envelope__hint { margin-top: .25rem; color: var(--bs-ink-soft); font-size: .65rem; }
.post-envelope__postmark { position: absolute; right: .9rem; top: .9rem; display: grid; place-content: center; width: 2.8rem; height: 2.8rem; border: 1.5px double var(--bs-border-accent); border-radius: 50%; color: var(--post-ink-accent); font-size: .62rem; text-align: center; line-height: 1.4; transform: rotate(-15deg); }
.post-envelope summary:hover { transform: translateY(-3px) rotate(-1deg); }
.post-envelope[open] .post-envelope__flap { transform: rotateX(80deg); }
.post-envelope[open] .post-envelope__star { transform: translateY(-.5rem) rotate(40deg) scale(.85); }
.post-envelope__letter { position: relative; margin: -.2rem .25rem 0; padding: .8rem; border: 1px solid var(--bs-border); border-top: 0; border-radius: 0 0 .6rem .6rem; background: var(--bs-surface-strong); box-shadow: var(--bs-shadow-soft); animation: post-letter-in var(--bs-dur-base) var(--bs-ease-pop) both; }
.post-envelope__letter p { margin: 0 0 .55rem; color: var(--bs-ink-soft); font-size: .72rem; line-height: 1.7; }
.post-envelope__letter b { display: block; color: var(--bs-ink); }
.post-envelope__letter small { display: block; color: var(--bs-ink-soft); font-size: .65rem; }
.post-address { position: relative; padding: 1.2rem 1.3rem; border: 1px solid var(--bs-border-accent); border-radius: .8rem 1.2rem 1rem .8rem; background: radial-gradient(circle at 100% 0, var(--bs-tint-yellow), transparent 45%), var(--bs-surface-strong); }
.post-address::before { position: absolute; top: -.5rem; left: 1.5rem; width: 3.6rem; height: .9rem; border: 1px solid var(--bs-border); background: var(--bs-tint-lilac); transform: rotate(-5deg); content: ''; }
.post-address__heading { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: .9rem; }
.post-address__heading h2 { margin: 0; color: var(--bs-ink); font-size: 1.12rem; }
.post-address__badge { flex: 0 0 auto; display: grid; place-content: center; width: 2.7rem; height: 3rem; border: 1px dashed var(--bs-border-accent); background: var(--bs-tint-yellow); color: var(--post-ink-accent); font-size: .7rem; line-height: 1.4; text-align: center; transform: rotate(8deg); }
.post-address label { display: block; margin-bottom: .35rem; color: var(--bs-ink-soft); font-size: .75rem; }
.post-address__controls { display: flex; gap: .5rem; }
.post-address input { width: 100%; min-width: 0; min-height: 2.8rem; padding: .6rem .65rem; border: 1px dashed var(--bs-border-accent); border-radius: .5rem; background: var(--bs-surface); color: var(--bs-ink); font-family: inherit; font-size: .8rem; }
.post-address button { flex: 0 0 auto; min-height: 2.8rem; padding: .5rem .8rem; border: 1px solid var(--bs-border-accent); border-radius: .65rem; background: var(--bs-tint-pink); color: var(--post-ink-accent); font: inherit; font-size: .78rem; font-weight: 700; cursor: pointer; transition: transform var(--bs-dur-quick) var(--bs-ease-pop), box-shadow var(--bs-dur-quick) ease; }
.post-address button:hover:enabled { transform: translateY(-2px) rotate(-2deg); box-shadow: var(--bs-shadow-soft); }
.post-address button:disabled { cursor: default; opacity: .65; }
.post-address__help { margin: .5rem 0 0; color: var(--bs-ink-soft); font-size: .7rem; line-height: 1.8; }
.post-address__receipt { display: flex; align-items: center; gap: .6rem; min-height: 3.5rem; }
.post-address__receipt p { flex: 1; min-width: 0; margin: .3rem 0; color: var(--bs-ink-soft); font-size: .73rem; line-height: 1.7; }
.post-address__stamp { flex: 0 0 auto; display: grid; place-content: center; width: 3rem; height: 3rem; border: 2px solid var(--bs-accent-strong); border-radius: 50%; color: var(--post-ink-accent); font-size: .63rem; text-align: center; line-height: 1.4; transform: rotate(-12deg); animation: post-stamp var(--bs-dur-slow) var(--bs-ease-pop) both; }
.post-address__raw { display: inline-flex; align-items: center; gap: .35rem; min-height: 2.75rem; color: var(--bs-ink-body); font-size: .74rem; text-decoration: underline dotted; text-underline-offset: 4px; }
.post-route h2 { margin: 0 0 1rem; color: var(--bs-ink); font-size: 1rem; }
.post-route ol { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
.post-route li { position: relative; display: grid; grid-template-columns: 2.5rem minmax(0,1fr); gap: .9rem; padding-bottom: 1rem; }
.post-route li:last-child { padding-bottom: 0; }
.post-route li:not(:last-child)::before { position: absolute; top: 2.3rem; bottom: .1rem; left: 1.2rem; border-left: 1px dashed var(--bs-border-accent); content: ''; }
.post-route li > span { display: grid; place-items: center; align-self: start; width: 2.4rem; height: 2.4rem; border: 1px solid var(--bs-border-accent); border-radius: 48% 52% 45% 55%; background: var(--bs-tint-lilac); color: var(--post-ink-accent); font-size: .8rem; transform: rotate(-5deg); }
.post-route li:nth-child(2) > span { background: var(--bs-tint-yellow); transform: rotate(6deg); }
.post-route li:nth-child(3) > span { background: var(--bs-tint-pink); }
.post-route h3 { margin: .1rem 0 .2rem; color: var(--bs-ink); font-size: .86rem; }
.post-route p { margin: 0; color: var(--bs-ink-soft); font-size: .76rem; line-height: 1.8; }
.post-questions { border-top: 1px dashed var(--bs-border-accent); }
.post-questions details { border-bottom: 1px dashed var(--bs-border-accent); }
.post-questions summary { display: flex; align-items: center; justify-content: space-between; gap: .6rem; min-height: 3.25rem; padding: .45rem .2rem; color: var(--bs-ink); font-size: .78rem; font-weight: 700; list-style: none; cursor: pointer; }
.post-questions summary::-webkit-details-marker { display: none; }
.post-questions summary span { flex: 0 0 auto; color: var(--post-ink-accent); transition: transform var(--bs-dur-quick) var(--bs-ease-pop); }
.post-questions details[open] summary span { transform: rotate(45deg); }
.post-questions p { margin: 0; padding: 0 .2rem .9rem; color: var(--bs-ink-soft); font-size: .75rem; line-height: 1.85; }
.post-office__signoff { margin: 0; color: var(--bs-ink-soft); font-size: .73rem; text-align: center; }
.post-office__signoff > span { color: var(--post-ink-accent); }
.post-office__signoff a { display: block; width: fit-content; min-height: 2.75rem; margin: .35rem auto 0; padding: .3rem; color: var(--bs-ink-body); text-decoration: underline dotted; text-underline-offset: 4px; }
.post-office :is(button,input,a,summary):focus-visible { outline: 2px solid var(--bs-accent-strong); outline-offset: 4px; }
@keyframes post-letter-in { from { opacity: .2; translate: 0 -.5rem; } to { opacity: 1; translate: 0 0; } }
@keyframes post-stamp { 0% { opacity: 0; transform: rotate(-22deg) scale(1.4); } 65% { opacity: 1; transform: rotate(-10deg) scale(.94); } 100% { transform: rotate(-12deg) scale(1); } }
@media (max-width: 620px) {
  .post-office__welcome { grid-template-columns: 1fr; gap: 1.25rem; }
  .post-envelope { width: min(100% - 1rem, 19rem); margin: 0 auto .5rem; }
  .post-envelope summary { min-height: 12.5rem; }
  .post-address { padding: 1rem; }
  .post-address__heading h2 { font-size: 1rem; }
  .post-address__controls { flex-direction: column; }
  .post-address input { font-size: 16px; }
}
@media (prefers-reduced-motion: reduce) {
  .post-office *, .post-office *::before, .post-office *::after { animation: none !important; transition: none !important; }
  .post-envelope summary:hover, .post-address button:hover:enabled { transform: none; }
}
html.bs-reduced-motion .post-office *, html.bs-reduced-motion .post-office *::before, html.bs-reduced-motion .post-office *::after { animation: none !important; transition: none !important; }
html.bs-reduced-motion .post-envelope summary:hover, html.bs-reduced-motion .post-address button:hover:enabled { transform: none; }
</style>
