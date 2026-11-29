import type { ReadingTrailItem } from '../composables/useReadingTrail';
import type { StarItem } from '../composables/useStarJar';
import type { ExcerptItem } from '../composables/useExcerpts';

/** 只携带读者自己的书桌收藏；评论令牌等其他浏览器数据不在行李箱里。 */
export interface DeskCollections {
  trail: ReadingTrailItem[];
  stars: StarItem[];
  excerpts: ExcerptItem[];
}

export interface DeskMergeCount {
  added: number;
  updated: number;
  unchanged: number;
  skipped: number;
}

export interface DeskMergeResult {
  collections: DeskCollections;
  summary: Record<keyof DeskCollections, DeskMergeCount>;
}

export const MAX_DESK_BACKUP_BYTES = 512 * 1024;
const MAX_IMPORT_ITEMS = 500;
const MAX_TIMESTAMP = 8.64e15;
const FORMAT = 'blackstar-desk';
const VERSION = 1;
const unsafeText = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

const record = (value: unknown, label: string): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(label + '的格式不正确，请选择原始导出的行李箱文件。');
  }
  return value as Record<string, unknown>;
};

const string = (value: unknown, label: string, max: number, min = 1): string => {
  if (typeof value !== 'string' || value.length > max || value.trim().length < min || unsafeText.test(value)) {
    throw new Error(label + '应为 ' + min + '～' + max + ' 个字符的文字。');
  }
  return value;
};

const optionalString = (value: unknown, label: string, max: number): string | undefined =>
  value === undefined ? undefined : string(value, label, max, 0);

const timestamp = (value: unknown, label: string): number => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_TIMESTAMP) {
    throw new Error(label + '不是有效的时间。');
  }
  return value;
};

const articleFields = (item: Record<string, unknown>, label: string) => {
  const slug = string(item.slug, label + '的文章标识', 512);
  // 文件名可以是中文，也可以包含目录；链接中不能夹带外部地址或路径穿越。
  if (/[\\?#%:<>"|\u0000-\u0020\u007f]/.test(slug)
    || slug.split('/').some((part) => !part || part === '.' || part === '..')) {
    throw new Error(label + '的文章标识无效，不能包含地址参数或相对路径。');
  }
  const title = string(item.title, label + '的文章标题', 512);
  return { slug, title };
};

const categoryFields = (item: Record<string, unknown>, label: string) => {
  const category = optionalString(item.category, label + '的分类', 128);
  return category === undefined ? {} : { category };
};

const headingFields = (item: Record<string, unknown>, label: string) => {
  const headingId = optionalString(item.headingId, label + '的小节标识', 512);
  const headingText = optionalString(item.headingText, label + '的小节标题', 512);
  const result: Pick<ReadingTrailItem, 'headingId' | 'headingText'> = {};
  if (headingId !== undefined) result.headingId = headingId;
  if (headingText !== undefined) result.headingText = headingText;
  return result;
};

const emoji = (value: unknown, label: string, fallback: string): string =>
  value === undefined ? fallback : string(value, label + '的表情', 32, 0) || fallback;

const readTrail = (value: unknown, index: number): ReadingTrailItem => {
  const label = '阅读足迹第 ' + (index + 1) + ' 条';
  const item = record(value, label);
  if (typeof item.progress !== 'number' || !Number.isFinite(item.progress) || item.progress < 0 || item.progress > 1) {
    throw new Error(label + '的阅读进度应在 0～1 之间。');
  }
  return {
    ...articleFields(item, label),
    ...categoryFields(item, label),
    emoji: emoji(item.emoji, label, '📖'),
    progress: item.progress,
    at: timestamp(item.at, label + '的阅读时间'),
    ...headingFields(item, label),
  };
};

const readStar = (value: unknown, index: number, legacy = false): StarItem => {
  const label = '星愿瓶第 ' + (index + 1) + ' 条';
  const item = record(value, label);
  return {
    ...articleFields(item, label),
    ...categoryFields(item, label),
    emoji: emoji(item.emoji, label, '⭐'),
    // 旧的本地收藏可能没有时间；未知时间排在最后，不编造一段收藏历史。
    savedAt: timestamp(legacy && item.savedAt === undefined ? 0 : item.savedAt, label + '的收藏时间'),
  };
};

const readExcerpt = (value: unknown, index: number): ExcerptItem => {
  const label = '摘抄本第 ' + (index + 1) + ' 条';
  const item = record(value, label);
  const id = string(item.id, label + '的摘抄标识', 160);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(id)) {
    throw new Error(label + '的摘抄标识只能包含字母、数字、短横线和下划线。');
  }
  const { slug, title } = articleFields(item, label);
  return {
    id, slug, title,
    text: string(item.text, label + '的句子', 400, 4),
    at: timestamp(item.at, label + '的摘抄时间'),
    ...headingFields(item, label),
  };
};

