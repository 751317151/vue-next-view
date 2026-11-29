/**
 * 阅读足迹：记住读过哪些文章、读到什么程度。
 *
 * 和星愿瓶不同，这里是"自动发生"的记录：读者不需要点收藏，只要读过，
 * 下次回来就能在罗盘里看到「接着读」。只存 slug、标题、分类、进度和时间，
 * 不存正文，也不会在 SSR 阶段触碰 localStorage。
 */
export interface ReadingTrailItem {
  slug: string;
  title: string;
  category?: string;
  emoji: string;
  /** 0–1 的阅读进度；1 表示读到了结尾。 */
  progress: number;
  /** 最近一次阅读的时间戳。 */
  at: number;
  /** 上次读到的小节 id；文章页用它把读者送回原处。 */
  headingId?: string;
  /** 小节标题，用于"上次读到「…」"这类不需要再查 DOM 的文案。 */
  headingText?: string;
}

const KEY = 'blackstar-reading-trail';
const MAX_ITEMS = 24;
const isBrowser = () => typeof window !== 'undefined';

const readAll = (): { items: ReadingTrailItem[]; raw: string | null | undefined } => {
  if (!isBrowser()) return { items: [], raw: undefined };
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(parsed)) return { items: [], raw: undefined };
    const items = parsed.filter((item): item is ReadingTrailItem => Boolean(item)
      && typeof (item as ReadingTrailItem).slug === 'string'
      && typeof (item as ReadingTrailItem).title === 'string'
      && typeof (item as ReadingTrailItem).progress === 'number'
      && typeof (item as ReadingTrailItem).at === 'number'
      // 旧版本没有小节字段，缺失或类型不对都只是少一个定位点，不该整条丢弃。
      && ((item as ReadingTrailItem).headingId === undefined || typeof (item as ReadingTrailItem).headingId === 'string')
      && ((item as ReadingTrailItem).headingText === undefined || typeof (item as ReadingTrailItem).headingText === 'string'))
      .slice(0, MAX_ITEMS);
    return { items, raw };
  } catch {
    return { items: [], raw: undefined };
  }
};

export const useReadingTrail = () => {
  const items = useState<ReadingTrailItem[]>('reading-trail', () => []);
  const ready = useState<boolean>('reading-trail-ready', () => false);
  const persisted = useState<boolean>('reading-trail-persisted', () => true);
  const baseline = useState<string | null | undefined>('reading-trail-storage-baseline', () => undefined);

  const hydrate = () => {
    if (ready.value || !isBrowser()) return;
    const stored = readAll();
    items.value = stored.items;
    baseline.value = stored.raw;
    persisted.value = stored.raw !== undefined;
    ready.value = true;
  };

  /** 未读到原始数据或其他标签页已改动时，不能用当前会话覆盖磁盘。 */
  const storageStatus = (): 'unchanged' | 'changed' | 'unreadable' => {
    if (!isBrowser()) return 'unreadable';
    hydrate();
    if (baseline.value === undefined) return 'unreadable';
    try { return window.localStorage.getItem(KEY) === baseline.value ? 'unchanged' : 'changed'; }
    catch { return 'unreadable'; }
  };

  const writeAll = (entries: ReadingTrailItem[]): boolean => {
    if (!isBrowser() || baseline.value === undefined) return false;
    try {
      const storage = window.localStorage;
      if (storage.getItem(KEY) !== baseline.value) return false;
      const raw = JSON.stringify(entries);
      storage.setItem(KEY, raw);
      baseline.value = raw;
      return true;
    } catch {
      // 保留共享会话与旧基线；配额恢复且原始值未变化时可重新保存完整集合。
      return false;
    }
  };

  /** 同一篇只保留一条：进度取较大值，时间取最近一次。 */
  const track = (entry: Omit<ReadingTrailItem, 'at'>) => {
    if (!isBrowser()) return;
    hydrate();
    const progress = Math.min(1, Math.max(0, entry.progress));
    const existing = items.value.find((item) => item.slug === entry.slug);
    // 进度只增不减；只有读得更远时才更新"停在哪一节"，往回翻不会把书签拖回去。
    const heading = existing && existing.progress > progress
      ? { headingId: existing.headingId, headingText: existing.headingText }
      : { headingId: entry.headingId, headingText: entry.headingText };
    const next: ReadingTrailItem = {
      ...entry,
      ...heading,
      progress: Math.max(existing?.progress || 0, progress),
      at: Date.now(),
    };
    const merged = [next, ...items.value.filter((item) => item.slug !== entry.slug)].slice(0, MAX_ITEMS);
    items.value = merged;
    persisted.value = writeAll(merged);
  };

  const remove = (slug: string) => {
    if (!isBrowser()) return;
    hydrate();
    const next = items.value.filter((item) => item.slug !== slug);
    items.value = next;
    persisted.value = writeAll(next);
  };

  const clear = () => {
    if (!isBrowser()) return;
    hydrate();
    items.value = [];
    persisted.value = writeAll([]);
  };

  /** 恢复已经校验的足迹；返回持久保存结果，失败时仍保留全部会话数据。 */
  const replace = (entries: ReadingTrailItem[]): boolean => {
    if (!isBrowser()) return false;
    hydrate();
    items.value = entries.slice(0, MAX_ITEMS).map((item) => ({ ...item }));
    ready.value = true;
    persisted.value = writeAll(items.value);
    return persisted.value;
  };

  /** 读取单篇足迹；不依赖组件是否已经 hydrate，供文章页判断"上次读到哪"。 */
  const find = (slug: string) => {
    if (!isBrowser()) return undefined;
    hydrate();
    return items.value.find((item) => item.slug === slug);
  };

  return { items, ready, persisted, hydrate, storageStatus, track, remove, clear, replace, find };
};
