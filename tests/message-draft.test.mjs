import assert from 'node:assert/strict';
import test from 'node:test';
import { clearMessageDraft, MESSAGE_DRAFT_KEY, readMessageDraft, saveMessageDraft } from '../nuxt/composables/useMessageDraft.ts';

const memoryStorage = () => {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
    values,
  };
};

test('a bounded draft round-trips locally without changing its writing', () => {
  const store = memoryStorage();
  const draft = { name: '  旅人  ', text: '  还没写完的一句话\n' };
  assert.equal(saveMessageDraft(draft, store), true);
  assert.deepEqual(readMessageDraft(store), draft);
  assert.deepEqual([...store.values.keys()], [MESSAGE_DRAFT_KEY]);
});

test('blank, malformed, and over-limit drafts are ignored', () => {
  const store = memoryStorage();
  store.setItem(MESSAGE_DRAFT_KEY, '{broken');
  assert.equal(readMessageDraft(store), null);
  for (const draft of [
    { name: '', text: '  ' },
    { name: '', text: 'x'.repeat(501) },
    { name: 'x'.repeat(21), text: 'valid' },
  ]) {
    assert.equal(saveMessageDraft(draft, store), false);
  }
  store.setItem(MESSAGE_DRAFT_KEY, JSON.stringify({ name: '', text: 'x'.repeat(501) }));
  assert.equal(readMessageDraft(store), null);
});

test('clearing removes the local draft and storage failures stay recoverable', () => {
  const store = memoryStorage();
  assert.equal(saveMessageDraft({ name: '', text: '留在本机' }, store), true);
  assert.equal(clearMessageDraft(store), true);
  assert.equal(readMessageDraft(store), null);
  const unavailable = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } };
  assert.equal(readMessageDraft(unavailable), null);
  assert.equal(saveMessageDraft({ name: '', text: '保留在编辑框里' }, unavailable), false);
  assert.equal(clearMessageDraft(unavailable), false);
});
