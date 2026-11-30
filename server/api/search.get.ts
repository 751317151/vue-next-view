import { searchDocuments } from '../utils/content-search';
import { loadSearchDocuments } from '../utils/search-documents';
import { normalizeSearchQuery } from '../../src/utils/search';

export default defineEventHandler(async (event) => {
  const query = normalizeSearchQuery(getQuery(event).q);
  if (!query) return [];
  return searchDocuments(await loadSearchDocuments(event), query);
});
