import { readingLeadings, readingSizes, type ReadingFontSize, type ReadingLeading } from '../../src/utils/reading-typography.ts';
export type { ReadingFontSize, ReadingLeading } from '../../src/utils/reading-typography.ts';

/**
 * 阅读排版偏好：正文大小与行距。
 *
 * 只在客户端读写 localStorage，不参与 SSR 输出。正文与排版预览共用
 * readingTypography 映射的内联 CSS 变量，切换不需要重新渲染 Markdown；
 * <html> 的 data 属性保留为当前偏好标记。
 */
const SIZE_KEY = 'blackstar-read-size';
const LEADING_KEY = 'blackstar-read-leading';
const isBrowser = () => typeof window !== 'undefined';

const FONT_SIZES = readingSizes.map((choice) => choice.value);
const LEADINGS = readingLeadings.map((choice) => choice.value);

const read = <T extends string>(key: string, fallback: T, allowed: readonly T[]): { value: T; confirmed: T | null } => {
  const unknown = { value: fallback, confirmed: null };
  if (!isBrowser()) return unknown;
  try {
    const value = window.localStorage.getItem(key);
    // A missing key restores the same default; invalid or unread data stays unknown.
    if (value === null) return { value: fallback, confirmed: fallback };
    if (!(allowed as readonly string[]).includes(value)) return unknown;
    return { value: value as T, confirmed: value as T };
  } catch {
    return unknown;
  }
};

const write = (key: string, value: string): boolean => {
  if (!isBrowser()) return false;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    // 隐私模式下仍然保留内存状态。
    return false;
  }
};

const fontSize = ref<ReadingFontSize>('md');
const leading = ref<ReadingLeading>('cozy');
const confirmedFontSize = ref<ReadingFontSize | null>(null);
const confirmedLeading = ref<ReadingLeading | null>(null);
/** A successful write confirms only its own preference, never another pending one. */
const persistence = computed(() => fontSize.value === confirmedFontSize.value && leading.value === confirmedLeading.value);
let initialised = false;

const apply = () => {
  if (!isBrowser()) return;
  const root = document.documentElement;
  root.dataset.readSize = fontSize.value;
  root.dataset.readLeading = leading.value;
};

export const useReadingPrefs = () => {
  const setFontSize = (value: ReadingFontSize): boolean => {
    if (!isBrowser() || !FONT_SIZES.includes(value)) return false;
    fontSize.value = value;
    const persisted = write(SIZE_KEY, value);
    if (persisted) confirmedFontSize.value = value;
    apply();
    return persisted;
  };

  const setLeading = (value: ReadingLeading): boolean => {
    if (!isBrowser() || !LEADINGS.includes(value)) return false;
    leading.value = value;
    const persisted = write(LEADING_KEY, value);
    if (persisted) confirmedLeading.value = value;
    apply();
    return persisted;
  };

  const init = () => {
    if (!isBrowser() || initialised) return;
    initialised = true;
    const size = read<ReadingFontSize>(SIZE_KEY, 'md', FONT_SIZES);
    const spacing = read<ReadingLeading>(LEADING_KEY, 'cozy', LEADINGS);
    fontSize.value = size.value;
    leading.value = spacing.value;
    confirmedFontSize.value = size.confirmed;
    confirmedLeading.value = spacing.confirmed;
    apply();
  };

  return { fontSize, leading, persistence, setFontSize, setLeading, init };
};
