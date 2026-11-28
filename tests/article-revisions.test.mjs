import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildArticleSeo } from '../src/seo/metadata.ts';
import {
  ArticleRevisionError,
  parseArticleRevisions,
  reconcileArticleRevisionDate,
} from '../src/utils/article-revisions.ts';

test('sorts and validates published revision notes', () => {
  const revisions = parseArticleRevisions(JSON.stringify([
    { date: '2026-01-10', note: '补充示例' },
    { date: '2026-02-02', note: '更新链接' },
  ]));
  assert.deepEqual(revisions, [
    { date: '2026-02-02', note: '更新链接' },
    { date: '2026-01-10', note: '补充示例' },
  ]);
  assert.equal(reconcileArticleRevisionDate({ publishedAt: '2025-12-01', updatedAt: '2026-02-02', revisions }), '2026-02-02');
});

test('derives updatedAt from the newest revision when it is omitted', () => {
  const revisions = parseArticleRevisions([{ date: '2026-03-04', note: '补充表格' }]);
  assert.equal(reconcileArticleRevisionDate({ publishedAt: '2026-01-01', revisions }), '2026-03-04');
});

test('rejects malformed, duplicate and future-looking custom data', () => {
  assert.throws(() => parseArticleRevisions('{not json'), ArticleRevisionError);
  assert.throws(() => parseArticleRevisions([{ date: '2026-02-30', note: '坏日期' }]), ArticleRevisionError);
  assert.throws(() => parseArticleRevisions([{ date: '2026-02-02', note: '' }]), ArticleRevisionError);
  assert.throws(() => parseArticleRevisions([
    { date: '2026-02-02', note: '一' },
    { date: '2026-02-02', note: '二' },
  ]), ArticleRevisionError);
});

test('keeps a revision from preceding publication', () => {
  const revisions = parseArticleRevisions([{ date: '2025-01-01', note: '早于发布' }]);
  assert.throws(
    () => reconcileArticleRevisionDate({ publishedAt: '2026-01-01', revisions }),
    ArticleRevisionError,
  );
});

test('validates older revisions even when the latest revision follows publication', () => {
  const revisions = parseArticleRevisions([
    { date: '2026-02-02', note: '有效的新修订' },
    { date: '2025-12-31', note: '早于发布的旧修订' },
  ]);
  assert.throws(
    () => reconcileArticleRevisionDate({ publishedAt: '2026-01-01', revisions }),
    /修订日期不能早于发布日期/,
  );
});

test('keeps each revision identity stable when a newer note is published', () => {
  const url = 'https://example.com/article/a-story';
  const oldRevision = { date: '2026-01-10', note: '补充示例' };
  const newerRevision = { date: '2026-02-02', note: '更新链接' };
  const article = (revisions) => buildArticleSeo({ title: '修订记录', url, revisions }).jsonLd['@graph'][0];
  const previous = article([oldRevision]).hasPart[0];
  const updated = article([newerRevision, oldRevision]).hasPart;

  assert.deepEqual(updated[1], previous);
  assert.equal(previous['@id'], url + '#revision-2026-01-10');
  assert.equal(previous.url, previous['@id']);
  assert.equal(updated[0].url, url + '#revision-2026-02-02');
});
