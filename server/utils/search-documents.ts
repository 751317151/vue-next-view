import { articleRepository } from '../repositories/article-repository';
import { listGlints } from '../repositories/glint-repository';
import { glintPath } from './glint-records';
import { toPlainText } from './article-summary';
import type { SearchDocument } from './content-search';

// Keep code identifiers searchable while removing Markdown presentation syntax.
const searchableText = (markdown: string) => toPlainText(
  markdown.replace(/```[^\n]*\n([\s\S]*?)```/g, '$1'),
);

/** Both search contracts read the repositories' same public-content boundary. */
export const loadSearchDocuments = async (event?: { context?: Record<string, unknown> }): Promise<SearchDocument[]> => {
  const [articles, glints] = await Promise.all([articleRepository.list(event), listGlints()]);
  return [
    ...articles.map((article): SearchDocument => ({
      id: article.id,
      slug: article.slug,
      title: article.articleTitle,
      text: searchableText(article.content || article.articleContent),
      summary: article.summary || '',
      category: article.category,
      tags: article.tags,
      date: article.createTime,
      kind: 'article',
      url: '/article/' + article.slug.split('/').map(encodeURIComponent).join('/'),
    })),
    ...glints.map((glint): SearchDocument => ({
      id: glint.id,
      slug: glint.slug,
      title: glint.title,
      text: glint.text,
      summary: glint.summary,
      date: glint.date,
      kind: 'glint',
      url: glintPath(glint.slug),
      emoji: glint.emoji,
    })),
  ];
};
