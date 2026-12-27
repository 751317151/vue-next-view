<script setup lang="ts">
interface IndexEntry { slug: string; name: string; count: number; description?: string }
const props = withDefaults(defineProps<{ kind: 'category' | 'tag'; items: IndexEntry[]; unavailable?: boolean }>(), { unavailable: false });
const hydrated = ref(false);
const query = ref('');
const order = ref<'count' | 'name'>('count');
const search = ref<HTMLInputElement | null>(null);
const label = computed(() => props.kind === 'category' ? '分类' : '标签');
const base = computed(() => props.kind === 'category' ? '/categories' : '/tags');
const normalize = (value: string) => value.normalize('NFKC').toLocaleLowerCase('zh-CN');
const words = computed(() => normalize(query.value).trim().split(/\s+/u).filter(Boolean));
const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });
const visible = computed(() => props.items
  .map((item, index) => ({ ...item, index }))
  .filter((item) => words.value.every((word) => normalize(item.name + ' ' + (item.description || '')).includes(word)))
  .sort((a, b) => order.value === 'name' ? collator.compare(a.name, b.name) || a.index - b.index : b.count - a.count || a.index - b.index));
const total = computed(() => props.items.reduce((sum, item) => sum + item.count, 0));
const countText = computed(() => words.value.length ? `找到 ${visible.value.length} / ${props.items.length} 个${label.value}` : `全部 ${props.items.length} 个${label.value}`);
const palette = ['#f5b555', '#77bdb9', '#71a9ce', '#e18354'];
const inkOf = (slug: string) => {
  let seed = 2166136261;
  for (const character of slug) seed = Math.imul(seed ^ character.codePointAt(0)!, 16777619);
  return palette[((seed ^ (seed >>> 16)) >>> 0) % palette.length]!;
};
const destination = (slug: string) => base.value + '/' + encodeURIComponent(slug);
const clear = () => { query.value = ''; search.value?.focus({ preventScroll: true }); };
onMounted(() => { hydrated.value = true; });
</script>

<template>
  <section class="topic-index" :class="'is-' + kind" :aria-label="label + '目录'">
    <header class="catalog__intro">
      <nav class="catalog__crosslinks" aria-label="主题索引切换">
        <NuxtLink to="/categories" :aria-current="kind === 'category' ? 'page' : undefined">分类目录 <span aria-hidden="true">↗</span></NuxtLink>
        <NuxtLink to="/tags" :aria-current="kind === 'tag' ? 'page' : undefined">标签目录 <span aria-hidden="true">↗</span></NuxtLink>
      </nav>
      <div class="catalog__ledger">
        <p v-if="!unavailable" class="catalog__ledger-total">{{ kind === 'category' ? `共 ${total} 篇文章` : `共 ${total} 次文章关联` }}</p>
        <p v-else class="catalog__ledger-total">目录暂时不可用，请稍后重试。</p>
      </div>
    </header>

    <div v-if="unavailable" class="catalog__empty" role="status">
      <span aria-hidden="true">⌁</span><h3>目录暂时不可用</h3>
      <p>这次没有取到公开列表，可以稍后重新打开。</p>
      <a :href="base">重新打开{{ label }} <span aria-hidden="true">↗</span></a>
    </div>
    <div v-else-if="!items.length" class="catalog__empty">
      <span aria-hidden="true">✧</span><h3>{{ kind === 'category' ? '还没有公开分类。' : '还没有公开标签。' }}</h3>
      <p>发布文章并填写分类或标签后，这里会自动出现。</p>
      <NuxtLink to="/explore">按方向找文章 <span aria-hidden="true">↗</span></NuxtLink>
    </div>
    <template v-else>
      <fieldset class="catalog__tools" :disabled="!hydrated" :aria-label="label + '索引工具'">
        <div class="catalog__search" role="search" :aria-label="label + '页内查找'">
          <label :for="'catalog-search-' + kind">查找{{ label }}<span aria-hidden="true">⌕</span></label>
          <div class="catalog__search-field">
            <input :id="'catalog-search-' + kind" ref="search" v-model="query" type="search" maxlength="160" autocomplete="off" :placeholder="kind === 'category' ? '输入名称或简介里的词…' : '输入标签名…'" :aria-describedby="'catalog-result-' + kind" @keydown.esc.prevent="clear">
            <button type="button" :disabled="!query" aria-label="清空查找" @click="clear"><span aria-hidden="true">×</span></button>
          </div>
        </div>
        <div class="catalog__sort" role="group" :aria-label="label + '排序'">
          <div><button type="button" :aria-pressed="order === 'count'" @click="order = 'count'">按数量 <span aria-hidden="true">↓</span></button><button type="button" :aria-pressed="order === 'name'" @click="order = 'name'">按名称 <span aria-hidden="true">A↔字</span></button></div>
        </div>
      </fieldset>
      <noscript class="catalog__notice">页内查找与排序需要 JavaScript；下方完整清单可以直接打开。</noscript>
      <div class="catalog__result-line"><p :id="'catalog-result-' + kind" role="status" aria-live="polite" aria-atomic="true">{{ countText }}</p></div>
      <ul v-if="visible.length" class="catalog__grid">
        <li v-for="item in visible" :key="item.slug" class="catalog__folio" :style="{ '--index-color': inkOf(item.slug) }">
          <NuxtLink :to="destination(item.slug)" class="catalog__link" :class="kind === 'category' ? 'room' : 'tag-pill'">
            <span class="catalog__paper" aria-hidden="true"></span>
            <span v-if="kind === 'category'" class="catalog__mark" aria-hidden="true">{{ String(item.index + 1).padStart(2, '0') }}</span>
            <strong class="catalog__name">{{ kind === 'tag' ? '#' : '' }}{{ item.name }}</strong>
            <span v-if="kind === 'category' && item.description" class="catalog__description">{{ item.description }}</span>
            <span class="catalog__card-foot"><span>{{ item.count }} 篇文章</span><span class="catalog__open"><b aria-hidden="true">↗</b></span></span>
          </NuxtLink>
        </li>
      </ul>
      <div v-else class="catalog__empty catalog__empty--search">
        <span aria-hidden="true">⌕</span><h3>没有找到这条线索</h3>
        <p>试试更短的词，或者重新看看全部{{ label }}。</p>
        <button type="button" @click="clear">清空并查看全部{{ label }}</button>
      </div>
      <footer class="catalog__footer"><p><NuxtLink to="/archive">按日期查看归档 <span aria-hidden="true">→</span></NuxtLink></p></footer>
    </template>
  </section>
