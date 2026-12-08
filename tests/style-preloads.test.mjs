import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStyleDependencyMap, getPageStylePreloads } from '../server/utils/style-preloads.ts';

const sorted = (values) => [...values].sort();
const hrefs = (tags) => tags.map((tag) => {
  const href = tag.match(/href="([^"]*)"/)?.[1];
  assert.ok(href, 'a preload must have an href');
  return href.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>');
});

test('the dependency map follows the full static graph and deduplicates shared CSS', () => {
  const manifest = {
    entry: { file: 'entry.js', css: ['entry.css'], imports: ['left', 'right'] },
    left: { file: 'left.js', css: ['left.css', 'shared.css'], imports: ['shared'] },
    right: { file: 'right.js', css: ['right.css'], imports: ['shared', 'missing'] },
    shared: { file: 'shared.js', css: ['shared.css'] },
    plain: { file: 'plain.js' },
    stylesheet: { file: 'standalone.css' },
  };
  const before = structuredClone(manifest);
  const map = createStyleDependencyMap(manifest);

  assert.deepEqual(sorted(map['entry.js']), ['entry.css', 'left.css', 'right.css', 'shared.css']);
  assert.deepEqual(sorted(map['right.js']), ['right.css', 'shared.css']);
  assert.deepEqual(map['plain.js'], []);
  assert.equal(Object.hasOwn(map, 'standalone.css'), false);
  assert.deepEqual(manifest, before, 'resolving styles must not mutate Nuxt\'s manifest');
});

test('dynamic destinations, first-open tools, and asset metadata stay out of the initial CSS closure', () => {
  const manifest = {
    entry: {
      file: 'entry.js', css: ['entry.css'], imports: ['layout'],
      dynamicImports: ['search', 'article'], assets: ['poster.css'],
    },
    layout: { file: 'layout.js', css: ['layout.css'], dynamicImports: ['settings'] },
    search: { file: 'search.js', css: ['search.css'] },
    article: { file: 'article.js', css: ['article.css'] },
    settings: { file: 'settings.js', css: ['settings.css'] },
    poster: { file: 'poster.css' },
  };
  const map = createStyleDependencyMap(manifest);

  assert.deepEqual(sorted(map['entry.js']), ['entry.css', 'layout.css']);
  assert.deepEqual(sorted(hrefs(getPageStylePreloads([
    '<script type="module" src="/_nuxt/entry.js"></script>',
    '<link rel="prefetch" as="script" href="/_nuxt/search.js">',
  ], map))), ['/_nuxt/entry.css', '/_nuxt/layout.css']);
});

test('each root in a static import cycle receives every style in the cycle', () => {
  const map = createStyleDependencyMap({
    a: { file: 'a.js', css: ['a.css'], imports: ['b'] },
    b: { file: 'b.js', css: ['b.css'], imports: ['c'] },
    c: { file: 'c.js', css: ['c.css'], imports: ['a'] },
  });

  for (const file of ['a.js', 'b.js', 'c.js']) {
    assert.deepEqual(sorted(map[file]), ['a.css', 'b.css', 'c.css'], file);
  }
});

test('manifest aliases for one emitted JS file merge all of their CSS closures', () => {
  const map = createStyleDependencyMap({
    firstAlias: { file: 'shared.js', css: ['first.css'], imports: ['base'] },
    base: { file: 'base.js', css: ['base.css'] },
    secondAlias: { file: 'shared.js', css: ['second.css', 'first.css'], imports: ['extra'] },
    extra: { file: 'extra.js', css: ['extra.css'] },
  });

  assert.deepEqual(sorted(map['shared.js']), ['base.css', 'extra.css', 'first.css', 'second.css']);
});

test('only the module scripts and modulepreload links selected for this document seed hints', () => {
  const map = {
    'entry.js': ['entry.css'],
    'article.js': ['article.css'],
    'other.js': ['other.css'],
  };
  const tags = getPageStylePreloads([
    '<link rel="modulepreload" as="script" href="/_nuxt/article.js">',
    '<script type="module" src="/_nuxt/entry.js"></script>',
    '<link rel="prefetch" as="script" href="/_nuxt/other.js">',
    '<link rel="preload" as="script" href="/_nuxt/other.js">',
    '<link rel="preload" as="fetch" href="/_nuxt/other.js">',
    '<script src="/_nuxt/other.js"></script>',
    '<script type="application/json" src="/_nuxt/other.js"></script>',
    '<script type="module">import "/_nuxt/other.js";</script>',
    '<link rel="modulepreload" href="/_nuxt/unknown.js">',
  ], map);

  assert.deepEqual(sorted(hrefs(tags)), ['/_nuxt/article.css', '/_nuxt/entry.css']);
  for (const tag of tags) {
    assert.match(tag, /^<link rel="preload" as="style" crossorigin href="[^"]+">$/);
    assert.doesNotMatch(tag, /onload|stylesheet/);
  }
});

test('attribute case, quote style, and script cache queries do not lose genuine seeds', () => {
  const tags = getPageStylePreloads([
    "<SCRIPT TYPE='module' SRC='/journal/_nuxt/entry.js?build=1&amp;v=2#start'></SCRIPT>",
    '<LINK REL=MODULEPRELOAD HREF=/journal/_nuxt/article.js>',
  ], { 'entry.js': ['entry.css'], 'article.js': ['article.css'] });

  assert.deepEqual(sorted(hrefs(tags)), ['/journal/_nuxt/article.css', '/journal/_nuxt/entry.css']);
});

