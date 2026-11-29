import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createReport, ReportRateLimitError, ReportTargetNotFoundError, ReportUnavailableError, ReportValidationError } from '../server/utils/report-store.ts';

const setup = (t) => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../server/database/schema.sql', import.meta.url), 'utf8'));
  const db = {
    prepare(sql) {
      let values = [];
      const statement = {
        bind(...args) { values = args; return statement; },
        first() { return sqlite.prepare(sql).get(...values) ?? null; },
        all() { return { results: sqlite.prepare(sql).all(...values), success: true }; },
        run() { const result = sqlite.prepare(sql).run(...values); return { success: true, meta: { changes: Number(result.changes) } }; },
      };
      return statement;
    },
  };
  const event = (ip = '198.51.100.7', secret = 'local-test-secret-with-at-least-32-characters') => ({ context: { cloudflare: { env: { MESSAGE_DB: db, REPORT_HASH_SECRET: secret } } }, node: { req: { headers: { 'cf-connecting-ip': ip, 'x-forwarded-for': 'spoofed-value' }, socket: { remoteAddress: '127.0.0.1' } } } });
  t.after(() => sqlite.close());
  return { sqlite, event };
};
const insertMessage = (db, id, status = 'visible') => db.prepare("INSERT INTO messages (id, name, text, emoji, created_at, delete_hash, ip_hash, status) VALUES (?, '旅人', '内容', '✦', ?, 'private-delete', NULL, ?)").run(id, '2026-11-29T00:00:00.000Z', status);

test('reports are validated, sanitized, idempotent, private and only target visible content', async (t) => {
  const { sqlite, event } = setup(t);
  insertMessage(sqlite, 'message-0001');
  sqlite.prepare("INSERT INTO article_comments (id, article_slug, name, text, created_at, delete_hash, status) VALUES ('comment-0001', 'a-story', '旅人', '内容', ?, 'private-delete', 'visible')").run('2026-11-29T00:00:00.000Z');
  const payload = { targetKind: 'message', targetId: 'message-0001', reason: 'other', details: '  first\n\n\nsecond\u0000  ' };
  assert.deepEqual(await createReport(event(), payload), { ok: true, duplicate: false });
  assert.deepEqual(await createReport(event(), { ...payload, reason: 'spam' }), { ok: true, duplicate: true }, 'Pending duplicate remains idempotent even when reason differs.');
  const row = sqlite.prepare('SELECT * FROM community_reports').get();
  assert.equal(row.details, 'first\n\nsecond');
  assert.equal(row.reporter_hash, createHmac('sha256', 'local-test-secret-with-at-least-32-characters').update('198.51.100.7').digest('hex'));
  assert.notEqual(row.reporter_hash, createHmac('sha256', 'another-secret-with-at-least-32-characters').update('198.51.100.7').digest('hex'));
  assert.equal(JSON.stringify(row).includes('198.51.100.7'), false);
  assert.deepEqual(await createReport(event('198.51.100.8'), payload), { ok: true, duplicate: false });
  assert.deepEqual(await createReport(event(), { targetKind: 'comment', targetId: 'comment-0001', articleSlug: 'a-story', reason: 'privacy' }), { ok: true, duplicate: false });
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM community_reports').get().count, 3);
  await assert.rejects(createReport(event(), { ...payload, targetId: 'missing-0001' }), ReportTargetNotFoundError);
  await assert.rejects(createReport(event(), { ...payload, reason: 'unknown' }), ReportValidationError);
  await assert.rejects(createReport(event(), { ...payload, reason: ['spam'] }), ReportValidationError);
  await assert.rejects(createReport(event(), { ...payload, reason: { toString: () => 'spam' } }), ReportValidationError);
  await assert.rejects(createReport(event(), { ...payload, details: { text: 'no' } }), ReportValidationError);
  insertMessage(sqlite, 'message-hidden', 'hidden');
  await assert.rejects(createReport(event(), { ...payload, targetId: 'message-hidden' }), ReportTargetNotFoundError);
  await assert.rejects(createReport(event(), { targetKind: 'comment', targetId: 'comment-0001', articleSlug: 'another-story', reason: 'spam' }), ReportTargetNotFoundError);
  const missingIpEvent = {
    context: { cloudflare: { env: { MESSAGE_DB: { prepare() { throw new Error('should not run'); } }, REPORT_HASH_SECRET: 'local-test-secret-with-at-least-32-characters' } } },
    node: { req: { headers: { 'x-forwarded-for': 'spoofed' } } },
  };
  await assert.rejects(createReport(missingIpEvent, payload), ReportUnavailableError);
  await assert.rejects(createReport(event('198.51.100.9', ''), payload), ReportUnavailableError);
});

test('report submissions are atomically throttled per edge source and pending duplicate is checked first', async (t) => {
  const { sqlite, event } = setup(t);
  for (let i = 1; i <= 7; i++) insertMessage(sqlite, 'message-' + String(i).padStart(4, '0'));
  for (let i = 1; i <= 5; i++) await createReport(event(), { targetKind: 'message', targetId: 'message-' + String(i).padStart(4, '0'), reason: 'spam' });
  await assert.rejects(createReport(event(), { targetKind: 'message', targetId: 'message-0006', reason: 'spam' }), ReportRateLimitError);
  assert.deepEqual(await createReport(event(), { targetKind: 'message', targetId: 'message-0001', reason: 'abuse' }), { ok: true, duplicate: true });
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM community_reports').get().count, 5);
});

test('migration is additive and repeatable; concurrent duplicates store one pending row', async (t) => {
  const { sqlite, event } = setup(t);
  const migration = readFileSync(new URL('../server/database/migrations/0002-community-reports.sql', import.meta.url), 'utf8');
  sqlite.exec(migration); sqlite.exec(migration);
  insertMessage(sqlite, 'message-0001');
  const input = { targetKind: 'message', targetId: 'message-0001', reason: 'spam' };
  const results = await Promise.all(Array.from({ length: 4 }, () => createReport(event(), input)));
  assert.equal(results.filter((row) => !row.duplicate).length, 1);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM community_reports').get().count, 1);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM messages').get().count, 1);
});

test('an unconfirmed D1 write is an operational error, never a rate-limit result', async () => {
  const statement = { bind() { return this; }, first() { return null; }, run() { return { success: false }; } };
  const event = {
    context: { cloudflare: { env: { MESSAGE_DB: { prepare() { return statement; } }, REPORT_HASH_SECRET: 'local-test-secret-with-at-least-32-characters' } } },
    node: { req: { headers: { 'cf-connecting-ip': '198.51.100.7' } } },
  };
  await assert.rejects(createReport(event, { targetKind: 'message', targetId: 'message-0001', reason: 'spam' }), /REPORT_WRITE_NOT_CONFIRMED/);
});
