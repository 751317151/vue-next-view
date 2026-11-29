<script setup lang="ts">
type ReportTargetKind = 'comment' | 'message';
type ReportReason = 'spam' | 'abuse' | 'privacy' | 'other';

const props = defineProps<{
  targetKind: ReportTargetKind;
  targetId: string;
  articleSlug?: string;
}>();

const open = ref(false);
const reason = ref<ReportReason | ''>('');
const details = ref('');
const pending = ref(false);
const sent = ref(false);
const feedback = ref('');
const trigger = ref<HTMLButtonElement | null>(null);
const reasonGroup = ref<HTMLElement | null>(null);
const sentMessage = ref<HTMLElement | null>(null);
const panel = ref<HTMLFormElement | null>(null);
const panelPosition = ref({ left: '8px', top: '8px' });
let panelResizeObserver: ResizeObserver | undefined;
const reasonId = computed(() => `report-reason-${props.targetKind}-${props.targetId.replace(/[^a-z0-9_-]/gi, '-')}`);
const detailsId = computed(() => `report-details-${props.targetKind}-${props.targetId.replace(/[^a-z0-9_-]/gi, '-')}`);

const reasons: Array<{ value: ReportReason; label: string; mark: string }> = [
  { value: 'spam', label: '广告或刷屏', mark: '✉' },
  { value: 'abuse', label: '攻击或骚扰', mark: '☁' },
  { value: 'privacy', label: '泄露隐私', mark: '◇' },
  { value: 'other', label: '其他情况', mark: '✧' },
];

const positionPanel = () => {
  if (!open.value || !panel.value || !trigger.value) return;
  const anchor = trigger.value.getBoundingClientRect();
  // The browser top layer escapes the tilted cards and the footer's stacking
  // context. Layout dimensions stay reliable while the paper animates in.
  const width = panel.value.offsetWidth;
  const height = panel.value.offsetHeight;
  const left = Math.max(8, Math.min(anchor.right - width, window.innerWidth - width - 8));
  const below = anchor.bottom + 6;
  const preferredTop = below + height <= window.innerHeight - 8 ? below : anchor.top - height - 6;
  const top = Math.max(8, Math.min(preferredTop, window.innerHeight - height - 8));
  panelPosition.value = { left: `${left}px`, top: `${top}px` };
};

const hidePanel = () => {
  if (panel.value?.matches(':popover-open')) panel.value.hidePopover();
};

const openForm = async () => {
  if (sent.value) return;
  open.value = true;
  feedback.value = '';
  await nextTick();
  panel.value?.showPopover();
  positionPanel();
  reasonGroup.value?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
};

const closeForm = async () => {
  hidePanel();
  open.value = false;
  feedback.value = '';
  await nextTick();
  trigger.value?.focus({ preventScroll: true });
};

const sendReport = async () => {
  if (!reason.value || pending.value || sent.value) return;
  pending.value = true;
  feedback.value = '';
  const payload = {
    targetKind: props.targetKind,
    targetId: props.targetId,
    ...(props.targetKind === 'comment' && props.articleSlug ? { articleSlug: props.articleSlug } : {}),
    reason: reason.value,
    ...(details.value.trim() ? { details: details.value.trim() } : {}),
  };

  try {
    const result = await $fetch<{ ok: boolean }>('/api/community/reports', { method: 'POST', body: payload });
    if (!result?.ok) throw new Error('Report was not accepted');
    hidePanel();
    sent.value = true;
    open.value = false;
    details.value = '';
    feedback.value = '收到啦，谢谢你一起照看这片小角落。';
    await nextTick();
    sentMessage.value?.focus({ preventScroll: true });
  } catch {
    feedback.value = '这份提醒暂时没能递出去，请稍后再试。';
  } finally {
    pending.value = false;
  }
};

const onKeydown = (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || !open.value || pending.value) return;
  event.preventDefault();
  void closeForm();
};
watch(panel, (element, previous) => {
  if (previous) panelResizeObserver?.unobserve(previous);
  if (element) panelResizeObserver?.observe(element);
});
onMounted(() => {
  panelResizeObserver = new ResizeObserver(positionPanel);
  window.addEventListener('resize', positionPanel);
  window.addEventListener('scroll', positionPanel, true);
});
onBeforeUnmount(() => {
  panelResizeObserver?.disconnect();
  hidePanel();
  window.removeEventListener('resize', positionPanel);
  window.removeEventListener('scroll', positionPanel, true);
});
</script>

