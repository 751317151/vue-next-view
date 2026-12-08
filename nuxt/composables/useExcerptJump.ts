import {
  EXCERPT_JUMP_EVENT, EXCERPT_JUMP_STORAGE_KEY, decodeExcerptJump, encodeExcerptJump,
  excerptJumpMatchesPath, isExcerptJumpActivation, normalizeExcerptJump, type ExcerptJumpTarget,
} from '../../src/utils/excerpt-jump.ts';

/** Native links carry the chapter; this tab-local bridge carries the private quote. */
export const useExcerptJump = () => {
  const browser = () => typeof window === 'undefined' ? null : window;
  const storage = () => {
    try { return browser()?.sessionStorage ?? null; }
    catch { return null; }
  };

  /** True means activation was accepted, independently of storage availability. */
  const request = (value: unknown, event: MouseEvent): boolean => {
    const host = browser();
    if (!host || !isExcerptJumpActivation(event)) return false;
    const raw = encodeExcerptJump(value);
    if (!raw) return false;
    try { storage()?.setItem(EXCERPT_JUMP_STORAGE_KEY, raw); }
    catch { /* Same-article activation still travels through the event. */ }
    host.dispatchEvent(new CustomEvent(EXCERPT_JUMP_EVENT, { detail: decodeExcerptJump(raw) }));
    return true;
  };

  /** Every mounted article clears the one-shot hint, including old or stale data. */
  const consume = (path: string): ExcerptJumpTarget | null => {
    const store = storage();
    if (!store) return null;
    let raw: string | null;
    try { raw = store.getItem(EXCERPT_JUMP_STORAGE_KEY); }
    catch { return null; }
    if (raw !== null) {
      try { store.removeItem(EXCERPT_JUMP_STORAGE_KEY); }
      catch { /* A removal denial must not prevent this activation. */ }
    }
    const target = decodeExcerptJump(raw);
    return target && excerptJumpMatchesPath(target, path) ? target : null;
  };

  /** Subscribes only to new matching requests; the caller consumes on mount. */
  const listen = (getPath: () => string, receive: (target: ExcerptJumpTarget) => void) => {
    const host = browser();
    if (!host) return () => {};
    const onJump = (event: Event) => {
      const target = normalizeExcerptJump((event as CustomEvent<unknown>).detail);
      const path = getPath();
      if (!target || !excerptJumpMatchesPath(target, path)) return;
      consume(path);
      receive(target);
    };
    host.addEventListener(EXCERPT_JUMP_EVENT, onJump);
    return () => host.removeEventListener(EXCERPT_JUMP_EVENT, onJump);
  };
  return { request, consume, listen };
};
