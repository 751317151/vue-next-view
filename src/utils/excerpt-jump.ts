export const EXCERPT_JUMP_STORAGE_KEY = 'blackstar-excerpt-jump';
export const EXCERPT_JUMP_EVENT = 'blackstar:excerpt-jump';

export interface ExcerptJumpTarget {
  slug: string;
  headingId?: string;
  text: string;
}

const MAX_ID_LENGTH = 512;
const MAX_TEXT_LENGTH = 400;
const MAX_STORAGE_LENGTH = 8192;
const isBoundedText = (value: unknown, limit: number): value is string => typeof value === 'string'
  && value.length <= limit && value.trim().length > 0 && !/[\uD800-\uDFFF]/u.test(value);
const isIdentity = (value: unknown): value is string => isBoundedText(value, MAX_ID_LENGTH)
  && !/[\u0000-\u001F\u007F]/u.test(value);

/** Copy only the private navigation fields; old text-only hints have no identity. */
export const normalizeExcerptJump = (value: unknown): ExcerptJumpTarget | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const entry = value as Record<string, unknown>;
  if (!isIdentity(entry.slug) || !isBoundedText(entry.text, MAX_TEXT_LENGTH)) return null;
  if (entry.headingId !== undefined && !isIdentity(entry.headingId)) return null;
  return { slug: entry.slug, ...(entry.headingId === undefined ? {} : { headingId: entry.headingId }), text: entry.text };
};

export const encodeExcerptJump = (value: unknown): string | null => {
  const target = normalizeExcerptJump(value);
  return target ? JSON.stringify(target) : null;
};

export const decodeExcerptJump = (raw: string | null): ExcerptJumpTarget | null => {
  if (!raw || raw.length > MAX_STORAGE_LENGTH) return null;
  try { return normalizeExcerptJump(JSON.parse(raw)); }
  catch { return null; }
};

/** route.path only: decode once so encoded slashes, hashes and Unicode stay literal. */
export const excerptJumpMatchesPath = (target: ExcerptJumpTarget, path: string): boolean => {
  const match = /^\/article\/([^/?#]+)\/?$/u.exec(path);
  if (!match) return false;
  try { return decodeURIComponent(match[1]!) === target.slug; }
  catch { return false; }
};

export const isExcerptJumpActivation = (event: MouseEvent): boolean => event.button === 0
  && !event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
