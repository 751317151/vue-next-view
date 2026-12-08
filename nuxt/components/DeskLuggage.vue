<script setup lang="ts">
import { useReadingTrail } from '../composables/useReadingTrail';
import { useStarJar } from '../composables/useStarJar';
import { useExcerpts } from '../composables/useExcerpts';
import { createDeskBackup, parseDeskBackup, mergeDeskBackup, MAX_DESK_BACKUP_BYTES, type DeskCollections } from '../utils/desk-backup';

const trail = useReadingTrail();
const jar = useStarJar();
const excerpts = useExcerpts();
const panel = ref<HTMLDetailsElement | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const status = ref<HTMLParagraphElement | null>(null);
const incoming = shallowRef<DeskCollections | null>(null);
const filename = ref('');
const readingFile = ref(false);
const error = ref('');
const message = ref('');
const storageProblem = ref<'changed' | 'unreadable' | ''>('');
let fileRequest = 0;
let mounted = false;
const downloads = new Map<string, number>();

const ready = computed(() => trail.ready.value && jar.ready.value && excerpts.ready.value);
const temporary = computed(() => !trail.persisted.value || !jar.persisted.value || !excerpts.persisted.value);
const snapshot = (): DeskCollections => ({ trail: trail.items.value, stars: jar.stars.value, excerpts: excerpts.items.value });
const labels = [
  { key: 'trail', name: '阅读足迹', emoji: '🕯️', capacity: 24 },
  { key: 'stars', name: '星愿瓶', emoji: '⭐', capacity: 60 },
  { key: 'excerpts', name: '摘抄本', emoji: '📎', capacity: 80 },
] as const;

// The preview follows live collections. Confirmation still recomputes the merge,
// so a sentence saved while a file is open cannot be overwritten by an old view.
const preview = computed(() => {
  if (!incoming.value) return { result: null, error: '' };
  try { return { result: mergeDeskBackup(snapshot(), incoming.value), error: '' }; }
  catch (cause) { return { result: null, error: readableError(cause) }; }
});
const skipped = computed(() => {
  const summary = preview.value.result?.summary;
  return summary ? summary.trail.skipped + summary.stars.skipped + summary.excerpts.skipped : 0;
});

function readableError(cause: unknown) {
  return cause instanceof Error ? cause.message : '没能打开这只行李箱，请选择本站导出的 JSON 备份。';
}

function inspectStorage() {
  const states = [trail.storageStatus(), jar.storageStatus(), excerpts.storageStatus()];
  storageProblem.value = states.includes('changed') ? 'changed' : states.includes('unreadable') ? 'unreadable' : '';
  return !storageProblem.value;
}

const storageAdvice = computed(() => storageProblem.value === 'changed'
  ? '另一处书桌有了新变化，已暂停本页保存与导入。请先下载当前会话备份，再刷新页面，重新打开备份合并。'
  : '暂时无法确认原有的书桌，已暂停保存与导入。请先下载本次会话中可见的记录，再检查浏览器存储权限并刷新页面。');

// The app-level receiver reconciles clean drawers before this guard renders.
// Keep failures and live import previews reactive without a second event listener.
watch(() => [trail.items.value, jar.stars.value, excerpts.items.value,
  trail.persisted.value, jar.persisted.value, excerpts.persisted.value,
  trail.syncIssue.value, jar.syncIssue.value, excerpts.syncIssue.value], () => {
  if (mounted) inspectStorage();
});

function resetFile() {
  fileRequest++;
  incoming.value = null;
  filename.value = '';
  readingFile.value = false;
  error.value = '';
  if (fileInput.value) fileInput.value.value = '';
}

function onToggle() {
  // Closing the case cancels a pending read as well as its unconfirmed preview.
  if (!panel.value?.open) resetFile();
}

async function chooseFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  resetFile();
  if (!file) return;
  const request = fileRequest;
  filename.value = file.name;
  message.value = '';
  if (file.size > MAX_DESK_BACKUP_BYTES) {
    error.value = '这只行李箱太大了：请选择不超过 512 KiB 的本站 JSON 备份。';
    return;
  }
  readingFile.value = true;
  try {
    const text = await file.text();
    if (!mounted || request !== fileRequest || !panel.value?.open) return;
    incoming.value = parseDeskBackup(text);
  } catch (cause) {
    if (mounted && request === fileRequest) error.value = readableError(cause);
  } finally {
    if (mounted && request === fileRequest) readingFile.value = false;
  }
}

