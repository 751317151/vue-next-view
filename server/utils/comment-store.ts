import { createDeleteToken, getMessageDb, sha256Hex, type D1Database } from './d1';

export interface PublicComment {
  id: string;
  articleSlug: string;
  parentId: string | null;
  /** Whether this record is a real root that can receive one-level replies. */
  canReply: boolean;
  name: string;
  text: string;
  createdAt: string;
  likeCount: number;
}
export interface CommentListResult { comments: PublicComment[]; shared: boolean; nextCursor: string | null; }
export interface CreateCommentInput { articleSlug: unknown; name?: unknown; text?: unknown; parentId?: unknown; }
export interface CreatedComment { comment: PublicComment; deleteToken: string; }
export class CommentValidationError extends Error {}
export class CommentRateLimitError extends Error {}

const MAX_SLUG_LENGTH = 160;
const MAX_NAME_LENGTH = 28;
const MAX_TEXT_LENGTH = 800;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;
const RATE_LIMIT_PER_HOUR = 12;
const ANONYMOUS_NAME = '匿名旅人';

const clean = (value: string, maxLength: number): string => value
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
  .replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, maxLength);

const normalizeSlug = (value: unknown) => {
  if (typeof value !== 'string') throw new CommentValidationError('缺少文章地址');
  const slug = clean(value, MAX_SLUG_LENGTH);
  if (!slug || /[\s/]/.test(slug)) throw new CommentValidationError('文章地址不正确');
  return slug;
};
const normalizeName = (value: unknown) => typeof value === 'string' ? clean(value, MAX_NAME_LENGTH) || ANONYMOUS_NAME : ANONYMOUS_NAME;
const normalizeText = (value: unknown) => {
  if (typeof value !== 'string') throw new CommentValidationError('评论内容不能为空');
  const text = clean(value, MAX_TEXT_LENGTH);
  if (!text) throw new CommentValidationError('评论内容不能为空');
  return text;
};
const normalizeParentId = (value: unknown) => {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || !/^[a-z0-9-]{6,80}$/i.test(value)) throw new CommentValidationError('回复对象不正确');
  return value;
};
const rowToPublic = (row: Record<string, unknown>): PublicComment => ({
  id: String(row.id ?? ''), articleSlug: String(row.article_slug ?? ''),
  parentId: row.parent_id == null ? null : String(row.parent_id), name: String(row.name ?? ANONYMOUS_NAME),
  canReply: row.parent_id == null,
  text: String(row.text ?? ''), createdAt: String(row.created_at ?? new Date().toISOString()),
  likeCount: Math.max(0, Number(row.like_count ?? 0)),
});

type CommentCursor = { createdAt: string; id: string };
const encodeCursor = (articleSlug: string, comment: PublicComment) => {
  const bytes = new TextEncoder().encode(JSON.stringify([1, articleSlug, comment.createdAt, comment.id]));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const decodeCursor = (value: unknown, articleSlug: string): CommentCursor | null => {
  if (value === undefined || value === null) return null;
  try {
    if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,1024}$/.test(value)) throw new Error();
    const raw = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
    if (btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== value) throw new Error();
    const data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(raw, (character) => character.charCodeAt(0))));
    if (!Array.isArray(data) || data.length !== 4 || data[0] !== 1 || data[1] !== articleSlug
      || typeof data[2] !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(data[2])
      || !Number.isFinite(Date.parse(data[2])) || new Date(data[2]).toISOString() !== data[2]
      || typeof data[3] !== 'string' || !/^[a-z0-9-]{6,80}$/i.test(data[3])) throw new Error();
    return { createdAt: data[2], id: data[3] };
  } catch { throw new CommentValidationError('翻页位置不正确，请重新打开评论区'); }
};
const compareComments = (left: PublicComment, right: PublicComment) => {
  const a = left.createdAt + '\0' + left.id; const b = right.createdAt + '\0' + right.id;
  return a < b ? -1 : a > b ? 1 : 0;
};

