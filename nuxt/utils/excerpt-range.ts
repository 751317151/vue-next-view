/** Locate saved plain text across inline Markdown nodes without changing selection. */
export const findExcerptRange = (body: HTMLElement, quote: string, headingId?: string): Range | null => {
  const probe = quote.replace(/\s+/g, ' ').trim();
  if (!probe) return null;
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => node.parentElement?.closest('button, script, style, [aria-hidden="true"], .heading-permalink')
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const positions: Array<{ node: Text; offset: number }> = [];
  let text = '';
  let current: Node | null;
  while ((current = walker.nextNode())) {
    const node = current as Text;
    for (let offset = 0; offset < node.data.length; offset++) {
      const char = node.data[offset]!;
      const space = /\s/.test(char);
      if (space && text.endsWith(' ')) continue;
      text += space ? ' ' : char;
      positions.push({ node, offset });
    }
  }
  let index = text.indexOf(probe);
  const headings = Array.from(body.querySelectorAll<HTMLElement>('h2[id], h3[id], h4[id]'));
  const headingIndex = headings.findIndex((heading) => heading.id === headingId);
  if (headingIndex >= 0) {
    const heading = headings[headingIndex]!;
    const next = headings.slice(headingIndex + 1).find((item) => item.tagName <= heading.tagName);
    const section = document.createRange();
    section.selectNodeContents(body);
    section.setStartBefore(heading);
    if (next) section.setEndBefore(next);
    for (let match = index; match >= 0; match = text.indexOf(probe, match + 1)) {
      const first = positions[match]!;
      const last = positions[match + probe.length - 1]!;
      if (section.comparePoint(first.node, first.offset) === 0 && section.comparePoint(last.node, last.offset) === 0) {
        index = match;
        break;
      }
    }
  }
  const first = positions[index];
  const last = positions[index + probe.length - 1];
  if (index < 0 || !first || !last) return null;
  const range = document.createRange();
  range.setStart(first.node, first.offset);
  range.setEnd(last.node, last.offset + 1);
  return range;
};
