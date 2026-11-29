/** Exercise the owner CLI against two disposable local D1 databases, never production. */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { access, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

assert.equal(process.argv.length, 2, 'This local-only check accepts no target or database arguments.');
const project = fileURLToPath(new URL('../', import.meta.url));
const wrangler = path.join(project, 'node_modules/wrangler/bin/wrangler.js');
const cli = path.join(project, 'scripts/community.mjs');
const exec = promisify(execFile);
const temporaryBase = await realpath(tmpdir());
const qa = await mkdtemp(path.join(temporaryBase, 'blackstar-community-'));
const source = path.join(qa, 'source');
const recovery = path.join(qa, 'recovery');
const newline = String.fromCharCode(10);
let passed = false;
const run = async (file, args, cwd = qa) => (await exec(process.execPath, [file, ...args], {
  cwd, windowsHide: true, timeout: 150_000, maxBuffer: 2 * 1024 * 1024,
  env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', NO_COLOR: '1' },
})).stdout;
const writeConfig = async (directory) => {
  await mkdir(directory);
  const config = path.join(directory, 'wrangler.toml');
  await writeFile(config, [
    'name = "blackstar-community-local-qa"', 'compatibility_date = "2025-07-15"',
    '[[d1_databases]]', 'binding = "MESSAGE_DB"', 'database_name = "blackstar-community-local-qa"',
    'database_id = ' + JSON.stringify(randomUUID()), '',
  ].join(newline));
  return config;
};
const query = async (config, sql) => JSON.parse(await run(wrangler, ['d1', 'execute', 'MESSAGE_DB', '--local', '--config', config, '--json', '--command', sql], path.dirname(config))).flatMap((result) => {
  assert.equal(result.success, true); return result.results;
});
const operate = async (config, ...args) => JSON.parse(await run(cli, [...args, '--config', config]));
const fixtureCommand = ['--kind', 'comment', '--article', 'a-story', '--id', 'paper-root'];
const snapshot = async (config) => ({
  messages: await query(config, 'SELECT * FROM messages ORDER BY id;'),
  comments: await query(config, 'SELECT * FROM article_comments ORDER BY id;'),
  reports: await query(config, 'SELECT * FROM community_reports ORDER BY id;'),
});

try {
  await access(wrangler);
  const config = await writeConfig(source);
  const recoveryConfig = await writeConfig(recovery);
  const schema = await readFile(path.join(project, 'server/database/schema.sql'), 'utf8');
  const fixture = path.join(qa, 'fixture.sql');
  await writeFile(fixture, schema + newline + [
    "INSERT INTO messages (id,name,text,emoji,created_at,delete_hash,ip_hash) VALUES ('message-0001','旅人','一张 ''温暖'' 的纸条 🌙','🌙','2026-11-28T00:00:00.000Z','private-message-hash','private-source-hash');",
    "INSERT INTO article_comments (id,article_slug,parent_id,name,text,created_at,delete_hash,ip_hash) VALUES ('paper-root','a-story',NULL,'旅人','根纸条','2026-11-28T00:00:00.000Z','private-root-hash','private-source-hash');",
    "INSERT INTO article_comments (id,article_slug,parent_id,name,text,created_at,delete_hash,status) VALUES ('paper-reply','a-story','paper-root','旅人','回信','2026-11-28T00:00:00.000Z','private-reply-hash','visible');",
    "INSERT INTO article_comments (id,article_slug,name,text,created_at,delete_hash,status) VALUES ('paper-hidden','a-story','旅人','已隐藏','2026-11-28T00:00:00.000Z','private-hidden-hash','hidden');",
    "INSERT INTO community_reports (id,target_kind,target_id,article_slug,reason,details,reporter_hash,created_at) VALUES ('report-0001','comment','paper-root','a-story','spam','private report detail','private-report-hash','2026-11-28T00:00:00.000Z');",
    "INSERT INTO community_reports (id,target_kind,target_id,article_slug,reason,details,reporter_hash,created_at) VALUES ('report-0002','message','message-0001',NULL,'privacy','another private detail','another-private-report-hash','2026-11-29T00:00:00.000Z');",
  ].join(newline));
  console.log('Seeding an isolated local D1 for the community CLI.');
  await run(wrangler, ['d1', 'execute', 'MESSAGE_DB', '--local', '--config', config, '--file', fixture], source);
  const original = await snapshot(config);

  const preview = await operate(config, 'hide', ...fixtureCommand);
  assert.equal(preview.target.mode, 'local'); assert.equal(preview.outcome, 'preview');
  assert.deepEqual(await snapshot(config), original, 'A preview must leave every database column untouched.');
  const hidden = await operate(config, 'hide', ...fixtureCommand, '--apply');
  assert.equal(hidden.outcome, 'applied'); assert.equal(hidden.record.status, 'hidden');
  const afterHide = await snapshot(config);
  assert.equal(afterHide.comments.find((row) => row.id === 'paper-reply').parent_id, 'paper-root');
  assert.equal(afterHide.comments.find((row) => row.id === 'paper-root').delete_hash, 'private-root-hash');
  assert.equal((await operate(config, 'hide', ...fixtureCommand, '--apply')).outcome, 'unchanged');
  assert.equal((await operate(config, 'restore', ...fixtureCommand, '--apply')).record.status, 'visible');
  assert.deepEqual(await snapshot(config), original, 'Restoration is lossless, including ownership hashes and replies.');

  const listing = await operate(config, 'list', '--kind', 'comment', '--article', 'a-story', '--limit', '2');
  const second = await operate(config, 'list', '--kind', 'comment', '--article', 'a-story', '--limit', '2', '--before', listing.nextCursor);
  assert.equal(listing.records.length, 2); assert.equal(second.records.length, 1);
  assert.equal(new Set([...listing.records, ...second.records].map((row) => row.id)).size, 3);
  assert.equal(second.nextCursor, null);
  assert.doesNotMatch(JSON.stringify(listing), /private-.*hash|delete_hash|ip_hash/);
  assert.deepEqual((await operate(config, 'list', '--kind', 'comment', '--status', 'hidden')).records.map((row) => row.id), ['paper-hidden']);
  await assert.rejects(() => operate(config, 'hide', '--kind', 'comment', '--article', 'other-story', '--id', 'paper-root', '--apply'));
  assert.deepEqual(await snapshot(config), original, 'A wrong article cannot change the identified record.');

  const messageArgs = ['--kind', 'message', '--id', 'message-0001'];
  assert.equal((await operate(config, 'hide', ...messageArgs, '--apply')).record.status, 'hidden');
  assert.equal((await operate(config, 'inspect', ...messageArgs)).record.status, 'hidden');
  assert.equal((await operate(config, 'restore', ...messageArgs, '--apply')).record.status, 'visible');
  assert.deepEqual(await snapshot(config), original);

  const reportList = await operate(config, 'reports', 'list', '--limit', '1');
  assert.equal(reportList.target.mode, 'local');
  assert.equal(reportList.records.length, 1);
  assert.ok(reportList.nextCursor);
  assert.doesNotMatch(JSON.stringify(reportList), /private report detail|reporter_hash|private-report-hash/);
  const reportSecondPage = await operate(config, 'reports', 'list', '--limit', '1', '--before', reportList.nextCursor);
  assert.equal(reportSecondPage.records.length, 1);
  const reportInspect = await operate(config, 'reports', 'inspect', '--id', 'report-0001');
  assert.equal(reportInspect.record.details, 'private report detail');
  assert.doesNotMatch(JSON.stringify(reportInspect), /reporter_hash|private-report-hash/);
  const reportPreview = await operate(config, 'reports', 'resolve', '--id', 'report-0001', '--outcome', 'resolved');
  assert.equal(reportPreview.outcome, 'preview');
  assert.deepEqual(await snapshot(config), original, 'Report resolution preview does not update the database.');
  const reportApplied = await operate(config, 'reports', 'resolve', '--id', 'report-0001', '--outcome', 'resolved', '--apply');
  assert.equal(reportApplied.outcome, 'applied');
  assert.equal(reportApplied.record.status, 'resolved');
  assert.ok(reportApplied.record.resolvedAt);
  assert.equal((await operate(config, 'reports', 'resolve', '--id', 'report-0001', '--outcome', 'resolved', '--apply')).outcome, 'unchanged');
  original.reports = await query(config, 'SELECT * FROM community_reports ORDER BY id;');

  console.log('Exporting a private SQL backup and restoring it into a second empty local D1.');
  const backup = await operate(config, 'backup');
  assert.equal(backup.target.mode, 'local'); assert.equal(backup.private, true);
  assert.ok(backup.bytes > 0 && /^[a-f0-9]{64}$/.test(backup.sha256));
  const backupSql = await readFile(backup.file, 'utf8');
  assert.ok(backupSql.includes('private-root-hash'), 'A recoverable backup must retain delete hashes.');
  await run(wrangler, ['d1', 'execute', 'MESSAGE_DB', '--local', '--config', recoveryConfig, '--file', backup.file], recovery);
  assert.deepEqual(await snapshot(recoveryConfig), original, 'Backup/import must preserve every row and status.');
  assert.deepEqual(await snapshot(config), original, 'The recovery drill must not change its source.');
  passed = true;
  console.log('Community CLI passed: local preview, scoped hide/restore, report privacy and resolution, pagination, private-field exclusion and full backup/recovery. No remote D1 was accessed.');
} finally {
  if (passed) {
    const resolvedQa = await realpath(qa);
    assert.equal(path.dirname(resolvedQa), temporaryBase);
    assert.ok(path.basename(resolvedQa).startsWith('blackstar-community-'));
    await rm(resolvedQa, { recursive: true, force: true });
  } else console.error('Local-only diagnostics retained at ' + qa);
}
