import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDeskBackup, parseDeskBackup, mergeDeskBackup, MAX_DESK_BACKUP_BYTES } from '../nuxt/utils/desk-backup.ts';

const NOW = Date.parse('2026-11-29T08:00:00.000Z');
const empty = () => ({ trail: [], stars: [], excerpts: [] });
const trail = (slug = 'warm-story', extra = {}) => ({
  slug, title: '窗边的小故事', emoji: '📖', category: '生活', progress: 0.4, at: NOW,
  headingId: '第一节', headingText: '窗边的风', ...extra,
});
const star = (slug = 'warm-story', extra = {}) => ({ slug, title: '星星落在窗边', emoji: '⭐', savedAt: NOW, ...extra });
const excerpt = (id = 'x-one', extra = {}) => ({
  id, slug: 'warm-story', title: '窗边的小故事', text: '愿每个路过的人都能带走一点温暖。', at: NOW,
  headingId: 'good-night', headingText: '晚安', ...extra,
});
const envelope = (collections = empty(), extra = {}) => ({
  format: 'blackstar-desk', version: 1, exportedAt: new Date(NOW).toISOString(), collections, ...extra,
});
const parse = (collections, extra) => parseDeskBackup(JSON.stringify(envelope(collections, extra)));
const zero = () => ({ added: 0, updated: 0, unchanged: 0, skipped: 0 });

test('exports a versioned portable backup and parses it without a browser runtime', () => {
  const collections = { trail: [trail('guide/你好')], stars: [star()], excerpts: [excerpt()] };
  const text = createDeskBackup(collections, NOW);
  const data = JSON.parse(text);
  assert.equal(data.format, 'blackstar-desk');
  assert.equal(data.version, 1);
  assert.equal(data.exportedAt, '2026-11-29T08:00:00.000Z');
  assert.deepEqual(parseDeskBackup(text), collections);
  assert.equal(MAX_DESK_BACKUP_BYTES, 512 * 1024);
  assert.ok(new TextEncoder().encode(text).byteLength < MAX_DESK_BACKUP_BYTES);
});

test('empty collections, an initial BOM, and ordinary ISO timezone forms are supported', () => {
  assert.deepEqual(parseDeskBackup(createDeskBackup(empty(), 0)), empty());
  assert.deepEqual(parseDeskBackup('\ufeff' + JSON.stringify(envelope())), empty());
  assert.deepEqual(parse(empty(), { exportedAt: '2024-02-29T08:30:00Z' }), empty());
  assert.deepEqual(parse(empty(), { exportedAt: '2026-11-29T16:00:00+08:00' }), empty());
});

test('exports and parsing select known fields and do not carry private browser tokens', () => {
  const extra = { deleteToken: 'private-delete-token', csrfToken: 'private-csrf-token', unknown: { nested: true } };
  const collections = { trail: [trail('one', extra)], stars: [star('two', extra)], excerpts: [excerpt('x-three', extra)], ...extra };
  const text = createDeskBackup(collections, NOW);
  assert.doesNotMatch(text, /private-|deleteToken|csrfToken|unknown/);
  const parsed = parse(collections, extra);
  assert.deepEqual(parsed, { trail: [trail('one')], stars: [star('two')], excerpts: [excerpt('x-three')] });
  const malicious = JSON.parse(JSON.stringify(envelope()));
  malicious.collections.stars = [JSON.parse('{"slug":"__proto__","title":"a title","savedAt":0,"__proto__":{"polluted":true}}')];
  const result = parseDeskBackup(JSON.stringify(malicious));
  assert.equal(Object.hasOwn(result.stars[0], '__proto__'), false);
  assert.equal(Object.prototype.polluted, undefined);
  assert.equal(result.stars[0].slug, '__proto__');
  const extraExcerptFields = { ...empty(), excerpts: [excerpt('one', { category: { unknown: true }, savedAt: 'not-an-excerpt-field', emoji: null })] };
  assert.deepEqual(parse(extraExcerptFields).excerpts, [excerpt('one')]);
  assert.deepEqual(parseDeskBackup(createDeskBackup(extraExcerptFields, NOW)).excerpts, [excerpt('one')]);
});

test('missing historical emoji, category and heading fields receive safe compatible defaults', () => {
  const oldTrail = { slug: 'old', title: '以前的阅读', progress: 0.2, at: 0 };
  const oldStar = { slug: 'older', title: '以前的收藏', savedAt: 0 };
  const oldExcerpt = { id: 'old-x', slug: 'old', title: '以前的阅读', text: '一段仍然值得留下的话。', at: 0 };
  const result = parse({ trail: [oldTrail], stars: [oldStar], excerpts: [oldExcerpt] });
  assert.deepEqual(result, { trail: [{ ...oldTrail, emoji: '📖' }], stars: [{ ...oldStar, emoji: '⭐' }], excerpts: [oldExcerpt] });
  assert.deepEqual(parseDeskBackup(createDeskBackup(result, NOW)), result);
});

