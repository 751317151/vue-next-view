/** Only the public metadata needed to draw the creation timeline. */
export interface GrowthArticle {
  id: number;
  slug: string;
  articleTitle: string;
  createTime: string;
  category?: string;
  wordCount: number;
}

export interface GrowthGlint {
  id: number;
  slug: string;
  title: string;
  date: string;
  emoji: string;
  path: string;
}

export interface PublicGrowthSnapshot {
  /** UTC instant when this complete snapshot was read, including prerendering. */
  capturedAt: string;
  articles: GrowthArticle[];
  glints: GrowthGlint[];
}
