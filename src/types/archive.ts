export type ArchiveKind = 'all' | 'article' | 'glint';

export interface ArchiveOptions {
  kind: ArchiveKind;
  year: string;
  page: number;
}

/** A bounded public clue; full bodies and detail-only fields never leave this API. */
export interface ArchiveEntry {
  key: string;
  kind: 'article' | 'glint';
  id: number;
  slug: string;
  title: string;
  date: string;
  summary: string;
  path: string;
  category: string;
  minutes: number;
  emoji: string;
}

export interface PublicArchivePage {
  items: ArchiveEntry[];
  counts: { all: number; article: number; glint: number };
  years: Array<{ year: string; count: number }>;
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  options: ArchiveOptions;
}
