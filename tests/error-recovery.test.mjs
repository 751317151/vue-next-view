import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getRecoveryCopy, getRecoveryStatus, getSafeRecoveryPath } from '../nuxt/utils/error-recovery.ts';

test('status supports modern and legacy Nuxt errors without arbitrary status text', () => {
  assert.equal(getRecoveryStatus({ status: 410, statusCode: 404 }), 410);
  assert.equal(getRecoveryStatus({ status: 200, statusCode: 429 }), 429);
  for (const status of [undefined, null, '404', NaN, Infinity, 399, 600, 503.5]) assert.equal(getRecoveryStatus({ status }), 500);
});

test('missing, retired, forbidden and temporary failures offer accurate fixed recovery copy', () => {
  for (const status of [404, 410, 401, 403]) assert.equal(getRecoveryCopy(status).retry, false);
  for (const status of [408, 429, 500, 503, 504]) assert.equal(getRecoveryCopy(status).retry, true);
  assert.equal(getRecoveryCopy(404).title, '这条路好像走丢了');
  assert.notEqual(getRecoveryCopy(410).title, getRecoveryCopy(404).title);
  assert.notEqual(getRecoveryCopy(429).title, getRecoveryCopy(503).title);
  assert.equal(getRecoveryCopy(400).retry, false);
});

test('previous page accepts only native same-origin application paths', () => {
  const current = 'https://blog.example/article/missing?q=one';
  assert.equal(getSafeRecoveryPath('/search?q=Nuxt#results', current), '/search?q=Nuxt#results');
  assert.equal(getSafeRecoveryPath('/', current), '/');
  assert.equal(getSafeRecoveryPath('/article/missing?q=two', current), '/article/missing?q=two');
  const slash = String.fromCharCode(92);
  for (const value of [undefined, null, {}, '', 'https://evil.example/', '//evil.example/', '/' + slash + 'evil.example/', slash + slash + 'evil.example/', 'javascript:alert(1)', '#top', '/article/missing?q=one#new', '/__nuxt_error', '/a' + String.fromCharCode(10) + 'b', '/ a', '/a' + String.fromCharCode(9) + 'b']) {
    assert.equal(getSafeRecoveryPath(value, current), '', String(value));
  }
  assert.equal(getSafeRecoveryPath('/', 'invalid URL'), '');
});
