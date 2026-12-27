import type { Ref } from 'vue';
import { createCoastScene } from '../utils/coast-scene';

/** Share the hero's motion gate. A hidden tab, an offscreen hero or reduced motion schedules no frames. */
export const useCoastScene = (hero: Ref<HTMLElement | null>, running: Ref<boolean>, showingDusk: Ref<boolean>) => {
  const canvas = ref<HTMLCanvasElement | null>(null);
  const sceneReady = ref(false);
  const flying = ref(false);
  let scene: ReturnType<typeof createCoastScene> | undefined;
  let observer: ResizeObserver | undefined;
  let frame = 0;
  let previous = 0;
  let shift = 0;
  let mobile = false;
  let scrollChanged = true;
  let depth = 0;
  const markScroll = () => { scrollChanged = true; };
  const size = () => {
    const node = canvas.value;
    if (!node || !scene) return;
    const w = node.clientWidth, h = node.clientHeight;
    if (!w || !h) return;
    mobile = w < 800;
    const ratio = Math.min(devicePixelRatio, 1.5, Math.sqrt(2100000 / (w * h)));
    node.width = Math.round(w * ratio);
    node.height = Math.round(h * ratio);
    node.getContext('2d')?.setTransform(ratio, 0, 0, ratio, 0, 0);
    scene.setSize(w, h);
    markScroll();
  };
  const tick = (now: number) => {
    if (!running.value || !scene) return;
    frame = requestAnimationFrame(tick);
    if (scrollChanged && hero.value) {
      const { top, height } = hero.value.getBoundingClientRect();
      const distance = Math.max(0, Math.min(-top, height));
      depth = distance * .22;
      hero.value.style.setProperty('--coast-depth', depth + 'px');
      scrollChanged = false;
    }
    const elapsed = now - previous;
    if (elapsed < (mobile ? 31 : 16)) return;
    previous = now;
    flying.value = scene.draw(Math.min(.08, elapsed / 1000), showingDusk.value);
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    window.removeEventListener('scroll', markScroll);
    scene?.reset();
    flying.value = false;
    depth = 0;
    hero.value?.style.removeProperty('--coast-depth');
  };
  watch(running, (active) => {
    if (!active) { stop(); return; }
    if (!scene) {
      const context = canvas.value?.getContext('2d');
      if (!context) return;
      scene = createCoastScene(context);
      sceneReady.value = true;
      scene.setScene(shift);
      size();
      observer = new ResizeObserver(size);
      observer.observe(canvas.value!);
    }
    markScroll();
    window.addEventListener('scroll', markScroll, { passive: true });
    previous = performance.now();
    frame = requestAnimationFrame(tick);
  }, { flush: 'post' });
  onBeforeUnmount(() => { stop(); observer?.disconnect(); });
  const setShift = (value: number) => { shift = value; scene?.setScene(value); };
  const breeze = (event: PointerEvent) => {
    if (!running.value || !scene || !hero.value) return;
    const rect = hero.value.getBoundingClientRect();
    scene.point(event.clientX - rect.left, event.clientY - rect.top - depth);
  };
  const leave = () => scene?.point(-500, -500);
  const splash = (event: MouseEvent) => {
    if (!running.value || !hero.value || (event.target as Element).closest('a,button')) return;
    const rect = hero.value.getBoundingClientRect();
    scene?.splash(event.clientX - rect.left, event.clientY - rect.top - depth);
  };
  const launch = (event: MouseEvent) => {
    if (!running.value || !hero.value || !scene || flying.value) return;
    const rect = hero.value.getBoundingClientRect();
    const plane = (event.currentTarget as HTMLElement).getBoundingClientRect();
    flying.value = true;
    scene.launch(plane.left - rect.left + plane.width / 2, plane.top - rect.top + plane.height / 2 - depth, plane.width);
  };
  return { canvas, sceneReady, flying, setShift, breeze, leave, splash, launch };
};
