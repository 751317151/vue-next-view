import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  drawShareCard, SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, wrapCanvasText,
} from '../nuxt/utils/share-card.ts';

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const graphemes = (value) => Array.from(segmenter.segment(value), ({ segment }) => segment);
const ctx = {
  measureText: (value) => ({ width: graphemes(value).reduce((total, unit) => total + (unit === ' ' ? 5 : /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(unit) ? 20 : /\p{Extended_Pictographic}|[\u{1f1e6}-\u{1f1ff}]/u.test(unit) ? 22 : 10), 0) }),
};
const bounded = (lines, width, limit) => {
  assert.ok(lines.length <= limit);
  for (const line of lines) assert.ok(ctx.measureText(line).width <= width, `Overwide line: ${JSON.stringify(line)}`);
};

test('continuous CJK titles fill measured lines and show that the rest was omitted', () => {
  const lines = wrapCanvasText(ctx, '用十个标签画一只会眨眼的猫，顺便记录生活中的温柔', 120, 3);
  bounded(lines, 120, 3);
  assert.deepEqual(lines.slice(0, 2), ['用十个标签画', '一只会眨眼的']);
  assert.ok(lines[2].endsWith('…'));
  for (const value of ['ひらがなカタカナの長い文章です', '가나다라마바사아자차카타파하']) {
    bounded(wrapCanvasText(ctx, value, 60, 3), 60, 3);
  }
});

test('ordinary words stay together while overlong Latin identifiers can continue on another line', () => {
  assert.deepEqual(wrapCanvasText(ctx, 'Alpha beta gamma', 100, 3), ['Alpha beta', 'gamma']);
  const identifier = 'Supercalifragilisticexpialidocious';
  const full = wrapCanvasText(ctx, identifier, 40, 20);
  bounded(full, 40, 20);
  assert.equal(full.join(''), identifier);
  const clipped = wrapCanvasText(ctx, identifier, 40, 2);
  assert.deepEqual(clipped, ['Supe', 'rca…']);
  bounded(wrapCanvasText(ctx, 'Nuxt 4 上线前，我给博客做的 SEO 检查清单', 110, 3), 110, 3);
});

test('newlines, blank lines and CRLF remain deliberate paragraph breaks', () => {
  assert.deepEqual(wrapCanvasText(ctx, '第一行\r\n\r\n第二行\t notes', 200, 4), ['第一行', '', '第二行 notes']);
  assert.deepEqual(wrapCanvasText(ctx, 'Alpha\nBeta', 100, 1), ['Alpha…']);
  assert.deepEqual(wrapCanvasText(ctx, 'Alpha\n\nBeta', 100, 2), ['Alpha', '…']);
});

test('combined accents, joined emoji, skin tones and regional flags are indivisible', () => {
  const units = ['e\u0301', '👩🏽‍💻', '🇨🇳', '👨‍👩‍👧‍👦', '☕️'];
  const lines = wrapCanvasText(ctx, units.join(''), 22, 10);
  bounded(lines, 22, 10);
  assert.deepEqual(lines, units);
  const truncated = wrapCanvasText(ctx, units.join(''), 32, 2);
  bounded(truncated, 32, 2);
  assert.ok(truncated.at(-1).endsWith('…'));
  assert.ok(graphemes(truncated.join('').replace(/…$/, '')).every((part) => units.includes(part)));
});

test('the fallback keeps common grapheme sequences intact without Intl.Segmenter', () => {
  const descriptor = Object.getOwnPropertyDescriptor(Intl, 'Segmenter');
  Object.defineProperty(Intl, 'Segmenter', { configurable: true, value: undefined });
  try {
    const units = ['e\u0301', '👩🏽‍💻', '🇨🇳', '👨‍👩‍👧‍👦', '☕️'];
    assert.deepEqual(wrapCanvasText(ctx, units.join(''), 22, 10), units);
  } finally {
    Object.defineProperty(Intl, 'Segmenter', descriptor);
  }
});

test('a grapheme or ellipsis wider than the available line is never drawn outside it', () => {
  assert.deepEqual(wrapCanvasText(ctx, '👩🏽‍💻 hello', 15, 3), ['…']);
  assert.deepEqual(wrapCanvasText(ctx, 'A', 5, 2), ['']);
  assert.deepEqual(wrapCanvasText(ctx, 'A', 10, 1), ['A']);
  assert.deepEqual(wrapCanvasText(ctx, 'AB', 10, 1), ['…']);
});

test('empty content and invalid layout budgets do not draw text', () => {
  assert.deepEqual(wrapCanvasText(ctx, ' \n\t ', 100, 3), []);
  for (const width of [0, -1, NaN, Infinity]) assert.deepEqual(wrapCanvasText(ctx, 'text', width, 3), []);
  for (const count of [0, -1, NaN, Infinity]) assert.deepEqual(wrapCanvasText(ctx, 'text', 100, count), []);
  assert.deepEqual(wrapCanvasText(ctx, 'a\nb\nc', 100, 2.9), ['a', 'b…']);
});

test('layout uses complete measured strings rather than summing isolated character widths', () => {
  const kerning = { measureText: (value) => ({ width: value === 'AV' ? 10 : value.length * 10 }) };
  assert.deepEqual(wrapCanvasText(kerning, 'AV', 10, 1), ['AV']);
});

test('canvas export has exact pixels and independently bounded title, metadata and signatures', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const drawing = [];
  const context = {
    font: '', textAlign: 'left',
    measureText(value) { return { width: ctx.measureText(value).width * Number(/(\d+)px/.exec(this.font)?.[1] || 10) / 10 }; },
    fillRect() {}, strokeRect() {}, setLineDash() {},
    fillText(value, x, y) { drawing.push({ value, x, y, width: this.measureText(value).width, align: this.textAlign }); },
  };
  const canvas = { width: 0, height: 0, getContext: () => context };
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: (tag) => { assert.equal(tag, 'canvas'); return canvas; } } });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { devicePixelRatio: 3 } });
  try {
    const result = drawShareCard({
      title: '连续中文标题'.repeat(35), description: 'A'.repeat(500), category: '超长分类'.repeat(30),
      dateLabel: '2026 年 11 月 30 日', author: 'VeryLongAuthor'.repeat(20), siteName: '很长的站点名称'.repeat(20),
    });
    assert.equal(result, canvas);
    assert.equal(canvas.width, 1200);
    assert.equal(canvas.height, 630);
    assert.equal(canvas.width, SHARE_CARD_WIDTH);
    assert.equal(canvas.height, SHARE_CARD_HEIGHT);
    assert.equal(drawing.filter(({ y }) => y >= 192 && y <= 324).length, 3);
    assert.equal(drawing.filter(({ y }) => y >= 390 && y <= 478).length, 3);
    for (const item of drawing) {
      assert.ok(item.width <= (item.y === 562 ? item.align === 'right' ? 240 : 760 : 1040));
      assert.ok(item.y > 42 && item.y < 588);
      if ([118, 324, 478, 562].includes(item.y)) {
        assert.ok(item.value.endsWith('…'), `The last allowed line must signal truncation: ${item.value}`);
      }
    }
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'document', descriptor); else delete globalThis.document;
    if (windowDescriptor) Object.defineProperty(globalThis, 'window', windowDescriptor); else delete globalThis.window;
  }
});

test('server rendering does not require DOM or canvas support', () => {
  assert.equal(drawShareCard({ title: 'Title', description: 'Text', dateLabel: 'Date', author: 'Author', siteName: 'Site' }), null);
});
