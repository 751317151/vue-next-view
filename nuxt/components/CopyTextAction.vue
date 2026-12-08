<script setup lang="ts">
import { writeClipboardText } from '../utils/clipboard';

const props = withDefaults(defineProps<{
  text: string;
  label: string;
  successLabel: string;
  manualLabel: string;
  compact?: boolean;
}>(), { compact: false });

const ready = ref(false);
const busy = ref(false);
const copied = ref(false);
const message = ref('');
const manualText = ref('');
const manual = ref<HTMLTextAreaElement | null>(null);
const manualId = useId();
let active = false;
let operation = 0;
let controller: AbortController | undefined;
let receiptTimer = 0;

const current = (token: number) => active && token === operation;
const copy = async () => {
  if (!active || busy.value) return;
  const token = ++operation;
  const value = props.text;
  busy.value = true;
  copied.value = false;
  message.value = '';
  manualText.value = '';
  window.clearTimeout(receiptTimer);
  controller = new AbortController();
  const result = await writeClipboardText(value, { signal: controller.signal });
  if (!current(token)) return;
  controller = undefined;
  busy.value = false;
  if (result === 'copied') {
    copied.value = true;
    message.value = props.successLabel;
    receiptTimer = window.setTimeout(() => {
      if (current(token)) { copied.value = false; message.value = ''; }
    }, 2200);
  } else if (result !== 'cancelled') {
    manualText.value = value;
    message.value = '未能自动复制，请长按下方内容，或按 Ctrl+C / ⌘C。';
    await nextTick();
    if (!current(token)) return;
    manual.value?.focus({ preventScroll: true });
    manual.value?.select();
  }
};

onMounted(() => { active = true; ready.value = true; });
onBeforeUnmount(() => {
  active = false;
  operation += 1;
  controller?.abort();
  window.clearTimeout(receiptTimer);
});
</script>

<template>
  <div class="copy-text-action" :class="{ 'copy-text-action--compact': compact }">
    <button type="button" :aria-label="label" :disabled="!ready || busy" :aria-busy="busy" :class="{ 'is-copied': copied }" @click="copy">
      {{ busy ? '正在复制…' : copied ? successLabel : label }}
    </button>
    <p class="copy-text-action__status" :class="{ 'copy-text-action__status--quiet': !manualText }" role="status" aria-live="polite" aria-atomic="true">{{ message }}</p>
    <div v-if="manualText" class="copy-text-action__manual">
      <label :for="manualId">{{ manualLabel }}</label>
      <textarea :id="manualId" ref="manual" :value="manualText" readonly rows="4" spellcheck="false" @focus="($event.target as HTMLTextAreaElement).select()"></textarea>
    </div>
  </div>
</template>

<style scoped>
.copy-text-action { position: relative; display: grid; gap: .4rem; min-width: 0; max-width: 100%; }
.copy-text-action button { justify-self: start; min-height: 44px; max-width: 100%; padding: .4rem .8rem; border: 1.5px solid var(--bs-ink-line); border-radius: 999px; background: var(--bs-yellow); color: var(--bs-ink-on-accent); font: inherit; font-size: .76rem; font-weight: 700; box-shadow: 2px 2px 0 var(--bs-ink-line); cursor: pointer; transition: transform var(--bs-dur-quick) var(--bs-ease-pop), box-shadow var(--bs-dur-quick) ease, background var(--bs-dur-quick) ease; }
.copy-text-action button:hover:not(:disabled) { transform: translate(-1px, -2px); box-shadow: 4px 4px 0 var(--bs-ink-line); }
.copy-text-action button:disabled { opacity: .65; cursor: wait; }
.copy-text-action button.is-copied { background: var(--bs-mint); }
.copy-text-action--compact button { padding-inline: .7rem; border: 1px dashed var(--bs-border-accent); background: var(--bs-surface); color: var(--bs-ink-soft); font-weight: 500; box-shadow: none; }
.copy-text-action--compact button:hover:not(:disabled) { background: var(--bs-tint-yellow); box-shadow: none; }
.copy-text-action--compact button.is-copied { background: var(--bs-tint-yellow); color: var(--bs-ink); }
.copy-text-action__status { margin: 0; color: var(--bs-ink-soft); font-size: .74rem; line-height: 1.65; }
.copy-text-action__status--quiet { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.copy-text-action__manual { display: grid; gap: .3rem; min-width: 0; }
.copy-text-action__manual label { color: var(--bs-ink-body); font-size: .75rem; }
.copy-text-action__manual textarea { box-sizing: border-box; width: 100%; min-width: 0; min-height: 6rem; padding: .65rem; border: 1px dashed var(--bs-border-accent); border-radius: .6rem; background: var(--bs-paper-strong); color: var(--bs-ink); font: inherit; font-size: .8rem; line-height: 1.65; resize: vertical; }
.copy-text-action :is(button, textarea):focus-visible { outline: 3px solid var(--bs-link-strong); outline-offset: 3px; }
@media (prefers-reduced-motion: reduce) { .copy-text-action button { transition: none; } .copy-text-action button:hover:not(:disabled) { transform: none; } }
html.bs-reduced-motion .copy-text-action button { transition: none; }
html.bs-reduced-motion .copy-text-action button:hover:not(:disabled) { transform: none; }
</style>
