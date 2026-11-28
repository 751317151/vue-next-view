import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import {
  CommentValidationError,
  createComment,
  deleteComment,
  readComments,
} from '../server/utils/comment-store.ts';
import { sha256Hex } from '../server/utils/d1.ts';

const eventWithoutDatabase = {};
const schema = readFileSync(new URL('../server/database/schema.sql', import.meta.url), 'utf8');
const publicFields = ['id', 'articleSlug', 'parentId', 'canReply', 'name', 'text', 'createdAt', 'likeCount'].sort();

const makeRow = (id, overrides = {}) => ({
  id, article_slug: 'a-story', parent_id: null, name: '旅人', text: '一条测试评论',
  created_at: '2026-11-26T00:00:00.000Z', delete_hash: 'another-hash', ip_hash: null,
  status: 'visible', like_count: 0, ...overrides,
});
const deferred = () => {
  let resolve;
  const promise = new Promise((complete) => { resolve = complete; });
  return { promise, resolve };
};

// Run the production SQL against SQLite rather than teaching a fake which
// rows a particular query ought to change. Hooks pause before atomic writes.
const makeDatabase = (t, { rows = [], beforeRun, beforeBatch } = {}) => {
  const calls = [];
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec(schema);
  const insertFixture = sqlite.prepare('INSERT INTO article_comments (id, article_slug, parent_id, name, text, created_at, delete_hash, ip_hash, status, like_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  for (const row of rows) {
    insertFixture.run(row.id, row.article_slug, row.parent_id, row.name, row.text, row.created_at, row.delete_hash, row.ip_hash ?? null, row.status, row.like_count);
  }
  const db = {
    calls,
    sqlite,
    getRow: (id) => sqlite.prepare('SELECT * FROM article_comments WHERE id = ?').get(id),
    prepare(query) {
      const prepared = sqlite.prepare(query);
      const statement = {
        query,
        values: [],
        bind(...values) {
          this.values = values;
          calls.push({ query, values });
          return this;
        },
        async first() {
          return prepared.get(...this.values) ?? null;
        },
        async all() {
          return { success: true, results: prepared.all(...this.values) };
        },
        async run() {
          await beforeRun?.(this);
          const result = prepared.run(...this.values);
          return { success: true, meta: { changes: Number(result.changes) } };
        },
      };
      return statement;
    },
    async batch(statements) {
      await beforeBatch?.(statements);
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(({ query, values }) => ({
          success: true, meta: { changes: Number(sqlite.prepare(query).run(...values).changes) },
        }));
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return db;
};

const eventWithDatabase = (database, headers = {}) => ({
  context: { cloudflare: { env: { MESSAGE_DB: database } } },
  node: { req: { headers } },
});
const cursorFor = (slug, createdAt, id, version = 1) => Buffer.from(JSON.stringify([version, slug, createdAt, id]), 'utf8').toString('base64url');
const fixtureRows = (count) => Array.from({ length: count }, (_, index) => makeRow('paper-' + String(index + 1).padStart(4, '0'), {
  created_at: new Date(Date.UTC(2026, 10, 1, 0, index)).toISOString(),
}));

test('returns an explicit non-shared state when MESSAGE_DB is absent', async () => {
  assert.deepEqual(await readComments(eventWithoutDatabase, 'a-story'), { comments: [], shared: false, nextCursor: null });
});

test('opens the newest twenty comments and can page through more than eighty without gaps', async (t) => {
  const rows = fixtureRows(125);
  const database = makeDatabase(t, { rows });
  const event = eventWithDatabase(database);
  const first = await readComments(event, 'a-story');
  assert.equal(first.shared, true);
  assert.deepEqual(first.comments.map(({ id }) => id), rows.slice(-20).map(({ id }) => id));
  assert.ok(first.nextCursor);
  const seen = new Set(first.comments.map(({ id }) => id));
  let cursor = first.nextCursor;
  let requests = 1;
  while (cursor) {
    const result = await readComments(event, 'a-story', 20, cursor);
    assert.equal(result.shared, true);
    assert.ok(result.comments.length <= 20);
    for (const comment of result.comments) { assert.equal(seen.has(comment.id), false); seen.add(comment.id); }
    cursor = result.nextCursor;
    assert.ok(++requests <= 7);
  }
  assert.equal(seen.size, 125);
});

test('same-timestamp cursors use the id as a deterministic exclusive tie breaker', async (t) => {
  const rows = fixtureRows(87).map((row) => ({ ...row, created_at: '2026-11-26T00:00:00.000Z' }));
  const database = makeDatabase(t, { rows: [...rows].reverse() });
  const event = eventWithDatabase(database);
  const seen = [];
  let cursor;
  do {
    const result = await readComments(event, 'a-story', 13, cursor);
    assert.deepEqual(result.comments.map(({ id }) => id), result.comments.map(({ id }) => id).sort());
    seen.unshift(...result.comments.map(({ id }) => id));
    cursor = result.nextCursor;
  } while (cursor);
  assert.deepEqual(seen, rows.map(({ id }) => id));
});

test('reply pages include their root once without using its old date as the cursor', async (t) => {
  const rows = fixtureRows(5);
  rows[3].parent_id = rows[0].id;
  rows[4].parent_id = rows[0].id;
  const database = makeDatabase(t, { rows });
  const event = eventWithDatabase(database);
  const first = await readComments(event, 'a-story', 2);
  assert.deepEqual(first.comments.map(({ id }) => id), [rows[0].id, rows[3].id, rows[4].id]);
  assert.deepEqual(first.comments.filter(({ parentId }) => parentId).map(({ parentId }) => parentId), [rows[0].id, rows[0].id]);
  const second = await readComments(event, 'a-story', 2, first.nextCursor);
  assert.deepEqual(second.comments.map(({ id }) => id), [rows[1].id, rows[2].id]);
  const third = await readComments(event, 'a-story', 2, second.nextCursor);
  assert.deepEqual(third.comments.map(({ id }) => id), [rows[0].id]);
  assert.equal(third.nextCursor, null);
  assert.equal(database.calls.length, 3, 'each page and its context share one SQL snapshot');
});

test('a root used as lookahead is returned as context but is still reached by the cursor', async (t) => {
  const rows = fixtureRows(3);
  rows[2].parent_id = rows[1].id;
  const database = makeDatabase(t, { rows });
  const event = eventWithDatabase(database);
  const first = await readComments(event, 'a-story', 1);
  assert.deepEqual(first.comments.map(({ id }) => id), [rows[1].id, rows[2].id]);
  const next = await readComments(event, 'a-story', 1, first.nextCursor);
  assert.deepEqual(next.comments.map(({ id }) => id), [rows[1].id]);
  assert.ok(next.nextCursor);
});

test('deleting the cursor row and receiving a newer comment does not skip older papers', async (t) => {
  const rows = fixtureRows(7);
  const database = makeDatabase(t, { rows });
  const event = eventWithDatabase(database);
  const first = await readComments(event, 'a-story', 2);
  database.sqlite.prepare('DELETE FROM article_comments WHERE id = ?').run(rows[5].id);
  await createComment(event, { articleSlug: 'a-story', text: '新来的纸条' });
  const second = await readComments(event, 'a-story', 2, first.nextCursor);
  assert.deepEqual(second.comments.map(({ id }) => id), [rows[3].id, rows[4].id]);
});

test('page size and added root context remain bounded even on a large discussion', async (t) => {
  const roots = fixtureRows(120);
  const replies = roots.map((root, index) => makeRow('reply-' + String(index + 1).padStart(4, '0'), {
    parent_id: root.id, created_at: new Date(Date.UTC(2026, 10, 2, 0, index)).toISOString(),
  }));
  const database = makeDatabase(t, { rows: [...roots, ...replies] });
  const event = eventWithDatabase(database);
  const result = await readComments(event, 'a-story', 999999);
  assert.equal(result.comments.length, 100);
  assert.equal(result.comments.filter(({ parentId }) => parentId).length, 50);
  assert.equal(result.comments.filter(({ parentId }) => !parentId).length, 50);
  assert.ok(result.nextCursor);
  assert.equal((await readComments(event, 'a-story', -20)).comments.length, 2);
  assert.equal((await readComments(event, 'a-story', Number.NaN)).comments.length, 40);
});

for (const state of ['missing', 'hidden', 'another-article', 'nested']) {
  test('a reply stays visible when its context root is ' + state, async (t) => {
    const root = makeRow('parent-01', {
      status: state === 'hidden' ? 'hidden' : 'visible',
      article_slug: state === 'another-article' ? 'another-story' : 'a-story',
      parent_id: state === 'nested' ? 'other-root' : null,
      text: '不应泄漏的原评论',
    });
    const database = makeDatabase(t, { rows: [
      ...(state === 'missing' ? [] : [root]),
      makeRow('reply-001', { parent_id: root.id, text: '仍然可读的回复', created_at: '2026-11-26T00:01:00.000Z' }),
    ] });
    const result = await readComments(eventWithDatabase(database), 'a-story', 1);
    assert.deepEqual(result.comments.map(({ id, parentId, canReply, text }) => ({ id, parentId, canReply, text })), [
      { id: 'reply-001', parentId: null, canReply: false, text: '仍然可读的回复' },
    ]);
  });
}

test('hiding and restoring a root preserves stored reply links and reconnects fresh pages', async (t) => {
  const root = makeRow('parent-01', { text: '暂时隐藏的原评论', ip_hash: 'root-source-hash' });
  const reply = makeRow('reply-001', { parent_id: root.id, created_at: '2026-11-26T00:01:00.000Z' });
  const database = makeDatabase(t, { rows: [root, reply] });
  const event = eventWithDatabase(database);
  const originalRoot = { ...database.getRow(root.id) };
  const originalReply = { ...database.getRow(reply.id) };
  const setStatus = database.sqlite.prepare('UPDATE article_comments SET status = ? WHERE id = ?');

  const visible = await readComments(event, 'a-story', 1);
  assert.deepEqual(visible.comments.map(({ id, parentId, canReply }) => ({ id, parentId, canReply })), [
    { id: root.id, parentId: null, canReply: true },
    { id: reply.id, parentId: root.id, canReply: false },
  ]);
  setStatus.run('hidden', root.id);
  const hidden = await readComments(event, 'a-story', 1);
  assert.deepEqual(hidden.comments.map(({ id, parentId, canReply }) => ({ id, parentId, canReply })), [
    { id: reply.id, parentId: null, canReply: false },
  ]);
  assert.deepEqual({ ...database.getRow(reply.id) }, originalReply, 'display promotion never rewrites parent_id');
  assert.deepEqual({ ...database.getRow(root.id) }, { ...originalRoot, status: 'hidden' });
  await assert.rejects(createComment(event, { articleSlug: 'a-story', text: '不能回复隐藏的原评论', parentId: root.id }), CommentValidationError);
  await assert.rejects(createComment(event, { articleSlug: 'a-story', text: '不能回复临时独立的纸条', parentId: reply.id }), CommentValidationError);

  setStatus.run('visible', root.id);
  const restored = await readComments(event, 'a-story', 1);
  assert.deepEqual(restored, visible, 'a new GET recovers root context without moving the page cursor');
  assert.deepEqual({ ...database.getRow(root.id) }, originalRoot);
  assert.deepEqual({ ...database.getRow(reply.id) }, originalReply);
});

test('root restoration leaves independently hidden replies hidden until they are restored', async (t) => {
  const root = makeRow('parent-01');
  const hiddenReply = makeRow('reply-001', { parent_id: root.id, status: 'hidden', created_at: '2026-11-26T00:01:00.000Z' });
  const visibleReply = makeRow('reply-002', { parent_id: root.id, created_at: '2026-11-26T00:02:00.000Z' });
  const database = makeDatabase(t, { rows: [root, hiddenReply, visibleReply] });
  const event = eventWithDatabase(database);
  const setStatus = database.sqlite.prepare('UPDATE article_comments SET status = ? WHERE id = ?');
  setStatus.run('hidden', root.id);
  assert.deepEqual((await readComments(event, 'a-story')).comments.map(({ id }) => id), [visibleReply.id]);
  setStatus.run('visible', root.id);
  assert.deepEqual((await readComments(event, 'a-story')).comments.map(({ id }) => id), [root.id, visibleReply.id]);
  assert.equal(database.getRow(hiddenReply.id).status, 'hidden');
  assert.equal(database.getRow(hiddenReply.id).parent_id, root.id);
  setStatus.run('visible', hiddenReply.id);
  const restored = await readComments(event, 'a-story');
  assert.deepEqual(restored.comments.map(({ id }) => id), [root.id, hiddenReply.id, visibleReply.id]);
  assert.ok(restored.comments.filter(({ parentId }) => parentId).every((comment) => comment.parentId === root.id && comment.canReply === false));
});

test('public reads and new posts expose reply permission without status or ownership hashes', async (t) => {
  const database = makeDatabase(t);
  const event = eventWithDatabase(database, { 'cf-connecting-ip': '192.0.2.1' });
  const root = await createComment(event, { articleSlug: 'a-story', text: '新原评论' });
  const reply = await createComment(event, { articleSlug: 'a-story', text: '新回复', parentId: root.comment.id });
  assert.equal(root.comment.canReply, true);
  assert.equal(reply.comment.canReply, false);
  for (const comment of [root.comment, reply.comment, ...(await readComments(event, 'a-story')).comments]) {
    assert.deepEqual(Object.keys(comment).sort(), publicFields);
    assert.equal(typeof comment.canReply, 'boolean');
  }
  assert.ok(database.getRow(root.comment.id).ip_hash);
  assert.ok(database.getRow(root.comment.id).delete_hash);
  database.sqlite.prepare("UPDATE article_comments SET status = 'hidden' WHERE id = ?").run(root.comment.id);
  const hidden = await readComments(event, 'a-story');
  assert.equal(hidden.comments.length, 1);
  assert.deepEqual(Object.keys(hidden.comments[0]).sort(), publicFields);
  assert.equal(hidden.comments[0].canReply, false);
});

test('an author can retract a hidden root and permanently promote visible and hidden replies', async (t) => {
  const token = 'hidden-root-delete-token-123456';
  const database = makeDatabase(t, { rows: [
    makeRow('parent-01', { status: 'hidden', delete_hash: await sha256Hex(token) }),
    makeRow('reply-001', { parent_id: 'parent-01', created_at: '2026-11-26T00:01:00.000Z' }),
    makeRow('reply-002', { parent_id: 'parent-01', status: 'hidden', created_at: '2026-11-26T00:02:00.000Z' }),
  ] });
  const event = eventWithDatabase(database);
  assert.equal(await deleteComment(event, 'a-story', 'parent-01', 'wrong-delete-token-123456'), false);
  assert.equal(database.getRow('reply-001').parent_id, 'parent-01');
  assert.equal(await deleteComment(event, 'a-story', 'parent-01', token), true);
  assert.equal(database.getRow('parent-01'), undefined);
  assert.equal(database.getRow('reply-001').parent_id, null);
  assert.equal(database.getRow('reply-002').parent_id, null);
  assert.equal(database.getRow('reply-002').status, 'hidden');
  const visible = await readComments(event, 'a-story');
  assert.deepEqual(visible.comments.map(({ id, canReply }) => ({ id, canReply })), [{ id: 'reply-001', canReply: true }]);
  assert.equal(database.sqlite.prepare("UPDATE article_comments SET status = 'visible' WHERE id = ?").run('parent-01').changes, 0, 'a deleted root cannot be restored');
  database.sqlite.prepare("UPDATE article_comments SET status = 'visible' WHERE id = ?").run('reply-002');
  assert.ok((await readComments(event, 'a-story')).comments.every((comment) => comment.parentId === null && comment.canReply === true));
});

test('rejects malformed, version-mismatched and cross-article cursors before touching D1', async (t) => {
  const database = makeDatabase(t);
  const event = eventWithDatabase(database);
  const timestamp = '2026-11-26T00:00:00.000Z';
  const invalid = [
    '', 'no-json', 'a'.repeat(1025), [], ['a', 'b'], 1, {},
    cursorFor('another-story', timestamp, 'paper-0001'),
    cursorFor('a-story', timestamp, 'paper-0001', 2),
    cursorFor('a-story', '2026-02-30T00:00:00.000Z', 'paper-0001'),
    cursorFor('a-story', '2026-11-26', 'paper-0001'),
    cursorFor('a-story', timestamp, 'bad/id'),
    Buffer.from(JSON.stringify([1, 'a-story', timestamp, 'paper-0001', 'extra'])).toString('base64url'),
  ];
  for (const cursor of invalid) await assert.rejects(readComments(event, 'a-story', 20, cursor), CommentValidationError);
  assert.equal(database.calls.length, 0);
});

test('cursor encoding supports a Unicode article slug', async (t) => {
  const rows = fixtureRows(3).map((row) => ({ ...row, article_slug: '温暖的星空' }));
  const database = makeDatabase(t, { rows });
  const event = eventWithDatabase(database);
  const first = await readComments(event, '温暖的星空', 2);
  assert.match(first.nextCursor, /^[A-Za-z0-9_-]+$/);
  const second = await readComments(event, '温暖的星空', 2, first.nextCursor);
  assert.deepEqual(second.comments.map(({ id }) => id), [rows[0].id]);
});

test('database read failures return an explicit unavailable page instead of an empty shared discussion', async (t) => {
  const reported = t.mock.method(console, 'error', () => {});
  for (const throws of [false, true]) {
    const database = { prepare: () => ({ bind: () => ({ async all() {
      if (throws) throw new Error('D1 unavailable');
      return { success: false, results: [] };
    } }) }) };
    assert.deepEqual(await readComments(eventWithDatabase(database), 'a-story'), { comments: [], shared: false, nextCursor: null });
  }
  assert.equal(reported.mock.callCount(), 2);
});

test('the page query uses its tuple index and root context uses primary-key lookups', async (t) => {
  const database = makeDatabase(t, { rows: fixtureRows(5) });
  await readComments(eventWithDatabase(database), 'a-story', 2, cursorFor('a-story', '2026-11-26T00:00:00.000Z', 'paper-9999'));
  const { query, values } = database.calls[0];
  const plan = database.sqlite.prepare('EXPLAIN QUERY PLAN ' + query).all(...values).map(({ detail }) => detail);
  assert.ok(plan.some((detail) => detail.includes('idx_article_comments_page')), plan.join('\n'));
  assert.ok(plan.some((detail) => /SEARCH root USING INDEX .*\(id=\?\)/.test(detail)), plan.join('\n'));
  assert.ok(!plan.some((detail) => /TEMP B-TREE FOR (LAST TERM|RIGHT PART) OF ORDER BY/.test(detail)), plan.join('\n'));
});

test('rejects empty comment text before touching D1', async (t) => {
  const database = makeDatabase(t);
  await assert.rejects(
    createComment(eventWithDatabase(database), { articleSlug: 'a-story', text: '   ' }),
    (error) => error instanceof CommentValidationError && error.message === '评论内容不能为空',
  );
  assert.equal(database.calls.length, 0);
});

test('rejects replies to another reply so the UI can render one level consistently', async (t) => {
  const database = makeDatabase(t, { rows: [makeRow('reply-1', { parent_id: 'root-1' })] });
  await assert.rejects(
    createComment(eventWithDatabase(database), { articleSlug: 'a-story', text: '再接一句', parentId: 'reply-1' }),
    (error) => error instanceof CommentValidationError && error.message === '目前只能回复第一层评论',
  );
});

test('only the matching one-time delete token can remove a comment', async (t) => {
  const database = makeDatabase(t);
  const event = eventWithDatabase(database);
  const created = await createComment(event, { articleSlug: 'a-story', text: '留下一个脚印' });
  const wrong = await deleteComment(event, 'a-story', created.comment.id, 'wrong-token-123456');
  assert.equal(wrong, false);
  assert.equal(await deleteComment(event, 'a-story', created.comment.id, created.deleteToken), true);
});

test('a valid token cannot delete or promote replies through another article URL', async (t) => {
  const token = 'parent-delete-token-123456';
  const database = makeDatabase(t, { rows: [
    makeRow('parent-01', { delete_hash: await sha256Hex(token) }),
    makeRow('reply-001', { parent_id: 'parent-01' }),
    makeRow('foreign-01', { article_slug: 'another-story', parent_id: 'parent-01' }),
  ] });
  const event = eventWithDatabase(database);
  assert.equal(await deleteComment(event, 'another-story', 'parent-01', token), false);
  assert.ok(database.getRow('parent-01'));
  assert.equal(database.getRow('reply-001').parent_id, 'parent-01');
  assert.equal(database.getRow('foreign-01').parent_id, 'parent-01');
  assert.equal(await deleteComment(event, 'a-story', 'parent-01', token), true);
  assert.equal(database.getRow('reply-001').parent_id, null);
  assert.equal(database.getRow('foreign-01').parent_id, 'parent-01');
});

for (const invalidation of ['token-changed', 'article-changed', 'root-removed']) {
  test('does not promote replies if delete ownership becomes invalid before its transaction: ' + invalidation, async (t) => {
    const token = 'parent-delete-token-123456';
    const database = makeDatabase(t, {
      rows: [
        makeRow('parent-01', { delete_hash: await sha256Hex(token) }),
        makeRow('reply-001', { parent_id: 'parent-01' }),
      ],
      beforeBatch() {
        if (invalidation === 'token-changed') database.sqlite.prepare('UPDATE article_comments SET delete_hash = ? WHERE id = ?').run('new-owner-hash', 'parent-01');
        if (invalidation === 'article-changed') database.sqlite.prepare('UPDATE article_comments SET article_slug = ? WHERE id = ?').run('another-story', 'parent-01');
        if (invalidation === 'root-removed') database.sqlite.prepare('DELETE FROM article_comments WHERE id = ?').run('parent-01');
      },
    });
    assert.equal(await deleteComment(eventWithDatabase(database), 'a-story', 'parent-01', token), false);
    assert.equal(database.getRow('reply-001').parent_id, 'parent-01');
  });
}

test('keeps replies visible by promoting them when their root comment is removed', async (t) => {
  const token = 'parent-delete-token-123456';
  const database = makeDatabase(t, { rows: [
    { id: 'parent-01', article_slug: 'a-story', parent_id: null, name: '旅人', text: '原评论', created_at: '2026-11-26T00:00:00.000Z', delete_hash: await sha256Hex(token), status: 'visible', like_count: 0 },
    { id: 'reply-001', article_slug: 'a-story', parent_id: 'parent-01', name: '路过的人', text: '保留这条回复', created_at: '2026-11-26T00:01:00.000Z', delete_hash: 'another-hash', status: 'visible', like_count: 0 },
  ] });
  const event = eventWithDatabase(database);

  assert.equal(await deleteComment(event, 'a-story', 'parent-01', token), true);
  assert.equal(database.getRow('parent-01'), undefined);
  assert.equal(database.getRow('reply-001')?.parent_id, null);
  const result = await readComments(event, 'a-story');
  assert.deepEqual(result.comments.map(({ id, parentId, text }) => ({ id, parentId, text })), [
    { id: 'reply-001', parentId: null, text: '保留这条回复' },
  ]);
});

test('a committed reply survives a following root retraction', async (t) => {
  const token = 'parent-delete-token-123456';
  const database = makeDatabase(t, { rows: [makeRow('parent-01', { delete_hash: await sha256Hex(token) })] });
  const event = eventWithDatabase(database);
  const created = await createComment(event, { articleSlug: 'a-story', text: '先送达的回复', parentId: 'parent-01' });

  assert.equal(database.getRow(created.comment.id)?.parent_id, 'parent-01');
  assert.equal(await deleteComment(event, 'a-story', 'parent-01', token), true);
  assert.equal(database.getRow(created.comment.id)?.parent_id, null);
  assert.equal(await deleteComment(event, 'a-story', created.comment.id, created.deleteToken), true);
});

const invalidatedParents = [
  {
    name: 'is retracted',
    async invalidate(database, event, token) {
      assert.equal(await deleteComment(event, 'a-story', 'parent-01', token), true);
    },
  },
  {
    name: 'becomes hidden',
    invalidate(database) {
      database.sqlite.prepare("UPDATE article_comments SET status = 'hidden' WHERE id = ?").run('parent-01');
    },
  },
  {
    name: 'moves to another article',
    invalidate(database) {
      database.sqlite.prepare('UPDATE article_comments SET article_slug = ? WHERE id = ?').run('another-story', 'parent-01');
    },
  },
  {
    name: 'becomes a nested reply',
    invalidate(database) {
      database.sqlite.prepare('UPDATE article_comments SET parent_id = ? WHERE id = ?').run('another-root', 'parent-01');
    },
  },
];

for (const { name, invalidate } of invalidatedParents) {
  test('does not insert a reply when its checked parent ' + name + ' before the write', { timeout: 5000 }, async (t) => {
    const token = 'parent-delete-token-123456';
    const reachedInsert = deferred();
    const releaseInsert = deferred();
    t.after(() => releaseInsert.resolve());
    const database = makeDatabase(t, {
      rows: [makeRow('parent-01', { delete_hash: await sha256Hex(token) })],
      async beforeRun(statement) {
        if (!statement.query.startsWith('INSERT INTO article_comments')) return;
        reachedInsert.resolve();
        await releaseInsert.promise;
      },
    });
    const event = eventWithDatabase(database);
    const publishing = createComment(event, { articleSlug: 'a-story', text: '不应成为孤儿的回复', parentId: 'parent-01' });
    const rejected = assert.rejects(publishing, (error) => error instanceof CommentValidationError && error.message === '找不到要回复的评论');

    try {
      await reachedInsert.promise;
      await invalidate(database, event, token);
    } finally { releaseInsert.resolve(); }
    await rejected;
    assert.equal(database.sqlite.prepare('SELECT COUNT(*) AS count FROM article_comments WHERE text = ?').get('不应成为孤儿的回复').count, 0);
  });
}

test('a pending reply retraction promotes new children even if its ownership snapshot preceded promotion', { timeout: 5000 }, async (t) => {
  const rootToken = 'parent-delete-token-123456';
  const replyToken = 'reply-delete-token-123456';
  const reachedDelete = deferred();
  const releaseDelete = deferred();
  t.after(() => releaseDelete.resolve());
  let held = false;
  const database = makeDatabase(t, {
    rows: [
      makeRow('parent-01', { delete_hash: await sha256Hex(rootToken) }),
      makeRow('reply-001', { parent_id: 'parent-01', delete_hash: await sha256Hex(replyToken) }),
    ],
    async beforeBatch(statements) {
      const removesReply = statements.some(({ query, values }) => query.startsWith('DELETE FROM article_comments') && values[0] === 'reply-001');
      if (!removesReply || held) return;
      held = true;
      reachedDelete.resolve();
      await releaseDelete.promise;
    },
  });
  const event = eventWithDatabase(database);
  const retractingReply = deleteComment(event, 'a-story', 'reply-001', replyToken);
  let created;
  try {
    await reachedDelete.promise;
    assert.equal(database.getRow('reply-001')?.parent_id, 'parent-01');
    assert.equal(await deleteComment(event, 'a-story', 'parent-01', rootToken), true);
    assert.equal(database.getRow('reply-001')?.parent_id, null);
    created = await createComment(event, { articleSlug: 'a-story', text: '提升以后收到的新回复', parentId: 'reply-001' });
    assert.equal(database.getRow(created.comment.id)?.parent_id, 'reply-001');
  } finally { releaseDelete.resolve(); }

  assert.equal(await retractingReply, true);
  assert.equal(database.getRow('reply-001'), undefined);
  const result = await readComments(event, 'a-story');
  assert.deepEqual(result.comments.map(({ id, parentId }) => ({ id, parentId })), [
    { id: created.comment.id, parentId: null },
  ]);
  assert.equal(await deleteComment(event, 'a-story', created.comment.id, created.deleteToken), true);
});
