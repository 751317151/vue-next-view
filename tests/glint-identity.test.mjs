import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const resultPrefix = 'GLINT_IDENTITY_RESULT=';
const origin = 'https://blog.example.test';

// Every probe runs the real repository, APIs and crawler routes in a fresh
// process. This models a new content build without bypassing the loader's
// module cache or adding a production-only cache reset/test hook.
const probe = (assets) => {
  const output = execFileSync(process.execPath, [
    path.join(root, 'node_modules', 'vite-node', 'dist', 'cli.mjs'),
    fileURLToPath(import.meta.url),
    '--probe',
  ], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30_000,
    env: { ...process.env, GLINT_IDENTITY_FIXTURES: JSON.stringify([...assets]) },
  });
  const result = output.split(/\r?\n/).find((line) => line.startsWith(resultPrefix));
  assert.ok(result, 'the content probe must return a result');
  return JSON.parse(result.slice(resultPrefix.length));
};

const note = ({ title = 'A warm light', slug, date = '2024-02-02', body = 'A gentle light stays here.' } = {}) => [
  '---',
  `title: ${title}`,
  ...(slug === undefined ? [] : [`slug: ${slug}`]),
  `date: ${date}`,
  '---',
  body,
].join('\n');

const guids = (xml) => [...xml.matchAll(/<guid isPermaLink="true">([^<]+)<\/guid>/g)].map((match) => match[1]);
const identities = (records) => records.map(({ id, slug }) => ({ id, slug }));

const runProbe = async () => {
  const assets = new Map(JSON.parse(process.env.GLINT_IDENTITY_FIXTURES || '[]'));
  globalThis.useStorage = (name) => {
    assert.equal(name, 'assets:glints');
    return {
      getKeys: async () => [...assets.keys()],
      getItem: async (key) => assets.get(key),
    };
  };
  globalThis.defineEventHandler = (handler) => handler;
  globalThis.useRuntimeConfig = () => ({ public: { siteUrl: origin } });
  globalThis.setResponseHeader = (event, name, value) => event.headers?.set(name, value);
  globalThis.getRouterParam = (event, name) => event.params?.[name];
  globalThis.getQuery = (event) => event.query || {};
  globalThis.createError = (details) => Object.assign(new Error(details.statusMessage), details);

  const { articleRepository } = await import('../server/repositories/article-repository.ts');
  articleRepository.list = async () => [];
  const { listGlints } = await import('../server/repositories/glint-repository.ts');
  const records = await listGlints();
  const [list, detail, search, rss, sitemap, llms, full] = await Promise.all([
    import('../server/api/glints/index.get.ts'),
    import('../server/api/glints/[slug].get.ts'),
    import('../server/api/search.get.ts'),
    import('../server/routes/rss.xml.ts'),
    import('../server/routes/sitemap.xml.ts'),
    import('../server/routes/llms.txt.ts'),
    import('../server/routes/llms-full.txt.ts'),
  ]);
  const render = (route) => route.default({ headers: new Map() });
  return {
    records,
    list: await list.default(),
    details: await Promise.all(records.map((record) => detail.default({
      params: { slug: encodeURIComponent(record.slug) },
    }))),
    search: await search.default({ query: { q: 'light' } }),
    rss: await render(rss),
    sitemap: await render(sitemap),
    llms: await render(llms),
    full: await render(full),
  };
};

