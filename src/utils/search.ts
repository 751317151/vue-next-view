import type { SearchOptions } from '../types/search.ts';

export const MAX_SEARCH_LENGTH = 120;
export const SEARCH_PAGE_SIZE = 12;

/** URL forms and API calls use the first repeated option, just as q does. */
export const normalizeSearchOptions = (value: { kind?: unknown; sort?: unknown; page?: unknown } = {}): SearchOptions => {
  const first = (option: unknown) => Array.isArray(option) ? option[0] : option;
  const kind = first(value.kind);
  const sort = first(value.sort);
  const rawPage = first(value.page);
  const page = typeof rawPage === 'number' ? rawPage
    : typeof rawPage === 'string' && /^\d+$/.test(rawPage.trim()) ? Number(rawPage.trim()) : 1;
  return {
    kind: kind === 'article' || kind === 'glint' ? kind : 'all',
    sort: sort === 'recent' ? 'recent' : 'relevance',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  };
};

/** Repeated query parameters use the first value, just like the search form. */
export const normalizeSearchQuery = (value: unknown): string => {
  const first = Array.isArray(value) ? value[0] : value;
  if (typeof first !== 'string') return '';
  return Array.from(first.trim().replace(/\s+/g, ' ')).slice(0, MAX_SEARCH_LENGTH).join('');
};

export const searchTokens = (value: string): string[] => (
  [...new Set(normalizeSearchQuery(value).toLowerCase().split(' ').filter(Boolean))]
);

export interface SearchTextPart {
  text: string;
  matched: boolean;
}

/** Literal matching keeps punctuation safe; Vue renders every part as text. */
export const splitSearchHighlights = (text: string, query: string): SearchTextPart[] => {
  const tokens = searchTokens(query).sort((left, right) => right.length - left.length);
  if (!tokens.length || !text) return [{ text, matched: false }];
  const escaped = tokens.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(escaped.join('|'), 'giu');
  const parts: SearchTextPart[] = [];
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index!;
    if (start > cursor) parts.push({ text: text.slice(cursor, start), matched: false });
    parts.push({ text: match[0], matched: true });
    cursor = start + match[0].length;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), matched: false });
  return parts;
};