</template>

<style scoped>
.topic-index { color: var(--bs-ink-body); }
.topic-index *, .topic-index *::before, .topic-index *::after { box-sizing: border-box; }
.topic-index a { color: var(--bs-link); text-underline-offset: .32em; }
.topic-index :is(input,button) { font: inherit; color: inherit; padding: 0; border: 0; background: none; }
.topic-index :is(a,button) { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; gap: .45rem; }
.topic-index button:enabled { cursor: pointer; }
.topic-index :is(button,input):disabled { opacity: .6; }
.topic-index :is(button,input,a):focus-visible { outline: 2px solid var(--bs-link); outline-offset: 3px; }
.catalog__intro, .catalog__tools { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .8rem 1.5rem; margin: 0; padding: 0; min-width: 0; border: none; }
.catalog__intro { padding-bottom: .7rem; border-bottom: 1px solid var(--home-rule); }
.catalog__crosslinks { display: flex; flex-wrap: wrap; gap: 0 1.45rem; }
.catalog__crosslinks a { text-decoration: none; font-size: 1.08rem; }
.catalog__crosslinks a[aria-current] { font-weight: 600; color: var(--bs-ink); box-shadow: inset 0 -.18rem var(--home-pen); }
.catalog__ledger-total, .catalog__result-line p { color: var(--bs-ink-muted); margin: 0; font-size: .95rem; }
.catalog__tools { margin-block: 1.8rem 1rem; }
.catalog__search { display: flex; align-items: center; gap: .7rem; width: min(30rem,100%); }
.catalog__search label { flex: none; color: var(--bs-ink); font-size: 1rem; }
.catalog__search label span { margin-left: .6rem; color: var(--bs-link); }
.catalog__search-field { display: flex; min-width: 0; flex: 1; border-bottom: 1px solid var(--bs-border-accent); }
.catalog__search-field:focus-within { border-color: var(--bs-link); }
.catalog__search-field input { min-width: 0; width: 100%; min-height: 44px; padding-left: .45rem; font-size: 1rem; }
.catalog__search-field input::-webkit-search-cancel-button { display: none; }
.catalog__search-field input::placeholder { color: var(--bs-ink-muted); font-size: .94rem; opacity: 1; }
.catalog__search-field button { flex: none; font-size: 1.35rem; }
.catalog__sort > div { display: flex; gap: 1.35rem; }
.catalog__sort button { font-size: .94rem; }
.catalog__sort button[aria-pressed='true'] { color: var(--bs-link-strong); font-weight: 600; text-decoration: underline; text-underline-offset: .35em; }
.catalog__sort button span { font-size: .85rem; color: var(--bs-accent-ink); }
.catalog__notice { display: block; font-size: .94rem; line-height: 1.75; }
.catalog__result-line { margin: 1.4rem 0 0; }
.catalog__grid { display: grid; margin: .6rem 0 0; padding: 0; list-style: none; grid-template-columns: minmax(0,1fr); }
.is-tag .catalog__grid { grid-template-columns: repeat(2,minmax(0,1fr)); column-gap: clamp(1.35rem,6vw,4rem); }
.catalog__folio { min-width: 0; border-bottom: 1px solid var(--home-rule); }
.topic-index .catalog__link { position: relative; isolation: isolate; display: grid; width: 100%; height: 100%; grid-template-columns: 3.5rem minmax(0,1fr) auto; justify-content: start; align-content: center; gap: .25rem .9rem; padding: 1.15rem .35rem; text-decoration: none; color: var(--bs-ink); }
.catalog__paper { position: absolute; z-index: -1; left: 0; top: calc(50% - 1.25rem); width: 3.8rem; height: 2.5rem; background: color-mix(in srgb, var(--index-color) 46%, transparent); clip-path: polygon(6% 13%,100% 3%,96% 85%,0 98%); }
.catalog__paper::before { content: ''; position: absolute; bottom: .44rem; left: 8%; right: 10%; height: .25rem; background: var(--index-color); clip-path: polygon(0 42%,100% 5%,90% 56%,8% 100%); }
.catalog__mark { justify-self: center; text-align: center; font: 500 1.35rem/1.45 var(--bs-font-hand); }
.catalog__name { display: block; font: 600 clamp(1.24rem,2.45vw,1.85rem)/1.5 var(--bs-font-hand-rich); overflow-wrap: anywhere; }
.catalog__description { grid-column: 2; color: var(--bs-ink-soft); line-height: 1.8; overflow-wrap: anywhere; }
.catalog__card-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; grid-column: 3; grid-row: 1; gap: .4rem 1.25rem; color: var(--bs-ink-soft); font-size: .94rem; }
.catalog__open b { display: inline-block; font-weight: 400; font-size: 1.3rem; color: var(--bs-link); }
.catalog__link:is(:hover,:focus-visible) .catalog__name { color: var(--bs-link-strong); }
.topic-index .tag-pill { grid-template-columns: minmax(0,1fr) auto; padding-inline: .4rem; }
.tag-pill .catalog__paper { left: 0; top: auto; bottom: 1.4rem; width: 4.1rem; height: .5rem; }
.tag-pill .catalog__paper::before { display: none; }
.tag-pill .catalog__card-foot { grid-column: 2; }
.tag-pill .catalog__name { font-size: clamp(1.2rem,2vw,1.55rem); }
.catalog__footer p { margin: 1.35rem 0 0; }
.catalog__empty { padding-block: 2.4rem; text-align: center; }
.catalog__empty h3 { margin: .5rem 0; font-size: 1.4rem; }
.catalog__empty p { margin: .55rem auto; }
.catalog__empty button { text-decoration: underline; text-underline-offset: .3em; color: var(--bs-link); }
@media (max-width: 780px) {
  .catalog__search { width: 100%; }
  .catalog__intro, .catalog__tools { gap: .4rem .85rem; }
  .catalog__tools { margin-block: 1.1rem .4rem; }
  .catalog__result-line { margin-top: .65rem; }
  .catalog__grid { margin-top: .35rem; }
  .is-tag .catalog__grid { grid-template-columns: minmax(0,1fr); }
  .catalog__card-foot { font-size: .82rem; column-gap: .55rem; }
  .catalog__search label span { display: none; }
  .topic-index .catalog__link { padding-block: .9rem; gap: .15rem .7rem; }
  .topic-index .room { grid-template-columns: 2.2rem minmax(0,1fr) auto; padding-inline: .1rem; }
  .room .catalog__paper { width: 2.55rem; height: 2rem; top: calc(50% - 1rem); }
  .catalog__mark { font-size: 1.1rem; }
}
@media (prefers-reduced-motion: no-preference) {
  html:not(.bs-reduced-motion,.bs-motion-paused) .catalog__link :is(.catalog__paper,.catalog__mark,.catalog__open b) { transition: transform .32s var(--bs-ease-pop); }
  html:not(.bs-reduced-motion,.bs-motion-paused) .catalog__link:is(:hover,:focus-visible) .catalog__paper { transform: translateY(-4px) rotate(-3deg); }
  html:not(.bs-reduced-motion,.bs-motion-paused) .catalog__link:is(:hover,:focus-visible) .catalog__mark { transform: rotate(-5deg); }
  html:not(.bs-reduced-motion,.bs-motion-paused) .catalog__link:is(:hover,:focus-visible) .catalog__open b { transform: translate(2px,-2px); }
}
</style>
