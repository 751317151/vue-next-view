export type ClipboardResult = 'copied' | 'unavailable' | 'timed-out' | 'cancelled';

/** A permission prompt must not leave an action busy forever. Native writes
 * cannot be cancelled; after timeout/disposal only their UI receipt is ignored. */
export const writeClipboardText = (
  value: string,
  { signal, timeout = 3500 }: { signal?: AbortSignal; timeout?: number } = {},
): Promise<ClipboardResult> => new Promise((resolve) => {
  if (signal?.aborted) { resolve('cancelled'); return; }
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    resolve('unavailable');
    return;
  }
  let finished = false;
  let timer: ReturnType<typeof setTimeout>;
  const finish = (result: ClipboardResult) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
    resolve(result);
  };
  const cancel = () => finish('cancelled');
  signal?.addEventListener('abort', cancel, { once: true });
  timer = setTimeout(() => finish('timed-out'), timeout);
  try {
    // Invoke in the original user gesture, before yielding to any await.
    Promise.resolve(navigator.clipboard.writeText(value)).then(
      () => finish('copied'),
      () => finish('unavailable'),
    );
  } catch { finish('unavailable'); }
});
