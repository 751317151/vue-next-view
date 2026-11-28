/** Public collection data. Full Markdown and rendered HTML belong to details. */
export interface PublicArticleListItem {
  id: number;
  slug: string;
  articleTitle: string;
  articleCover: string;
  createTime: string;
  updateTime: string;
  category?: string;
  tags?: string[];
  /** The same bounded editorial summary used by the article and feeds. */
  summary: string;
  /** Bounded plain-text fallback, including code text or image alt text. */
  excerpt: string;
  /** Non-whitespace Markdown UTF-16 length, matching the reading estimate. */
  wordCount: number;
  readingMinutes: number;
}
