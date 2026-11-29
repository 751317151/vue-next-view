/**
 * Check a deployed community API using only rejected submissions.
 * PAGES_URL selects the origin; no real message/comment is ever targeted.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = new URL(process.env.PAGES_URL || 'http://127.0.0.1:8789');
assert.ok(base.protocol === 'https:' || (base.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)), 'Use HTTPS for a deployed origin.');
assert.ok(!base.username && !base.password && base.pathname === '/' && !base.search && !base.hash, 'PAGES_URL must contain only an origin.');
const request = (route, options = {}) => fetch(new URL(route, base), {
  redirect: 'error', signal: AbortSignal.timeout(60_000), ...options,
});
const messages = await request('/api/messages');
assert.equal(messages.status, 200, 'Shared message API is available.');
assert.equal((await messages.json()).shared, true, 'The deployed MESSAGE_DB binding is enabled.');
assert.equal(messages.headers.get('cache-control'), 'no-store');

// Use a prefixed, random missing ID to exercise the secret and D1 checks
// without reading or reusing any reader's content ID.
const target = { targetKind: 'message', targetId: 'community-probe-missing-' + randomUUID(), reason: 'other' };
const json = JSON.stringify(target);
const endpoint = '/api/community/reports';
const probes = [
  { label: 'missing target', status: 404, body: json, message: '找不到这条内容，或它已不再显示' },
  { label: 'HTML accept stays JSON', status: 404, body: json, headers: { accept: 'text/html' } },
  { label: 'query route', status: 404, body: json, route: endpoint + '?source=public-smoke' },
  { label: 'trailing slash route', status: 404, body: json, route: endpoint + '/' },
  { label: 'invalid reason', status: 422, body: JSON.stringify({ ...target, reason: 'unknown' }) },
  { label: 'malformed JSON', status: 400, body: '{' },
  { label: 'form rejected', status: 415, body: 'reason=other', headers: { 'content-type': 'application/x-www-form-urlencoded' } },
  { label: 'cross-origin rejected', status: 403, body: json, headers: { origin: 'https://community-probe.invalid' } },
  { label: 'oversized request', status: 413, body: JSON.stringify({ ...target, details: 'x'.repeat(8192) }) },
];
for (const probe of probes) {
  const response = await request(probe.route || endpoint, {
    method: 'POST', body: probe.body,
    headers: { 'content-type': 'application/json', origin: base.origin, ...probe.headers },
  });
  assert.equal(response.status, probe.status, probe.label);
  assert.equal(response.headers.get('cache-control'), 'no-store', probe.label + ' is never cached.');
  assert.match(response.headers.get('content-type') || '', /application\/json/, probe.label);
  const body = await response.json();
  assert.equal(body.error, true, probe.label);
  assert.equal(body.statusCode, probe.status, probe.label);
  if (probe.message) assert.equal(body.statusMessage, probe.message, 'Business 404 confirms source protection and D1 are configured.');
  assert.equal('stack' in body, false, probe.label + ' exposes no stack.');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-frame-options'), 'DENY');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.match(response.headers.get('content-security-policy') || '', /frame-ancestors 'none'/);
}
console.log('Community public checks passed at ' + base.origin + ': shared D1/source protection reachable; ' + probes.length + ' rejected requests retain JSON, no-store and security headers. No test records created.');