const listComments = async (db: D1Database, articleSlug: string, limit: number, before: CommentCursor | null): Promise<CommentListResult> => {
  // One SQLite snapshot returns the bounded page and its root context. Reading
  // roots separately could lose the parent between the two SELECT statements.
  // CROSS JOIN fixes the small selected page as the outer loop, so each root
  // uses its primary-key lookup instead of scanning the whole discussion.
  const columns = 'id, article_slug, parent_id, name, text, created_at, like_count';
  const rootColumns = columns.split(', ').map((column) => 'root.' + column).join(', ');
  const boundary = before ? ' AND (created_at, id) < (?, ?)' : '';
  const values: unknown[] = before ? [articleSlug, before.createdAt, before.id, limit + 1, limit, articleSlug] : [articleSlug, limit + 1, limit, articleSlug];
  const result = await db.prepare(`WITH page AS (
    SELECT ${columns} FROM article_comments
    WHERE article_slug = ? AND status = 'visible'${boundary}
    ORDER BY created_at DESC, id DESC LIMIT ?
  ), selected AS (SELECT * FROM page ORDER BY created_at DESC, id DESC LIMIT ?)
  SELECT ${columns}, 0 AS is_context FROM page
  UNION ALL
  SELECT DISTINCT ${rootColumns}, 1 AS is_context FROM selected AS reply
  CROSS JOIN article_comments AS root ON root.id = reply.parent_id
  WHERE root.article_slug = ? AND root.status = 'visible' AND root.parent_id IS NULL
    AND root.id NOT IN (SELECT id FROM selected)`).bind(...values).all<Record<string, unknown>>();
  if (!result.success) throw new Error('COMMENT_READ_FAILED');
  const rows = result.results ?? [];
  const page = rows.filter((row) => Number(row.is_context) === 0).map(rowToPublic).sort(compareComments).reverse();
  const selected = page.slice(0, limit);
  const comments = [...selected, ...rows.filter((row) => Number(row.is_context) === 1).map(rowToPublic)];
  const roots = new Set(comments.filter((comment) => !comment.parentId).map((comment) => comment.id));
  return {
    comments: comments.map((comment) => comment.parentId && !roots.has(comment.parentId) ? { ...comment, parentId: null } : comment).sort(compareComments),
    shared: true,
    // Context is extra reading assistance, never the pagination boundary.
    nextCursor: page.length > limit && selected.length ? encodeCursor(articleSlug, selected[selected.length - 1]!) : null,
  };
};

