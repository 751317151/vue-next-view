export interface SubscriptionPreviewArticle {
  slug: string;
  articleTitle: string;
  summary: string;
  createTime: string;
  category?: string;
  readingMinutes: number;
}

export interface SubscriptionPreviewGlint {
  slug: string;
  title: string;
  summary: string;
  date: string;
  emoji: string;
  path: string;
}

export interface SubscriptionPreview {
  article: SubscriptionPreviewArticle | null;
  glint: SubscriptionPreviewGlint | null;
  unavailable: {
    article: boolean;
    glint: boolean;
  };
}
