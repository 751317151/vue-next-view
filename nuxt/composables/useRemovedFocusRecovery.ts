import type { WatchSource } from 'vue';

/** A passive update may remove a focused row, but must leave other focus alone. */
export function useRemovedFocusRecovery(
  source: WatchSource, scope: () => HTMLElement | null, restore: () => void,
) {
  watch(source, () => {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !scope()?.contains(active)) return;
    void nextTick(() => {
      if (!scope()?.isConnected || active.isConnected) return;
      // Another explicit action may already have moved focus since the update.
      if (document.activeElement === document.body) restore();
    });
  });
}
