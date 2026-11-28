export interface RelatedArticleInput {
  id: number;
  slug: string;
  articleTitle: string;
  articleCover: string;
  createTime: string;
  updateTime?: string;
  category?: string;
  tags?: string[];
  summary?: string;
}

/**
 * Rank related reading by overlapping tags, with category and recency as
 * tie-breakers. A tag match says more about the question a reader is chasing
 * than a broad category, but a shared category still helps when tags are sparse.
 */
export const rankRelatedArticles = <T extends RelatedArticleInput>(
  current: T,
  candidates: T[],
  limit = 4,
): T[] => {
  const tags = new Set((current.tags || []).map((tag) => tag.trim().toLocaleLowerCase('zh-CN')));
  return candidates
    .filter((candidate) => candidate.id !== current.id && candidate.slug !== current.slug)
    .map((candidate) => {
      const candidateTags = new Set((candidate.tags || []).map((tag) => tag.trim().toLocaleLowerCase('zh-CN')));
      let overlap = 0;
      for (const tag of tags) if (candidateTags.has(tag)) overlap += 1;
      const sameCategory = Boolean(current.category && candidate.category === current.category);
      return {
        candidate,
        overlap,
        sameCategory,
        score: overlap * 4 + (sameCategory ? 2 : 0),
      };
    })
    .sort((left, right) => right.score - left.score
      || right.candidate.createTime.localeCompare(left.candidate.createTime)
      || left.candidate.slug.localeCompare(right.candidate.slug))
    .slice(0, Math.max(0, limit))
    .map(({ candidate }) => candidate);
};

/** Keep API responses small while carrying enough context for the cards. */
export const relatedArticleSummary = (article: RelatedArticleInput) => ({
  id: article.id,
  slug: article.slug,
  articleTitle: article.articleTitle,
  articleCover: article.articleCover,
  createTime: article.createTime,
  updateTime: article.updateTime,
  category: article.category,
  tags: article.tags,
  summary: article.summary,
});