export const readComments = async (event: Parameters<typeof getMessageDb>[0], articleSlug: unknown, limit = DEFAULT_PAGE_SIZE, before?: unknown): Promise<CommentListResult> => {
  const slug = normalizeSlug(articleSlug);
  const cursor = decodeCursor(before, slug);
  const db = getMessageDb(event);
  if (!db) return { comments: [], shared: false, nextCursor: null };
  const safeLimit = Math.min(Math.max(1, Math.trunc(limit) || DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE);
  try { return await listComments(db, slug, safeLimit, cursor); }
  catch (error) { console.error('[article-comments] 读取评论失败', error); return { comments: [], shared: false, nextCursor: null }; }
};

const clientFingerprint = async (event: { node?: { req?: { headers?: Record<string, string | string[] | undefined>; socket?: { remoteAddress?: string } } } }) => {
  const headers = event.node?.req?.headers ?? {};
  const forwarded = headers['cf-connecting-ip'] ?? headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const ip = (raw ? String(raw).split(',')[0]?.trim() : '') || event.node?.req?.socket?.remoteAddress || '';
  return ip ? sha256Hex('article-comments:' + ip) : null;
};
const assertWithinRateLimit = async (db: D1Database, ipHash: string | null) => {
  if (!ipHash) return;
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const row = await db.prepare('SELECT COUNT(*) AS count FROM article_comments WHERE ip_hash = ? AND created_at >= ?').bind(ipHash, since).first<{ count?: number }>();
  if (Number(row?.count ?? 0) >= RATE_LIMIT_PER_HOUR) throw new CommentRateLimitError('评论太频繁啦，先喝口茶再回来吧 ✧');
};

export const createComment = async (event: Parameters<typeof getMessageDb>[0] & Parameters<typeof clientFingerprint>[0], input: CreateCommentInput): Promise<CreatedComment> => {
  const db = getMessageDb(event);
  if (!db) throw new Error('MESSAGE_DB_NOT_CONFIGURED');
  const articleSlug = normalizeSlug(input.articleSlug);
  const name = normalizeName(input.name); const text = normalizeText(input.text); const parentId = normalizeParentId(input.parentId);
  if (parentId) {
    const parent = await db.prepare('SELECT id, parent_id FROM article_comments WHERE id = ? AND article_slug = ? AND status = \'visible\'').bind(parentId, articleSlug).first<{ id?: string; parent_id?: string | null }>();
    if (!parent) throw new CommentValidationError('找不到要回复的评论');
    if (parent.parent_id) throw new CommentValidationError('目前只能回复第一层评论');
  }
  const ipHash = await clientFingerprint(event); await assertWithinRateLimit(db, ipHash);
  const deleteToken = createDeleteToken(); const createdAt = new Date().toISOString();
  const id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  const comment: PublicComment = { id, articleSlug, parentId, canReply: parentId === null, name, text, createdAt, likeCount: 0 };
  // The parent can be retracted after the friendly validation above. Keep the
  // final parent check and insertion atomic so that no orphan reply is stored.
  const inserted = await db.prepare('INSERT INTO article_comments (id, article_slug, parent_id, name, text, created_at, delete_hash, ip_hash, status, like_count) SELECT ?, ?, ?, ?, ?, ?, ?, ?, \'visible\', 0 WHERE ? IS NULL OR EXISTS (SELECT 1 FROM article_comments WHERE id = ? AND article_slug = ? AND status = \'visible\' AND parent_id IS NULL)')
    .bind(id, articleSlug, parentId, name, text, createdAt, await sha256Hex(deleteToken), ipHash, parentId, parentId, articleSlug).run();
  if (parentId && Number(inserted.meta?.changes ?? 0) === 0) throw new CommentValidationError('找不到要回复的评论');
  return { comment, deleteToken };
};

export const deleteComment = async (event: Parameters<typeof getMessageDb>[0], articleSlug: unknown, id: unknown, token: unknown) => {
  const slug = normalizeSlug(articleSlug);
  const db = getMessageDb(event);
  if (!db) throw new Error('MESSAGE_DB_NOT_CONFIGURED');
  if (typeof id !== 'string' || !/^[a-z0-9-]{6,80}$/i.test(id)) throw new CommentValidationError('评论 id 不正确');
  if (typeof token !== 'string' || token.length < 16) throw new CommentValidationError('缺少删除令牌');
  const deleteHash = await sha256Hex(token);
  const owned = await db.prepare(
    'SELECT id FROM article_comments WHERE id = ? AND article_slug = ? AND delete_hash = ?',
  ).bind(id, slug, deleteHash).first<{ id?: string }>();
  if (!owned?.id) return false;

  // Keep other people's replies visible when the original author retracts a
  // comment. Always promote direct replies: this comment may itself have been
  // promoted since the ownership read. D1 batch keeps promotion and deletion
  // in one transaction so a failed delete cannot detach existing replies.
  const statements = [
    db.prepare('UPDATE article_comments SET parent_id = NULL WHERE parent_id = ? AND article_slug = ? AND EXISTS (SELECT 1 FROM article_comments WHERE id = ? AND article_slug = ? AND delete_hash = ?)').bind(id, slug, id, slug, deleteHash),
    db.prepare('DELETE FROM article_comments WHERE id = ? AND article_slug = ? AND delete_hash = ?').bind(id, slug, deleteHash),
  ];
  const results = await db.batch(statements);
  return Number(results.at(-1)?.meta?.changes ?? 0) > 0;
};
