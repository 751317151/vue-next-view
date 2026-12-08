<script setup lang="ts">
import type { ExcerptItem } from '../composables/useExcerpts';
import { useExcerptJump } from '../composables/useExcerptJump';

const props = defineProps<{ items: ExcerptItem[]; persisted: boolean }>();
const emit = defineEmits<{ remove: [id: string] }>();
const { request: requestExcerptJump } = useExcerptJump();
const query = ref('');
const source = ref('');
const sourceTitle = ref('');
const view = ref<'folio' | 'list'>('folio');
const selectedId = ref(props.items[0]?.id || '');
const direction = ref(1);
const search = ref<HTMLInputElement | null>(null);
const removeButton = ref<HTMLButtonElement | null>(null);
const list = ref<HTMLUListElement | null>(null);
const searchId = useId();
const sourceId = useId();
const titleId = useId();
const helpId = useId();
const receipt = ref('');

// Optional fields in old local snapshots are read defensively. The stored
// collection and its ordering stay owned by useExcerpts.
const heading = (item: ExcerptItem) => typeof item.headingText === 'string' ? item.headingText : '';
const normalize = (text: string) => text.normalize('NFKC').toLocaleLowerCase('zh-CN').replace(/\s+/g, ' ').trim();
const sources = computed(() => {
  const entries = new Map<string, { slug: string; title: string; count: number }>();
  for (const item of props.items) {
    const entry = entries.get(item.slug);
    if (entry) entry.count++;
    else entries.set(item.slug, { slug: item.slug, title: item.title, count: 1 });
  }
  return [...entries.values()];
});
watch(source, (slug) => {
  sourceTitle.value = sources.value.find((entry) => entry.slug === slug)?.title || '';
}, { flush: 'sync' });
const filtered = computed(() => {
  const words = normalize(query.value).split(' ').filter(Boolean);
  return props.items.filter((item) => (!source.value || source.value === item.slug)
    && words.every((word) => normalize(`${item.text} ${item.title} ${heading(item)}`).includes(word)));
});
const currentIndex = computed(() => Math.max(0, filtered.value.findIndex((item) => item.id === selectedId.value)));
const current = computed(() => filtered.value[currentIndex.value]);
const filtering = computed(() => Boolean(query.value || source.value));
watch(filtered, (items) => {
  if (!items.some((item) => item.id === selectedId.value)) selectedId.value = items[0]?.id || '';
});

const choose = (id: string) => {
  const next = filtered.value.findIndex((item) => item.id === id);
  if (next < 0) return;
  direction.value = next < currentIndex.value ? -1 : 1;
  selectedId.value = id;
  receipt.value = '';
};
const turn = (step: number) => {
  if (filtered.value.length < 2) return;
  const next = (currentIndex.value + step + filtered.value.length) % filtered.value.length;
  direction.value = step;
  selectedId.value = filtered.value[next]!.id;
  receipt.value = '';
};
const onCardKeydown = (event: KeyboardEvent) => {
  if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
  if (event.key === 'ArrowLeft') turn(-1);
  else if (event.key === 'ArrowRight') turn(1);
  else if (event.key === 'Home' && filtered.value[0]) choose(filtered.value[0].id);
  else if (event.key === 'End' && filtered.value.length) choose(filtered.value[filtered.value.length - 1]!.id);
  else return;
  event.preventDefault();
};
const resetFilters = async () => {
  query.value = '';
  source.value = '';
  receipt.value = '';
  await nextTick();
  search.value?.focus({ preventScroll: true });
};
const onSearchEscape = (event: KeyboardEvent) => {
  if (event.isComposing) return;
  event.preventDefault();
  void resetFilters();
};
const remove = async (item: ExcerptItem) => {
  const index = filtered.value.findIndex((entry) => entry.id === item.id);
  const remaining = filtered.value.filter((entry) => entry.id !== item.id);
  selectedId.value = remaining[Math.min(index, remaining.length - 1)]?.id || '';
  receipt.value = '已移除这句摘抄。';
  emit('remove', item.id);
  await nextTick();
  // The parent restores the drawer tab when the entire folio unmounts.
  if (!props.items.length) return;
  if (!filtered.value.length) { search.value?.focus({ preventScroll: true }); return; }
  if (view.value === 'folio') removeButton.value?.focus({ preventScroll: true });
  else list.value?.querySelectorAll<HTMLButtonElement>('[data-excerpt-remove]')[Math.min(index, filtered.value.length - 1)]?.focus({ preventScroll: true });
};
const sourceLink = (item: ExcerptItem) => `/article/${encodeURIComponent(item.slug)}${typeof item.headingId === 'string' && item.headingId ? `#${encodeURIComponent(item.headingId)}` : ''}`;
const rememberSource = (item: ExcerptItem, event: MouseEvent) => {
  requestExcerptJump({
    slug: item.slug, text: item.text,
    ...(typeof item.headingId === 'string' && item.headingId ? { headingId: item.headingId } : {}),
  }, event);
};
const copyText = (item: ExcerptItem) => `「${item.text}」\n—— ${item.title}${heading(item) ? ` · ${heading(item)}` : ''}`;
const dateLabel = (at: number) => {
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? '某一天夹下' : `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')} 夹下`;
};
</script>

