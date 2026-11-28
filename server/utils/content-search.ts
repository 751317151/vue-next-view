import type { PublicSearchResult, SearchKind, SearchMatchField } from '../../src/types/search.ts';
import { normalizeSearchQuery, searchTokens } from '../../src/utils/search.ts';

export interface SearchDocument {
  id: number;
  slug: string;
  title: string;
  text: string;
  summary: string;
  category?: string;
  tags?: string[];
  date: string;
  kind: SearchKind;
  url: string;
  emoji?: string;
}

/** A bounded context window keeps even a match at the end of a long post useful. */
export const searchExcerpt = (source: string, tokens: string[], maxLength = 150): string => {
  const text = source.replace(/\s+/g, ' ').trim();
  const characters = Array.from(text);
  if (characters.length <= maxLength) return text;
  const lower = text.toLowerCase();
  const positions = tokens.map((token) => lower.indexOf(token)).filter((index) => index >= 0);
  const first = positions.length ? Math.min(...positions) : 0;
  const hit = Array.from(text.slice(0, first)).length;
  const budget = Math.max(1, maxLength - 2);
  const start = Math.min(Math.max(0, hit - 32), Math.max(0, characters.length - budget));
  const end = start + budget;
  return `${start ? '…' : ''}${characters.slice(start, end).join('')}${end < characters.length ? '…' : ''}`;
};

/** AND across fields, weighted by field, with a stable order for shared URLs. */
export const searchDocuments = (documents: SearchDocument[], query: string): PublicSearchResult[] => {
  const phrase = normalizeSearchQuery(query).toLowerCase();
  const tokens = searchTokens(phrase);
  if (!tokens.length) return [];

  return documents.flatMap((document) => {
    const fields: Array<{ name: SearchMatchField; text: string; weight: number }> = [
      { name: 'title', text: document.title.toLowerCase(), weight: 40 },
      { name: 'tags', text: (document.tags || []).join(' ').toLowerCase(), weight: 25 },
      { name: 'category', text: (document.category || '').toLowerCase(), weight: 20 },
      { name: 'summary', text: document.summary.toLowerCase(), weight: 15 },
      { name: 'content', text: document.text.toLowerCase(), weight: 5 },
    ];
    if (!tokens.every((token) => fields.some((field) => field.text.includes(token)))) return [];

    const titleBonus = fields[0]!.text.includes(phrase) ? 120 : 0;
    const score = titleBonus + fields.reduce((sum, field) => (
      sum + tokens.filter((token) => field.text.includes(token)).length * field.weight
    ), 0);
    const matchField = fields.find((field) => tokens.some((token) => field.text.includes(token)))!.name;
    // Prefer a real editorial paragraph when it contains every query token.
    // When tokens meet across different fields, show the most useful complete
    // clue that contains them all (such as both tags) instead of a half-match.
    const contentExcerpt = [document.summary, document.text].find((source) => {
      const lower = source.toLowerCase();
      return tokens.every((token) => lower.includes(token));
    });
    const metadataExcerpt = [document.tags?.join(' · ') || '', document.category || '', document.title].find((source) => {
      const lower = source.toLowerCase();
      return tokens.every((token) => lower.includes(token));
    });
    const excerptSource = contentExcerpt || metadataExcerpt || document.summary || document.text;

    const result: PublicSearchResult = {
      id: document.id,
      slug: document.slug,
      articleTitle: document.title,
      articleContent: searchExcerpt(excerptSource, tokens),
      summary: searchExcerpt(document.summary, tokens),
      category: document.category,
      createTime: document.date,
      kind: document.kind,
      url: document.url,
      emoji: document.emoji,
      matchField,
    };
    return [{ result, score }];
  })
    .sort((left, right) => right.score - left.score
      || right.result.createTime.localeCompare(left.result.createTime)
      || left.result.url.localeCompare(right.result.url))
    .slice(0, 40)
    .map(({ result }) => result);
};
