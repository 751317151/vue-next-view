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
const palette = ['var(--bs-yellow)', 'var(--bs-mint)', 'var(--bs-lilac)', 'var(--bs-pink)'];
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
      <div class="catalog__welcome">
        <p class="catalog__eyebrow"><span aria-hidden="true">✳</span> BLACKSTAR · {{ kind === 'category' ? 'CATEGORY INDEX' : 'TAG INDEX' }} <span>/ {{ kind === 'category' ? '01' : '02' }}</span></p>
        <h2>{{ kind === 'category' ? '按主题筛选文章。' : '按标签查找文章。' }}</h2>
        <p class="catalog__lede">{{ kind === 'category' ? '分类按文章数量整理，打开一项就能查看对应文章。' : '标签按关联文章整理，适合从一个关键词继续浏览。' }}</p>
        <nav class="catalog__crosslinks" aria-label="主题索引切换">
          <NuxtLink to="/categories" :aria-current="kind === 'category' ? 'page' : undefined">01 分类目录 <span aria-hidden="true">↗</span></NuxtLink>
          <NuxtLink to="/tags" :aria-current="kind === 'tag' ? 'page' : undefined">02 标签目录 <span aria-hidden="true">↗</span></NuxtLink>
        </nav>
      </div>
      <div class="catalog__ledger">
        <span class="catalog__ledger-punch" aria-hidden="true"><i></i><i></i><i></i></span>
        <p class="catalog__ledger-caption">BLACKSTAR · INDEX RECEIPT</p>
        <template v-if="!unavailable">
          <strong class="catalog__ledger-number">{{ String(items.length).padStart(2, '0') }}<span>{{ kind === 'category' ? '个分类' : '个标签' }}</span></strong>
          <p class="catalog__ledger-total">{{ kind === 'category' ? `共 ${total} 篇文章` : `共 ${total} 次文章关联` }}</p>
        </template>
        <p v-else class="catalog__ledger-total">目录暂时不可用，请稍后重试。</p>
        <span class="catalog__ledger-stamp" aria-hidden="true">随时<br>来逛</span>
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
          <span>排列方式</span>
          <div><button type="button" :aria-pressed="order === 'count'" @click="order = 'count'">按数量 <span aria-hidden="true">↓</span></button><button type="button" :aria-pressed="order === 'name'" @click="order = 'name'">按名称 <span aria-hidden="true">A↔字</span></button></div>
        </div>
      </fieldset>
      <noscript class="catalog__notice">页内查找与排序需要 JavaScript；下方完整清单可以直接打开。</noscript>
      <div class="catalog__result-line"><p :id="'catalog-result-' + kind" role="status" aria-live="polite" aria-atomic="true">{{ countText }}</p><span aria-hidden="true">PICK A LITTLE CURIOSITY ↙</span></div>
      <ul v-if="visible.length" class="catalog__grid">
        <li v-for="item in visible" :key="item.slug" class="catalog__folio" :style="{ '--index-color': inkOf(item.slug) }">
          <NuxtLink :to="destination(item.slug)" class="catalog__link" :class="kind === 'category' ? 'room' : 'tag-pill'">
            <span class="catalog__paper" aria-hidden="true"></span>
            <span class="catalog__card-head"><span class="catalog__card-no">{{ kind === 'category' ? 'ROOM' : 'TAG' }} / {{ String(item.index + 1).padStart(2, '0') }}</span><span class="catalog__mark" aria-hidden="true">{{ kind === 'category' ? '⌂' : '#' }}</span></span>
            <strong class="catalog__name">{{ kind === 'tag' ? '#' : '' }}{{ item.name }}</strong>
            <span v-if="kind === 'category'" class="catalog__description">{{ item.description || '查看这个分类下的文章。' }}</span>
            <span class="catalog__card-foot"><span>{{ item.count }} 篇文章</span><span class="catalog__open">{{ kind === 'category' ? '查看文章' : '按标签查看' }} <b aria-hidden="true">↗</b></span></span>
          </NuxtLink>
        </li>
      </ul>
      <div v-else class="catalog__empty catalog__empty--search">
        <span aria-hidden="true">⌕</span><h3>没有找到这条线索</h3>
        <p>试试更短的词，或者重新看看全部{{ label }}。</p>
        <button type="button" @click="clear">清空并查看全部{{ label }}</button>
      </div>
      <footer class="catalog__footer"><span aria-hidden="true">✦</span><p>目录会随新文章更新。<NuxtLink to="/archive">也可以按日期查看 <span aria-hidden="true">→</span></NuxtLink></p></footer>
    </template>
  </section>
</template>