<template>
  <section class="excerpt-folio" :aria-labelledby="titleId">
    <header class="excerpt-folio__head">
      <div>
        <p class="excerpt-folio__eyebrow"><span aria-hidden="true">✦</span> WORDS WORTH KEEPING</p>
        <h2 :id="titleId">摘抄翻页台</h2>
        <p class="excerpt-folio__intro">把喜欢的句子，再读一遍。</p>
      </div>
      <div class="excerpt-folio__views" role="group" aria-label="摘抄阅读方式">
        <button type="button" :aria-pressed="view === 'folio'" @click="view = 'folio'"><span aria-hidden="true">▱</span> 翻页读</button>
        <button type="button" :aria-pressed="view === 'list'" @click="view = 'list'"><span aria-hidden="true">☷</span> 看清单</button>
      </div>
    </header>
    <div class="excerpt-folio__filters">
      <div class="excerpt-folio__field">
        <label :for="searchId">找一句话</label>
        <input :id="searchId" ref="search" v-model="query" type="search" placeholder="句子、文章或小节…" maxlength="400" @input="receipt = ''" @keydown.esc="onSearchEscape" />
      </div>
      <div class="excerpt-folio__field">
        <label :for="sourceId">来自哪篇</label>
        <select :id="sourceId" v-model="source" @change="receipt = ''">
          <option value="">全部出处 · {{ items.length }} 句</option>
          <option v-if="source && !sources.some((entry) => entry.slug === source)" :value="source">{{ sourceTitle || '这篇文章' }} · 已无摘抄</option>
          <option v-for="entry in sources" :key="entry.slug" :value="entry.slug">{{ entry.title }} · {{ entry.count }} 句</option>
        </select>
      </div>
    </div>
    <div class="excerpt-folio__results">
      <p role="status" aria-live="polite" aria-atomic="true">{{ receipt }} {{ filtering ? `找到 ${filtered.length} / ${items.length} 句` : `收着 ${items.length} 句，慢慢翻` }}</p>
      <button v-if="filtering" type="button" @click="resetFilters">重置筛选</button>
    </div>
    <template v-if="current && view === 'folio'">
      <nav class="excerpt-folio__pager" aria-label="翻阅摘抄">
        <button type="button" :disabled="filtered.length < 2" aria-label="上一张摘抄" @click="turn(-1)"><span aria-hidden="true">←</span></button>
        <div class="excerpt-folio__position">
          <select :value="current.id" aria-label="跳到第几张摘抄" :disabled="filtered.length < 2" @change="choose(($event.target as HTMLSelectElement).value)">
            <option v-for="(item, index) in filtered" :key="item.id" :value="item.id">第 {{ index + 1 }} / {{ filtered.length }} 张</option>
          </select>
          <span class="excerpt-folio__track" aria-hidden="true"><i :style="{ width: `${(currentIndex + 1) / filtered.length * 100}%` }"></i></span>
        </div>
        <button type="button" :disabled="filtered.length < 2" aria-label="下一张摘抄" @click="turn(1)"><span aria-hidden="true">→</span></button>
      </nav>
      <div class="excerpt-folio__stack">
        <div class="excerpt-folio__card" :data-excerpt-id="current.id" tabindex="0" role="group" aria-label="摘抄纸卡" :aria-describedby="helpId" @keydown="onCardKeydown">
          <i :key="current.id" class="excerpt-folio__leaf" :class="{ 'excerpt-folio__leaf--back': direction < 0 }" aria-hidden="true"></i>
          <div class="excerpt-folio__paper-content">
            <div class="excerpt-folio__card-top">
              <span class="excerpt-folio__number">摘句 / {{ String(currentIndex + 1).padStart(2, '0') }}</span>
              <span class="excerpt-folio__stamp" aria-hidden="true">留给以后的我</span>
            </div>
            <blockquote class="excerpt-folio__quote">{{ current.text }}</blockquote>
            <div class="excerpt-folio__source">
              <span class="excerpt-folio__source-mark" aria-hidden="true">↳</span>
              <NuxtLink :to="sourceLink(current)" :prefetch="false" @click.capture="rememberSource(current, $event)">{{ current.title }}<small v-if="heading(current)">{{ heading(current) }}</small><span class="excerpt-folio__return">回到原文 ↗</span></NuxtLink>
            </div>
            <div class="excerpt-folio__card-foot">
              <span>{{ dateLabel(current.at) }}</span>
              <span aria-hidden="true">✶ {{ String(currentIndex + 1).padStart(2, '0') }} / {{ String(filtered.length).padStart(2, '0') }}</span>
            </div>
          </div>
        </div>
      </div>
      <div class="excerpt-folio__actions">
        <CopyTextAction :key="current.id" :text="copyText(current)" label="复制" success-label="复制好了 ✨" manual-label="手动复制这句摘抄" compact />
        <button ref="removeButton" type="button" class="excerpt-folio__remove" :aria-label="`删除这句摘抄：${current.text.slice(0, 16)}`" @click="remove(current)">移除这句</button>
      </div>
      <p :id="helpId" class="excerpt-folio__help">{{ filtered.length > 1 ? '循环翻阅 · 聚焦纸卡后，可用 ← → 翻页，Home / End 跳到两头。' : '只有这一张，喜欢的句子不必很多。' }}</p>
      <p class="excerpt-folio__reading" role="status" aria-live="polite" aria-atomic="true">第 {{ currentIndex + 1 }} 张，共 {{ filtered.length }} 张。{{ current.text }} —— {{ current.title }}</p>
    </template>
    <ul v-else-if="filtered.length" ref="list" class="excerpt-folio__list">
      <li v-for="(item, index) in filtered" :key="item.id">
        <span class="excerpt-folio__list-number" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>
        <div class="excerpt-folio__list-body">
          <blockquote>{{ item.text }}</blockquote>
          <NuxtLink :to="sourceLink(item)" :prefetch="false" @click.capture="rememberSource(item, $event)">{{ item.title }}<template v-if="heading(item)"> · {{ heading(item) }}</template> ↗</NuxtLink>
          <small>{{ dateLabel(item.at) }}</small>
          <CopyTextAction :key="item.id" :text="copyText(item)" label="复制" success-label="复制好了 ✨" manual-label="手动复制这句摘抄" compact />
          <button type="button" class="excerpt-folio__remove" data-excerpt-remove :aria-label="`删除这句摘抄：${item.text.slice(0, 16)}`" @click="remove(item)">移除这句</button>
        </div>
      </li>
    </ul>
    <div v-else class="excerpt-folio__empty">
      <span aria-hidden="true">⌕</span>
      <h3>这次没找到那句话</h3>
      <p>换个词，或重置筛选，再翻翻看。</p>
    </div>
    <p v-if="!persisted" class="excerpt-folio__storage" role="status">这次改动暂时只留在当前会话。离开前可用「书桌行李箱」导出备份。</p>
  </section>
