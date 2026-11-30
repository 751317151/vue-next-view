import type { PublicSearchPage, PublicSearchResult, SearchKind, SearchMatchField, SearchOptions } from '../../src/types/search.ts';
import { normalizeSearchOptions, normalizeSearchQuery, SEARCH_PAGE_SIZE, searchTokens } from '../../src/utils/search.ts';

export interface SearchDocument {
  id: number;
  slug: string;
  title: string;
  text: string;
  summary: string;
  category?: string;
  tags?: string[];
  date: string;
  kind: SearchKind;
  url: string;
  emoji?: string;
}

/** A bounded context window keeps even a match at the end of a long post useful. */
export const searchExcerpt = (source: string, tokens: string[], maxLength = 150): string => {
  const text = source.replace(/\s+/g, ' ').trim();
  const characters = Array.from(text);
  if (characters.length <= maxLength) return text;
  const lower = text.toLowerCase();
  const positions = tokens.map((token) => lower.indexOf(token)).filter((index) => index >= 0);
  const first = positions.length ? Math.min(...positions) : 0;
  const hit = Array.from(text.slice(0, first)).length;
  const budget = Math.max(1, maxLength - 2);
  const start = Math.min(Math.max(0, hit - 32), Math.max(0, characters.length - budget));
  const end = start + budget;
  return `${start ? '…' : ''}${characters.slice(start, end).join('')}${end < characters.length ? '…' : ''}`;
};

interface SearchMatch {
  document: SearchDocument;
  score: number;
  matchField: SearchMatchField;
}

/** Score the complete publication before applying any kind, order or page. */
const matchingDocuments = (documents: SearchDocument[], query: string) => {
  const phrase = normalizeSearchQuery(query).toLowerCase();
  const tokens = searchTokens(phrase);
  if (!tokens.length) return { matches: [] as SearchMatch[], tokens };

  const matches: SearchMatch[] = documents.flatMap((document) => {
    const fields: Array<{ name: SearchMatchField; text: string; weight: number }> = [
      { name: 'title', text: document.title.toLowerCase(), weight: 40 },
      { name: 'tags', text: (document.tags || []).join(' ').toLowerCase(), weight: 25 },
      { name: 'category', text: (document.category || '').toLowerCase(), weight: 20 },
      { name: 'summary', text: document.summary.toLowerCase(), weight: 15 },
      { name: 'content', text: document.text.toLowerCase(), weight: 5 },
    ];
    if (!tokens.every((token) => fields.some((field) => field.text.includes(token)))) return [];

    const titleBonus = fields[0]!.text.includes(phrase) ? 120 : 0;
    const score = titleBonus + fields.reduce((sum, field) => (
      sum + tokens.filter((token) => field.text.includes(token)).length * field.weight
    ), 0);
    const matchField = fields.find((field) => tokens.some((token) => field.text.includes(token)))!.name;
    return [{ document, score, matchField }];
  });
  return { matches, tokens };
};

/** Build snippets only for the bounded results actually being returned. */
const publicResult = ({ document, matchField }: SearchMatch, tokens: string[]): PublicSearchResult => {
  // Prefer a real editorial paragraph when it contains every query token.
  // When tokens meet across different fields, show the most useful complete
  // clue that contains them all (such as both tags) instead of a half-match.
  const contentExcerpt = [document.summary, document.text].find((source) => {
    const lower = source.toLowerCase();
    return tokens.every((token) => lower.includes(token));
  });
  const metadataExcerpt = [document.tags?.join(' · ') || '', document.category || '', document.title].find((source) => {
    const lower = source.toLowerCase();
    return tokens.every((token) => lower.includes(token));
  });
  const excerptSource = contentExcerpt || metadataExcerpt || document.summary || document.text;

  return {
    id: document.id,
    slug: document.slug,
    articleTitle: document.title,
    articleContent: searchExcerpt(excerptSource, tokens),
    summary: searchExcerpt(document.summary, tokens),
    category: document.category,
    createTime: document.date,
    kind: document.kind,
    url: document.url,
    emoji: document.emoji,
    matchField,
  };
};

const compareMatches = (sort: SearchOptions['sort']) => (left: SearchMatch, right: SearchMatch) => (
  (sort === 'relevance' ? right.score - left.score : 0)
  || right.document.date.localeCompare(left.document.date)
  || left.document.url.localeCompare(right.document.url)
);

/** The compass keeps its original bounded, relevance-ranked array contract. */
export const searchDocuments = (documents: SearchDocument[], query: string): PublicSearchResult[] => {
  const { matches, tokens } = matchingDocuments(documents, query);
  return matches.sort(compareMatches('relevance'))
    .slice(0, 40)
    .map((match) => publicResult(match, tokens));
};

/** Filter and sort the full match set, then return one bounded public page. */
export const searchDocumentPage = (
  documents: SearchDocument[],
  query: string,
  parameters: { kind?: unknown; sort?: unknown; page?: unknown } = {},
): PublicSearchPage => {
  const options = normalizeSearchOptions(parameters);
  const { matches, tokens } = matchingDocuments(documents, query);
  const counts = { all: matches.length, article: 0, glint: 0 };
  for (const match of matches) counts[match.document.kind] += 1;
  const filtered = matches.filter((match) => options.kind === 'all' || match.document.kind === options.kind);
  const total = filtered.length;
  const totalPages = Math.ceil(total / SEARCH_PAGE_SIZE);
  const page = Math.min(options.page, totalPages || 1);
  const offset = (page - 1) * SEARCH_PAGE_SIZE;
  const items = filtered.sort(compareMatches(options.sort))
    .slice(offset, offset + SEARCH_PAGE_SIZE)
    .map((match) => publicResult(match, tokens));
  return { items, counts, total, page, pageSize: SEARCH_PAGE_SIZE, totalPages };
};
