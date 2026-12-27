import { expect, test } from '@playwright/test';

test.use({ javaScriptEnabled: false });

test('home, search and article content are present without JavaScript', async ({ page }) => {
  const homeResponse = await page.goto('/');
  expect(homeResponse?.status()).toBe(200);
  await expect(page.locator('#main-content h1')).toHaveText('生活倒影');
  await expect(page.getByRole('heading', { name: '最新文章', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '短记', exact: true })).toBeVisible();

  const searchResponse = await page.goto('/search?q=Nuxt');
  expect(searchResponse?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  const result = page.locator('.search-slip').filter({ hasText: 'Nuxt 4 上线前' }).first();
  await expect(result).toBeVisible();

  await result.getByRole('link', { name: /Nuxt 4 上线前/ }).click();
  await expect(page).toHaveURL(/\/article\/nuxt4-seo-checklist\/?$/);
  await expect(page.locator('.reading h1')).toContainText('Nuxt 4 上线前');
  await expect(page.locator('.reading__body')).toContainText('初始 HTML 必须自证');
  await expect(page.locator('.reading__revisions')).toContainText('补充 AI 搜索抓取');
  const revisionHref = await page.locator('.reading__revision-jump').getAttribute('href');
  expect(revisionHref).toMatch(/^#revision-\d{4}-\d{2}-\d{2}$/);
  await expect(page.locator(revisionHref!)).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/article\/nuxt4-seo-checklist$/);
  const structuredData = await page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
    scripts.flatMap((script) => {
      try {
        const parsed = JSON.parse(script.textContent || '');
        const entries = Array.isArray(parsed) ? parsed : parsed['@graph'] || [parsed];
        return entries.map((entry: { '@type'?: string }) => entry['@type']);
      } catch {
        return [];
      }
    }),
  );
  expect(structuredData).toContain('BlogPosting');
});

test('community guidelines are crawlable and native answers open without JavaScript', async ({ page }) => {
  const homeResponse = await page.goto('/');
  expect(homeResponse?.status()).toBe(200);
  const footerEntry = page.locator('footer').getByRole('link', { name: '社区小约定', exact: true });
  await expect(footerEntry).toHaveAttribute('href', '/community-guidelines');
  await footerEntry.click();
  await expect(page).toHaveURL(/\/community-guidelines\/?$/);
  await expect(page.getByRole('heading', { level: 1, name: '社区小约定', exact: true })).toBeVisible();
  await expect(page.locator('#main-content')).toContainText('请勿发布广告刷屏、恶意骚扰、仇恨攻击');
  await expect(page.locator('#main-content')).toContainText('不要公开自己或他人的密码、联系方式、住址');
  await expect(page.locator('#main-content')).toContainText('补充最多 500 字的说明');
  await expect(page.locator('.guideline-note')).toHaveCount(4);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /^https?:\/\/[^/]+\/community-guidelines$/);
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);

  const answers = [
    { question: '怎样报告一条评论或留言？', answer: '在对应的评论或留言旁选择“报告这条”，选一个原因即可；补充说明是可选的。' },
    { question: '举报内容会公开吗？', answer: '不会。举报只供站主查看和处理，不会作为公开留言显示。' },
    { question: '举报后内容会马上消失吗？', answer: '不会自动消失。站主会根据情况检查并决定是否隐藏内容；举报数量本身不会决定处理结果。' },
  ];
  const structuredData = await page.locator('script[type="application/ld+json"]').allTextContents();
  const entries = structuredData.flatMap((text) => {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : parsed['@graph'] || [parsed];
  });
  expect(entries.some((entry) => entry['@type'] === 'WebPage')).toBe(true);
  const faq = entries.find((entry) => entry['@type'] === 'FAQPage');
  expect(faq?.mainEntity).toEqual(answers.map(({ question, answer }) => ({
    '@type': 'Question',
    name: question,
    acceptedAnswer: { '@type': 'Answer', text: answer },
  })));

  for (const { question, answer } of answers) {
    const detail = page.locator('details').filter({ has: page.locator('summary').filter({ hasText: question }) });
    await expect(detail).not.toHaveAttribute('open');
    await expect(detail.locator('p')).toHaveText(answer);
    await expect(detail.locator('p')).toBeHidden();
    await detail.locator('summary').click();
    await expect(detail).toHaveAttribute('open');
    await expect(detail.locator('p')).toBeVisible();
    await detail.locator('summary').click();
    await expect(detail.locator('p')).toBeHidden();
  }
});