const readArray = <T>(value: unknown, label: string, read: (item: unknown, index: number) => T): T[] => {
  if (!Array.isArray(value)) throw new Error(label + '应是一个列表，行李箱文件可能不完整。');
  if (value.length > MAX_IMPORT_ITEMS) throw new Error(label + '超过 ' + MAX_IMPORT_ITEMS + ' 条，请分成较小的行李箱。');
  // Array.from 也会访问稀疏数组里的空位，避免导出一个随后无法回读的 null 条目。
  return Array.from(value, read);
};

const readCollections = (value: unknown, legacy = false): DeskCollections => {
  const collections = record(value, '书桌收藏');
  return {
    trail: readArray(collections.trail, '阅读足迹', readTrail),
    stars: readArray(collections.stars, '星愿瓶', (value, index) => readStar(value, index, legacy)),
    excerpts: readArray(collections.excerpts, '摘抄本', readExcerpt),
  };
};

const checkSize = (text: string) => {
  if (new TextEncoder().encode(text).byteLength > MAX_DESK_BACKUP_BYTES) {
    throw new Error('行李箱超过 512 KiB，请选择较小的备份文件。');
  }
};

const isIsoDate = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText, hour, minute, second, zone] = match;
  if (!zone) return false;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const days = [31, year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= (days[month - 1] || 0)
    && Number(hour) < 24 && Number(minute) < 60 && Number(second) < 60
    && (zone === 'Z' || (Number(zone.slice(1, 3)) < 24 && Number(zone.slice(4, 6)) < 60))
    && Number.isFinite(Date.parse(value));
};

export const createDeskBackup = (collections: DeskCollections, now = Date.now()): string => {
  const exportedAt = new Date(timestamp(now, '导出时间')).toISOString();
  if (!isIsoDate(exportedAt)) throw new Error('导出时间无效，请检查设备的日期设置。');
  const text = JSON.stringify({ format: FORMAT, version: VERSION, exportedAt, collections: readCollections(collections, true) }, null, 2);
  checkSize(text);
  return text;
};

export const parseDeskBackup = (text: string): DeskCollections => {
  if (typeof text !== 'string') throw new Error('请选择 JSON 格式的行李箱文件。');
  checkSize(text);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch {
    throw new Error('行李箱不是有效的 JSON 文件，请选择原始导出的备份。');
  }
  const backup = record(parsed, '行李箱');
  if (backup.format !== FORMAT) throw new Error('这不是 BlackStar 书桌行李箱，请选择从书桌导出的文件。');
  if (backup.version !== VERSION) throw new Error('暂时无法打开这个版本的行李箱，请更新页面后重试。');
  if (!isIsoDate(backup.exportedAt)) throw new Error('行李箱的导出时间无效，请选择原始导出的备份。');
  return readCollections(backup.collections);
};

const mergeItems = <T>(
  current: T[],
  incoming: T[],
  capacity: number,
  key: (item: T) => string,
  time: (item: T) => number,
  update?: (current: T, incoming: T) => T | undefined,
): { items: T[]; count: DeskMergeCount } => {
  const items = [...current];
  const positions = new Map(items.map((item, index) => [key(item), index]));
  const count: DeskMergeCount = { added: 0, updated: 0, unchanged: 0, skipped: 0 };
  // 先挑最近的新记录填空位；不为腾出空位删除任何已有收藏。
  for (const item of [...incoming].sort((a, b) => time(b) - time(a))) {
    const index = positions.get(key(item));
    if (index !== undefined) {
      const next = update?.(items[index]!, item);
      if (next) {
        items[index] = next;
        count.updated += 1;
      } else count.unchanged += 1;
    } else if (items.length < capacity) {
      positions.set(key(item), items.length);
      items.push(item);
      count.added += 1;
    } else count.skipped += 1;
  }
  return { items: items.sort((a, b) => time(b) - time(a)), count };
};

export const mergeDeskBackup = (current: DeskCollections, incoming: DeskCollections): DeskMergeResult => {
  // 重新挑选白名单字段，同时确保返回值不与两侧输入共享可变对象。
  const local = readCollections(current, true);
  const imported = readCollections(incoming);
  const trail = mergeItems(local.trail, imported.trail, 24, (item) => item.slug, (item) => item.at, (existing, item) => {
    if (item.progress <= existing.progress) return undefined;
    const next = { ...existing, progress: item.progress, at: Math.max(existing.at, item.at) };
    delete next.headingId;
    delete next.headingText;
    if (item.headingId !== undefined) next.headingId = item.headingId;
    if (item.headingText !== undefined) next.headingText = item.headingText;
    return next;
  });
  const stars = mergeItems(local.stars, imported.stars, 60, (item) => item.slug, (item) => item.savedAt);
  const excerpts = mergeItems(local.excerpts, imported.excerpts, 80, (item) => item.id, (item) => item.at);
  return {
    collections: { trail: trail.items, stars: stars.items, excerpts: excerpts.items },
    summary: { trail: trail.count, stars: stars.count, excerpts: excerpts.count },
  };
};
