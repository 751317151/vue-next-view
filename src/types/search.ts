export type SearchKind = 'article' | 'glint';
export type SearchMatchField = 'title' | 'tags' | 'category' | 'summary' | 'content';

/** The same small, public search contract serves the page and the star compass. */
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
