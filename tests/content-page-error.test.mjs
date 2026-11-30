import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFetchError } from 'ofetch';
import { getContentPageError } from '../nuxt/utils/content-page-error.ts';

const article = { resource: 'article' };

test('absent primary data without an error is a fatal resource-specific 404', () => {
  const messages = { article: '文章不存在', glint: '微光不存在', category: '分类不存在', tag: '标签不存在' };
  for (const [resource, statusMessage] of Object.entries(messages)) {
    for (const error of [null, undefined]) {
      assert.deepEqual(getContentPageError(error, { resource }), { statusCode: 404, statusMessage, fatal: true });
    }
  }
});

test('network and timeout errors remain temporary failures rather than missing pages', () => {
  for (const error of [new Error('connection refused'), new DOMException('Timed out', 'TimeoutError')]) {
    assert.deepEqual(getContentPageError(error, article), {
      statusCode: 503, statusMessage: '内容暂时无法加载，请稍后重试', fatal: true,
    });
  }
});

test('real ofetch HTTP error getters retain their status and discard unsafe payload text', () => {
  const response = new Response(null, { status: 403, statusText: 'private upstream reason' });
  response._data = { statusCode: 404, message: '<script>private data</script>' };
  const error = createFetchError({ request: '/api/private?token=secret', response });
  assert.deepEqual(getContentPageError(error, article), {
    statusCode: 403, statusMessage: '暂时无法访问此内容', fatal: true,
  });
});

test('real ofetch no-response errors are temporary failures', () => {
  const error = createFetchError({ request: '/api/articles/example', error: new Error('fetch failed') });
  assert.equal(getContentPageError(error, article).statusCode, 503);
});

test('known Nuxt, HTTP response, and serialized error fields are recognized', () => {
  const errors = [
    { status: 410 },
    { statusCode: 410 },
    { response: { status: 410 } },
    { data: { status: 410 } },
    { data: { statusCode: 410 } },
  ];
  for (const error of errors) {
    assert.deepEqual(getContentPageError(error, article), {
      statusCode: 410, statusMessage: '这份内容已不再提供', fatal: true,
    });
  }
});

test('top-level HTTP status takes precedence over legacy, response and body fields', () => {
  assert.equal(getContentPageError({ status: 429, statusCode: 403, response: { status: 404 }, data: { status: 500 } }, article).statusCode, 429);
  assert.equal(getContentPageError({ statusCode: 503, response: { status: 404 }, data: { status: 410 } }, article).statusCode, 503);
  assert.equal(getContentPageError({ response: { status: 500 }, data: { status: 404, statusCode: 403 } }, article).statusCode, 500);
  assert.equal(getContentPageError({ data: { status: 410, statusCode: 404 } }, article).statusCode, 410);
});

test('invalid status fields do not mask a lower-priority valid status', () => {
  assert.equal(getContentPageError({ status: '404', statusCode: 0, response: { status: 403 } }, article).statusCode, 403);
  assert.equal(getContentPageError({ status: NaN, statusCode: 200, response: { status: 302 }, data: { status: 410 } }, article).statusCode, 410);
});

test('valid 4xx and 5xx status codes are preserved with safe messages', () => {
  for (const status of [400, 401, 403, 404, 408, 410, 422, 429, 500, 502, 503, 504, 599]) {
    const result = getContentPageError({ status }, article);
    assert.equal(result.statusCode, status);
    assert.equal(result.fatal, true);
    assert.match(result.statusMessage, /[一-鿿]/u);
  }
});

test('rate limiting, access and timeout messages remain distinct and fixed', () => {
  for (const [status, statusMessage] of [
    [401, '请先登录后再查看此内容'],
    [403, '暂时无法访问此内容'],
    [408, '内容请求超时，请稍后重试'],
    [429, '访问有些频繁，请稍后再试'],
    [504, '内容请求超时，请稍后重试'],
  ]) assert.equal(getContentPageError({ status }, article).statusMessage, statusMessage);
});

test('unsupported, coerced and malformed statuses become 503', () => {
  for (const status of ['404', 0, 200, 301, 399, 600, 404.5, NaN, Infinity, true, null]) {
    assert.equal(getContentPageError({ status }, article).statusCode, 503);
  }
  for (const error of ['', '404', false, 0, [], {}]) {
    assert.equal(getContentPageError(error, article).statusCode, 503);
  }
});

test('raw messages, stacks and body fields never become visible error text', () => {
  const secret = '<script>token=secret</script>';
  for (const status of [403, 404, 410, 429, 500, undefined]) {
    const clean = getContentPageError({ status }, article);
    const unsafe = getContentPageError({
      status, message: secret, statusMessage: secret, statusText: secret, stack: secret,
      data: { message: secret, detail: secret },
    }, article);
    assert.deepEqual(unsafe, clean);
    assert.equal(JSON.stringify(unsafe).includes(secret), false);
  }
});

test('missing required dependencies and dependency 404s become 503', () => {
  const options = { resource: 'category', source: 'dependency' };
  for (const error of [undefined, null, { status: 404 }, { statusCode: 404 }, { response: { status: 404 } }, { data: { status: 404 } }, { data: { statusCode: 404 } }]) {
    assert.deepEqual(getContentPageError(error, options), {
      statusCode: 503, statusMessage: '内容暂时无法加载，请稍后重试', fatal: true,
    });
  }
});

test('other required dependency HTTP failures keep their status', () => {
  for (const status of [403, 410, 429, 500, 503]) {
    assert.equal(getContentPageError({ status }, { resource: 'tag', source: 'dependency' }).statusCode, status);
  }
});
