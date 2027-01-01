import type { Ref } from 'vue';

/** A horizontal drag previews an adjacent picture. Leave vertical scrolling,
 * pinch zoom, system edge gestures, links and ordinary taps to the browser. */
export function useSceneSwipe(
  running: Ref<boolean>,
  load: (index: number) => Promise<boolean>,
  paint: (shift: number, tracking: boolean) => void,
) {
  let settled = 1;
  let requested = 1;
  let sequence = 0;
  let start: { x: number; y: number; id: number } | undefined;
  let preview: { target: number; amount: number; decoded: boolean; loading: Promise<boolean> } | undefined;
  const restingShift = () => settled - 1;
  const adjacent = (dx: number) => (requested - Math.sign(dx) + 3) % 3;
  const restore = () => paint(restingShift(), false);
  const cancelSwipe = () => {
    if (preview) restore();
    start = preview = undefined;
  };
  const startSwipe = (event: TouchEvent) => {
    cancelSwipe();
    if (event.touches.length !== 1 || (event.target as Element).closest('a,button,nav')) return;
    const touch = event.touches[0]!;
    if (touch.clientX < 22 || touch.clientX > window.innerWidth - 22) return;
    start = { x: touch.clientX, y: touch.clientY, id: touch.identifier };
  };
  const drawPreview = () => {
    if (!preview?.decoded || !running.value || settled !== requested) return;
    paint(restingShift() + (preview.target - settled) * preview.amount, true);
  };
  const moveSwipe = (event: TouchEvent) => {
    if (!start) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || touch?.identifier !== start.id) return cancelSwipe();
    const dx = touch.clientX - start.x, dy = touch.clientY - start.y;
    if (Math.abs(dy) > 10 && Math.abs(dy) * 1.5 > Math.abs(dx)) return cancelSwipe();
    if (Math.abs(dx) < 12 || !running.value) {
      if (preview) { preview = undefined; restore(); }
      return;
    }
    const target = adjacent(dx);
    if (preview?.target !== target) {
      const frame = { target, amount: 0, decoded: false, loading: load(target) };
      preview = frame;
      void frame.loading.then((ok) => {
        if (preview !== frame) return;
        frame.decoded = ok;
        drawPreview();
      });
    }
    preview.amount = Math.min(1, Math.abs(dx) / (window.innerWidth * .45));
    drawPreview();
  };
  const endSwipe = async (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    if (!start || event.touches.length || touch?.identifier !== start.id) return cancelSwipe();
    const dx = touch.clientX - start.x, dy = touch.clientY - start.y;
    const threshold = Math.min(84, Math.max(44, window.innerWidth * .13));
    if (Math.abs(dx) < threshold || Math.abs(dx) <= Math.abs(dy) * 1.8) return cancelSwipe();
    const target = adjacent(dx);
    const frame = preview;
    start = preview = undefined;
    const request = ++sequence;
    requested = target;
    // A fast failure must not start a second request on the same gesture.
    const decoded = await (frame?.target === target ? frame.loading : load(target));
    if (request !== sequence) return;
    if (decoded) settled = target;
    requested = settled;
    restore();
  };
  const resetSwipe = () => {
    sequence++;
    settled = requested = 1;
    cancelSwipe();
  };
  watch(running, cancelSwipe);
  onBeforeUnmount(resetSwipe);
  return { startSwipe, moveSwipe, endSwipe, cancelSwipe, resetSwipe, restingShift };
}