if (process.argv.includes('--probe')) {
  let result;
  try { result = await runProbe(); }
  catch (error) { result = { error: error instanceof Error ? error.message : String(error) }; }
  process.stdout.write(resultPrefix + JSON.stringify(result) + '\n');
} else {
  test('pinning existing glint slugs preserves all shipped numeric IDs and public links', async () => {
    const expected = [
      ['a-line-on-the-fridge.md', '冰箱上的一句话', 987352827],
      ['morning-window.md', '早上的窗台', 91442614],
      ['rain-and-library.md', '雨天的图书馆', 172917321],
      ['the-cat-in-the-sun.md', '晒太阳的猫', 430243460],
      ['walk-by-the-river.md', '傍晚沿着河边慢慢走', 1759764120],
    ];
    const directory = path.join(root, 'content', 'glints');
    const assets = new Map(await Promise.all(
      (await readdir(directory)).filter((name) => name.endsWith('.md')).map(async (name) => [
        name, await readFile(path.join(directory, name), 'utf8'),
      ]),
    ));
    const result = probe(assets);
    assert.equal(result.error, undefined);
    const river = result.list.find((item) => item.slug === '傍晚沿着河边慢慢走');
    assert.equal(river.video.src, '/clips/river-evening.mp4');
    assert.equal(river.video.poster, '/glints-media/river-evening.webp');
    assert.match(river.video.description, /列车/);
    assert.deepEqual(result.details.find((item) => item.id === river.id).video, river.video);
    for (const [title, illustration] of [['早上的窗台', 'window'], ['雨天的图书馆', 'library'], ['冰箱上的一句话', 'fridge'], ['晒太阳的猫', 'cat']]) {
      assert.equal(result.list.find((item) => item.title === title).illustration, illustration);
      assert.equal(result.details.find((item) => item.title === title).illustration, illustration);
    }
    for (const item of result.list.filter((entry) => entry.video)) {
      for (const resource of [item.video.src, item.video.poster]) {
        assert.ok((await readFile(path.join(root, 'public', 'glints-media', path.basename(resource)))).length > 0);
      }
    }
    for (const [fileName, slug, id] of expected) {
      const raw = assets.get(fileName)?.replace(/\r\n/g, '\n');
      assert.ok(raw?.includes('slug: ' + slug + '\n'), fileName + ' pins its published slug');
      const record = result.records.find((item) => item.slug === slug);
      assert.equal(record?.id, id, fileName + ' retains its published numeric ID');
      const pathname = '/glints/' + encodeURIComponent(slug);
      assert.equal(result.details.find((item) => item.slug === slug)?.path, pathname);
      assert.ok(guids(result.rss).includes(origin + pathname));
      for (const outlet of ['sitemap', 'llms', 'full']) {
        assert.ok(result[outlet].includes(origin + pathname), outlet + ' retains the published link');
      }
    }
  });

  test('video notes require a local media name and a visual description', () => {
    const videoNote = (fields) => note().replace('date:', fields + '\ndate:');
    const malformed = probe(new Map([['video.md', videoNote('video: ../river\nvideoDescription: A river.')]]));
    assert.match(malformed.error, /video 必须是本地短片的文件名/);
    const missingDescription = probe(new Map([['video.md', videoNote('video: evening')]]));
    assert.match(missingDescription.error, /videoDescription/);
    const plain = probe(new Map([['plain.md', note()]]));
    assert.equal(plain.list[0].video, undefined);
    assert.equal(plain.list[0].illustration, undefined);
    const unsupported = probe(new Map([['art.md', videoNote('illustration: unknown')]]));
    assert.match(unsupported.error, /illustration 仅支持/);
    const ambiguous = probe(new Map([['art.md', videoNote('illustration: cat\nvideo: river\nvideoDescription: A river.')]]));
    assert.match(ambiguous.error, /只能选用 illustration 或 video/);
  });

  test('a pinned glint keeps its ID, API path and RSS GUID after editing and file reordering', () => {
    const before = probe(new Map([
      ['z-original.md', note({ title: 'First light', slug: 'quiet-star' })],
      ['a-other.md', note({ title: 'Second light', slug: 'second-light' })],
    ]));
    const after = probe(new Map([
      ['z-renamed-other.md', note({ title: 'Second light', slug: 'second-light' })],
      ['a-renamed-original.md', note({
        title: 'An entirely revised heading', slug: 'quiet-star',
        body: 'The light has a **new ending** after an editorial correction.',
      })],
    ]));
    assert.equal(before.error, undefined);
    assert.equal(after.error, undefined);
    assert.deepEqual(identities(after.records), identities(before.records));
    assert.deepEqual(guids(after.rss), guids(before.rss));
    assert.deepEqual(after.list.map(({ id, slug, path: pathname }) => ({ id, slug, pathname })),
      before.list.map(({ id, slug, path: pathname }) => ({ id, slug, pathname })));
    const revised = after.details.find((record) => record.slug === 'quiet-star');
    assert.equal(revised.title, 'An entirely revised heading');
    assert.equal(revised.path, '/glints/quiet-star');
    assert.match(revised.html, /<strong>new ending<\/strong>/);
    assert.ok(after.search.some((result) => result.slug === 'quiet-star' && result.url === revised.path));
    assert.ok(after.rss.includes('<title>微光 · An entirely revised heading</title>'));
    assert.ok(after.rss.includes('<strong>new ending</strong>'));
    for (const outlet of ['sitemap', 'llms', 'full']) {
      assert.ok(after[outlet].includes(origin + revised.path), outlet + ' keeps the same citation URL');
    }
  });

  test('legacy glints without a slug retain their title-derived Unicode URLs', () => {
    const result = probe(new Map([
      ['filename-must-not-become-the-url.md', note({ title: 'The Warm Light!' })],
      ['another-filename.md', note({ title: '窗台，亮了一下。' })],
    ]));
    assert.equal(result.error, undefined);
    assert.deepEqual(result.records.map((record) => record.slug).sort(), ['the-warm-light', '窗台-亮了一下']);
  });

  test('an explicit glint slug must already be canonical and nonempty', () => {
    for (const slug of ['', 'Upper-Case', 'notes/star', 'star%20light', 'star?']) {
      const result = probe(new Map([['invalid.md', note({ slug })]]));
      assert.match(result.error || '', /content\/glints\/invalid\.md: slug 必须是规范形式/);
    }
  });

  test('explicit glint slugs cannot collide with another explicit or legacy slug', () => {
    const explicit = probe(new Map([
      ['first.md', note({ title: 'One heading', slug: 'same-note' })],
      ['second.md', note({ title: 'A different heading', slug: 'same-note' })],
    ]));
    assert.match(explicit.error || '', /second\.md: slug "same-note" 与 first\.md 重复/);
    const mixed = probe(new Map([
      ['first.md', note({ title: 'Same note' })],
      ['second.md', note({ title: 'Another heading', slug: 'same-note' })],
    ]));
    assert.match(mixed.error || '', /second\.md: slug "same-note" 与 first\.md 重复/);
  });
}
