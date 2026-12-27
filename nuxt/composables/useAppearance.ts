import { prefersReducedMotion } from '../utils/motion';

/**
 * Theme + appearance preferences.
 *
 * The initial class is applied by an inline script in nuxt.config before the
 * first paint, so a dark-mode visitor never sees a white flash. This composable
 * only reads and updates state afterwards.
 */
export type ThemeMode = 'light' | 'dark' | 'system';
export type MotionPreference = 'full' | 'reduced';
export type AmbientMotionPreference = 'on' | 'paused';

export const THEME_COLORS = { light: '#fcfaf2', dark: '#10202a' } as const;

const THEME_KEY = 'blackstar-theme';
const MOTION_KEY = 'blackstar-motion';
const AMBIENT_MOTION_KEY = 'blackstar-ambient-motion';
const DANMAKU_KEY = 'blackstar-danmaku';

const isBrowser = () => typeof window !== 'undefined';

const readStored = <T extends string>(key: string, fallback: T, allowed: readonly T[]): T => {
  if (!isBrowser()) return fallback;
  try {
    const value = window.localStorage.getItem(key);
    return value && (allowed as readonly string[]).includes(value) ? value as T : fallback;
  } catch {
    return fallback;
  }
};

const writeStored = (key: string, value: string) => {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private browsing can reject writes; the in-memory state still applies.
  }
};

const systemPrefersDark = () =>
  isBrowser() && window.matchMedia('(prefers-color-scheme: dark)').matches;

const resolveTheme = (mode: ThemeMode): 'light' | 'dark' =>
  mode === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : mode;

// Mirror the boot script before the layout mounts, including a saved theme
// that differs from the OS. Keep following OS changes in system mode.
const darkMode = ref(isBrowser() && document.documentElement.classList.contains('bs-dark'));

const applyTheme = (mode: ThemeMode) => {
  if (!isBrowser()) return;
  const resolved = resolveTheme(mode);
  const root = document.documentElement;
  darkMode.value = resolved === 'dark';
  root.classList.toggle('bs-dark', darkMode.value);
  root.dataset.themeMode = mode;
  // Keep the browser chrome (address bar) in sync with the page.
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_COLORS[resolved]);
};

/** Shared module-level state so every Settings panel instance agrees. */
const themeMode = ref<ThemeMode>('system');
const motionPreference = ref<MotionPreference>('full');
const ambientMotion = ref<AmbientMotionPreference>('on');
const danmakuEnabled = ref(true);

let initialised = false;
let themeTimer: number | undefined;

export const useAppearance = () => {
  const setTheme = (mode: ThemeMode) => {
    const wasDark = darkMode.value;
    themeMode.value = mode;
    writeStored(THEME_KEY, mode);
    applyTheme(mode);
    if (!isBrowser() || wasDark === darkMode.value) return;
    const root = document.documentElement;
    window.clearTimeout(themeTimer);
    if (prefersReducedMotion() || ambientMotion.value === 'paused') {
      root.classList.remove('theme-switching');
      return;
    }
    root.classList.add('theme-switching');
    themeTimer = window.setTimeout(() => root.classList.remove('theme-switching'), 760);
  };

  // The shortcut always changes what is on screen. Settings can restore OS sync.
  const toggleTheme = () => setTheme(darkMode.value ? 'light' : 'dark');

  const setMotion = (value: MotionPreference) => {
    motionPreference.value = value;
    writeStored(MOTION_KEY, value);
    if (isBrowser()) {
      document.documentElement.classList.toggle('bs-reduced-motion', value === 'reduced');
    }
  };

  const setAmbientMotion = (value: AmbientMotionPreference) => {
    ambientMotion.value = value;
    writeStored(AMBIENT_MOTION_KEY, value);
    if (isBrowser()) document.documentElement.classList.toggle('bs-motion-paused', value === 'paused');
  };

  const setDanmaku = (value: boolean) => {
    danmakuEnabled.value = value;
    writeStored(DANMAKU_KEY, value ? 'on' : 'off');
  };

  const init = () => {
    if (!isBrowser() || initialised) return;
    initialised = true;

    themeMode.value = readStored<ThemeMode>(THEME_KEY, 'system', ['light', 'dark', 'system']);
    motionPreference.value = readStored<MotionPreference>(MOTION_KEY, 'full', ['full', 'reduced']);
    ambientMotion.value = readStored<AmbientMotionPreference>(AMBIENT_MOTION_KEY, 'on', ['on', 'paused']);
    danmakuEnabled.value = readStored(DANMAKU_KEY, 'on', ['on', 'off']) === 'on';

    applyTheme(themeMode.value);
    document.documentElement.classList.toggle('bs-reduced-motion', motionPreference.value === 'reduced');
    document.documentElement.classList.toggle('bs-motion-paused', ambientMotion.value === 'paused');

    // Follow the OS while the visitor keeps the "system" option selected.
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (themeMode.value === 'system') applyTheme('system');
    });
  };

  return {
    themeMode,
    darkMode,
    motionPreference,
    ambientMotion,
    danmakuEnabled,
    setTheme,
    toggleTheme,
    setMotion,
    setAmbientMotion,
    setDanmaku,
    init,
  };
};
