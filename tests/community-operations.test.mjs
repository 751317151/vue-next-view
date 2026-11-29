import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { communityMutation, communityPage, communityQueryResults, communitySelect, encodeCommunityCursor, encodeReportCursor, parseCommunityArgs, reportPage, reportResolution, reportSelect } from '../scripts/lib/community-operations.mjs';

const args = (...options) => parseCommunityArgs(options);
const database = (t) => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../server/database/schema.sql', import.meta.url), 'utf8'));
  t.after(() => db.close());
  return db;
};
const seedComment = (db, id, overrides = {}) => {
  const row = { id, slug: 'a-story', parent: null, name: "星旅人 O'Neil", text: "留一张 '小笺'; DROP TABLE messages; -- 🌙", date: '2026-11-28T00:00:00.000Z', status: 'visible', ...overrides };
  db.prepare('INSERT INTO article_comments (id, article_slug, parent_id, name, text, created_at, delete_hash, ip_hash, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(row.id, row.slug, row.parent, row.name, row.text, row.date, 'private-delete-hash', 'private-ip-hash', row.status);
};
const read = (db, options) => db.prepare(communitySelect(options)).all();
const inspect = (id, article = 'a-story') => args('inspect', '--kind', 'comment', '--article', article, '--id', id);

test('defaults to local preview and rejects ambiguous or irrelevant arguments before querying', () => {
  assert.equal(args('hide', '--kind', 'message', '--id', 'paper-0001').mode, 'local');
  assert.equal(args('hide', '--kind', 'message', '--id', 'paper-0001').apply, false);
  assert.equal(args('hide', '--kind', 'message', '--id', 'paper-0001', '--remote', '--apply').mode, 'remote');
  for (const invalid of [
    [], ['delete'], ['list', '--kind', '__proto__'], ['list', '--kind', 'message', '--limit', '101'],
    ['list', '--kind', 'message', '--limit', '1.5'], ['list', '--kind', 'message', '--limit', '0'],
    ['list', '--kind', 'message', '--status', 'pending'], ['list', '--kind', 'message', '--remote', '--local'],
    ['list', '--kind', 'message', '--apply'], ['list', '--kind', 'message', '--article', 'a-story'],
    ['hide', '--kind', 'comment', '--id', 'paper-0001'], ['inspect', '--kind', 'comment', '--article', '../a-story', '--id', 'paper-0001'],
    ['backup', '--kind', 'message'], ['backup', '--apply'], ['list', '--kind', 'message', '--config', ''],
    ['hide', '--kind', 'message', '--id', "x';DELETE FROM messages;--"], ['list', '--kind', 'message', '--unknown'],
  ]) assert.throws(() => parseCommunityArgs(invalid), invalid.join(' '));
});

test('keyset pages preserve timestamp ties and filter scope without private hashes', (t) => {
  const db = database(t);
  for (let i = 1; i <= 7; i++) seedComment(db, 'paper-000' + i, { status: i === 3 ? 'hidden' : 'visible' });
  seedComment(db, 'other-0001', { slug: 'other-story' });
  const initial = ['list', '--kind', 'comment', '--article', 'a-story', '--status', 'visible', '--limit', '2'];
  let options = parseCommunityArgs(initial);
  const seen = []; let page;
  do {
    page = communityPage(options, read(db, options));
    for (const record of page.records) {
      assert.equal('delete_hash' in record || 'ip_hash' in record, false);
      assert.equal(record.status, 'visible');
      seen.push(record.id);
    }
    if (page.nextCursor) options = parseCommunityArgs([...initial, '--before', page.nextCursor]);
  } while (page.nextCursor);
  assert.deepEqual(seen, ['paper-0007', 'paper-0006', 'paper-0005', 'paper-0004', 'paper-0002', 'paper-0001']);
  assert.equal(new Set(seen).size, seen.length);
  const cursor = encodeCommunityCursor(options, { createdAt: '2026-11-28T00:00:00.000Z', id: 'paper-0001' });
  for (const altered of [
    ['list', '--kind', 'comment', '--article', 'other-story', '--status', 'visible'],
    ['list', '--kind', 'comment', '--article', 'a-story', '--status', 'hidden'],
    ['list', '--kind', 'message', '--status', 'visible'],
  ]) assert.throws(() => parseCommunityArgs([...altered, '--before', cursor]), /different/);
  for (const invalid of ['bad!', 'e30', Buffer.from(JSON.stringify([1, 'comment', 'visible', 'a-story', '2026-02-30T00:00:00.000Z', 'paper-0001'])).toString('base64url')]) {
    assert.throws(() => parseCommunityArgs([...initial, '--before', invalid]), /invalid/);
  }
});

test('hide and restore preserve content, parent links, ownership and source hashes', (t) => {
  const db = database(t);
  seedComment(db, 'paper-root'); seedComment(db, 'paper-reply', { parent: 'paper-root' });
  const before = db.prepare('SELECT * FROM article_comments ORDER BY id').all();
  const options = args('hide', '--kind', 'comment', '--article', 'a-story', '--id', 'paper-root');
  const record = read(db, inspect('paper-root'))[0];
  const plan = communityMutation(options, record);
  assert.equal(read(db, inspect('paper-root'))[0].status, 'visible', 'Planning is read-only.');
  const changed = db.prepare(plan.sql).all();
  assert.equal(changed.length, 1); assert.equal(changed[0].status, 'hidden');
  assert.equal(read(db, inspect('paper-reply'))[0].parentId, 'paper-root');
  assert.equal(communityMutation(options, changed[0]).sql, null, 'Repeated hiding is a no-op.');
  const restored = communityMutation({ ...options, action: 'restore' }, changed[0]);
  db.prepare(restored.sql).all();
  assert.deepEqual(db.prepare('SELECT * FROM article_comments ORDER BY id').all(), before);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM messages').get().count, 0, 'Quoted SQL-looking text is data.');
  assert.throws(() => communityMutation({ ...options, article: 'other-story' }, record), /scope/);
  assert.throws(() => communityMutation(options, { ...record, status: 'pending' }), /Unknown/);
});

test('concurrent author retraction, edited content, moderation and reply promotion are not overwritten', (t) => {
  const db = database(t);
  const options = args('hide', '--kind', 'comment', '--article', 'a-story', '--id', 'paper-0001');
  const cases = [
    "DELETE FROM article_comments WHERE id = 'paper-0001'",
    "UPDATE article_comments SET status = 'hidden' WHERE id = 'paper-0001'",
    "UPDATE article_comments SET text = 'changed' WHERE id = 'paper-0001'",
    "UPDATE article_comments SET parent_id = NULL WHERE id = 'paper-0001'",
  ];
  for (const sql of cases) {
    db.exec('DELETE FROM article_comments');
    seedComment(db, 'paper-0001', { parent: 'paper-root' });
    const plan = communityMutation(options, read(db, inspect('paper-0001'))[0]);
    db.exec(sql);
    const concurrent = db.prepare('SELECT * FROM article_comments').all();
    assert.equal(db.prepare(plan.sql).all().length, 0);
    assert.deepEqual(db.prepare('SELECT * FROM article_comments').all(), concurrent);
  }
});

test('message moderation uses its own table and retains the original row on restore', (t) => {
  const db = database(t);
  db.prepare('INSERT INTO messages (id, name, text, emoji, created_at, delete_hash, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run('paper-0001', '旅人', "It’s warm '🌙'", '🌙', '2026-11-28T00:00:00.000Z', 'message-hash', 'source-hash');
  seedComment(db, 'paper-0001');
  const options = args('hide', '--kind', 'message', '--id', 'paper-0001');
  const before = db.prepare('SELECT * FROM messages').get();
  const record = read(db, { ...options, action: 'inspect' })[0];
  const [hidden] = db.prepare(communityMutation(options, record).sql).all();
  assert.equal(hidden.status, 'hidden');
  assert.equal(read(db, inspect('paper-0001'))[0].status, 'visible');
  db.prepare(communityMutation({ ...options, action: 'restore' }, hidden).sql).all();
  assert.deepEqual(db.prepare('SELECT * FROM messages').get(), before);
});

test('malformed or unsuccessful Wrangler output never becomes an apparent successful write', () => {
  assert.deepEqual(communityQueryResults('[{"success":true,"results":[{"id":"paper-0001"}]}]'), [{ id: 'paper-0001' }]);
  for (const invalid of ['', 'not-json', '{}', '[]', '[{"success":false,"results":[]}]', '[{"success":true}]']) {
    assert.throws(() => communityQueryResults(invalid), /JSON|confirm/);
  }
});

test('reports use private scoped pages and pending-only preview resolution', (t) => {
  const db = database(t);
  const when = '2026-11-29T00:00:00.000Z';
  const insert = db.prepare('INSERT INTO community_reports (id, target_kind, target_id, article_slug, reason, details, reporter_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  for (let i = 1; i <= 4; i++) insert.run('report-' + i, 'comment', 'paper-000' + i, 'a-story', 'spam', 'private detail ' + i, 'private-hash-' + i, when);
  const firstArgs = ['reports', 'list', '--limit', '2'];
  let options = parseCommunityArgs(firstArgs);
  assert.equal(options.mode, 'local');
  assert.equal(options.status, 'pending');
  const page = reportPage(options, db.prepare(reportSelect(options)).all());
  assert.deepEqual(page.records.map((row) => row.id), ['report-4', 'report-3']);
  assert.equal('details' in page.records[0], false);
  assert.equal('reporter_hash' in page.records[0], false);
  const cursorArgs = [...firstArgs, '--before', page.nextCursor];
  options = parseCommunityArgs(cursorArgs);
  assert.deepEqual(reportPage(options, db.prepare(reportSelect(options)).all()).records.map((row) => row.id), ['report-2', 'report-1']);
  assert.throws(() => parseCommunityArgs(['reports', 'list', '--status', 'resolved', '--before', page.nextCursor]), /different/);
  const inspect = parseCommunityArgs(['reports', 'inspect', '--id', 'report-1']);
  const record = db.prepare(reportSelect(inspect)).get();
  assert.equal(record.details, 'private detail 1');
  assert.equal('reporter_hash' in record, false);

  const resolve = parseCommunityArgs(['reports', 'resolve', '--id', 'report-1', '--outcome', 'resolved']);
  const planned = reportResolution(resolve, record);
  assert.equal(resolve.apply, false);
  assert.equal(planned.changed, true);
  assert.equal(db.prepare('SELECT status FROM community_reports WHERE id = ?').get('report-1').status, 'pending', 'Preview is read-only.');
  const updated = db.prepare(planned.sql).all();
  assert.equal(updated.length, 1);
  assert.equal(updated[0].status, 'resolved');
  assert.ok(updated[0].resolvedAt);
  assert.equal(db.prepare('SELECT details, reporter_hash FROM community_reports WHERE id = ?').get('report-1').details, 'private detail 1');
  assert.equal(db.prepare(planned.sql).all().length, 0, 'Pending-only compare-and-set does not overwrite a second outcome.');
  assert.equal(reportResolution(resolve, updated[0]).changed, false);
  assert.throws(() => parseCommunityArgs(['reports', 'resolve', '--id', 'report-1', '--outcome', 'pending']), /outcome/);
  assert.throws(() => parseCommunityArgs(['reports', 'list', '--apply']), /not valid/);
  const alternate = { ...parseCommunityArgs(firstArgs), status: 'all' };
  assert.throws(() => parseCommunityArgs(['reports', 'list', '--before', encodeReportCursor(alternate, { createdAt: when, id: 'report-1' })]), /different/);
});
