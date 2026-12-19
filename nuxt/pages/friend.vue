<script setup lang="ts">
import { siteConfig } from '../../src/config/site';
import { createFriendCard, formatFriendCard } from '../../src/utils/friend-card';

usePageSeo({
  path: '/friend',
  title: `资源小街 | ${siteConfig.name}`,
  description: '常用官方工具与文档的入口，也提供本站公开链接资料供资源页引用。',
  jsonLd: {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `资源小街 | ${siteConfig.name}`,
    description: '常用的官方工具与文档站，以及本站的公开链接资料。',
    inLanguage: siteConfig.locale,
  },
});

const RULES = [
  { emoji: '🌱', text: '站点能正常打开，内容以原创为主' },
  { emoji: '💌', text: '引用本站公开资料后，欢迎留言或邮件告诉我' },
  { emoji: '🚫', text: '不收纯采集站、广告站和长期停更的站' },
];

const runtimeConfig = useRuntimeConfig();
const requestUrl = useRequestURL();
const cardData = computed(() => createFriendCard(String(runtimeConfig.public.siteUrl || requestUrl.origin)));
const siteOrigin = computed(() => cardData.value.link.slice(0, -1));
const friendCard = computed(() => formatFriendCard(cardData.value));
const cardDownload = computed(() => 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(cardData.value, null, 2)));
</script>

<template>
  <MigrationPage class="friend-page" title="资源小街" description="常用的官方工具与文档集中在这里，选一扇窗就能直接拜访。">
    <div class="friends">
      <FriendNeighborhood />

      <section class="friends__apply" aria-labelledby="friends-apply-title">
        <header class="friends__apply-head">
          <span class="friends__apply-mark" aria-hidden="true">💌</span>
          <div>
            <h2 id="friends-apply-title">想引用本站？</h2>
            <p>把下面这张公开名片带走，放进你的资源页或友链页。</p>
          </div>
        </header>

        <ul class="friends__rules">
          <li v-for="rule in RULES" :key="rule.text">
            <span aria-hidden="true">{{ rule.emoji }}</span>{{ rule.text }}
          </li>
        </ul>

        <div class="friends__card">
          <span class="friends__card-tape" aria-hidden="true"></span>
          <p class="friends__card-name">🌙 {{ siteConfig.name }}</p>
          <p class="friends__card-desc">把技术、生活和灵感，写成会发光的小故事。</p>
          <code>{{ siteOrigin }}/</code>
        </div>

        <details class="friends__card-details">
          <summary>看看完整名片 <span aria-hidden="true">＋</span></summary>
          <pre tabindex="0" role="group" aria-label="本站完整公开链接资料">{{ friendCard }}</pre>
          <a :href="cardDownload" download="blackstar-friend.json">下载 JSON 名片 <span aria-hidden="true">↓</span></a>
          <p>这是本站的公开资料，可作资源页或友链配置参考。下载或复制后，还需要在你的网站里添加。</p>
        </details>

        <div class="friends__actions">
          <CopyTextAction :text="friendCard" label="复制公开链接资料 ↗" success-label="资料收好啦 ✦" manual-label="手动复制公开链接资料" />
          <a class="friends__mail" href="mailto:751317151@qq.com">写信给我 ✉</a>
        </div>
      </section>
    </div>
  </MigrationPage>
</template>

<style scoped>
.friend-page { max-width: 1080px; }
.friends { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(17rem, .9fr); gap: 1.2rem; align-items: start; }

.friends__apply { display: grid; gap: .85rem; min-width: 0; padding: 1.15rem 1.2rem 1.2rem; border: 1px solid var(--bs-border); border-radius: 1.3rem; background: radial-gradient(circle at 92% 4%, rgba(255, 228, 138, .22), transparent 34%), var(--bs-surface); }
:global(html.bs-dark .friends__apply) { background: radial-gradient(circle at 92% 4%, rgba(255, 233, 160, .07), transparent 34%), var(--bs-surface); }
.friends__apply-head { display: flex; gap: .65rem; align-items: flex-start; }
.friends__apply-mark { display: grid; place-items: center; flex: 0 0 auto; width: 2rem; height: 2rem; border: 1px dashed var(--bs-border-accent); border-radius: 50%; background: var(--bs-paper-strong); font-size: .95rem; }
.friends__apply h2 { margin: 0; color: var(--bs-ink); font-size: 1rem; }
.friends__apply-head p { margin: .15rem 0 0; color: var(--bs-ink-soft); font-size: .78rem; line-height: 1.6; }

