import { computed, onScopeDispose, ref, watch, type Ref } from 'vue';
import type { GuestMessage } from './useMessageBoard';

interface MessageLetterOptions {
  ready: Readonly<Ref<boolean>>;
  pending: Readonly<Ref<boolean>>;
  shared: Readonly<Ref<boolean>>;
  post: (name: string, text: string) => Promise<GuestMessage | null>;
  onPosted: (message: GuestMessage) => void;
}

/** A writing session owns its receipt; the board still owns the transaction. */
export const useMessageLetter = (options: MessageLetterOptions) => {
  const draftName = ref('');
  const draftText = ref('');
  const composing = ref(false);
  const sending = ref(false);
  const notice = ref('');
  const noticeKind = ref<'idle' | 'pending' | 'success' | 'error'>('idle');
  const receiptCount = ref(0);
  let revision = 0;
  const active = ref(true);
  let receiptTimer: ReturnType<typeof setTimeout> | undefined;

  watch(draftText, () => { revision++; }, { flush: 'sync' });
  const busy = computed(() => sending.value || options.pending.value);
  const canSubmit = computed(() => active.value && options.ready.value && !busy.value && !composing.value
    && draftText.value.trim().length > 0 && draftText.value.length <= 500 && draftName.value.length <= 20);
  const canUseStarter = computed(() => active.value && !busy.value && !composing.value && draftText.value.length === 0);
  const startComposition = () => { composing.value = true; revision++; };
  const endComposition = () => { composing.value = false; };
  const useStarter = (opening: string) => {
    if (!canUseStarter.value) return false;
    draftText.value = opening;
    return true;
  };
  const clearNotice = () => {
    clearTimeout(receiptTimer);
    receiptTimer = undefined;
    notice.value = '';
    noticeKind.value = 'idle';
  };

  const submit = async () => {
    if (!canSubmit.value) return;
    const sentRevision = revision;
    const wasShared = options.shared.value;
    const name = draftName.value.trim();
    const text = draftText.value.trim();
    clearNotice();
    sending.value = true;
    noticeKind.value = 'pending';
    notice.value = '正在把这句话贴上留言墙…';
    try {
      const created = await options.post(name, text);
      if (!active.value) return;
      if (!created) {
        noticeKind.value = 'error';
        notice.value = '还没贴上，写下的话仍在这里，可以再试一次。';
        return;
      }
      // Text equality is insufficient: an edit-and-undo or an uncommitted IME
      // composition is still new writing that the old request must not clear.
      const hasNewWriting = revision !== sentRevision || composing.value;
      if (!hasNewWriting) draftText.value = '';
      const receipt = wasShared ? '贴好啦，你的便利贴已经亮在留言墙上。' : '已贴在本页的本地墙，未公开。';
      notice.value = hasNewWriting ? `${receipt} 你正在写的这一张还在。` : receipt;
      noticeKind.value = 'success';
      receiptCount.value++;
      options.onPosted(created);
      receiptTimer = setTimeout(clearNotice, 3600);
    } catch {
      if (active.value) {
        noticeKind.value = 'error';
        notice.value = '还没贴上，写下的话仍在这里，可以再试一次。';
      }
    } finally {
      if (active.value) sending.value = false;
    }
  };

  onScopeDispose(() => { active.value = false; clearNotice(); });
  return { draftName, draftText, composing, sending, busy, canSubmit, canUseStarter,
    notice, noticeKind, receiptCount, startComposition, endComposition, useStarter, submit };
};
