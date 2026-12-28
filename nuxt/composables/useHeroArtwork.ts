// Original left / centre / right order. A theme change only adjusts the veil.
export const HERO_IMAGES = ['/bg2.webp', '/bg1.webp', '/bg3.webp'] as const;

export function useHeroArtwork() {
  const sources = ref<string[]>([...HERO_IMAGES]);
  const loaded = ref([false, false, false]);
  const failed = ref([false, false, false]);
  const pending = new Map<number, Promise<boolean>>();
  const attempts = [0, 0, 0];

  // A touch preview and its release share one decode, even on a slow connection.
  function load(index: number): Promise<boolean> {
    if (loaded.value[index]) return Promise.resolve(true);
    const existing = pending.get(index);
    if (existing) return existing;
    if (failed.value[index]) {
      failed.value[index] = false;
      const attempt = attempts[index]! + 1;
      attempts[index] = attempt;
      sources.value[index] = HERO_IMAGES[index] + '?retry=' + attempt;
    }
    const image = new Image();
    image.src = sources.value[index]!;
    const task = image.decode().then(() => {
      loaded.value[index] = true;
      return true;
    }, () => {
      failed.value[index] = true;
      return false;
    }).finally(() => pending.delete(index));
    pending.set(index, task);
    return task;
  }
  const recover = () => {
    failed.value.forEach((broken, index) => { if (broken) void load(index); });
  };
  onMounted(() => {
    void load(1);
    window.addEventListener('online', recover);
  });
  onBeforeUnmount(() => window.removeEventListener('online', recover));
  return { sources, loaded, failed, load };
}