</template>

<style scoped>
.excerpt-folio { --folio-rule: rgba(177, 118, 140, .18); min-width: 0; color: var(--bs-ink); }
.excerpt-folio__head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem; margin: .4rem 0 1.15rem; }
.excerpt-folio__eyebrow { display: flex; align-items: center; gap: .5rem; margin: 0 0 .35rem; color: var(--bs-ink-soft); font: .58rem/1.5 ui-monospace, monospace; letter-spacing: .14em; }
.excerpt-folio__eyebrow > span { color: var(--bs-accent-ink); font-size: .9rem; }
.excerpt-folio h2 { margin: 0; font-size: clamp(1.25rem, 3vw, 1.65rem); line-height: 1.5; }
.excerpt-folio__intro { margin: .25rem 0 0; color: var(--bs-ink-soft); font-size: .8rem; }
.excerpt-folio__views { display: inline-flex; gap: .2rem; padding: .25rem; border: 1px solid var(--bs-border-accent); border-radius: .8rem; background: var(--bs-surface-soft); }
.excerpt-folio button, .excerpt-folio input, .excerpt-folio select { box-sizing: border-box; max-width: 100%; min-height: 44px; color: inherit; font: inherit; font-size: .78rem; }
.excerpt-folio button { cursor: pointer; }
.excerpt-folio__views button { display: inline-flex; align-items: center; gap: .4rem; padding: .35rem .65rem; border: 0; border-radius: .55rem; background: transparent; color: var(--bs-ink-soft); }
.excerpt-folio__views button[aria-pressed=true] { background: var(--bs-yellow); color: var(--bs-ink-on-accent); box-shadow: 0 2px 6px rgba(57, 45, 79, .1); }
.excerpt-folio__views button > span { font-size: 1rem; }
.excerpt-folio__filters { display: grid; grid-template-columns: 1.2fr 1fr; gap: .75rem; }
.excerpt-folio__field { display: grid; gap: .35rem; min-width: 0; }
.excerpt-folio__field label { color: var(--bs-ink-soft); font-size: .73rem; }
.excerpt-folio__field :is(input, select) { width: 100%; min-width: 0; padding: .65rem .75rem; border: 1px solid var(--bs-border-accent); border-radius: .65rem; background: var(--bs-paper); color: var(--bs-ink-body); }
.excerpt-folio input::placeholder { color: var(--bs-ink-soft); opacity: 1; }
.excerpt-folio__results { display: flex; align-items: center; justify-content: space-between; gap: .5rem; min-height: 3.2rem; }
.excerpt-folio__results p { margin: 0; color: var(--bs-ink-soft); font-size: .72rem; line-height: 1.7; }
.excerpt-folio__results button { flex-shrink: 0; padding: .2rem; border: 0; background: transparent; color: var(--bs-ink-body); text-decoration: underline; text-underline-offset: 3px; font-size: .72rem; }
.excerpt-folio__stack { position: relative; margin: .7rem .7rem 1.3rem; isolation: isolate; }
.excerpt-folio__stack::before, .excerpt-folio__stack::after { position: absolute; inset: 0; z-index: -1; border: 1px solid var(--bs-border-accent); border-radius: .35rem 1rem 1rem .35rem; content: ''; pointer-events: none; }
.excerpt-folio__stack::before { background: var(--bs-tint-lilac); transform: rotate(-1.7deg) translate(-3px, 5px); }
.excerpt-folio__stack::after { background: var(--bs-paper); transform: rotate(1.3deg) translate(3px, 7px); }
.excerpt-folio__card { position: relative; min-width: 0; border-radius: .35rem 1rem 1rem .35rem; background: var(--bs-paper); }
.excerpt-folio__leaf { position: absolute; inset: 0; border: 1px solid var(--bs-border-accent); border-radius: inherit; background: radial-gradient(ellipse at 95% 5%, var(--bs-tint-yellow), transparent 48%), var(--bs-paper); box-shadow: 0 9px 24px rgba(57, 45, 79, .07); pointer-events: none; transform-origin: 0 50%; animation: excerpt-paper-turn var(--bs-dur-mid) var(--bs-ease-glide) both; }
.excerpt-folio__leaf--back { transform-origin: 100% 50%; }
.excerpt-folio__paper-content { position: relative; display: flex; flex-direction: column; min-height: 18rem; padding: 1.2rem clamp(1.2rem, 4vw, 2.2rem) 1rem clamp(1.6rem, 5vw, 2.8rem); overflow-wrap: anywhere; }
.excerpt-folio__paper-content::before { position: absolute; top: 1.2rem; bottom: 1.2rem; left: .85rem; border-left: 1px dashed var(--bs-border-accent); content: ''; pointer-events: none; }
.excerpt-folio__card-top { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .65rem; }
.excerpt-folio__number { color: var(--bs-ink-soft); font: .64rem/1.6 ui-monospace, monospace; letter-spacing: .1em; }
.excerpt-folio__stamp { padding: .15rem .5rem; border: 1px solid var(--bs-border-accent); border-radius: .2rem; color: var(--bs-accent-ink); font-size: .65rem; transform: rotate(-5deg); }
.excerpt-folio__quote { flex: 1; margin: 1.35rem 0 1.25rem; padding-block: .4rem; background: repeating-linear-gradient(transparent 0, transparent calc(2.05em - 1px), var(--folio-rule) calc(2.05em - 1px), var(--folio-rule) 2.05em); color: var(--bs-ink); font-size: clamp(1rem, 2.5vw, 1.35rem); line-height: 2.05; white-space: pre-wrap; }
.excerpt-folio__source { display: flex; gap: .5rem; align-items: baseline; min-width: 0; }
.excerpt-folio__source-mark { color: var(--bs-accent-ink); }
.excerpt-folio a { color: var(--bs-ink-body); text-decoration-color: var(--bs-border-accent); text-underline-offset: 4px; overflow-wrap: anywhere; }
.excerpt-folio a:hover { color: var(--bs-link-strong); }
.excerpt-folio__source a { display: block; font-size: .82rem; line-height: 1.7; }
.excerpt-folio__source small { display: block; color: var(--bs-ink-soft); font-size: .72rem; }
.excerpt-folio__return { display: block; margin-top: .35rem; color: var(--bs-ink-soft); font-size: .68rem; }
.excerpt-folio__card-foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .5rem; margin-top: 1.25rem; padding-top: .65rem; border-top: 1px dashed var(--bs-border-accent); color: var(--bs-ink-soft); font: .6rem/1.7 ui-monospace, monospace; letter-spacing: .04em; }
.excerpt-folio__actions { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: .5rem; padding-inline: .7rem; }
.excerpt-folio__remove { justify-self: start; padding: .3rem .5rem; border: 0; border-radius: .5rem; background: transparent; color: var(--bs-ink-soft) !important; font-size: .72rem !important; }
.excerpt-folio__remove:hover { background: var(--bs-tint-pink); color: var(--bs-ink) !important; }
.excerpt-folio__pager { display: flex; align-items: center; justify-content: center; gap: 1.1rem; margin: .25rem 0 1.2rem; }
.excerpt-folio__pager > button { display: grid; place-items: center; width: 46px; height: 46px; padding: 0; border: 1px solid var(--bs-border-accent); border-radius: 50%; background: var(--bs-tint-yellow); color: var(--bs-ink-body); font-size: 1.2rem; }
.excerpt-folio__pager > button:hover:not(:disabled) { background: var(--bs-tint-lilac); }
.excerpt-folio__pager :disabled { opacity: .5; cursor: default; }
.excerpt-folio__position { display: grid; gap: .45rem; min-width: 0; }
.excerpt-folio__position select { width: 8rem; padding: .3rem .5rem; border: 1px solid var(--bs-border-accent); border-radius: .5rem; background: var(--bs-paper); text-align: center; }
.excerpt-folio__track { display: block; height: 3px; overflow: hidden; border-radius: 5px; background: var(--bs-tint-lilac); }
.excerpt-folio__track i { display: block; height: 100%; border-radius: inherit; background: var(--bs-accent-ink); }
.excerpt-folio__help { margin: .75rem 0 0; color: var(--bs-ink-soft); font-size: .67rem; line-height: 1.8; text-align: center; }
.excerpt-folio__reading { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); }
.excerpt-folio__list { display: grid; gap: .75rem; margin: .3rem 0 0; padding: 0; list-style: none; }
.excerpt-folio__list > li { display: flex; gap: .75rem; padding: 1rem; border: 1px solid var(--bs-border-accent); border-radius: .3rem .9rem .9rem .3rem; background: var(--bs-paper); }
.excerpt-folio__list-number { padding-top: .2rem; color: var(--bs-accent-ink); font: .7rem/1.8 ui-monospace, monospace; }
.excerpt-folio__list-body { display: grid; gap: .55rem; min-width: 0; flex: 1; overflow-wrap: anywhere; }
.excerpt-folio__list blockquote { margin: 0; color: var(--bs-ink); font-size: .92rem; line-height: 1.95; white-space: pre-wrap; }
.excerpt-folio__list a { font-size: .76rem; line-height: 1.8; }
.excerpt-folio__list small { color: var(--bs-ink-soft); font-size: .66rem; }
.excerpt-folio__empty { padding: 2.5rem 1rem; border: 1px dashed var(--bs-border-accent); border-radius: 1rem; background: var(--bs-surface-soft); text-align: center; }
.excerpt-folio__empty > span { color: var(--bs-accent-ink); font-size: 2rem; }
.excerpt-folio__empty h3 { margin: .5rem 0; font-size: 1rem; }
.excerpt-folio__empty p { margin: 0; color: var(--bs-ink-soft); font-size: .8rem; line-height: 1.8; }
.excerpt-folio__storage { padding: .7rem; border: 1px dashed var(--bs-border-accent); border-radius: .6rem; color: var(--bs-ink-body); font-size: .75rem; line-height: 1.8; }
.excerpt-folio :is(button, input, select, a, .excerpt-folio__card):focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 4px; }
@keyframes excerpt-paper-turn { from { opacity: .5; transform: perspective(900px) rotateY(-12deg); } to { opacity: 1; transform: none; } }
@media (max-width: 560px) {
  .excerpt-folio__filters { grid-template-columns: minmax(0, 1fr); gap: .65rem; }
  .excerpt-folio__head { gap: .9rem; }
  .excerpt-folio__views { margin-left: auto; }
  .excerpt-folio__stack { margin-inline: .35rem; }
  .excerpt-folio__stack::before { transform: translate(-3px, 5px); }
  .excerpt-folio__stack::after { transform: translate(3px, 8px); }
  .excerpt-folio__paper-content { min-height: 19rem; padding-right: 1rem; }
  .excerpt-folio__stamp { font-size: .57rem; }
  .excerpt-folio__actions { padding-inline: .35rem; }
  .excerpt-folio__list > li { gap: .5rem; padding: .8rem .65rem; }
}
@media (prefers-reduced-motion: reduce) { .excerpt-folio *, .excerpt-folio *::before, .excerpt-folio *::after { animation: none !important; transition: none !important; } }
:global(html.bs-reduced-motion .excerpt-folio *), :global(html.bs-motion-paused .excerpt-folio *) { animation: none !important; transition: none !important; }
</style>
