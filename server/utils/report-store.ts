import { getMessageDb, type D1Database } from './d1';

export type ReportTargetKind = 'comment' | 'message';
export type ReportReason = 'spam' | 'abuse' | 'privacy' | 'other';
export interface CreateReportInput { targetKind: unknown; targetId: unknown; articleSlug?: unknown; reason: unknown; details?: unknown; }
export interface ReportResult { ok: true; duplicate: boolean; }
export class ReportValidationError extends Error {}
export class ReportRateLimitError extends Error {}
export class ReportTargetNotFoundError extends Error {}
export class ReportUnavailableError extends Error {}

const MAX_DETAILS_LENGTH = 500;
const RATE_LIMIT_PER_HOUR = 5;
const clean = (value: string, maxLength: number) => value
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
  .replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, maxLength);

const normalize = (input: CreateReportInput) => {
  if (input.targetKind !== 'comment' && input.targetKind !== 'message') throw new ReportValidationError('举报对象不正确');
  if (typeof input.targetId !== 'string' || !/^[a-z0-9-]{6,80}$/i.test(input.targetId)) throw new ReportValidationError('举报对象不正确');
  const articleSlug = input.targetKind === 'comment'
    ? typeof input.articleSlug === 'string' ? clean(input.articleSlug, 160) : ''
    : null;
  if (input.targetKind === 'comment' && (!articleSlug || /[\s/\\]/.test(articleSlug))) throw new ReportValidationError('文章地址不正确');
  if (input.targetKind === 'message' && input.articleSlug != null && input.articleSlug !== '') throw new ReportValidationError('举报对象不正确');
  if (typeof input.reason !== 'string' || !['spam', 'abuse', 'privacy', 'other'].includes(input.reason)) throw new ReportValidationError('请选择举报原因');
  if (input.details != null && typeof input.details !== 'string') throw new ReportValidationError('补充说明格式不正确');
  return { targetKind: input.targetKind, targetId: input.targetId, articleSlug, reason: input.reason as ReportReason, details: typeof input.details === 'string' ? clean(input.details, MAX_DETAILS_LENGTH) || null : null };
};

/** Trust Cloudflare's edge address header or the direct socket. Never trust user-supplied forwarded headers. */
const sourceFingerprint = async (event: {
  node?: { req?: { headers?: Record<string, string | string[] | undefined>; socket?: { remoteAddress?: string } } };
  context?: Record<string, unknown>;
}) => {
  const headers = event.node?.req?.headers ?? {};
  const edge = headers['cf-connecting-ip'];
  const ip = (Array.isArray(edge) ? edge[0] : edge)?.trim() || event.node?.req?.socket?.remoteAddress || '';
  if (!ip || ip.length > 128) throw new ReportUnavailableError('当前环境无法验证举报频率');
  const platformEnv = (event.context?.cloudflare as { env?: Record<string, unknown> } | undefined)?.env;
  const env = platformEnv ?? (globalThis as { __env__?: Record<string, unknown> }).__env__;
  const secret = env?.REPORT_HASH_SECRET;
  if (typeof secret !== 'string' || secret.length < 32) throw new ReportUnavailableError('社区举报的来源保护尚未配置');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(ip));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
};

const targetExists = async (db: D1Database, report: ReturnType<typeof normalize>) => {
  if (report.targetKind === 'comment') {
    return Boolean(await db.prepare("SELECT id FROM article_comments WHERE id = ? AND article_slug = ? AND status = 'visible' LIMIT 1")
      .bind(report.targetId, report.articleSlug).first());
  }
  return Boolean(await db.prepare("SELECT id FROM messages WHERE id = ? AND status = 'visible' LIMIT 1")
    .bind(report.targetId).first());
};

export const createReport = async (event: Parameters<typeof getMessageDb>[0] & Parameters<typeof sourceFingerprint>[0], input: CreateReportInput): Promise<ReportResult> => {
  const report = normalize(input);
  const db = getMessageDb(event);
  if (!db) throw new Error('MESSAGE_DB_NOT_CONFIGURED');
  const reporterHash = await sourceFingerprint(event);
  const match = "target_kind = ? AND COALESCE(article_slug, '') = COALESCE(?, '') AND target_id = ? AND reporter_hash = ? AND status = 'pending'";

  // Idempotency is checked first so a retry of an accepted report is harmless.
  const duplicate = await db.prepare('SELECT id FROM community_reports WHERE ' + match + ' LIMIT 1')
    .bind(report.targetKind, report.articleSlug, report.targetId, reporterHash).first();
  if (duplicate) return { ok: true, duplicate: true };

  const createdAt = new Date().toISOString();
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const id = crypto.randomUUID();
  const targetTable = report.targetKind === 'comment' ? 'article_comments' : 'messages';
  const targetFilter = report.targetKind === 'comment' ? "id = ? AND article_slug = ? AND status = 'visible'" : "id = ? AND status = 'visible'";
  const targetValues = report.targetKind === 'comment' ? [report.targetId, report.articleSlug] : [report.targetId];
  const insertSql = "INSERT INTO community_reports (id, target_kind, target_id, article_slug, reason, details, reporter_hash, created_at, status) " +
    "SELECT ?, ?, ?, ?, ?, ?, ?, ?, 'pending' " +
    'WHERE EXISTS (SELECT 1 FROM ' + targetTable + ' WHERE ' + targetFilter + ') ' +
    "AND (SELECT COUNT(*) FROM community_reports WHERE reporter_hash = ? AND created_at >= ?) < ? " +
    "ON CONFLICT (target_kind, COALESCE(article_slug, ''), target_id, reporter_hash) WHERE status = 'pending' DO NOTHING";
  const inserted = await db.prepare(insertSql)
    .bind(id, report.targetKind, report.targetId, report.articleSlug, report.reason, report.details, reporterHash, createdAt, ...targetValues, reporterHash, since, RATE_LIMIT_PER_HOUR)
    .run();
  if (inserted.success !== true) throw new Error('REPORT_WRITE_NOT_CONFIRMED');
  if (Number(inserted.meta?.changes ?? 0) === 1) return { ok: true, duplicate: false };

  if (!await targetExists(db, report)) throw new ReportTargetNotFoundError('找不到这条内容，或它已不再显示');
  const racedDuplicate = await db.prepare('SELECT id FROM community_reports WHERE ' + match + ' LIMIT 1')
    .bind(report.targetKind, report.articleSlug, report.targetId, reporterHash).first();
  if (racedDuplicate) return { ok: true, duplicate: true };
  throw new ReportRateLimitError('举报太频繁啦，请稍后再试');
};
