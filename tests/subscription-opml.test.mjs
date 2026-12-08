import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createSubscriptionOpml, subscriptionLinks } from '../src/utils/subscription-opml.ts';

const globals = ['defineEventHandler', 'useRuntimeConfig', 'getRequestURL', 'setResponseHeader'];
const saved = new Map(globals.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
globalThis.defineEventHandler = (handler) => handler;
globalThis.useRuntimeConfig = (event) => ({ public: { siteUrl: event.siteUrl || '' } });
globalThis.getRequestURL = (event) => new URL(event.requestUrl);
globalThis.setResponseHeader = (event, name, value) => event.headers.set(name, value);
const { default: route } = await import('../server/routes/rss.opml.ts');
after(() => {
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globalThis[name];
  }
});

const render = (overrides = {}) => {
  const event = {
    headers: new Headers(),
    requestUrl: 'https://request.example.test/rss.opml?note=private-query',
    context: { reader: 'private-reader', excerpts: ['private-excerpt'] },
    ...overrides,
  };
  return { xml: route(event), headers: event.headers };
};

test('the OPML 2.0 document contains exactly one complete public RSS outline', () => {
  const xml = createSubscriptionOpml('https://blog.example.test/', '生活倒影');
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">'));
  assert.match(xml, /<head>\s*<title>生活倒影 · 文章与微光<\/title>\s*<\/head>/);
  assert.equal([...xml.matchAll(/<outline\b/g)].length, 1);
  assert.match(xml, /<body>\s*<outline type="rss" text="生活倒影 · 文章与微光" title="生活倒影 · 文章与微光" xmlUrl="https:\/\/blog\.example\.test\/rss\.xml" htmlUrl="https:\/\/blog\.example\.test\/" \/>\s*<\/body>/);
  assert.ok(xml.endsWith('</opml>\n'));
});

test('XML escapes both title text and outline attributes without admitting markup', () => {
  const xml = createSubscriptionOpml('https://blog.example.test/', 'A & B <tag> "quote" \'single\'\t\n\r\u0000\u000B\uFFFE');
  const escaped = 'A &amp; B &lt;tag&gt; &quot;quote&quot; &apos;single&apos;&#9;&#10;&#13; · 文章与微光';
  assert.ok(xml.includes('<title>' + escaped + '</title>'));
  assert.ok(xml.includes('text="' + escaped + '" title="' + escaped + '"'));
  assert.doesNotMatch(xml, /<tag>|[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/);
});

test('address and file share canonical root URLs, independent of paths and queries', () => {
  for (const origin of ['https://blog.example.test', 'https://blog.example.test/', 'https://blog.example.test/path?private=1#note']) {
    const links = subscriptionLinks(origin);
    assert.deepEqual(links, { feed: 'https://blog.example.test/rss.xml', home: 'https://blog.example.test/' });
    const xml = createSubscriptionOpml(origin, '生活倒影');
    assert.ok(xml.includes('xmlUrl="' + links.feed + '" htmlUrl="' + links.home + '"'));
    assert.doesNotMatch(xml, /private=1|#note/);
  }
});

test('the runtime download has attachment, XML, noindex and bounded public-cache headers', () => {
  const { xml, headers } = render({ siteUrl: 'https://canonical.example.test/' });
  assert.equal(headers.get('content-type'), 'text/x-opml; charset=utf-8');
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  assert.equal(headers.get('x-robots-tag'), 'noindex');
  assert.equal(headers.get('cache-control'), 'public, max-age=300');
  assert.equal(headers.get('content-disposition'), 'attachment; filename="blackstar.opml"; filename*=UTF-8\'\'' + encodeURIComponent('生活倒影.opml'));
  assert.ok(xml.includes('xmlUrl="https://canonical.example.test/rss.xml"'));
  assert.doesNotMatch(xml, /request\.example\.test|private-query|private-reader|private-excerpt|owner|dateCreated|dateModified/);
});

test('an unconfigured runtime download uses only the request origin', () => {
  const { xml } = render();
  assert.ok(xml.includes('xmlUrl="https://request.example.test/rss.xml" htmlUrl="https://request.example.test/"'));
  assert.doesNotMatch(xml, /private-query|private-reader|private-excerpt/);
});

test('downloads are deterministic across requests and ignore private request context', () => {
  const first = render({ siteUrl: 'https://canonical.example.test/' }).xml;
  const second = render({ siteUrl: 'https://canonical.example.test', requestUrl: 'https://elsewhere.test/rss.opml?secret=2', context: { reader: 'other-reader' } }).xml;
  assert.equal(first, second);
  assert.equal(first, createSubscriptionOpml('https://canonical.example.test', '生活倒影'));
});