test('data attributes do not masquerade as a resource rel, type, href, or src', () => {
  const tags = getPageStylePreloads([
    '<link data-rel="modulepreload" href="/_nuxt/ghost.js">',
    '<link rel="modulepreload" data-href="/_nuxt/ghost.js">',
    '<script data-type="module" src="/_nuxt/ghost.js"></script>',
    '<script type="module" data-src="/_nuxt/ghost.js"></script>',
  ], { 'ghost.js': ['ghost.css'] });

  assert.deepEqual(tags, []);
});

test('markup written inside inline scripts and styles is not an actual resource seed', () => {
  const tags = getPageStylePreloads([
    '<script>const sample = \'<link rel="modulepreload" href="/_nuxt/ghost.js">\';</script>',
    '<style>.sample::before { content: \'<link rel="modulepreload" href="/_nuxt/ghost.js">\'; }</style>',
    '<!-- <link rel="modulepreload" href="/_nuxt/ghost.js"> -->',
  ], { 'ghost.js': ['ghost.css'] });

  assert.deepEqual(tags, []);
});

test('already linked styles and matching style preloads suppress duplicate hints', () => {
  const head = [
    '<script type="module" src="/_nuxt/entry.js"></script>',
    '<link rel="alternate stylesheet" href="/_nuxt/linked.css#section">',
    '<link rel="PRELOAD" as="Style" crossorigin href="/_nuxt/preloaded.css">',
    '<link rel="prefetch" as="style" href="/_nuxt/warmed.css">',
  ];
  const before = [...head];
  const map = { 'entry.js': ['linked.css', 'preloaded.css', 'warmed.css', 'new.css', 'new.css'] };
  const tags = getPageStylePreloads(head, map);

  assert.deepEqual(sorted(hrefs(tags)), ['/_nuxt/new.css', '/_nuxt/warmed.css']);
  assert.deepEqual(head, before, 'the helper returns additions without rewriting existing SSR tags');
  assert.deepEqual(getPageStylePreloads([...head, ...tags], map), [], 'processing the resulting head is idempotent');
});

test('duplicate JS seeds and shared styles still yield one hint for each CSS URL', () => {
  const tags = getPageStylePreloads([
    '<link rel="modulepreload" href="/_nuxt/entry.js">',
    '<script type="module" src="/_nuxt/entry.js"></script>',
    '<link rel="modulepreload" href="/_nuxt/article.js">',
  ], {
    'entry.js': ['shared.css', 'entry.css'],
    'article.js': ['shared.css', 'article.css'],
  });

  assert.deepEqual(sorted(hrefs(tags)), ['/_nuxt/article.css', '/_nuxt/entry.css', '/_nuxt/shared.css']);
});

test('a queried stylesheet is a different fetch from its canonical emitted URL', () => {
  const tags = getPageStylePreloads([
    '<script type="module" src="/_nuxt/entry.js"></script>',
    '<link rel="stylesheet" href="/_nuxt/entry.css?legacy=1">',
  ], { 'entry.js': ['entry.css'] });

  assert.deepEqual(hrefs(tags), ['/_nuxt/entry.css']);
});

test('a custom deployment base is preserved without assuming /_nuxt/', () => {
  const tags = getPageStylePreloads([
    '<link rel="modulepreload" href="/notes/assets/generated/entry.js">',
  ], { 'entry.js': ['layout.css', 'article.css'] });

  assert.deepEqual(sorted(hrefs(tags)), ['/notes/assets/generated/article.css', '/notes/assets/generated/layout.css']);
});

test('nested emitted JS resolves CSS from the build root and prefers the most specific file key', () => {
  const tags = getPageStylePreloads([
    '<link rel="modulepreload" href="/notes/_nuxt/pages/entry.js">',
  ], {
    'entry.js': ['root-only.css'],
    'pages/entry.js': ['pages/article.css', 'shared/layout.css'],
  });

  assert.deepEqual(sorted(hrefs(tags)), ['/notes/_nuxt/pages/article.css', '/notes/_nuxt/shared/layout.css']);
});

test('CDN origins, deployment bases, and existing CDN styles are preserved together', () => {
  const tags = getPageStylePreloads([
    '<script type="module" src="https://cdn.example.test/blog/_nuxt/pages/article.js?build=1"></script>',
    '<link rel="stylesheet" crossorigin href="https://cdn.example.test/blog/_nuxt/shared/layout.css">',
  ], { 'pages/article.js': ['pages/article.css', 'shared/layout.css'] });

  assert.deepEqual(hrefs(tags), ['https://cdn.example.test/blog/_nuxt/pages/article.css']);
});

test('protocol-relative CDN URLs keep their origin and asset directory', () => {
  const tags = getPageStylePreloads([
    '<link rel="modulepreload" href="//cdn.example.test/assets/article.js">',
  ], { 'article.js': ['article.css'] });

  assert.deepEqual(hrefs(tags), ['//cdn.example.test/assets/article.css']);
});

test('an empty head, empty map, or document without emitted module seeds adds nothing', () => {
  assert.deepEqual(getPageStylePreloads([], { 'entry.js': ['entry.css'] }), []);
  assert.deepEqual(getPageStylePreloads(['<script type="module" src="/_nuxt/entry.js"></script>'], {}), []);
  assert.deepEqual(getPageStylePreloads(['<title>生活倒影</title>'], { 'entry.js': ['entry.css'] }), []);
});
