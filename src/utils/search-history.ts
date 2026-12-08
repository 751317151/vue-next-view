import { normalizeSearchQuery } from './search.ts';

export const SEARCH_HISTORY_KEY = 'blackstar-search-history';
export const MAX_RECENT_SEARCHES = 5;
const MAX_STORAGE_LENGTH = 32_768;

export interface SearchHistoryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
export interface SearchHistoryState {
  terms: string[];
  problem: 'read' | 'write' | 'clear' | null;
  /** Last readable disk snapshot when a write failed; never serialized. */
  writeBaseline?: string[];
}

/** Storage is untrusted. Keep the first (newest) spelling of each search. */
export const normalizeSearchHistory = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  const terms: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const term = normalizeSearchQuery(entry);
    const key = term.toLowerCase();
    if (!term || seen.has(key)) continue;
    terms.push(term);
    seen.add(key);
    if (terms.length === MAX_RECENT_SEARCHES) break;
  }
  return terms;
};

export const parseSearchHistory = (raw: string | null): string[] => {
  if (!raw || raw.length > MAX_STORAGE_LENGTH) return [];
  try { return normalizeSearchHistory(JSON.parse(raw)); }
  catch { return []; }
};

export const readSearchHistory = (storage: SearchHistoryStorage | null): SearchHistoryState => {
  try {
    if (storage) return { terms: parseSearchHistory(storage.getItem(SEARCH_HISTORY_KEY)), problem: null };
  } catch { /* A blocked browser store must not block the public search. */ }
  return { terms: [], problem: 'read' };
};

export const rememberSearchHistory = (storage: SearchHistoryStorage | null, session: readonly string[], query: unknown, previousWriteBaseline?: readonly string[]): SearchHistoryState => {
  const latest = readSearchHistory(storage);
  const term = typeof query === 'string' ? normalizeSearchQuery(query) : '';
  if (!term) return latest.problem ? { terms: normalizeSearchHistory(session), problem: latest.problem } : latest;
  // Keep failed writes in this page only while disk still matches what we read
  // before that failure. A later tab clear/change must win over the stale page.
  const unchangedAfterFailedWrite = previousWriteBaseline !== undefined
    && latest.terms.length === previousWriteBaseline.length
    && latest.terms.every((entry, index) => entry === previousWriteBaseline[index]);
  const terms = normalizeSearchHistory([term, ...(latest.problem || unchangedAfterFailedWrite ? session : latest.terms)]);
  if (!storage || latest.problem) return { terms, problem: 'write' };
  try {
    storage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(terms));
    return { terms, problem: null };
  } catch { return { terms, problem: 'write', writeBaseline: latest.terms }; }
};

export const clearSearchHistory = (storage: SearchHistoryStorage | null): SearchHistoryState => {
  try {
    if (storage) {
      storage.removeItem(SEARCH_HISTORY_KEY);
      return { terms: [], problem: null };
    }
  } catch { /* Keep an explicit retry instead of claiming that disk was cleared. */ }
  return { terms: [], problem: 'clear' };
};
