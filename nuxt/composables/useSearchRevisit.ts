import { SEARCH_HISTORY_KEY, clearSearchHistory, readSearchHistory, rememberSearchHistory, type SearchHistoryState } from '../../src/utils/search-history';

/** Page-local refs keep readers' words out of SSR payloads and public requests. */
export const useSearchRevisit = () => {
  const terms = ref<string[]>([]);
  const ready = ref(false);
  const problem = ref<SearchHistoryState['problem']>(null);
  let writeBaseline: string[] | undefined;
  const storage = () => {
    try { return window.localStorage; } catch { return null; }
  };
  const apply = (state: SearchHistoryState) => {
    terms.value = state.terms;
    problem.value = state.problem;
    writeBaseline = state.writeBaseline;
  };
  const remember = (query: string) => {
    if (!ready.value) return;
    apply(rememberSearchHistory(storage(), terms.value, query, writeBaseline));
  };
  const clear = () => apply(clearSearchHistory(storage()));
  const sync = (event: StorageEvent) => {
    const store = storage();
    if (!store || event.storageArea !== store || (event.key !== SEARCH_HISTORY_KEY && event.key !== null)) return;
    apply(readSearchHistory(store));
  };
  onMounted(() => {
    apply(readSearchHistory(storage()));
    ready.value = true;
    window.addEventListener('storage', sync);
  });
  onBeforeUnmount(() => {
    ready.value = false;
    window.removeEventListener('storage', sync);
  });
  return { terms, ready, problem, remember, clear };
};
