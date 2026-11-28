import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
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
