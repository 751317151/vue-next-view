/**
 * 星愿瓶：读者把喜欢的文章收进一个悬浮的小瓶子，之后可以回来再读。
 *
 * 只存最少的信息（slug、标题、emoji、分类、收藏时间），足够在面板里
 * 画出一颗星即可，文章正文仍由 /api 提供，避免本地缓存和站点内容脱节。
 * SSR 期间不碰 localStorage，挂载后再水合，防止服务端渲染报错。
 */
export interface StarItem {
  slug: string;
  title: string;
  emoji: string;
  category?: string;
  /** 收藏时间戳，用于按最近收藏排序。 */
  savedAt: number;
}

const STORAGE_KEY = 'blackstar-star-jar';
const MAX_STARS = 60;

const isBrowser = () => typeof window !== 'undefined';

/** 从 localStorage 读回收藏，过滤掉结构不完整的脏数据。 */
const readStored = (): { items: StarItem[]; raw: string | null | undefined } => {
  if (!isBrowser()) return { items: [], raw: undefined };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(parsed)) return { items: [], raw: undefined };
    const items = parsed
      .filter((item): item is StarItem =>
        Boolean(item) && typeof (item as StarItem).slug === 'string' && typeof (item as StarItem).title === 'string',
      )
      .slice(0, MAX_STARS);
    return { items, raw };
  } catch {
    return { items: [], raw: undefined };
  }
};

export const useStarJar = () => {
  // 模块级共享状态，让卡片上的按钮和瓶子面板看到同一份数据。
  const stars = useState<StarItem[]>('star-jar', () => []);
  const ready = useState<boolean>('star-jar-ready', () => false);
  const persisted = useState<boolean>('star-jar-persisted', () => true);
  const baseline = useState<string | null | undefined>('star-jar-storage-baseline', () => undefined);

  const hydrate = () => {
    if (ready.value || !isBrowser()) return;
    const stored = readStored();
    stars.value = stored.items;
    baseline.value = stored.raw;
    persisted.value = stored.raw !== undefined;
    ready.value = true;
  };

  /** 未读到原始数据或其他标签页已改动时，不能用当前会话覆盖磁盘。 */
  const storageStatus = (): 'unchanged' | 'changed' | 'unreadable' => {
    if (!isBrowser()) return 'unreadable';
    hydrate();
    if (baseline.value === undefined) return 'unreadable';
    try { return window.localStorage.getItem(STORAGE_KEY) === baseline.value ? 'unchanged' : 'changed'; }
    catch { return 'unreadable'; }
  };

  const writeStored = (entries: StarItem[]): boolean => {
    if (!isBrowser() || baseline.value === undefined) return false;
    try {
      const storage = window.localStorage;
      if (storage.getItem(STORAGE_KEY) !== baseline.value) return false;
      const raw = JSON.stringify(entries);
      storage.setItem(STORAGE_KEY, raw);
      baseline.value = raw;
      return true;
    } catch {
      // 保留共享会话与旧基线；配额恢复且原始值未变化时可重新保存完整集合。
      return false;
    }
  };

  const has = (slug: string) => stars.value.some((star) => star.slug === slug);

  const collect = (item: Omit<StarItem, 'savedAt'>) => {
    if (!isBrowser()) return;
    hydrate();
    if (has(item.slug)) return;
    const next = [{ ...item, savedAt: Date.now() }, ...stars.value].slice(0, MAX_STARS);
    stars.value = next;
    persisted.value = writeStored(next);
  };

  const remove = (slug: string) => {
    if (!isBrowser()) return;
    hydrate();
    const next = stars.value.filter((star) => star.slug !== slug);
    stars.value = next;
    persisted.value = writeStored(next);
  };

  const toggle = (item: Omit<StarItem, 'savedAt'>) => {
    if (!isBrowser()) return false;
    hydrate();
    if (has(item.slug)) {
      remove(item.slug);
      return false;
    }
    collect(item);
    return true;
  };

  const clear = () => {
    if (!isBrowser()) return;
    hydrate();
    stars.value = [];
    persisted.value = writeStored([]);
  };

  /** 恢复已经校验的收藏；与其他书桌集合分别报告持久保存结果。 */
  const replace = (entries: StarItem[]): boolean => {
    if (!isBrowser()) return false;
    hydrate();
    stars.value = entries.slice(0, MAX_STARS).map((item) => ({ ...item }));
    ready.value = true;
    persisted.value = writeStored(stars.value);
    return persisted.value;
  };

  return { stars, ready, persisted, hydrate, storageStatus, has, collect, remove, toggle, clear, replace };
};

/**
 * 收藏时让一颗小星星从点击处飞进瓶子。
 * 用 window 事件解耦：按钮只负责"从哪飞"，瓶子只负责"飞到哪"。
 * 传坐标而不是事件对象，键盘触发时可以用按钮中点当起点。
 */
export const flyStarToJar = (origin: { x: number; y: number }, emoji: string) => {
  if (!isBrowser()) return;
  window.dispatchEvent(
    new CustomEvent('star-jar:fly', {
      detail: { x: origin.x, y: origin.y, emoji },
    }),
  );
};