async function announce(text: string) {
  message.value = text;
  await nextTick();
  if (mounted) status.value?.focus({ preventScroll: true });
}

function downloadBackup() {
  if (!ready.value) return;
  error.value = '';
  let url: string | undefined;
  try {
    const backup = createDeskBackup(snapshot());
    url = URL.createObjectURL(new Blob([backup], { type: 'application/json;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `blackstar-desk-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    try { link.click(); } finally { link.remove(); }
    const ownedUrl = url;
    downloads.set(url, window.setTimeout(() => { URL.revokeObjectURL(ownedUrl); downloads.delete(ownedUrl); }, 30_000));
    message.value = storageProblem.value
      ? '当前会话中可见的记录已交给浏览器，请确认下载保存。其他标签页或暂时无法读取的记录不在这份备份里。'
      : '备份已交给浏览器，请确认下载保存。换设备时，把这个文件带回来就好。';
  } catch (cause) {
    if (url) URL.revokeObjectURL(url);
    // Downloads are also available outside the details in temporary-storage mode.
    message.value = `这次没能打包：${readableError(cause)}`;
  }
}

function applyFile() {
  if (!incoming.value || !ready.value) return;
  if (!inspectStorage()) { error.value = storageAdvice.value; return; }
  try {
    const { collections, summary } = mergeDeskBackup(snapshot(), incoming.value);
    const counts = Object.values(summary);
    const added = counts.reduce((sum, item) => sum + item.added, 0);
    const updated = counts.reduce((sum, item) => sum + item.updated, 0);
    const left = counts.reduce((sum, item) => sum + item.skipped, 0);
    let saved = true;
    if (added || updated) {
      // Separate writes are deliberate: one quota failure must not short-circuit
      // the other stores. All three shared session states keep the merged data.
      const changed = (key: keyof DeskCollections) => summary[key].added + summary[key].updated > 0;
      const results = [
        changed('trail') ? trail.replace(collections.trail) : true,
        changed('stars') ? jar.replace(collections.stars) : true,
        changed('excerpts') ? excerpts.replace(collections.excerpts) : true,
      ];
      saved = results.every(Boolean);
      inspectStorage();
    }
    resetFile();
    const result = added || updated
      ? `行李安放好啦：新增 ${added} 条，更新 ${updated} 条阅读足迹。${saved ? '已保存到当前浏览器。' : '部分记录暂时只留在本次会话，请离开前下载备份。'}`
      : '本次没有需要合并的记录，书桌保持原样。';
    void announce(result + (left ? ` 另有 ${left} 条因容量不足留在原备份中，请保留原文件。` : ''));
  } catch (cause) { error.value = readableError(cause); }
}

function retrySave() {
  if (!inspectStorage()) { void announce(storageAdvice.value); return; }
  const current = snapshot();
  const results = [trail.replace(current.trail), jar.replace(current.stars), excerpts.replace(current.excerpts)];
  inspectStorage();
  void announce(results.every(Boolean) ? '书桌已重新保存到当前浏览器。' : '浏览器仍然无法完整保存，请先下载备份，离开或刷新后可能丢失本次改动。');
}

function cancelFile() {
  resetFile();
  fileInput.value?.focus();
}

onMounted(() => {
  mounted = true;
  trail.hydrate();
  jar.hydrate();
  excerpts.hydrate();
  inspectStorage();
});
onBeforeUnmount(() => {
  mounted = false;
  fileRequest++;
  for (const [url, timer] of downloads) { window.clearTimeout(timer); URL.revokeObjectURL(url); }
  downloads.clear();
});
</script>

<template>
  <section id="desk-luggage" class="desk-luggage" aria-label="书桌行李箱" tabindex="-1">
    <details ref="panel" class="desk-luggage__case" @toggle="onToggle">
      <summary class="desk-luggage__summary">
        <svg class="desk-luggage__drawing" viewBox="0 0 80 76" fill="none" aria-hidden="true">
          <path d="M29 21v-7c0-6 22-6 22 0v7" stroke="currentColor" stroke-width="3" />
          <rect x="9" y="21" width="62" height="46" rx="12" class="desk-luggage__shell" stroke="currentColor" stroke-width="2" />
          <path d="M23 22v44M57 22v44M21 70v2m38-2v2" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
          <path d="m39 29 2.3 5 5.5.5-4.1 3.7 1.2 5.4-4.9-2.8-4.8 2.8 1-5.4-4-3.7 5.5-.5Z" class="desk-luggage__sticker" stroke="currentColor" stroke-width="1.3" />
          <path d="M33 51v2m14-2v2m-9 2c1 2 3 2 4 0" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
          <path d="m62 11 2-5m5 9 5-1M8 13l-4-3" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
        <span class="desk-luggage__title"><strong>书桌行李箱</strong><small>把这一路的小小心动，打包带走。</small></span>
        <span class="desk-luggage__open" aria-hidden="true">＋</span>
      </summary>

      <div class="desk-luggage__body">
        <p class="desk-luggage__intro">足迹、星星和摘抄，都有自己的小隔间。备份只在浏览器里打包和打开，不会上传；也不包含评论、留言或删除凭证。</p>
        <div class="desk-luggage__actions">
          <button type="button" class="desk-luggage__button desk-luggage__button--pack" :disabled="!ready" @click="downloadBackup"><span aria-hidden="true">↓</span> 下载书桌备份</button>
          <label class="desk-luggage__file">
            <span>打开一只行李箱 <span aria-hidden="true">↗</span></span>
            <input ref="fileInput" type="file" accept=".json,application/json" aria-label="选择书桌备份" aria-describedby="desk-luggage-help" :disabled="!ready" @change="chooseFile" />
          </label>
        </div>
        <p id="desk-luggage-help" class="desk-luggage__help">选择本站导出的 JSON 文件（最多 512 KiB）。先看预览，再由你确认合并。</p>
        <p v-if="readingFile" role="status" class="desk-luggage__help">正在整理行李…</p>
        <p v-if="error || preview.error" role="alert" class="desk-luggage__error">{{ error || preview.error }}</p>

        <section v-if="incoming && preview.result" class="desk-luggage__preview" aria-labelledby="desk-luggage-preview-title">
          <div class="desk-luggage__preview-head"><h2 id="desk-luggage-preview-title">开箱清单</h2><span class="desk-luggage__stamp">等待你点头</span></div>
          <p class="desk-luggage__filename">{{ filename }}</p>
          <div class="desk-luggage__compartments">
            <section v-for="item in labels" :key="item.key" class="desk-luggage__compartment" :aria-label="item.name">
              <h3><span aria-hidden="true">{{ item.emoji }}</span> {{ item.name }}</h3>
              <dl><div><dt>新增</dt><dd>{{ preview.result.summary[item.key].added }}</dd></div><div><dt>更新</dt><dd>{{ preview.result.summary[item.key].updated }}</dd></div><div><dt>已有</dt><dd>{{ preview.result.summary[item.key].unchanged }}</dd></div><div><dt>容量略过</dt><dd>{{ preview.result.summary[item.key].skipped }}</dd></div></dl>
              <small>这个隔间最多 {{ item.capacity }} 条</small>
            </section>
          </div>
          <p class="desk-luggage__merge-note">现有记录优先保留，阅读进度只向前。相同摘抄按编号识别，同一句话也可以留下不同的纪念。</p>
          <p v-if="skipped" class="desk-luggage__capacity" role="status">有 {{ skipped }} 条新记录暂时装不下，会留在原备份里。请保留原文件，腾出空间后再合并。</p>
          <div class="desk-luggage__actions"><button type="button" class="desk-luggage__button desk-luggage__button--pack" :disabled="!!storageProblem" @click="applyFile">合并到书桌 <span aria-hidden="true">✦</span></button><button type="button" class="desk-luggage__button" @click="cancelFile">先不合并</button></div>
        </section>
      </div>
    </details>
    <div v-if="temporary || storageProblem" class="desk-luggage__temporary" role="status">
      <p v-if="storageProblem">{{ storageAdvice }}</p>
      <p v-else><strong>这些行李暂时留在本次会话里。</strong>浏览器没能完整保存，刷新或离开后可能丢失本次改动。请先下载备份，再试着重新保存。</p>
      <div class="desk-luggage__actions"><button type="button" class="desk-luggage__button" @click="downloadBackup">下载当前书桌备份</button><button type="button" class="desk-luggage__button" @click="retrySave">重新保存书桌</button></div>
    </div>
    <p v-if="message" ref="status" class="desk-luggage__status" role="status" tabindex="-1">{{ message }}</p>
  </section>
</template>

<style scoped>
.desk-luggage { margin: 1rem 0 1.4rem; color: var(--bs-ink); scroll-margin-top: 7rem; }
.desk-luggage:focus-visible { outline: 2px solid var(--bs-link-strong); outline-offset: 4px; border-radius: 1.25rem; }
.desk-luggage__case { border: 1px dashed var(--bs-border-accent); border-radius: 1.25rem; background: var(--bs-paper-strong); }
.desk-luggage__summary { display: flex; align-items: center; gap: .7rem; padding: .65rem 1rem; border-radius: 1.25rem; list-style: none; cursor: pointer; transition: background var(--bs-dur-quick) ease; }
.desk-luggage__summary::-webkit-details-marker { display: none; }
.desk-luggage__summary:hover { background: var(--bs-tint-yellow); }
.desk-luggage__drawing { flex: 0 0 3.6rem; width: 3.6rem; height: 3.5rem; color: var(--bs-ink-on-accent); transform: rotate(-5deg); }
.desk-luggage__shell { fill: var(--bs-peach); }
.desk-luggage__sticker { fill: var(--bs-yellow); }
.desk-luggage__title { display: grid; gap: .18rem; min-width: 0; }
.desk-luggage__title strong { font-size: 1rem; }
.desk-luggage__title small { color: var(--bs-ink-soft); font-size: .78rem; line-height: 1.6; }
.desk-luggage__open { display: grid; place-items: center; flex: 0 0 1.8rem; width: 1.8rem; height: 1.8rem; margin-left: auto; border: 1px solid var(--bs-border); border-radius: 50%; color: var(--bs-ink-soft); transition: transform var(--bs-dur-quick) var(--bs-ease-pop); }
.desk-luggage__case[open] .desk-luggage__open { transform: rotate(45deg); }
.desk-luggage__case[open] .desk-luggage__drawing { animation: luggage-welcome var(--bs-dur-slow) var(--bs-ease-pop) both; }
.desk-luggage__body { margin: 0 1rem; padding: .2rem .2rem 1.15rem; border-top: 1px dashed var(--bs-border); }
.desk-luggage__case[open] .desk-luggage__body { animation: luggage-unpack var(--bs-dur-base) var(--bs-ease-glide) both; }
.desk-luggage__intro { max-width: 44rem; margin: .85rem 0; color: var(--bs-ink-soft); font-size: .82rem; line-height: 1.85; }
.desk-luggage__actions { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; }
.desk-luggage__button, .desk-luggage__file { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: .35rem; min-height: 2.75rem; max-width: 100%; padding: .55rem .9rem; border: 1px solid var(--bs-border-accent); border-radius: .8rem; background: var(--bs-surface); color: var(--bs-ink); font: inherit; font-size: .8rem; line-height: 1.5; cursor: pointer; transition: background var(--bs-dur-quick) ease, border-color var(--bs-dur-quick) ease; }
.desk-luggage__button--pack { border: 1.5px solid var(--bs-ink-line); background: var(--bs-yellow); color: var(--bs-ink-on-accent); box-shadow: 2px 2px 0 var(--bs-ink-line); font-weight: 700; }
.desk-luggage__button:hover, .desk-luggage__file:hover { border-color: var(--bs-accent-ink); background: var(--bs-tint-yellow); color: var(--bs-ink); }
.desk-luggage__button:disabled { opacity: .6; cursor: wait; }
.desk-luggage__file input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.desk-luggage__summary:focus-visible, .desk-luggage__button:focus-visible, .desk-luggage__file:focus-within, .desk-luggage__status:focus-visible { outline: 3px solid var(--bs-lilac); outline-offset: 3px; }
.desk-luggage__help, .desk-luggage__merge-note { margin: .7rem 0 0; color: var(--bs-ink-soft); font-size: .74rem; line-height: 1.8; }
.desk-luggage__error, .desk-luggage__capacity, .desk-luggage__temporary, .desk-luggage__status { padding: .7rem .9rem; border: 1px solid var(--bs-border-accent); border-radius: .8rem; color: var(--bs-ink); background: var(--bs-tint-yellow); font-size: .8rem; line-height: 1.85; overflow-wrap: anywhere; }
.desk-luggage__error { background: var(--bs-tint-pink); }
.desk-luggage__status { margin: .7rem 0 0; background: var(--bs-tint-lilac); }
.desk-luggage__temporary { margin-top: .7rem; }
.desk-luggage__temporary p { margin: 0 0 .65rem; }
.desk-luggage__temporary strong { display: block; }
.desk-luggage__preview { margin-top: 1rem; padding: 1rem; border: 1px solid var(--bs-border); border-radius: 1rem; background: var(--bs-surface-soft); }
.desk-luggage__preview-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .6rem; }
.desk-luggage__preview h2 { margin: 0; font-size: 1rem; }
.desk-luggage__stamp { padding: .15rem .5rem; border: 1px dashed var(--bs-border-accent); border-radius: .35rem; color: var(--bs-ink-soft); font-size: .72rem; transform: rotate(-4deg); }
.desk-luggage__filename { margin: .55rem 0 .8rem; color: var(--bs-ink-soft); font-size: .74rem; overflow-wrap: anywhere; }
.desk-luggage__compartments { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .6rem; }
.desk-luggage__compartment { min-width: 0; padding: .75rem; border: 1px solid var(--bs-hairline); border-radius: .8rem; background: var(--bs-paper-strong); }
.desk-luggage__compartment h3 { margin: 0 0 .6rem; font-size: .84rem; }
.desk-luggage__compartment dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .4rem .65rem; margin: 0; }
.desk-luggage__compartment dl > div { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: .15rem; }
.desk-luggage__compartment dt { color: var(--bs-ink-soft); font-size: .7rem; }
.desk-luggage__compartment dd { margin: 0; font-size: .92rem; font-weight: 700; }
.desk-luggage__compartment small { display: block; margin-top: .65rem; color: var(--bs-ink-soft); font-size: .65rem; }
.desk-luggage__preview > .desk-luggage__actions { margin-top: .9rem; }
@keyframes luggage-welcome { 0% { transform: rotate(-5deg); } 45% { transform: translateY(-3px) rotate(4deg); } 100% { transform: rotate(-3deg); } }
@keyframes luggage-unpack { from { opacity: 0; } to { opacity: 1; } }
@media (max-width: 600px) {
  .desk-luggage__summary { gap: .55rem; padding: .7rem; }
  .desk-luggage__drawing { flex-basis: 2.8rem; width: 2.8rem; height: 3rem; }
  .desk-luggage__body { margin: 0 .7rem; padding-right: 0; padding-left: 0; }
  .desk-luggage__preview { padding: .75rem; }
  .desk-luggage__compartments { grid-template-columns: 1fr; }
  .desk-luggage__compartment dl { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .5rem; }
  .desk-luggage__compartment dl > div { display: grid; gap: .1rem; }
}
@media (prefers-reduced-motion: reduce) {
  .desk-luggage__case[open] .desk-luggage__drawing, .desk-luggage__case[open] .desk-luggage__body { animation: none; }
  .desk-luggage__summary, .desk-luggage__open, .desk-luggage__button, .desk-luggage__file { transition: none; }
}
html.bs-reduced-motion .desk-luggage__case[open] .desk-luggage__drawing,
html.bs-reduced-motion .desk-luggage__case[open] .desk-luggage__body { animation: none; }
html.bs-reduced-motion .desk-luggage__summary, html.bs-reduced-motion .desk-luggage__open,
html.bs-reduced-motion .desk-luggage__button, html.bs-reduced-motion .desk-luggage__file { transition: none; }
</style>
