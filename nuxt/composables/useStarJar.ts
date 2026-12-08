import { useReaderCollection } from './useReaderCollection.ts';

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

const filterStars = (entries: unknown[]) => entries.filter((item): item is StarItem =>
  Boolean(item) && typeof (item as StarItem).slug === 'string' && typeof (item as StarItem).title === 'string');

export const useStarJar = () => {
  const collection = useReaderCollection<StarItem>({ stateKey: 'star-jar', storageKey: STORAGE_KEY, limit: MAX_STARS, filter: filterStars });
  const { items: stars, persisted, hydrate, write: writeStored } = collection;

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

  return { ...collection, stars, has, collect, remove, toggle, clear };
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
