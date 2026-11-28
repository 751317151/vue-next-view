import { listContentArticles } from '../utils/content-articles';
import { publicArticles, type PublicArticleRecord } from '../utils/public-articles';
import { renderMarkdown } from '../utils/markdown';
import { articleSummary } from '../utils/article-summary';
import { listD1Articles } from './d1-article-store';

export interface ArticleRepository {
  list(event?: { context?: Record<string, unknown> }): Promise<PublicArticleRecord[]>;
  findBySlugOrId(value: string, event?: { context?: Record<string, unknown> }): Promise<PublicArticleRecord | undefined>;
}

const requestArticles = new WeakMap<object, Promise<PublicArticleRecord[]>>();

/**
 * Reads published articles from D1 when the production content binding exists.
 * Local Markdown assets serve as the no-database source; seeded records remain
 * a final fallback for fresh clones with no article files.
 *
 * `summary` 在这里统一补上：frontmatter 写了就用写的，没写就从正文首段提取。
 * 放在仓库层是为了让列表、详情、RSS、llms.txt 读到同一份摘要，
 * 避免每个出口各截一次、截出来的口径还不一样。
 */
export const articleRepository: ArticleRepository = {
  list(event) {
    if (event) {
      const cached = requestArticles.get(event);
      if (cached) return cached;
      const pending = loadArticles(event);
      requestArticles.set(event, pending);
      void pending.catch(() => requestArticles.delete(event));
      return pending;
    }
    return loadArticles(event);
  },
  async findBySlugOrId(value, event) {
    const articles = await this.list(event);
    return articles.find((article) => article.slug === value || String(article.id) === value);
  },
};

const loadArticles = async (event?: { context?: Record<string, unknown> }) => {
    const databaseArticles = await listD1Articles(event);
    const contentArticles = databaseArticles ?? await listContentArticles();
    const source = databaseArticles === null && contentArticles.length === 0
      ? publicArticles().map((article) => ({
        ...article,
        content: article.articleContent,
        contentHtml: renderMarkdown(article.articleContent),
      }))
      : contentArticles;
  return source.map((article) => ({ ...article, summary: articleSummary(article) }));
};
