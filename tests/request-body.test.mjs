import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEvent } from 'h3';
import { readRetractionBody } from '../server/utils/request-body.ts';

const payload = { id: 'paper-001', token: 'private-delete-token' };
const event = (body = payload) => createEvent({
  method: 'DELETE', url: '/api/messages',
  headers: { 'content-type': 'application/json', 'content-length': '80' },
  body: Buffer.from(JSON.stringify(body)),
}, {});
const workerRequest = (body = JSON.stringify(payload)) => new Request('https://example.test/api/messages', {
  method: 'DELETE', headers: { 'content-type': 'application/json' }, body,
});

test('reads the original Cloudflare DELETE request without waiting on an unforwarded Node stream', async () => {
  const request = workerRequest();
  const input = event();
  delete input.node.req.body;
  input.context.cloudflare = { request };
  assert.deepEqual(await readRetractionBody(input), payload);
  assert.equal(request.bodyUsed, true);
});

test('preserves H3 buffered JSON parsing in the Node runtime', async () => {
  assert.deepEqual(await readRetractionBody(event()), payload);
});

test('uses the adapter buffer when a future Worker adapter already consumed the original stream', async () => {
  const request = workerRequest();
  await request.arrayBuffer();
  const input = event();
  input.context.cloudflare = { request };
  assert.deepEqual(await readRetractionBody(input), payload);
});

test('malformed or absent Worker JSON rejects so routes can return their recoverable 400', async () => {
  for (const body of ['{broken', '']) {
    const input = event();
    input.context.cloudflare = { request: workerRequest(body) };
    await assert.rejects(readRetractionBody(input), SyntaxError);
  }
});
