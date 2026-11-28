import type { ArticleRevision } from '../../src/utils/article-revisions';
export type { PublicArticleListItem } from '../../src/types/article';

export interface PublicArticle {
  id: number;
  slug: string;
  articleTitle: string;
  articleContent: string;
  articleCover: string;
  content?: string;
  contentHtml?: string;
  recommendations?: Array<Pick<PublicArticle, 'id' | 'slug' | 'articleTitle' | 'articleCover' | 'createTime' | 'updateTime' | 'category' | 'summary' | 'tags'>>;
  /** 相邻文章，用于文章页的上一篇 / 下一篇。 */
  neighbours?: {
    previous?: Pick<PublicArticle, 'id' | 'slug' | 'articleTitle' | 'articleCover' | 'createTime' | 'category'> | null;
    next?: Pick<PublicArticle, 'id' | 'slug' | 'articleTitle' | 'articleCover' | 'createTime' | 'category'> | null;
  };
  createTime: string;
  updateTime?: string;
  category?: string;
  tags?: string[];
  /** 一句话摘要，来自 frontmatter 的 summary/description，缺省时由正文首段提取。 */
  summary?: string;
  /** 作者公开记录的修订说明，按日期从新到旧排列。 */
  revisions?: ArticleRevision[];
}

export interface PublicCategory {
  id: number;
  slug: string;
  categoryName: string;
  articleCount?: number;
  description?: string;
}

export interface PublicTag {
  id: number;
  slug: string;
  tagName: string;
  articleCount?: number;
}

export type { PublicSearchResult } from '../../src/types/search';

/** 微光：比文章更轻的日常记录，必须能一眼读完。 */
export interface PublicGlint {
  id: number;
  slug: string;
  title: string;
  body: string;
  summary: string;
  text: string;
  html: string;
  date: string;
  emoji: string;
  /** API 生成的唯一详情页地址。 */
  path?: string;
}
