import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { access, mkdir, mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const cleaner = fileURLToPath(new URL('../scripts/clean-build-output.mjs', import.meta.url));
const rootCache = '.nuxt/cache/nitro';
const nestedCache = 'node_modules/.cache/nuxt/.nuxt/cache/nitro';
const preservedFiles = [
  '.nuxt/nuxt.d.ts',
  '.nuxt/cache/unrelated.json',
  '.nuxt/cache/other/entry.json',
  'node_modules/.cache/nuxt/keep.txt',
  'node_modules/.cache/nuxt/.nuxt/nuxt.d.ts',
  'node_modules/.cache/nuxt/.nuxt/cache/unrelated.json',
  'content/articles/warm-note.md',
  'nuxt.config.ts',
  'src/keep.ts',
];
const generatedFiles = [
  'dist/article/warm-note/index.html',
  '.output/public/article/warm-note/index.html',
  rootCache + '/routes/_/articlenuxt4seochecklist.json',
  nestedCache + '/routes/_/articlenuxt4seochecklist.json',
];

const fixture = async (t) => {
  const directory = path.resolve(await mkdtemp(path.join(os.tmpdir(), 'reading-studio-build-clean-')));
  const project = path.join(directory, 'project');
  const outside = path.join(directory, 'outside');
  await mkdir(project);
  await mkdir(outside);
  t.after(async () => {
    // Recursively delete only children of this exact mkdtemp fixture.
    // The fixture root itself is removed nonrecursively once empty.
    for (const target of [project, outside]) {
      const resolved = path.resolve(target);
      const relative = path.relative(directory, resolved);
      assert.ok(relative && !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep), 'fixture cleanup escaped ' + directory);
      await rm(resolved, { recursive: true, force: true });
    }
    await rmdir(directory);
  });
  const put = async (file, value = 'keep:' + file) => {
    const destination = path.join(project, file);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, value, 'utf8');
  };
  for (const file of preservedFiles) await put(file);
  for (const file of generatedFiles) await put(file, 'stale article SSR');
  await writeFile(path.join(outside, 'protected.txt'), 'outside the project', 'utf8');
  return { project, outside, put };
};

const run = (project, args = []) => {
  const result = spawnSync(process.execPath, [cleaner, ...args], { cwd: project, encoding: 'utf8', timeout: 15_000 });
  assert.equal(result.error, undefined, 'the isolated cleaner process must start and exit');
  return result;
};
const assertPreserved = async (project) => {
  for (const file of preservedFiles) {
    assert.equal(await readFile(path.join(project, file), 'utf8'), 'keep:' + file, 'unrelated file changed: ' + file);
  }
};
const assertMissing = async (project, targets) => {
  for (const target of targets) await assert.rejects(access(path.join(project, target)), { code: 'ENOENT' }, target + ' should be removed');
};

for (const [name, args] of [['default targets', []], ['explicit dist and .output targets', ['dist', '.output']]]) {
  test(name + ' remove both Nitro response caches and generated output while preserving source and unrelated Nuxt files', async (t) => {
    const { project, outside } = await fixture(t);
    const result = run(project, args);
    assert.equal(result.status, 0, result.stderr);
    await assertMissing(project, ['dist', '.output', rootCache, nestedCache]);
    await assertPreserved(project);
    assert.equal(await readFile(path.join(outside, 'protected.txt'), 'utf8'), 'outside the project');
  });
}

test('cleaning already missing output and caches is idempotent', async (t) => {
  const { project } = await fixture(t);
  assert.equal(run(project).status, 0);
  const second = run(project);
  assert.equal(second.status, 0, second.stderr);
  await assertMissing(project, ['dist', '.output', rootCache, nestedCache]);
  await assertPreserved(project);
});

test('custom output targets still clear both Nitro caches without adding default output targets', async (t) => {
  const { project, put } = await fixture(t);
  await put('release/index.html', 'old release');
  const result = run(project, ['release']);
  assert.equal(result.status, 0, result.stderr);
  await assertMissing(project, ['release', rootCache, nestedCache]);
  for (const file of generatedFiles.slice(0, 2)) assert.equal(await readFile(path.join(project, file), 'utf8'), 'stale article SSR');
  await assertPreserved(project);
});

test('repeated explicit build and cache targets are cleaned once', async (t) => {
  const { project } = await fixture(t);
  const result = run(project, ['dist', '.output', 'dist', rootCache, nestedCache, rootCache]);
  assert.equal(result.status, 0, result.stderr);
  const cleaned = result.stdout.trim().split(/\r?\n/).map((line) => line.slice('Cleaned '.length));
  assert.equal(cleaned.length, 4);
  assert.equal(new Set(cleaned).size, 4);
  await assertMissing(project, ['dist', '.output', rootCache, nestedCache]);
  await assertPreserved(project);
});

for (const name of ['relative root', 'absolute root', 'relative outside', 'absolute outside']) {
  test(name + ' is refused before touching the protected target', async (t) => {
    const { project, outside } = await fixture(t);
    const target = { 'relative root': '.', 'absolute root': project, 'relative outside': '../outside', 'absolute outside': outside }[name];
    const result = run(project, [target]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Refusing to remove .*outside the project build directories/);
    assert.equal(await readFile(path.join(outside, 'protected.txt'), 'utf8'), 'outside the project');
    await assertPreserved(project);
    for (const file of generatedFiles) assert.equal(await readFile(path.join(project, file), 'utf8'), 'stale article SSR');
  });
}
