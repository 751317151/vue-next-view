import type { Ref } from 'vue';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';

/** A reversible timeline driven by native scrolling. Read geometry once per
 * frame, including when a filter, image or expanded note shifts the scene. */
export function useHomeScroll(root: Ref<HTMLElement | null>) {
  const { ambientMotion } = useAppearance();
  let reduced = false;
  let frame = 0;
  let observer: IntersectionObserver | undefined;
  let resize: ResizeObserver | undefined;
  let dispose: (() => void) | undefined;
  const scenes = new Set<HTMLElement>();
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  function setVisible(el: HTMLElement, visible: boolean) {
    if (el.hasAttribute('data-in-frame') === visible) return;
    el.toggleAttribute('data-in-frame', visible);
    // A CSS animation cancelled before its first paint may never dispatch
    // animationcancel. Settle pending interactions at the same time as exit.
    if (!visible) el.dispatchEvent(new Event('scene-exit'));
  }
  function draw() {
    frame = 0;
    const viewport = window.innerHeight;
    const samples = Array.from(scenes, el => {
      const { top, height } = el.getBoundingClientRect();
      const t = (viewport - top) / (viewport + height);
      return { el, t, visible: t > 0 && t < 1 };
    });
    for (const { el, t, visible } of samples) {
      // Vue owns the class binding (e.g. when a reader collects a letter).
      // Keep visibility independent of those renders.
      setVisible(el, visible);
      el.style.setProperty('--arrival', clamp((t - .05) / .44).toFixed(4));
      el.style.setProperty('--passage', clamp(t).toFixed(4));
    }
  }
  function schedule() {
    if (scenes.size && !frame) frame = requestAnimationFrame(draw);
  }
  function stop() {
    observer?.disconnect();
    resize?.disconnect();
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    cancelAnimationFrame(frame);
    frame = 0;
    root.value?.querySelectorAll<HTMLElement>('[data-home-scene]').forEach(el => {
      setVisible(el, false);
      el.style.removeProperty('--arrival');
      el.style.removeProperty('--passage');
    });
    scenes.clear();
  }
  function sync() {
    stop();
    if (!root.value || reduced || ambientMotion.value === 'paused' || document.hidden || !observer) return;
    root.value.querySelectorAll<HTMLElement>('[data-home-scene]').forEach(el => observer!.observe(el));
    resize?.observe(root.value);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
  }
  onMounted(() => {
    if (!('IntersectionObserver' in window)) return;
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const el = entry.target as HTMLElement;
        if (entry.isIntersecting) scenes.add(el);
        else { scenes.delete(el); setVisible(el, false); }
      }
      schedule();
    }, { rootMargin: '80px' });
    if ('ResizeObserver' in window) resize = new ResizeObserver(schedule);
    reduced = prefersReducedMotion();
    dispose = onReducedMotionChange(value => { reduced = value; sync(); });
    document.addEventListener('visibilitychange', sync);
    sync();
  });
  watch(ambientMotion, sync);
  onBeforeUnmount(() => {
    stop();
    dispose?.();
    document.removeEventListener('visibilitychange', sync);
  });
}
