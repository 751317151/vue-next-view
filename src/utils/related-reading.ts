export interface RelatedReadingContext {
  category?: string;
  tags?: readonly string[];
}

/** Shared reasons and ranking weight for the next page of a reading journey. */
export function relatedReadingAffinity(current: RelatedReadingContext, candidate: RelatedReadingContext): {
  sharedTags: string[];
  sameCategory: boolean;
  score: number;
} {
  const candidateTags = new Set((candidate.tags || [])
    .map((tag) => tag.trim().toLocaleLowerCase('zh-CN'))
    .filter(Boolean));
  const matched = new Set<string>();
  const sharedTags: string[] = [];
  for (const tag of current.tags || []) {
    const label = tag.trim();
    const key = label.toLocaleLowerCase('zh-CN');
    if (!key || matched.has(key) || !candidateTags.has(key)) continue;
    matched.add(key);
    sharedTags.push(label);
  }
  const sameCategory = Boolean(current.category && candidate.category === current.category);
  return { sharedTags, sameCategory, score: sharedTags.length * 4 + (sameCategory ? 2 : 0) };
}
