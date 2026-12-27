import type { Ref } from 'vue';

export const DAY_COAST = '/home_bg.webp';
const NIGHT_COAST = '/dark_mode.webp';

/** Keep the first image underneath the other sky, including when switching
 * back to an initial image that has not finished loading. */
export const useCoastArtwork = (dark: Ref<boolean>) => {
  const base = ref('');
  const baseReady = ref(false);
  const baseFailed = ref(false);
  const baseAttempt = ref(0);
  const baseSrc = computed(() => baseAttempt.value ? base.value + '?retry=' + baseAttempt.value : base.value);
  const alternateReady = ref(false);
  const alternateFailed = ref(false);
  const alternateAttempt = ref(0);
  const alternateSrc = computed(() => {
    const url = base.value === DAY_COAST ? NIGHT_COAST : DAY_COAST;
    return alternateAttempt.value ? url + '?retry=' + alternateAttempt.value : url;
  });
  const wantsAlternate = computed(() => !!base.value && dark.value !== (base.value === NIGHT_COAST));
  const showAlternate = computed(() => alternateReady.value && (wantsAlternate.value || !baseReady.value));
  const showingDusk = computed(() => showAlternate.value ? base.value === DAY_COAST : base.value === NIGHT_COAST);
  const coastFailed = computed(() => wantsAlternate.value ? alternateFailed.value : baseFailed.value);

  // The SSR background works before hydration and without JS. Decode the
  // same preloaded URL to also catch corrupt files and failed requests.
  const loadBase = async () => {
    baseFailed.value = false;
    const image = new Image();
    image.src = baseSrc.value;
    try {
      await image.decode();
      baseReady.value = true;
    } catch {
      baseFailed.value = true;
    }
  };
  const revealCoast = async (event: Event) => {
    const image = event.currentTarget as HTMLImageElement;
    try {
      await image.decode();
      if (image.isConnected) alternateReady.value = true;
    } catch {
      if (image.isConnected) alternateFailed.value = true;
    }
  };
  const retryCoast = () => {
    if (!coastFailed.value) return;
    if (wantsAlternate.value) {
      alternateFailed.value = false;
      alternateAttempt.value++;
    } else {
      baseAttempt.value++;
      void loadBase();
    }
  };
  watch(wantsAlternate, retryCoast);
  onMounted(() => {
    base.value = dark.value ? NIGHT_COAST : DAY_COAST;
    void loadBase();
    window.addEventListener('online', retryCoast);
  });
  onBeforeUnmount(() => window.removeEventListener('online', retryCoast));

  return {
    baseSrc, baseReady, alternateSrc, alternateReady, alternateFailed, wantsAlternate,
    showAlternate, showingDusk, revealCoast, coastFailed, retryCoast,
  };
};
