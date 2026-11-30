/** Resolve a raw location.hash to a public glint with exactly one decoding pass. */
export const linkedGlintSlug = (hash: string, glints: ReadonlyArray<{ slug: string }>): string => {
  if (!hash.startsWith('#') || hash.length === 1) return '';
  let slug: string;
  try {
    slug = decodeURIComponent(hash.slice(1));
  } catch {
    return '';
  }
  return glints.some((glint) => glint.slug === slug) ? slug : '';
};