test('local legacy star timestamps use zero during export and merge but malformed imported times are rejected', () => {
  const old = { slug: 'old', title: '以前的收藏' };
  const collections = { ...empty(), stars: [old] };
  const expected = { ...old, emoji: '⭐', savedAt: 0 };
  assert.deepEqual(parseDeskBackup(createDeskBackup(collections, NOW)).stars, [expected]);
  assert.deepEqual(mergeDeskBackup(collections, empty()).collections.stars, [expected]);
  assert.throws(() => parse(collections), /收藏时间/);
  assert.throws(() => createDeskBackup({ ...empty(), stars: [{ ...old, savedAt: 'bad' }] }, NOW), /收藏时间/);
});

test('malformed JSON, envelope shape, unknown versions, and invalid dates fail with friendly messages', () => {
  assert.throws(() => parseDeskBackup('{broken'), /JSON/);
  for (const value of [null, [], 1, 'hello']) assert.throws(() => parseDeskBackup(JSON.stringify(value)), /行李箱/);
  assert.throws(() => parse(empty(), { format: 'some-other-backup' }), /不是 BlackStar/);
  for (const version of [0, 2, '1', null]) assert.throws(() => parse(empty(), { version }), /版本/);
  for (const exportedAt of [null, 123, '', 'yesterday', '2026-11-29', '2026-02-30T00:00:00.000Z', '2025-02-29T00:00:00Z', '2026-13-01T00:00:00Z', '2026-11-29T24:01:00Z', '2026-11-29T08:60:00Z', '2026-11-29T08:00:00+24:00']) {
    assert.throws(() => parse(empty(), { exportedAt }), /导出时间/);
  }
  for (const now of [NaN, Infinity, -1, 8.64e15 + 1, 8.64e15]) assert.throws(() => createDeskBackup(empty(), now), /导出时间/);
});

test('all three collections must exist as bounded arrays', () => {
  assert.throws(() => parse(undefined, { collections: null }), /书桌收藏/);
  for (const key of ['trail', 'stars', 'excerpts']) {
    for (const value of [undefined, null, {}, '[]']) assert.throws(() => parse({ ...empty(), [key]: value }), /列表/);
    const sample = key === 'trail' ? trail() : key === 'stars' ? star() : excerpt();
    assert.throws(() => parse({ ...empty(), [key]: Array.from({ length: 501 }, () => sample) }), /500/);
    assert.equal(parse({ ...empty(), [key]: Array.from({ length: 500 }, () => sample) })[key].length, 500);
  }
});

test('the entire file is rejected when any record is invalid instead of silently dropping it', () => {
  for (const key of ['trail', 'stars', 'excerpts']) {
    const valid = key === 'trail' ? trail() : key === 'stars' ? star() : excerpt();
    for (const item of [null, [], 'record', { ...valid, title: '' }, { ...valid, slug: 7 }]) {
      assert.throws(() => parse({ ...empty(), [key]: [valid, item] }), /第 2 条/);
    }
  }
  for (const key of ['trail', 'stars', 'excerpts']) {
    assert.throws(() => createDeskBackup({ ...empty(), [key]: new Array(1) }, NOW), /第 1 条/);
  }
});

test('article slugs accept Chinese directories but reject unsafe paths and unbounded strings', () => {
  for (const slug of ['日记/十一月的小事', 'guide/deep_part-2', 'post.v2']) assert.equal(parse({ ...empty(), stars: [star(slug)] }).stars[0].slug, slug);
  for (const slug of ['', ' ', '../secrets', 'guide/../secrets', './post', '/post', 'post/', 'guide//post', 'https://evil.example', 'javascript:alert(1)', 'post?next=evil', 'post#heading', 'guide\\post', 'post%2f..', 'post\u0000', 'x'.repeat(513)]) {
    assert.throws(() => parse({ ...empty(), stars: [star(slug)] }), /文章标识/);
  }
  for (const title of [null, ' ', 'x'.repeat(513), 'title\u0000']) assert.throws(() => parse({ ...empty(), stars: [star('one', { title })] }), /文章标题/);
  for (const category of [null, 123, 'x'.repeat(129)]) assert.throws(() => parse({ ...empty(), stars: [star('one', { category })] }), /分类/);
  for (const emoji of [null, 123, 'x'.repeat(33)]) assert.throws(() => parse({ ...empty(), stars: [star('one', { emoji })] }), /表情/);
});

