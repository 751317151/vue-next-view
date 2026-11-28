/** Compact or short viewports keep reading tools in one header pocket.
 * The layout owns the media-query listener; tools share only request-scoped
 * Nuxt state, so moving their DOM never duplicates local collections. */
export const COMPACT_READING_QUERY = '(max-width: 1180px), (max-height: 600px)';

export const useReadingPocket = () => ({
  compact: useState<boolean>('reading-pocket-compact', () => false),
  open: useState<boolean>('reading-pocket-open', () => false),
  restoreFocus: useState<boolean>('reading-pocket-return-focus', () => true),
});
