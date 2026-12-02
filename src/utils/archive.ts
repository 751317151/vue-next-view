import type { ArchiveOptions } from '../types/archive';

export const ARCHIVE_PAGE_SIZE = 18;

/** Native forms, route queries and the API all use the first repeated option. */
export const normalizeArchiveOptions = (value: unknown = {}): ArchiveOptions => {
  const options = value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
  const first = (option: unknown) => Array.isArray(option) ? option[0] : option;
  const kind = first(options.kind);
  const rawYear = first(options.year);
  const year = typeof rawYear === 'string' ? rawYear.trim() : '';
  const rawPage = first(options.page);
  const page = typeof rawPage === 'number' ? rawPage
    : typeof rawPage === 'string' && /^\d+$/.test(rawPage.trim()) ? Number(rawPage.trim()) : 1;
  return {
    kind: kind === 'article' || kind === 'glint' ? kind : 'all',
    year: /^[1-9]\d{3}$/.test(year) ? year : '',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
};

/** One canonical URL shape for filters, pagination and links shared by readers. */
export const archiveLocation = (value: ArchiveOptions) => {
  const options = normalizeArchiveOptions(value);
  const query: { kind?: 'article' | 'glint'; year?: string; page?: string } = {};
  if (options.kind !== 'all') query.kind = options.kind;
  if (options.year) query.year = options.year;
  if (options.page > 1) query.page = String(options.page);
  return { path: '/archive', query };
};
