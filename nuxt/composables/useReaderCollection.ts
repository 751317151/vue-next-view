export type ReaderStorageIssue = '' | 'changed' | 'unreadable';
export type ReaderSyncResult = 'idle' | 'unchanged' | 'updated' | Exclude<ReaderStorageIssue, ''>;

/** Shared persistence for the three private desk drawers. Never merges snapshots. */
export const useReaderCollection = <T>(options: {
  stateKey: string; storageKey: string; limit: number; filter: (entries: unknown[]) => T[];
}) => {
  const items = useState<T[]>(options.stateKey, () => []);
  const ready = useState<boolean>(`${options.stateKey}-ready`, () => false);
  const persisted = useState<boolean>(`${options.stateKey}-persisted`, () => true);
  const baseline = useState<string | null | undefined>(`${options.stateKey}-storage-baseline`, () => undefined);
  const syncIssue = useState<ReaderStorageIssue>(`${options.stateKey}-sync-issue`, () => '');
  const received = useState<number>(`${options.stateKey}-received`, () => 0);
  const isBrowser = () => typeof window !== 'undefined';

  function parse(raw: string | null, strict = false) {
    const value: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(value)) throw new Error('Unreadable drawer');
    const valid = options.filter(value);
    // Initial hydration keeps legacy filtering. An incoming damaged snapshot
    // must never erase a known readable session by filtering down to nothing.
    if (strict && valid.length !== value.length) throw new Error('Damaged drawer');
    return valid.slice(0, options.limit);
  }

  function hydrate() {
    if (ready.value || !isBrowser()) return;
    try {
      const raw = window.localStorage.getItem(options.storageKey);
      items.value = parse(raw);
      baseline.value = raw;
      persisted.value = true;
      syncIssue.value = '';
    } catch {
      items.value = [];
      baseline.value = undefined;
      persisted.value = false;
      syncIssue.value = 'unreadable';
    }
    ready.value = true;
  }

  function storageStatus(): 'unchanged' | 'changed' | 'unreadable' {
    if (!isBrowser()) return 'unreadable';
    hydrate();
    if (baseline.value === undefined) return 'unreadable';
    try { return window.localStorage.getItem(options.storageKey) === baseline.value ? 'unchanged' : 'changed'; }
    catch { return 'unreadable'; }
  }

  function write(entries: T[]): boolean {
    if (!isBrowser()) return false;
    if (baseline.value === undefined) { syncIssue.value = 'unreadable'; return false; }
    let storage: Storage;
    try {
      storage = window.localStorage;
      if (storage.getItem(options.storageKey) !== baseline.value) {
        syncIssue.value = 'changed';
        return false;
      }
    } catch { syncIssue.value = 'unreadable'; return false; }
    try {
      const raw = JSON.stringify(entries);
      storage.setItem(options.storageKey, raw);
      baseline.value = raw;
      syncIssue.value = '';
      return true;
    } catch {
      // Quota failures retain the known baseline and every local change.
      syncIssue.value = '';
      return false;
    }
  }

  function replace(entries: T[]): boolean {
    if (!isBrowser()) return false;
    hydrate();
    items.value = entries.slice(0, options.limit).map((item) => ({ ...item }));
    persisted.value = write(items.value);
    return persisted.value;
  }

  function syncFromStorage(): ReaderSyncResult {
    if (!isBrowser() || !ready.value) return 'idle';
    // Recovering storage access cannot grant permission to replace unread data.
    if (baseline.value === undefined) { syncIssue.value = 'unreadable'; return 'unreadable'; }
    try {
      // Read current disk, never StorageEvent.newValue: events can arrive late.
      const raw = window.localStorage.getItem(options.storageKey);
      if (raw === baseline.value) { syncIssue.value = ''; return 'unchanged'; }
      if (!persisted.value) { syncIssue.value = 'changed'; return 'changed'; }
      const next = parse(raw, true);
      items.value = next;
      baseline.value = raw;
      syncIssue.value = '';
      received.value++;
      return 'updated';
    } catch { syncIssue.value = 'unreadable'; return 'unreadable'; }
  }

  return { items, ready, persisted, syncIssue, received, hydrate, storageStatus, write, replace, syncFromStorage };
};
