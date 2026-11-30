export type SearchKind = 'article' | 'glint';
export type SearchMatchField = 'title' | 'tags' | 'category' | 'summary' | 'content';

export interface SearchOptions {
  kind: 'all' | SearchKind;
  sort: 'relevance' | 'recent';
  page: number;
}

/** Complete match counts with a bounded, shareable page of public clues. */
export interface PublicSearchPage {
  items: PublicSearchResult[];
  counts: { all: number; article: number; glint: number };
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** A small public clue used by paged results and the star compass. */
export interface PublicSearchResult {
  id: number;
  slug: string;
  articleTitle: string;
  /** A plain-text window around a match, never the entire article body. */
  articleContent: string;
  summary: string;
  category?: string;
  createTime: string;
  kind: SearchKind;
  url: string;
  emoji?: string;
  matchField: SearchMatchField;
}