test('progress, timestamps, headings, excerpt identifiers and text have strict limits', () => {
  for (const progress of [null, '0.5', -0.01, 1.01, NaN, Infinity]) {
    assert.throws(() => createDeskBackup({ ...empty(), trail: [trail('one', { progress })] }, NOW), /阅读进度/);
  }
  for (const value of [null, '100', -1, NaN, Infinity, 8.64e15 + 1]) {
    assert.throws(() => createDeskBackup({ ...empty(), trail: [trail('one', { at: value })] }, NOW), /阅读时间/);
    assert.throws(() => createDeskBackup({ ...empty(), stars: [star('one', { savedAt: value })] }, NOW), /收藏时间/);
    assert.throws(() => createDeskBackup({ ...empty(), excerpts: [excerpt('one', { at: value })] }, NOW), /摘抄时间/);
  }
  for (const field of ['headingId', 'headingText']) {
    for (const value of [null, 123, 'x'.repeat(513), 'bad\u0000']) {
      assert.throws(() => parse({ ...empty(), trail: [trail('one', { [field]: value })] }), /小节/);
      assert.throws(() => parse({ ...empty(), excerpts: [excerpt('one', { [field]: value })] }), /小节/);
    }
  }
  for (const id of ['', '../one', 'x one', 'x'.repeat(161)]) assert.throws(() => parse({ ...empty(), excerpts: [excerpt(id)] }), /摘抄标识/);
  for (const text of ['', 'abc', '    ', null, 'x'.repeat(401)]) assert.throws(() => parse({ ...empty(), excerpts: [excerpt('one', { text })] }), /句子/);
});

test('size limits use UTF-8 bytes and apply before parsing as well as during export', () => {
  assert.throws(() => parseDeskBackup(' '.repeat(MAX_DESK_BACKUP_BYTES + 1)), /512 KiB/);
  const unicode = JSON.stringify(envelope(empty(), { note: '暖'.repeat(Math.ceil(MAX_DESK_BACKUP_BYTES / 3)) }));
  assert.ok(unicode.length < MAX_DESK_BACKUP_BYTES);
  assert.throws(() => parseDeskBackup(unicode), /512 KiB/);
  const base = JSON.stringify(envelope());
  assert.deepEqual(parseDeskBackup(base.padEnd(MAX_DESK_BACKUP_BYTES, ' ')), empty());
  assert.throws(() => createDeskBackup({
    ...empty(), excerpts: Array.from({ length: 500 }, (_, i) => excerpt('x-' + i, { text: '暖'.repeat(400) })),
  }, NOW), /512 KiB/);
});

test('reading merges advance progress with its heading while preserving current metadata', () => {
  const current = { ...empty(), trail: [trail('one', { at: NOW, progress: 0.3 })] };
  const incoming = { ...empty(), trail: [trail('one', { at: NOW - 1, progress: 0.8, title: '旧标题', category: '旧分类', emoji: '💤', headingId: 'later', headingText: '更远的小节' })] };
  const result = mergeDeskBackup(current, incoming);
  assert.deepEqual(result.collections.trail, [trail('one', { progress: 0.8, headingId: 'later', headingText: '更远的小节' })]);
  assert.deepEqual(result.summary.trail, { added: 0, updated: 1, unchanged: 0, skipped: 0 });
  const withoutHeading = trail('one', { progress: 0.9, at: NOW + 1 });
  delete withoutHeading.headingId;
  delete withoutHeading.headingText;
  const advanced = mergeDeskBackup(current, { ...empty(), trail: [withoutHeading] }).collections.trail[0];
  assert.equal(Object.hasOwn(advanced, 'headingId'), false);
  assert.equal(Object.hasOwn(advanced, 'headingText'), false);
  assert.equal(advanced.at, NOW + 1);
});

test('equal or lesser reading progress cannot move an existing bookmark or overwrite its time', () => {
  const current = { ...empty(), trail: [trail('one', { progress: 0.8 })] };
  for (const progress of [0.2, 0.8]) {
    const result = mergeDeskBackup(current, { ...empty(), trail: [trail('one', { progress, at: NOW + 100, headingId: 'earlier' })] });
    assert.deepEqual(result.collections, current);
    assert.deepEqual(result.summary.trail, { ...zero(), unchanged: 1 });
  }
});