.friends__rules { display: grid; gap: .35rem; margin: 0; padding: 0; list-style: none; }
.friends__rules li { display: flex; gap: .4rem; color: var(--bs-ink-soft); font-size: .78rem; line-height: 1.7; }
.friends__rules span { flex: 0 0 auto; font-size: .8rem; }

.friends__card { position: relative; display: grid; gap: .18rem; margin-top: .15rem; padding: .85rem .9rem .8rem; border: 1px dashed var(--bs-border-accent); border-radius: .35rem .85rem .85rem .35rem; background: var(--bs-paper-strong); box-shadow: var(--bs-shadow-soft); transform: rotate(-.6deg); transition: transform var(--bs-dur-base) var(--bs-ease-pop); }
.friends__card:hover { transform: rotate(0) translateY(-2px); }
.friends__card-tape { position: absolute; top: -.45rem; left: 1.1rem; width: 3.4rem; height: .85rem; background: rgba(255, 228, 138, .68); transform: rotate(-2deg); clip-path: polygon(3% 10%, 97% 0, 100% 88%, 2% 100%); }
.friends__card-name { margin: 0; color: var(--bs-ink); font-size: .86rem; font-weight: 700; }
.friends__card-desc { margin: 0; color: var(--bs-ink-soft); font-size: .74rem; line-height: 1.6; }
.friends__card code { margin-top: .2rem; overflow: hidden; color: var(--bs-ink-body); font-family: var(--bs-font-hand); font-size: .72rem; text-overflow: ellipsis; white-space: nowrap; }

.friends__card-details { min-width: 0; border-block: 1px dashed var(--bs-border-accent); }
.friends__card-details summary { display: flex; align-items: center; justify-content: space-between; gap: .4rem; min-height: 44px; color: var(--bs-ink-body); font-size: .75rem; cursor: pointer; list-style: none; }
.friends__card-details summary::-webkit-details-marker { display: none; }
.friends__card-details summary > span { color: var(--bs-accent-ink); }
.friends__card-details pre { max-width: 100%; margin: .2rem 0 .65rem; padding: .7rem; border: 1px solid var(--bs-border-accent); border-radius: .4rem; background: var(--bs-paper); color: var(--bs-ink-body); white-space: pre-wrap; overflow-wrap: anywhere; font: .73rem/1.9 var(--bs-font-hand-rich); }
.friends__card-details a { display: inline-flex; align-items: center; gap: .6rem; min-height: 44px; padding: .25rem .65rem; border: 1px dashed var(--bs-border-accent); border-radius: .4rem; color: var(--bs-ink-body); background: var(--bs-tint-yellow); text-decoration: none; font-size: .73rem; }
.friends__card-details p { margin: .45rem 0 .7rem; color: var(--bs-ink-soft); font-size: .66rem; line-height: 1.8; }
.friends__card-details :is(a, summary, pre):focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 3px; }

.friends__actions { display: flex; flex-wrap: wrap; gap: .45rem; align-items: start; }
.friends__actions > .copy-text-action { flex: 1 1 13rem; }
.friends__mail { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; box-sizing: border-box; padding: .35rem .8rem; border-radius: 999px; font-family: inherit; font-size: .76rem; text-decoration: none; cursor: pointer; transition: transform var(--bs-dur-quick) var(--bs-ease-pop), background var(--bs-dur-quick) ease; }
.friends__mail { border: 1px dashed var(--bs-border-accent); color: var(--bs-ink-soft); }
.friends__mail:hover { background: var(--bs-tint-pink); color: var(--bs-ink); transform: translateY(-2px); }
.friends__mail:focus-visible { outline: 3px solid rgba(185, 167, 255, .72); outline-offset: 2px; }

@media (max-width: 820px) {
  .friends { grid-template-columns: 1fr; }
}
@media (max-width: 560px) {
  .friends__actions { display: grid; }
}

@media (prefers-reduced-motion: reduce) { .friends__card, .friends__mail { transition: none; } .friends__card:hover, .friends__mail:hover { transform: none; } }
:global(html.bs-reduced-motion .friends__card), :global(html.bs-reduced-motion .friends__mail), :global(html.bs-motion-paused .friends__card), :global(html.bs-motion-paused .friends__mail) { transition: none; }
:global(html.bs-reduced-motion .friends__card:hover), :global(html.bs-motion-paused .friends__card:hover), :global(html.bs-reduced-motion .friends__mail:hover), :global(html.bs-motion-paused .friends__mail:hover) { transform: none; }
</style>
