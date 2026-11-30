import type { ArticleRevision } from '../../src/utils/article-revisions';

export interface PublicArticleRecord {
  id: number;
  slug: string;
  articleTitle: string;
  articleContent: string;
  articleCover: string;
  createTime: string;
  category?: string;
  tags?: string[];
  content?: string;
  contentHtml?: string;
  updateTime?: string;
  /** 一句话摘要。frontmatter 里写 `description` 或 `summary` 时填入，缺省则按正文自动提取。 */
  summary?: string;
  /** 作者明确记录的内容修订；缺省时表示这篇文章没有公开变更说明。 */
  revisions?: ArticleRevision[];
  recommendations?: PublicArticleSummary[];
  /** 文章页的上一篇 / 下一篇；详情接口按发布时间算好再返回。 */
  neighbours?: {
    previous: PublicArticleSummary | null;
    next: PublicArticleSummary | null;
  };
}

export type PublicArticleSummary = Omit<PublicArticleRecord, 'articleContent' | 'recommendations' | 'neighbours' | 'revisions'>;
