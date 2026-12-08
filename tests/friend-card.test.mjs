import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFriendCard, formatFriendCard } from '../src/utils/friend-card.ts';

test('the downloadable card contains only the five public exchange fields', () => {
  assert.deepEqual(createFriendCard('https://blog.example.test/'), {
    name: '生活倒影', link: 'https://blog.example.test/',
    avatar: 'https://blog.example.test/luffy.jpg',
    descr: '把技术、生活和灵感，写成会发光的小故事。',
    rss: 'https://blog.example.test/rss.xml',
  });
});

test('root links discard configured paths, query strings, fragments and credentials', () => {
  const expected = createFriendCard('https://blog.example.test');
  for (const source of ['https://blog.example.test/', 'https://blog.example.test/path/?private=1#secret', 'https://user:password@blog.example.test/']) {
    assert.deepEqual(createFriendCard(source), expected);
  }
});

test('plain text and JSON exchange formats share exactly the same identity', () => {
  const card = createFriendCard('https://博客.example:8443/nested');
  const parsed = JSON.parse(JSON.stringify(card));
  assert.equal(formatFriendCard(card), [
    '名称：' + parsed.name, '链接：' + parsed.link, '一句介绍：' + parsed.descr,
    '头像：' + parsed.avatar, '订阅：' + parsed.rss,
  ].join('\n'));
  assert.equal(new URL(card.link).port, '8443');
  assert.equal(new URL(card.avatar).origin, new URL(card.rss).origin);
});

test('local HTTP development keeps a real port without acquiring a request path', () => {
  assert.equal(createFriendCard('http://127.0.0.1:4173/friend?draft=1').link, 'http://127.0.0.1:4173/');
});

test('non-web or invalid configuration cannot turn a friend card into a script or file link', () => {
  for (const source of ['javascript:alert(1)', 'data:text/html,hello', 'file:///private/a', 'ftp://example.test', 'not a URL', '']) {
    assert.throws(() => createFriendCard(source));
  }
});