<template>
  <div class="community-report" @keydown="onKeydown">
    <button
      v-if="!sent"
      ref="trigger"
      type="button"
      class="community-report__trigger"
      :disabled="pending"
      :aria-expanded="open"
      :aria-controls="open ? `${reasonId}-panel` : undefined"
      @click="open ? closeForm() : openForm()"
    >{{ open ? '先收起' : '报告这条' }}</button>
    <p v-if="sent" class="community-report__sent" role="status" aria-live="polite">✧ 已递出</p>

    <Transition name="report-paper" @after-enter="positionPanel">
      <form v-if="open && !sent" :id="`${reasonId}-panel`" ref="panel" popover="manual" class="community-report__panel" :style="panelPosition" @submit.prevent="sendReport">
        <fieldset :id="reasonId" ref="reasonGroup" :disabled="pending">
          <legend>这张纸条哪里需要照看？</legend>
          <div class="community-report__reasons">
            <label v-for="item in reasons" :key="item.value" class="community-report__reason" :class="{ 'is-selected': reason === item.value }">
              <input v-model="reason" type="radio" :name="reasonId" :value="item.value" required>
              <span aria-hidden="true">{{ item.mark }}</span>{{ item.label }}
            </label>
          </div>
        </fieldset>
        <label class="community-report__details-label" :for="detailsId">补充说明 <span>可不填 · 最多 500 字</span></label>
        <textarea :id="detailsId" v-model="details" :disabled="pending" maxlength="500" rows="3" placeholder="简单描述一下即可，请不要填写密码、联系方式等个人敏感信息。"></textarea>
        <p class="community-report__privacy">补充内容只用于站主查看和处理举报，不会显示在公开页面。</p>
        <p v-if="feedback" class="community-report__feedback is-error" role="status" aria-live="polite">{{ feedback }}</p>
        <div class="community-report__actions">
          <button type="button" class="community-report__cancel" :disabled="pending" @click="closeForm">取消</button>
          <button type="submit" class="community-report__send" :disabled="!reason || pending" :aria-busy="pending">{{ pending ? '正在递送…' : '悄悄递给站主 ✦' }}</button>
        </div>
      </form>
    </Transition>
    <p v-if="sent" ref="sentMessage" class="community-report__feedback" role="status" aria-live="polite" tabindex="-1">{{ feedback }}</p>
  </div>
</template>

