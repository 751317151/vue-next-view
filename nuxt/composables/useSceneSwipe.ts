import type { Ref } from 'vue';

/** A single deliberate horizontal stroke changes the view. Native vertical
 * scrolling, pinch zoom and edge gestures never commit a scene change. */
export function useSceneSwipe(
  background: Ref<HTMLElement | null>,
  running: Ref<boolean>,
  choose: (direction: number) => void,
) {
  let start: { x: number; y: number; id: number } | undefined;
  let dragged = false;
  const cancelSwipe = () => {
    if (dragged) {
      background.value?.classList.remove('is-dragging');
      background.value?.style.removeProperty('--hero-drag');
    }
    start = undefined;
    dragged = false;
  };
  const startSwipe = (event: TouchEvent) => {
    cancelSwipe();
    if (event.touches.length !== 1 || (event.target as Element).closest('a,button,nav')) return;
    const touch = event.touches[0]!;
    if (touch.clientX < 22 || touch.clientX > window.innerWidth - 22) return;
    start = { x: touch.clientX, y: touch.clientY, id: touch.identifier };
  };
  const moveSwipe = (event: TouchEvent) => {
    if (!start) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || touch?.identifier !== start.id) return cancelSwipe();
    const dx = touch.clientX - start.x, dy = touch.clientY - start.y;
    if (Math.abs(dy) > 10 && Math.abs(dy) * 1.5 > Math.abs(dx)) return cancelSwipe();
    if (Math.abs(dx) < 8 || !running.value) return;
    dragged = true;
    background.value?.classList.add('is-dragging');
    background.value?.style.setProperty('--hero-drag', 10 * Math.tanh(dx / 55) + 'px');
  };
  const endSwipe = (event: TouchEvent) => {
    const origin = start;
    cancelSwipe();
    const touch = event.changedTouches[0];
    if (!origin || event.touches.length || touch?.identifier !== origin.id) return;
    const dx = touch.clientX - origin.x, dy = touch.clientY - origin.y;
    const threshold = Math.min(84, Math.max(44, window.innerWidth * .13));
    if (Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * 1.8) choose(-Math.sign(dx));
  };
  watch(running, cancelSwipe);
  return { startSwipe, moveSwipe, endSwipe, cancelSwipe };
}
