export interface ShareCardMetadata {
  title: string;
  description: string;
  category?: string;
  /** Already formatted by the caller, so exporting never changes calendar dates. */
  dateLabel: string;
  author: string;
  siteName: string;
}

export interface CanvasTextMeasurer {
  measureText(value: string): { width: number };
}

type GraphemeSegmenter = { segment(value: string): Iterable<{ segment: string }> };
type GraphemeSegmenterConstructor = new (
  locale?: string, options?: { granularity: 'grapheme' },
) => GraphemeSegmenter;

/** Keep accents, surrogate pairs and joined emoji together, including older engines. */
const graphemesOf = (value: string): string[] => {
  const Segmenter = (Intl as unknown as { Segmenter?: GraphemeSegmenterConstructor }).Segmenter;
  if (Segmenter) return Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(value), (part) => part.segment);

  const result: string[] = [];
  let regionalCount = 0;
  for (const point of value) {
    const regional = /[\u{1f1e6}-\u{1f1ff}]/u.test(point);
    const previous = result[result.length - 1];
    const continuation = /[\p{Mark}\uFE0E\uFE0F\u{1f3fb}-\u{1f3ff}\u{e0020}-\u{e007f}]/u.test(point)
      || point === '\u200d' || previous?.endsWith('\u200d')
      || (regional && regionalCount % 2 === 1);
    if (previous && continuation) result[result.length - 1] = previous + point;
    else result.push(point);
    regionalCount = regional ? regionalCount + 1 : 0;
  }
  return result;
};

/** Preserve ordinary words when possible; CJK characters remain natural break points. */
const tokensOf = (value: string) => {
  const tokens: string[] = [];
  let word = '';
  for (const grapheme of graphemesOf(value)) {
    const wordPart = /^[\p{L}\p{N}\p{M}_'-]+$/u.test(grapheme)
      && !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(grapheme);
    if (wordPart) word += grapheme;
    else {
      if (word) { tokens.push(word); word = ''; }
      tokens.push(grapheme);
    }
  }
  if (word) tokens.push(word);
  return tokens;
};

/**
 * Measured, bounded canvas lines. Never rely on fillText's horizontal scaling:
 * long tokens break at graphemes, explicit newlines survive, and omitted text
 * receives an ellipsis that is itself measured inside the same width budget.
 */
export const wrapCanvasText = (
  ctx: CanvasTextMeasurer, value: string, maxWidth: number, maxLines: number,
): string[] => {
  if (!Number.isFinite(maxWidth) || maxWidth <= 0 || !Number.isFinite(maxLines) || maxLines < 1) return [];
  const limit = Math.floor(maxLines);
  const text = value.replace(/\r\n?/g, '\n').replace(/[^\S\n]+/gu, ' ').trim();
  if (!text) return [];
  const fits = (line: string) => {
    const width = ctx.measureText(line).width;
    return Number.isFinite(width) && width <= maxWidth;
  };
  const lines: string[] = [];
  const paragraphs = text.split('\n');
  let truncated = false;

  paragraphs: for (let index = 0; index < paragraphs.length; index += 1) {
    let line = '';
    let space = '';
    for (const token of tokensOf(paragraphs[index]!)) {
      if (token === ' ') { space = line ? ' ' : ''; continue; }
      if (fits(line + space + token)) { line += space + token; space = ''; continue; }
      if (fits(token)) {
        if (line) {
          lines.push(line);
          if (lines.length === limit) { truncated = true; break paragraphs; }
        }
        line = token;
        space = '';
        continue;
      }
      // An unbroken identifier or URL can exceed the entire line. Fill the
      // remaining space, then continue without splitting a Unicode grapheme.
      for (const grapheme of graphemesOf(token)) {
        if (!fits(grapheme)) {
          lines.push(line);
          truncated = true;
          break paragraphs;
        }
        if (fits(line + space + grapheme)) line += space + grapheme;
        else {
          lines.push(line);
          if (lines.length === limit) { truncated = true; break paragraphs; }
          line = grapheme;
        }
        space = '';
      }
    }
    lines.push(line.trimEnd());
    if (lines.length === limit && index < paragraphs.length - 1) { truncated = true; break; }
  }

  if (truncated && lines.length) {
    const last = graphemesOf(lines[lines.length - 1]!.trimEnd());
    while (last.length && !fits(last.join('') + '…')) last.pop();
    lines[lines.length - 1] = fits('…') ? last.join('').trimEnd() + '…' : '';
  }
  return lines;
};

export const SHARE_CARD_FONT = '"LXGW WenKai Home", "LXGW WenKai Site", "PingFang SC", "Microsoft YaHei", sans-serif';
export const SHARE_CARD_WIDTH = 1200;
export const SHARE_CARD_HEIGHT = 630;

/** A local, opaque PNG canvas with stable pixel dimensions on every screen. */
export const drawShareCard = (metadata: ShareCardMetadata): HTMLCanvasElement | null => {
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = SHARE_CARD_WIDTH;
    canvas.height = SHARE_CARD_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#fff7f3';
    ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
    ctx.fillStyle = '#ffe8b5';
    ctx.fillRect(0, 0, SHARE_CARD_WIDTH, 6);
    ctx.strokeStyle = '#c9b6d9';
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 26, 1148, 578);
    ctx.strokeStyle = '#dbb1c2';
    ctx.setLineDash([9, 8]);
    ctx.strokeRect(42, 42, 1116, 546);
    ctx.setLineDash([]);

    const text = (value: string, x: number, y: number, width: number, count = 1, leading = 0) => {
      wrapCanvasText(ctx, value, width, count).forEach((line, index) => ctx.fillText(line, x, y + index * leading));
    };
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#7c536a';
    ctx.font = `500 23px ${SHARE_CARD_FONT}`;
    text(`${metadata.category?.trim() || '随笔'} · ${metadata.dateLabel}`, 74, 118, 1040);

    ctx.fillStyle = '#392d4f';
    ctx.font = `700 55px ${SHARE_CARD_FONT}`;
    text(metadata.title, 74, 192, 1040, 3, 66);

    ctx.fillStyle = '#5f506f';
    ctx.font = `400 29px ${SHARE_CARD_FONT}`;
    text(metadata.description, 74, 390, 1040, 3, 44);

    ctx.fillStyle = '#72506f';
    ctx.font = `500 26px ${SHARE_CARD_FONT}`;
    text(`${metadata.author} · ${metadata.siteName}`, 74, 562, 760);
    ctx.textAlign = 'right';
    text(`${metadata.siteName} ✧`, 1126, 562, 240);
    return canvas;
  } catch {
    // Restricted/unsupported canvas environments leave the ordinary link usable.
    return null;
  }
};
