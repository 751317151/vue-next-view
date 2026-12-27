import type { Ref } from 'vue';
import { onReducedMotionChange, prefersReducedMotion } from '../utils/motion';

/** Finite enhancements: the server-rendered page is always fully readable. */
export const useHomeChoreography = (
  root: Ref<HTMLElement | null>,
  stage: Ref<HTMLElement | null>,
  stories: Ref<HTMLElement | null>,
) => {
  const changingStories = ref(false);
  const { ambientMotion } = useAppearance();
  const animations = new Map<Animation, { target: HTMLElement; kind: 'reveal' | 'stories' }>();
  const seen = new WeakSet<Element>();
  let observer: IntersectionObserver | undefined;
  let stopMotion: (() => void) | undefined;
  let reduced = false;
  let mounted = false;
  let storyVersion = 0;

  const stopStories = () => {
    for (const [animation, record] of animations) {
      if (record.kind !== 'stories') continue;
      animation.cancel();
      animations.delete(animation);
    }
    changingStories.value = false;
  };
  const stopAll = () => {
    storyVersion++;
    for (const animation of animations.keys()) animation.cancel();
    animations.clear();
    changingStories.value = false;
  };
  const play = (target: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions, kind: 'reveal' | 'stories') => {
    if (!mounted || reduced || ambientMotion.value === 'paused' || document.hidden || !target.animate || target.contains(document.activeElement)) return;
    const animation = target.animate(frames, options);
    animation.id = `home-${kind}`;
    animations.set(animation, { target, kind });
    const dispose = () => animations.delete(animation);
    void animation.finished.then(dispose, dispose);
    return animation;
  };
  const onFocus = (event: FocusEvent) => {
    if (!(event.target instanceof Element)) return;
    // A reader can tab straight into a newly expanded list. Restore its full
    // natural height before focus could be clipped by the finite transition.
    if (stage.value?.contains(event.target)) { storyVersion++; stopStories(); }
    for (const [animation, record] of animations) {
      if (!record.target.contains(event.target)) continue;
      animation.cancel();
      animations.delete(animation);
    }
  };
  const onVisibility = () => { if (document.hidden) stopAll(); };
  watch(ambientMotion, (mode) => { if (mode === 'paused') stopAll(); });

  const transitionStories = async (update: () => void) => {
    const version = ++storyVersion;
    // Sample the current interpolated CSS height before cancelling an earlier
    // change. CSS pixels also avoid ancestor route-transition scaling.
    const before = stage.value ? Number.parseFloat(getComputedStyle(stage.value).height) : 0;
    stopStories();
    for (const [animation, record] of animations) {
      if (!stories.value?.contains(record.target)) continue;
      animation.cancel();
      animations.delete(animation);
    }
    update();
    await nextTick();
    if (!mounted || version !== storyVersion || !stage.value || !stories.value) return;
    for (const node of stories.value.querySelectorAll('[data-home-reveal]')) {
      seen.add(node);
      observer?.unobserve(node);
    }
    const after = stage.value.offsetHeight;
    const options = { duration: 360, easing: 'cubic-bezier(.22, 1, .36, 1)' };
    const resize = before > 0 && Math.abs(before - after) > 1
      ? play(stage.value, [{ height: `${before}px` }, { height: `${after}px` }], options, 'stories')
      : undefined;
    const entrance = play(stories.value, [
      { opacity: .5, transform: 'translate3d(0, 8px, 0)' },
      { opacity: 1, transform: 'none' },
    ], options, 'stories');
    const last = resize || entrance;
    changingStories.value = Boolean(last);
    const settle = () => { if (version === storyVersion) changingStories.value = false; };
    if (last) void last.finished.then(settle, settle);
  };

  onMounted(() => {
    mounted = true;
    reduced = prefersReducedMotion();
    stopMotion = onReducedMotionChange((value) => { reduced = value; if (value) stopAll(); });
    root.value?.addEventListener('focusin', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    if (!('IntersectionObserver' in window)) return;
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const target = entry.target as HTMLElement;
        if (!entry.isIntersecting || seen.has(target) || !target.isConnected) continue;
        seen.add(target);
        observer?.unobserve(target);
        const order = Number(target.dataset.revealOrder || 0);
        play(target, [
          { opacity: .25, translate: order ? (order % 2 ? '-16px 34px' : '16px 34px') : '0 22px' },
          { opacity: 1, translate: 'none' },
        ], { duration: 720, delay: order % 2 * 65, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' }, 'reveal');
      }
    }, { threshold: .06, rootMargin: '0px 0px -24px 0px' });
    root.value?.querySelectorAll('[data-home-reveal]').forEach((node) => observer?.observe(node));
  });
  onBeforeUnmount(() => {
    mounted = false;
    stopAll();
    observer?.disconnect();
    stopMotion?.();
    root.value?.removeEventListener('focusin', onFocus);
    document.removeEventListener('visibilitychange', onVisibility);
  });
  return { changingStories, transitionStories };
};