<style scoped>
.topic-index { --catalog-line: color-mix(in srgb, var(--bs-ink) 18%, transparent); --catalog-link: color-mix(in srgb, var(--bs-link) 60%, var(--bs-ink)); }
.catalog__intro { display: grid; grid-template-columns: minmax(0,1fr) 14rem; align-items: center; gap: 2.5rem; padding: .4rem .2rem 1.6rem; border-bottom: 1px solid var(--catalog-line); }
.catalog__eyebrow { display: flex; flex-wrap: wrap; gap: .6rem; align-items: center; margin: 0 0 .85rem; color: var(--bs-ink-soft); font: .57rem/1.6 ui-monospace,monospace; letter-spacing: .09em; }
.catalog__eyebrow > span:first-child { color: var(--bs-accent-ink); font-size: 1rem; }
.catalog__eyebrow > span:last-child { color: var(--bs-accent-ink); }
.catalog__welcome h2 { margin: 0; max-width: 17em; color: var(--bs-ink); font-size: clamp(1.45rem,2.6vw,2rem); font-weight: 600; line-height: 1.4; letter-spacing: -.02em; text-wrap: balance; }
.catalog__lede { max-width: 25rem; margin: .6rem 0 1.05rem; color: var(--bs-ink-soft); font-size: .82rem; line-height: 1.85; }
.catalog__crosslinks { display: flex; flex-wrap: wrap; gap: .5rem; }
.catalog__crosslinks a { display: inline-flex; align-items: center; gap: .8rem; min-height: 44px; padding: .2rem .75rem; border: 1px solid var(--catalog-line); border-radius: .35rem; color: var(--bs-ink-soft); font-size: .72rem; text-decoration: none; }
.catalog__crosslinks a[aria-current] { border-color: var(--bs-ink); background: var(--bs-tint-yellow); color: var(--bs-ink); box-shadow: 2px 2px 0 var(--bs-ink-line); }
.catalog__crosslinks a span { color: var(--bs-accent-ink); }
.catalog__ledger { position: relative; min-width: 0; padding: 1.35rem 1.2rem 1rem; border: 1px solid var(--catalog-line); background: var(--bs-paper); box-shadow: 4px 4px 0 var(--bs-tint-lilac); transform: rotate(3deg); }
.catalog__ledger::before { position: absolute; inset: .35rem; border: 1px dashed var(--catalog-line); content: ''; pointer-events: none; }
.catalog__ledger-punch { position: absolute; top: .45rem; left: 1.2rem; display: flex; gap: .45rem; }
.catalog__ledger-punch i { width: 4px; height: 4px; border: 1px solid var(--catalog-line); border-radius: 50%; background: var(--bs-surface-soft); }
.catalog__ledger-caption { margin: 0 0 .55rem; color: var(--bs-ink-soft); font: .52rem/1.7 ui-monospace,monospace; letter-spacing: .035em; }
.catalog__ledger-number { display: flex; align-items: baseline; gap: .65rem; color: var(--bs-ink); font: 3rem/1.1 ui-monospace,monospace; letter-spacing: -.07em; }
.catalog__ledger-number > span { color: var(--bs-ink-body); font: .72rem/1.5 var(--bs-font-hand-rich); letter-spacing: 0; }
.catalog__ledger-total { margin: .6rem 0 0; color: var(--bs-ink-soft); font-size: .72rem; }
.catalog__ledger-stamp { position: absolute; right: -.65rem; bottom: -.65rem; display: grid; place-content: center; width: 3.3rem; height: 3.3rem; border: 2px double var(--bs-accent-ink); border-radius: 50%; color: var(--bs-accent-ink); font-size: .66rem; line-height: 1.5; text-align: center; transform: rotate(-16deg); background: var(--bs-paper-strong); }
.catalog__tools { display: flex; gap: 1.4rem; justify-content: space-between; align-items: end; min-width: 0; margin: 1.45rem 0 .85rem; padding: 0; border: 0; }
.catalog__search { flex: 1; max-width: 28rem; min-width: 0; }
.catalog__search label, .catalog__sort > span { display: flex; align-items: center; justify-content: space-between; gap: .5rem; margin-bottom: .4rem; color: var(--bs-ink-body); font-size: .72rem; }
.catalog__search label span { font-size: 1rem; line-height: 1; }
.catalog__search-field { display: flex; min-width: 0; border: 1px solid var(--catalog-line); border-radius: .4rem; background: var(--bs-paper); }
.catalog__search-field:focus-within { outline: 2px solid var(--bs-link-strong); outline-offset: 2px; }
.catalog__search input { width: 100%; min-width: 0; min-height: 44px; box-sizing: border-box; padding: .45rem .7rem; border: 0; border-radius: inherit; outline: none; background: transparent; color: var(--bs-ink); font: .8rem/1.5 var(--bs-font-hand-rich); }
.catalog__search input::placeholder { color: var(--bs-ink-soft); opacity: 1; }
.catalog__search input::-webkit-search-cancel-button { display: none; }
.catalog__search-field button { flex: 0 0 44px; min-height: 44px; padding: 0; border: 0; border-radius: .35rem; background: transparent; color: var(--bs-ink); font: 1.2rem/1 ui-monospace,monospace; cursor: pointer; }
.catalog__search-field button:disabled { opacity: .3; cursor: default; }
.catalog__sort > div { display: flex; gap: .3rem; }
.catalog__sort button { display: inline-flex; gap: .55rem; align-items: center; justify-content: center; min-height: 44px; padding: .3rem .65rem; border: 1px solid var(--catalog-line); border-radius: .35rem; background: var(--bs-paper); color: var(--bs-ink-soft); font: .72rem/1.5 var(--bs-font-hand-rich); cursor: pointer; }
.catalog__sort button[aria-pressed=true] { border-color: var(--bs-ink); background: var(--bs-tint-yellow); color: var(--bs-ink); box-shadow: 2px 2px 0 var(--bs-ink-line); }
.catalog__sort button span { font: .6rem/1.5 ui-monospace,monospace; }
.catalog__tools:disabled { opacity: .6; }
.catalog__result-line { display: flex; align-items: center; justify-content: space-between; gap: .5rem; margin: 1rem 0 1.1rem; }
.catalog__result-line p { margin: 0; color: var(--bs-ink-body); font-size: .72rem; }
.catalog__result-line > span { color: var(--bs-ink-soft); font: .52rem/1.5 ui-monospace,monospace; letter-spacing: .06em; }
.catalog__grid { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 1rem; margin: 0; padding: .4rem 0 0; list-style: none; }
.catalog__folio { min-width: 0; }
.catalog__link { position: relative; isolation: isolate; display: flex; flex-direction: column; min-height: 12rem; height: 100%; box-sizing: border-box; gap: .7rem; padding: 1rem; color: var(--bs-ink); text-decoration: none; border-radius: .45rem; }
.catalog__paper { position: absolute; inset: 0; z-index: -1; border: 1px solid var(--catalog-line); border-top: 3px solid var(--index-color); border-radius: .4rem; background: var(--bs-paper); box-shadow: 3px 4px 0 var(--bs-tint-lilac); transition: transform .3s var(--bs-ease-soft),box-shadow .3s ease; }
.catalog__paper::before { position: absolute; top: -.55rem; left: .75rem; width: 3.2rem; height: .7rem; border: 1px solid var(--catalog-line); border-bottom: 0; border-radius: .3rem .3rem 0 0; background: var(--index-color); content: ''; transform-origin: bottom left; transition: transform .3s var(--bs-ease-soft); }
.catalog__card-head { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
.catalog__card-no { color: var(--bs-ink-soft); font: .57rem/1.5 ui-monospace,monospace; letter-spacing: .08em; }
.catalog__mark { display: grid; place-items: center; width: 1.8rem; height: 1.8rem; border: 1px solid var(--catalog-line); border-radius: 50%; background: var(--index-color); color: var(--bs-ink-on-accent); font: 1.05rem/1 ui-monospace,monospace; transform: rotate(-9deg); transition: transform .3s var(--bs-ease-soft); }
.catalog__name { margin: .1rem 0 0; overflow-wrap: anywhere; font-size: 1.08rem; font-weight: 600; line-height: 1.5; }
.catalog__description { display: -webkit-box; color: var(--bs-ink-soft); font-size: .75rem; line-height: 1.8; overflow: hidden; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
.catalog__card-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; margin-top: auto; padding-top: .8rem; border-top: 1px dashed var(--catalog-line); color: var(--bs-ink-soft); font-size: .65rem; }
.catalog__open { display: inline-flex; align-items: center; gap: .35rem; color: var(--catalog-link); }
.catalog__open b { font-size: .9rem; font-weight: 400; transition: transform .25s var(--bs-ease-soft); }
.catalog__link:focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 5px; }
.catalog__link:focus-visible .catalog__paper { transform: translateY(-3px) rotate(-.6deg); box-shadow: 5px 7px 0 var(--bs-tint-lilac); }
.catalog__link:focus-visible .catalog__mark { transform: rotate(9deg); }
.catalog__link:focus-visible .catalog__open b { transform: translate(2px,-2px); }
.is-tag .catalog__grid { grid-template-columns: repeat(4,minmax(0,1fr)); }
.is-tag .catalog__link { min-height: 10rem; padding-left: 1.15rem; }
.is-tag .catalog__paper { border-top-width: 1px; border-left: 4px solid var(--index-color); border-radius: .4rem 1.2rem .4rem .4rem; }
.is-tag .catalog__paper::before { top: .8rem; left: -.26rem; width: .4rem; height: .4rem; border: 1px solid var(--catalog-line); border-radius: 50%; background: var(--bs-paper); }
.is-tag .catalog__mark { width: 1.5rem; height: 1.5rem; font-size: .85rem; }
.is-tag .catalog__name { font-size: 1rem; }
.catalog__empty { display: grid; justify-items: start; gap: .6rem; margin: 1.2rem 0 0; padding: 1.7rem; border: 1px dashed var(--catalog-line); border-radius: .6rem; background: var(--bs-paper); }
.catalog__empty > span { color: var(--bs-accent-ink); font-size: 1.6rem; line-height: 1; }
.catalog__empty h3 { margin: 0; color: var(--bs-ink); font-size: 1.05rem; line-height: 1.6; }
.catalog__empty p { margin: 0; color: var(--bs-ink-soft); font-size: .8rem; }
.catalog__empty :is(a,button) { display: inline-flex; gap: .8rem; align-items: center; min-height: 44px; padding: .3rem .8rem; border: 1px solid var(--catalog-line); border-radius: .35rem; background: var(--bs-tint-yellow); color: var(--bs-ink); font: .78rem/1.6 var(--bs-font-hand-rich); text-decoration: none; cursor: pointer; }
.catalog__footer { display: flex; align-items: baseline; gap: .5rem; margin-top: 1.25rem; padding-top: .9rem; border-top: 1px solid var(--catalog-line); color: var(--bs-ink-soft); font-size: .72rem; }
.catalog__footer > span { color: var(--bs-accent-ink); }
.catalog__footer p { margin: 0; }
.catalog__footer a { display: inline-block; min-height: 44px; padding: .3rem .2rem; color: var(--catalog-link); }
.catalog__notice { color: var(--bs-ink-soft); font-size: .75rem; }
.topic-index :is(button,a):focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 4px; }
@media (hover:hover) and (pointer:fine) {
  .catalog__link:hover .catalog__paper { transform: translateY(-4px) rotate(-.6deg); box-shadow: 5px 8px 0 var(--bs-tint-lilac); }
  .catalog__link:hover .catalog__paper::before { transform: rotate(-6deg); }
  .catalog__link:hover .catalog__mark { transform: rotate(9deg); }
  .catalog__link:hover .catalog__open b { transform: translate(2px,-2px); }
}
@media (max-width:900px) { .is-tag .catalog__grid { grid-template-columns: repeat(3,minmax(0,1fr)); } .catalog__intro { gap: 1.2rem; grid-template-columns: minmax(0,1fr) 12.5rem; } }
@media (max-width:640px) {
  .catalog__intro { grid-template-columns: minmax(0,1fr); gap: 1.5rem; padding: 0 0 1.5rem; }
  .catalog__ledger { max-width: 20rem; padding: 1.25rem 1.1rem .85rem; transform: rotate(1.5deg); }
  .catalog__ledger-number { font-size: 2.3rem; }
  .catalog__ledger-total { margin-top: .3rem; }
  .catalog__tools { flex-direction: column; align-items: stretch; gap: .85rem; }
  .catalog__search { max-width: none; }
  .catalog__sort { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
  .catalog__sort > span { margin: 0; }
  .catalog__result-line > span { display: none; }
  .catalog__grid,.is-tag .catalog__grid { grid-template-columns: repeat(2,minmax(0,1fr)); gap: .9rem .75rem; }
  .catalog__link { padding: .8rem; min-height: 12rem; }
  .is-tag .catalog__link { min-height: 10rem; padding: .8rem; }
  .catalog__card-foot { gap: .3rem; }
  .catalog__empty { padding: 1.2rem; }
}
@media (max-width:420px) { .catalog__grid { grid-template-columns: minmax(0,1fr); } .catalog__link { min-height: 10rem; } .catalog__crosslinks a { flex: 1; justify-content: space-between; } }
@media (max-width:360px) { .is-tag .catalog__grid { grid-template-columns: minmax(0,1fr); } .is-tag .catalog__link { min-height: 8.5rem; } .catalog__sort { align-items: start; flex-direction: column; } .catalog__sort > div { width: 100%; } .catalog__sort button { flex: 1; } }
@media (prefers-reduced-motion:reduce) { .catalog__paper,.catalog__paper::before,.catalog__mark,.catalog__open b { transition: none; transform: none !important; } }
html:is(.bs-reduced-motion,.bs-motion-paused) .catalog__paper,
html:is(.bs-reduced-motion,.bs-motion-paused) .catalog__mark,
html:is(.bs-reduced-motion,.bs-motion-paused) .catalog__open b,
html:is(.bs-reduced-motion,.bs-motion-paused) .catalog__paper::before { transition: none; transform: none !important; }
</style>
