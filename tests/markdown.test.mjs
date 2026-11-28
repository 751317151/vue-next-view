import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderMarkdown } from '../server/utils/markdown.ts';

test('renders tables, blockquotes, nested lists and fenced code as standard Markdown', () => {
  const html = renderMarkdown([
    '| 左侧 | 居中 | 右侧 |',
    '| :--- | :---: | ---: |',
    '| 星星 | 月亮 | 太阳 |',
    '',
    '> 一句温柔的话。',
    '',
    '- 外层',
    '  - 内层',
    '    - 更深一层',
    '',
    '```ts',
    'const greeting = "你好";',
    '```',
  ].join('\n'));

  assert.match(html, /<table>[\s\S]*<thead>[\s\S]*<tbody>/);
  assert.match(html, /text-align:left/);
  assert.match(html, /text-align:center/);
  assert.match(html, /text-align:right/);
  assert.match(html, /<blockquote>\s*<p>一句温柔的话。<\/p>\s*<\/blockquote>/);
  assert.match(html, /<ul>[\s\S]*<li>外层\s*<ul>[\s\S]*<li>内层\s*<ul>[\s\S]*更深一层/);
  assert.match(html, /<pre><code class="language-ts">const greeting = "你好";\n<\/code><\/pre>/);
});

test('creates stable Unicode heading IDs and disambiguates duplicate headings', () => {
  const html = renderMarkdown([
    '# 星星的 **小屋**',
    '## `Nuxt 4` 入门',
    '## `Nuxt 4` 入门',
    '### Café déjà vu',
  ].join('\n'));

  assert.match(html, /<h1 id="星星的-小屋">星星的 <strong>小屋<\/strong><\/h1>/);
  assert.match(html, /<h2 id="nuxt-4-入门">/);
  assert.match(html, /<h2 id="nuxt-4-入门-2">/);
  assert.match(html, /<h3 id="café-déjà-vu">/);
});

test('allows safe links and images while dropping unsafe URL schemes', () => {
  const html = renderMarkdown([
    '[好链接](https://example.com/path "网站")',
    '[坏链接](javascript:alert%281%29)',
    '![好图片](https://example.com/cat.png "猫")',
    '![坏图片](javascript:alert%281%29)',
  ].join('\n\n'));

  assert.match(html, /<a href="https:\/\/example\.com\/path" title="网站" target="_blank" rel="noopener noreferrer">好链接<\/a>/);
  assert.ok(html.includes('<img src="https://example.com/cat.png" alt="好图片" title="猫" loading="lazy" />'));
  assert.doesNotMatch(html, /(?:href|src)="javascript:/i);
  assert.match(html, /\[坏链接\]\(javascript:/);
  assert.match(html, /!\[坏图片\]\(javascript:/);
});

test('escapes raw HTML and removes unsafe attributes from rendered output', () => {
  const html = renderMarkdown([
    '<script>alert("xss")</script>',
    '',
    '<img src="x" onerror="alert(1)">',
    '',
    '[external](https://example.com "title")',
  ].join('\n'));

  assert.doesNotMatch(html, /<(?:script|img)\b/i);
  assert.ok(html.includes('&lt;script&gt;alert("xss")&lt;/script&gt;'));
  assert.ok(html.includes('&lt;img src="x" onerror="alert(1)"&gt;'));
  assert.match(html, /rel="noopener noreferrer"/);
});
