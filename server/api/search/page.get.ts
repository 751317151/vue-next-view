import { searchDocumentPage } from '../../utils/content-search';
import { loadSearchDocuments } from '../../utils/search-documents';
import { normalizeSearchQuery } from '../../../src/utils/search';

export default defineEventHandler(async (event) => {
  const parameters = getQuery(event);
  const query = normalizeSearchQuery(parameters.q);
  const documents = query ? await loadSearchDocuments(event) : [];
  return searchDocumentPage(documents, query, parameters);
});