<style scoped>
.community-report { position: relative; display: inline-grid; justify-items: start; gap: .25rem; max-width: 100%; }
.community-report__trigger { min-height: 2.5rem; padding: .2rem .4rem; border: 0; border-radius: .45rem; background: transparent; color: var(--bs-ink-muted); font: inherit; font-size: .75rem; cursor: pointer; transition: color var(--bs-dur-quick) ease, background var(--bs-dur-quick) ease, transform var(--bs-dur-quick) var(--bs-ease-pop); }
.community-report__trigger:hover { color: var(--bs-accent-strong); background: var(--bs-tint-pink); transform: rotate(-2deg); }
.community-report__trigger:focus-visible, .community-report__panel button:focus-visible, .community-report__reason:focus-within { outline: 2px solid var(--bs-lilac); outline-offset: 2px; }
.community-report__sent { margin: 0; padding: .2rem .4rem; color: var(--bs-accent-strong); font-size: .75rem; }
.community-report__feedback { margin: .25rem 0 0; color: var(--bs-accent-strong); font-size: .76rem; line-height: 1.55; }
.community-report__feedback.is-error { color: var(--bs-link); }
.community-report__panel { position: fixed; inset: auto; display: grid; gap: .65rem; box-sizing: border-box; width: min(25rem, calc(100vw - 2rem)); max-height: calc(100dvh - 1rem); overflow-y: auto; margin: 0; padding: .9rem; border: 1px solid var(--bs-border-accent); border-radius: .9rem 1.1rem 1rem .8rem; background: var(--bs-surface-solid); box-shadow: var(--bs-shadow); transform-origin: 95% 0; }
.community-report__panel::before { position: absolute; top: -.34rem; right: 1.05rem; width: .6rem; height: .6rem; border-top: 1px solid var(--bs-border-accent); border-left: 1px solid var(--bs-border-accent); background: var(--bs-surface-solid); content: ''; transform: rotate(45deg); }
.community-report__panel fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
.community-report__panel legend { margin-bottom: .5rem; color: var(--bs-ink); font-size: .82rem; font-weight: 650; }
.community-report__reasons { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .4rem; }
.community-report__reason { display: flex; align-items: center; gap: .35rem; min-height: 2.75rem; box-sizing: border-box; padding: .35rem .5rem; border: 1px dashed var(--bs-border); border-radius: .65rem; background: var(--bs-surface); color: var(--bs-ink-body); font-size: .76rem; cursor: pointer; transition: border-color var(--bs-dur-quick) ease, background var(--bs-dur-quick) ease, transform var(--bs-dur-quick) var(--bs-ease-pop); }
.community-report__reason:hover { transform: translateY(-1px) rotate(-.5deg); }
.community-report__reason.is-selected { border-style: solid; border-color: var(--bs-pink); background: var(--bs-tint-pink); color: var(--bs-accent-strong); }
.community-report__reason input { width: 1rem; height: 1rem; margin: 0; accent-color: var(--bs-pink); }
.community-report__reason > span { color: var(--bs-accent-strong); }
.community-report__details-label { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .2rem .5rem; color: var(--bs-ink); font-size: .78rem; font-weight: 600; }
.community-report__details-label span { color: var(--bs-ink-muted); font-size: .7rem; font-weight: 400; }
.community-report__panel textarea { box-sizing: border-box; width: 100%; min-height: 4.5rem; resize: vertical; padding: .55rem .65rem; border: 1px solid var(--bs-border); border-radius: .65rem; background: var(--bs-surface); color: var(--bs-ink-body); font: inherit; font-size: .78rem; line-height: 1.55; }
.community-report__panel textarea:focus { outline: 2px solid rgba(255, 143, 179, .55); outline-offset: 1px; }
.community-report__privacy { margin: -.3rem 0 0; color: var(--bs-ink-muted); font-size: .7rem; line-height: 1.5; }
.community-report__actions { display: flex; justify-content: flex-end; align-items: center; gap: .5rem; }
.community-report__actions button { min-height: 2.75rem; padding: .4rem .7rem; border-radius: .65rem; font: inherit; font-size: .76rem; cursor: pointer; }
.community-report__cancel { border: 1px solid var(--bs-border); background: var(--bs-surface); color: var(--bs-ink-muted); }
.community-report__send { border: 1px solid transparent; background: linear-gradient(130deg, var(--bs-yellow), var(--bs-pink)); color: var(--bs-ink-on-accent); font-weight: 650 !important; box-shadow: 0 3px 0 rgba(95, 66, 118, .1); transition: transform var(--bs-dur-quick) var(--bs-ease-pop), box-shadow var(--bs-dur-quick) ease, opacity var(--bs-dur-quick) ease; }
.community-report__send:hover:not(:disabled) { transform: translateY(-2px) rotate(-.8deg); box-shadow: 0 5px 0 rgba(95, 66, 118, .12); }
.community-report__actions button:disabled { opacity: .5; cursor: not-allowed; }
.report-paper-enter-active, .report-paper-leave-active { transition: opacity var(--bs-dur-quick) ease, transform var(--bs-dur-base) var(--bs-ease-pop); }
.report-paper-enter-from, .report-paper-leave-to { opacity: 0; transform: translateY(-.3rem) rotate(-1deg) scale(.98); }
@media (max-width: 520px) { .community-report__panel { width: min(23rem, calc(100vw - 2rem)); } .community-report__actions { align-items: stretch; } .community-report__actions button { flex: 1; } }
@media (prefers-reduced-motion: reduce) { .community-report__trigger, .community-report__reason, .community-report__send, .report-paper-enter-active, .report-paper-leave-active { transition: none; } .community-report__trigger:hover, .community-report__reason:hover, .community-report__send:hover:not(:disabled) { transform: none; } }
html.bs-reduced-motion .community-report__trigger, html.bs-reduced-motion .community-report__reason, html.bs-reduced-motion .community-report__send, html.bs-reduced-motion .report-paper-enter-active, html.bs-reduced-motion .report-paper-leave-active { transition: none; }
html.bs-reduced-motion .community-report__trigger:hover, html.bs-reduced-motion .community-report__reason:hover, html.bs-reduced-motion .community-report__send:hover:not(:disabled) { transform: none; }
</style>
