import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
test('exports validated Markdown articles as repeatable D1 upserts', async () => {
  const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'vue-next-content-export-'));
  const outputPath = path.join(temporaryDirectory, 'articles.sql');
  try {
    const message = execFileSync(process.execPath, [
      '--experimental-strip-types',
      path.join(root, 'scripts', 'export-content-sql.mjs'),
      outputPath,
    ], { cwd: root, encoding: 'utf8' });
    const sql = await readFile(outputPath, 'utf8');
    assert.match(message, /Exported \d+ articles to/);
    assert.match(sql, /INSERT INTO content_articles \(id, slug, title, markdown/);
    assert.match(sql, /ON CONFLICT\(slug\) DO UPDATE SET/);
    assert.match(sql, /tags_json, summary, revisions_json, status/);
    assert.match(sql, /2024-06-11/);
    assert.match(sql, /nuxt4-seo-checklist/);
    assert.doesNotMatch(sql, /DELETE FROM content_articles/);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
});

const fixtureArticle = (slug, draft, date = '2024-02-01') => [
  '---', 'title: ' + slug, 'slug: ' + slug, 'date: ' + date,
  ...(draft === undefined ? [] : ['draft: ' + draft]),
  '---', 'A complete note for the publication fixture.',
].join('\n');

const withExportFixture = async (files, inspect) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'vue-next-draft-export-'));
  let database;
  try {
    // Run the actual exporter from an isolated minimal project. No source
    // Markdown, local Worker storage or production database is modified.
    for (const relative of [
      'scripts/export-content-sql.mjs', 'src/utils/slug.ts',
      'src/utils/article-revisions.ts', 'src/utils/article-publication.ts',
    ]) {
      const destination = path.join(directory, relative);
      await mkdir(path.dirname(destination), { recursive: true });
      await copyFile(path.join(root, relative), destination);
    }
    await writeFile(path.join(directory, 'package.json'), '{"type":"module"}');
    const contentDirectory = path.join(directory, 'content/articles');
    await mkdir(contentDirectory, { recursive: true });
    for (const [name, content] of Object.entries(files)) await writeFile(path.join(contentDirectory, name), content);
    const outputPath = path.join(directory, 'articles.sql');
    const exportSql = () => execFileSync(process.execPath, [
      '--experimental-strip-types', path.join(directory, 'scripts/export-content-sql.mjs'), outputPath,
    ], { cwd: directory, encoding: 'utf8', timeout: 30_000, stdio: 'pipe' });
    database = new DatabaseSync(':memory:');
    database.exec(await readFile(path.join(root, 'server/database/content-schema.sql'), 'utf8'));
    await inspect({ database, exportSql, outputPath, contentDirectory });
  } finally {
    database?.close();
    await rm(directory, { recursive: true, force: true });
  }
};

test('D1 export preserves optional article covers and clears them on removal', async () => {
  const article = fixtureArticle('cover-note');
  await withExportFixture({
    'cover.md': article.replace('title:', 'cover: /covers/desk.webp\ntitle:'),
    'plain.md': fixtureArticle('plain-note'),
  }, async ({ database, exportSql, outputPath, contentDirectory }) => {
    const covers = () => database.prepare('SELECT cover_url FROM content_articles ORDER BY slug').all().map((row) => row.cover_url);
    exportSql();
    database.exec(await readFile(outputPath, 'utf8'));
    assert.deepEqual(covers(), ['/covers/desk.webp', '']);
    await writeFile(path.join(contentDirectory, 'cover.md'), article);
    exportSql();
    database.exec(await readFile(outputPath, 'utf8'));
    assert.deepEqual(covers(), ['', '']);
  });
});

test('D1 export preserves mixed-case draft flags and keeps future articles out of the public query', async () => {
  await withExportFixture({
    'lower.md': fixtureArticle('lower', 'true'),
    'title.md': fixtureArticle('title', 'True'),
    'upper.md': fixtureArticle('upper', 'TRUE'),
    'public.md': fixtureArticle('public', 'False'),
    'future.md': fixtureArticle('future', undefined, '2999-01-01'),
  }, async ({ database, exportSql, outputPath }) => {
    exportSql();
    const sql = await readFile(outputPath, 'utf8');
    database.exec(sql);
    database.exec(sql);
    assert.deepEqual(database.prepare('SELECT slug, status FROM content_articles ORDER BY slug').all()
      .map(({ slug, status }) => ({ slug, status })), [
      { slug: 'future', status: 'published' },
      { slug: 'lower', status: 'draft' },
      { slug: 'public', status: 'published' },
      { slug: 'title', status: 'draft' },
      { slug: 'upper', status: 'draft' },
    ]);
    assert.deepEqual(database.prepare("SELECT slug FROM content_articles WHERE status = 'published' AND created_at <= date('now')").all()
      .map(({ slug }) => slug), ['public']);
  });
});

test('reimporting the last public article as a draft withdraws it without changing its identity', async () => {
  await withExportFixture({ 'note.md': fixtureArticle('fixed-note') }, async ({ database, exportSql, outputPath, contentDirectory }) => {
    exportSql();
    database.exec(await readFile(outputPath, 'utf8'));
    const original = database.prepare('SELECT id, slug FROM content_articles').get();
    assert.equal(database.prepare("SELECT count(*) AS total FROM content_articles WHERE status = 'published'").get().total, 1);
    await writeFile(path.join(contentDirectory, 'note.md'), fixtureArticle('fixed-note', 'True'));
    exportSql();
    database.exec(await readFile(outputPath, 'utf8'));
    assert.deepEqual(database.prepare('SELECT id, slug FROM content_articles').get(), original);
    assert.equal(database.prepare("SELECT count(*) AS total FROM content_articles WHERE status = 'published'").get().total, 0);
    assert.equal(database.prepare('SELECT count(*) AS total FROM content_articles').get().total, 1);
  });
});

test('invalid draft flags fail the export before any SQL file is written', async () => {
  for (const draft of ['tru', 'yes', '']) {
    await withExportFixture({
      'invalid.md': fixtureArticle('invalid', draft),
      'valid.md': fixtureArticle('valid'),
    }, async ({ exportSql, outputPath }) => {
      assert.throws(exportSql, (error) => /draft .*必须是 true 或 false/.test(String(error.stderr)));
      await assert.rejects(readFile(outputPath), { code: 'ENOENT' });
    });
  }
});
