import type { PublicArticleListItem } from './article';

export type ExploreMood = 'all' | 'quiet' | 'curious' | 'brave';

export interface ExploreOptions {
  mood: ExploreMood;
  category: string;
  year: string;
  page: number;
}

export interface ExploreFacets {
  moods: Array<{ mood: ExploreMood; count: number }>;
  categories: Array<{ name: string; count: number }>;
  years: Array<{ year: string; count: number }>;
}

/** A bounded sheet of public stars, never complete article bodies. */
export interface PublicExplorePage {
  items: PublicArticleListItem[];
  total: number;
  totalAll: number;
  page: number;
  pageSize: number;
  totalPages: number;
  options: ExploreOptions;
  facets: ExploreFacets;
  selectedStar: string;
}

/** The draw uses the entire filtered publication, independently of its page. */
export interface PublicExploreDraw {
  item: PublicArticleListItem | null;
  total: number;
  options: ExploreOptions;
}
