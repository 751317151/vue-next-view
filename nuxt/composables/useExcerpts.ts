/**
 * 摘抄本：读者在文章里划下一句话，就把它夹进一本随身的小册子。
 *
 * 和星愿瓶（整篇收藏）、阅读足迹（自动记录）都不同，这里存的是"句子"：
 * 一句话 + 它来自哪篇、哪一节。正文不重复存，回原处时用 slug + headingId
 * 定位，文章改了也不会留下过期副本。
 */
export interface ExcerptItem {
  /** 本地生成的唯一 id，同一句话可以夹多次（读者可能想分开放）。 */
  id: string;
  slug: string;
  /** 文章标题，面板里显示出处。 */
  title: string;
  /** 摘下来的原句。 */
  text: string;
  /** 所在小节 id，用于"回到原处"。 */
  headingId?: string;
  /** 小节标题，给读者一个位置提示。 */
  headingText?: string;
  /** 摘抄时间戳。 */
  at: number;
}

const KEY = 'blackstar-excerpts';
const MAX_ITEMS = 80;
const MAX_TEXT = 400;

const isBrowser = () => typeof window !== 'undefined';

const readAll = (): { items: ExcerptItem[]; raw: string | null | undefined } => {
  if (!isBrowser()) return { items: [], raw: undefined };
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(parsed)) return { items: [], raw: undefined };
    const items = parsed
      .filter((item): item is ExcerptItem => Boolean(item)
        && typeof (item as ExcerptItem).id === 'string'
        && typeof (item as ExcerptItem).slug === 'string'
        && typeof (item as ExcerptItem).title === 'string'
        && typeof (item as ExcerptItem).text === 'string'
        && typeof (item as ExcerptItem).at === 'number')
      .slice(0, MAX_ITEMS);
    return { items, raw };
  } catch {
    return { items: [], raw: undefined };
  }
};

const makeId = () => `x-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const useExcerpts = () => {
  const items = useState<ExcerptItem[]>('excerpts', () => []);
  const ready = useState<boolean>('excerpts-ready', () => false);
  const persisted = useState<boolean>('excerpts-persisted', () => true);
  const baseline = useState<string | null | undefined>('excerpts-storage-baseline', () => undefined);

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

  const writeAll = (entries: ExcerptItem[]): boolean => {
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

  /** 存入一句摘抄；超长文本截断，避免把整段正文塞进 localStorage。 */
  const add = (entry: Omit<ExcerptItem, 'id' | 'at'>) => {
    if (!isBrowser()) return null;
    const text = entry.text.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
    if (text.length < 4) return null;
    hydrate();
    const next: ExcerptItem = { ...entry, text, id: makeId(), at: Date.now() };
    const merged = [next, ...items.value].slice(0, MAX_ITEMS);
    items.value = merged;
    persisted.value = writeAll(merged);
    return next;
  };

  const remove = (id: string) => {
    if (!isBrowser()) return;
    hydrate();
    const next = items.value.filter((item) => item.id !== id);
    items.value = next;
    persisted.value = writeAll(next);
  };

  const clear = () => {
    if (!isBrowser()) return;
    hydrate();
    items.value = [];
    persisted.value = writeAll([]);
  };

  /** 恢复已经校验的摘抄；写入受限时仍可在本次会话继续使用和导出。 */
  const replace = (entries: ExcerptItem[]): boolean => {
    if (!isBrowser()) return false;
    hydrate();
    items.value = entries.slice(0, MAX_ITEMS).map((item) => ({ ...item }));
    ready.value = true;
    persisted.value = writeAll(items.value);
    return persisted.value;
  };

  /** 某篇文章留下的摘抄；文章页用它渲染"你在本文夹下的句子"。 */
  const forSlug = (slug: string) => items.value.filter((item) => item.slug === slug);

  return { items, ready, persisted, hydrate, storageStatus, add, remove, clear, replace, forSlug };
};

/** 夹好一句时让摘抄本或随身口袋轻轻一跳，与星愿瓶共用反馈语言。 */
export const pingExcerptShelf = () => {
  if (!isBrowser()) return;
  window.dispatchEvent(new CustomEvent('excerpt-shelf:bump'));
};
