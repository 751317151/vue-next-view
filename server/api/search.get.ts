import { articleRepository } from '../repositories/article-repository';
import { listGlints } from '../repositories/glint-repository';
import { glintPath } from '../utils/glint-records';
import { toPlainText } from '../utils/article-summary';
import { searchDocuments, type SearchDocument } from '../utils/content-search';
import { normalizeSearchQuery } from '../../src/utils/search';

// Keep code identifiers searchable while removing Markdown presentation syntax.
const searchableText = (markdown: string) => toPlainText(
  markdown.replace(/```[^\n]*\n([\s\S]*?)```/g, '$1'),
);

export default defineEventHandler(async (event) => {
  const query = normalizeSearchQuery(getQuery(event).q);
  if (!query) return [];
  const [articles, glints] = await Promise.all([articleRepository.list(event), listGlints()]);
  const documents: SearchDocument[] = [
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
      url: `/article/${article.slug.split('/').map(encodeURIComponent).join('/')}`,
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
  return searchDocuments(documents, query);
});