test('current stars and excerpts win duplicates while identical sentences with different IDs survive', () => {
  const current = { ...empty(), stars: [star('one')], excerpts: [excerpt('same-id')] };
  const incoming = { ...empty(), stars: [star('one', { title: 'another title', savedAt: NOW + 1 })], excerpts: [excerpt('same-id', { text: '别的文本不会覆盖原来的句子。' }), excerpt('different-id')] };
  const result = mergeDeskBackup(current, incoming);
  assert.deepEqual(result.collections.stars, current.stars);
  assert.deepEqual(result.collections.excerpts, [...current.excerpts, excerpt('different-id')]);
  assert.deepEqual(result.summary.stars, { ...zero(), unchanged: 1 });
  assert.deepEqual(result.summary.excerpts, { ...zero(), added: 1, unchanged: 1 });
});

test('all capacities preserve current records and fill remaining spaces with the newest incoming records', () => {
  for (const [key, make, capacity, time] of [['trail', trail, 24, 'at'], ['stars', star, 60, 'savedAt'], ['excerpts', excerpt, 80, 'at']]) {
    const currentItems = Array.from({ length: capacity - 1 }, (_, i) => make('local-' + i, { [time]: i }));
    const incoming = [make('old', { [time]: 1 }), make('newest', { [time]: NOW }), make('middle', { [time]: NOW - 1 })];
    const result = mergeDeskBackup({ ...empty(), [key]: currentItems }, { ...empty(), [key]: incoming });
    assert.equal(result.collections[key].length, capacity);
    assert.deepEqual(new Set(result.collections[key].map((item) => key === 'excerpts' ? item.id : item.slug)), new Set([...currentItems.map((item) => key === 'excerpts' ? item.id : item.slug), 'newest']));
    assert.equal(result.collections[key][0][key === 'excerpts' ? 'id' : 'slug'], 'newest');
    assert.deepEqual(result.summary[key], { ...zero(), added: 1, skipped: 2 });
  }
});

test('full collections can still advance existing reading progress without evicting anything', () => {
  const current = { ...empty(), trail: Array.from({ length: 24 }, (_, i) => trail('local-' + i, { progress: 0.1, at: i })) };
  const result = mergeDeskBackup(current, { ...empty(), trail: [trail('new'), trail('local-0', { progress: 1 })] });
  assert.equal(result.collections.trail.length, 24);
  assert.equal(result.collections.trail.find((item) => item.slug === 'local-0').progress, 1);
  assert.deepEqual(result.summary.trail, { ...zero(), updated: 1, skipped: 1 });
});

test('duplicate incoming identities use one slot and stable tie ordering', () => {
  const result = mergeDeskBackup(empty(), {
    trail: [trail('one', { progress: 0.2 }), trail('one', { progress: 0.8 })],
    stars: [star('same'), star('same', { title: 'do not replace' }), star('other')],
    excerpts: [excerpt('same'), excerpt('same', { text: '不要覆盖已经接纳的句子。' })],
  });
  assert.equal(result.collections.trail.length, 1);
  assert.equal(result.collections.trail[0].progress, 0.8);
  assert.deepEqual(result.collections.stars.map((item) => item.slug), ['same', 'other']);
  assert.equal(result.collections.stars[0].title, star().title);
  assert.equal(result.collections.excerpts.length, 1);
  assert.deepEqual(result.summary.trail, { ...zero(), added: 1, updated: 1 });
});

test('merging does not mutate or share records with either input and never truncates existing overflow', () => {
  const current = { trail: [trail('local')], stars: [star('local')], excerpts: [excerpt('local')] };
  const incoming = { trail: [trail('incoming')], stars: [star('incoming')], excerpts: [excerpt('incoming')] };
  const before = structuredClone({ current, incoming });
  const result = mergeDeskBackup(current, incoming);
  assert.deepEqual({ current, incoming }, before);
  for (const key of ['trail', 'stars', 'excerpts']) {
    result.collections[key][0].title = 'changed';
    result.collections[key][1].title = 'also changed';
  }
  assert.deepEqual({ current, incoming }, before);
  const overflow = Array.from({ length: 25 }, (_, i) => trail('old-' + i));
  const full = mergeDeskBackup({ ...empty(), trail: overflow }, { ...empty(), trail: [trail('new')] });
  assert.equal(full.collections.trail.length, 25);
  assert.deepEqual(full.summary.trail, { ...zero(), skipped: 1 });
});

test('empty merge reports no changes and produces a portable export', () => {
  const result = mergeDeskBackup(empty(), empty());
  assert.deepEqual(result, { collections: empty(), summary: { trail: zero(), stars: zero(), excerpts: zero() } });
  assert.deepEqual(parseDeskBackup(createDeskBackup(result.collections, NOW)), empty());
});
