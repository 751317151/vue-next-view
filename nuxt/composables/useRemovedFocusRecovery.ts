import type { WatchSource } from 'vue';

/** A passive update may remove or disable a focused control, but must leave other focus alone. */
export function useRemovedFocusRecovery(
  source: WatchSource, scope: () => HTMLElement | null, restore: () => void,
) {
  watch(source, () => {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !scope()?.contains(active)) return;
    void nextTick(() => {
      if (!scope()?.isConnected || (active.isConnected && !active.matches(':disabled'))) return;
      // Another explicit action may already have moved focus since the update.
      if (document.activeElement === document.body || (active.matches(':disabled') && document.activeElement === active)) restore();
    });
  });
}
