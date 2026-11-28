import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { articleRepository } from '../server/repositories/article-repository.ts';
import { publicCategories, publicTags } from '../server/utils/public-taxonomy.ts';
const eventWithDatabase = (rows, options = {}) => ({
  context: {
    cloudflare: {
      env: {
        BLOG_CONTENT_DB: {
          prepare(query) {
            options.queries?.push(query);
            assert.match(query, /FROM content_articles/);
            assert.match(query, /status = 'published'/);
            assert.match(query, /created_at <= date\('now'\)/);
            return {
              all: async () => {
                if (options.error) throw options.error;
                if (options.missingRevisionColumn && /\brevisions_json\b/.test(query)) {
                  throw new Error('D1_ERROR: no such column: revisions_json: SQLITE_ERROR');
                }
                return { success: options.success ?? true, results: rows };
              },
            };
          },
        },
      },
    },
  },
});
const row = (overrides = {}) => ({
  id: 1,
  slug: 'nuxt4-seo-checklist',
  title: 'Nuxt 4 上线前的 SEO 清单',
  markdown: '## 首屏\n\n服务端先把正文送到读者手里。',
  cover_url: '/covers/nuxt.jpg',
  created_at: '2026-11-20',
  updated_at: '2026-11-22',
  category: '前端架构',
  tags_json: '["Nuxt","SEO"]',
  summary: '从首屏开始检查。',
  ...overrides,
});
afterEach(() => {
  delete globalThis.__env__;
});
test('uses the event D1 binding and maps a published row to the public article shape', async () => {
  const event = eventWithDatabase([row()]);
  const [article] = await articleRepository.list(event);
  assert.equal(article.id, 1);
  assert.equal(article.slug, 'nuxt4-seo-checklist');
  assert.equal(article.articleTitle, 'Nuxt 4 上线前的 SEO 清单');
  assert.equal(article.createTime, '2026-11-20');
  assert.equal(article.updateTime, '2026-11-22');
  assert.deepEqual(article.tags, ['Nuxt', 'SEO']);
  assert.equal(article.summary, '从首屏开始检查。');
  assert.match(article.contentHtml, /<h2 id="首屏">/);
});
test('reads publication metadata and revisions from one database snapshot', async () => {
  const queries = [];
  const revisions = [{ date: '2026-11-22', note: '补充迁移说明' }];
  const event = eventWithDatabase([row({ revisions_json: JSON.stringify(revisions) })], { queries });
  const [article] = await articleRepository.list(event);

  assert.equal(queries.length, 1, 'publishing must not race separate article and revision reads');
  assert.match(queries[0], /SELECT[\s\S]*updated_at[\s\S]*revisions_json[\s\S]*FROM content_articles/);
  assert.equal(article.updateTime, revisions[0].date);
  assert.deepEqual(article.revisions, revisions);
});
test('keeps older schemas readable until the revision column is migrated', async () => {
  const queries = [];
  const event = eventWithDatabase([row()], { queries, missingRevisionColumn: true });
  const [article] = await articleRepository.list(event);

  assert.equal(queries.length, 2);
  assert.match(queries[0], /\brevisions_json\b/);
  assert.doesNotMatch(queries[1], /\brevisions_json\b/);
  assert.equal(article.updateTime, '2026-11-22');
  assert.equal(article.revisions, undefined);
});
test('does not hide a malformed revision row behind the legacy-schema fallback', async () => {
  const queries = [];
  await assert.rejects(
    articleRepository.list(eventWithDatabase([row({ revisions_json: '{bad json' })], { queries })),
    /revisions 必须是合法 JSON 数组/,
  );
  assert.equal(queries.length, 1);
});
test('derives stable categories and tag counts from D1 article metadata', async () => {
  const event = eventWithDatabase([
    row(),
    row({ id: 2, slug: 'vue3-patterns', category: '前端架构', tags_json: '["Vue3","Nuxt"]' }),
    row({ id: 3, slug: 'css-cat', category: '创意实验', tags_json: '["CSS","动画"]' }),
  ]);
  assert.deepEqual(await publicCategories(event), [
    { id: 1, slug: '创意实验', categoryName: '创意实验', articleCount: 1, description: '' },
    { id: 2, slug: '前端架构', categoryName: '前端架构', articleCount: 2, description: '' },
  ]);
  assert.deepEqual((await publicTags(event)).map((tag) => [tag.tagName, tag.articleCount]), [
    ['CSS', 1], ['Nuxt', 2], ['SEO', 1], ['Vue3', 1], ['动画', 1],
  ]);
});
test('an enabled but empty content database stays empty instead of showing demo records', async () => {
  assert.deepEqual(await articleRepository.list(eventWithDatabase([])), []);
});
test('does not mask a failed production database query with local or demo content', async () => {
  await assert.rejects(
    articleRepository.list(eventWithDatabase([], { error: new Error('database unavailable') })),
    /database unavailable/,
  );
  await assert.rejects(
    articleRepository.list(eventWithDatabase([], { success: false })),
    /content database query failed/,
  );
});
test('rejects invalid stored dates and tag JSON before publishing article data', async () => {
  await assert.rejects(articleRepository.list(eventWithDatabase([row({ created_at: '2026-02-30' })])), /invalid publication dates/);
  await assert.rejects(articleRepository.list(eventWithDatabase([row({ tags_json: '{bad json' })])), /invalid tags_json/);
});
