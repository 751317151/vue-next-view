import MarkdownIt from 'markdown-it';
import sanitizeHtml from 'sanitize-html';

const markdown = new MarkdownIt({
  // Content is authored by the site owner, but raw HTML still must not cross
  // the v-html / RSS boundary. Markdown features remain available.
  html: false,
  linkify: false,
  typographer: false,
});

markdown.renderer.rules.link_open = (tokens, index, options, _env, renderer) => {
  const token = tokens[index]!;
  token.attrSet('target', '_blank');
  token.attrSet('rel', 'noopener noreferrer');
  return renderer.renderToken(tokens, index, options);
};

const renderImage = markdown.renderer.rules.image!;
markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
  tokens[index]!.attrSet('loading', 'lazy');
  return renderImage(tokens, index, options, env, renderer);
};

const allowedTags = [
  'a', 'blockquote', 'br', 'code', 'del', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'hr', 'img', 'li', 'ol', 'p', 'pre', 's', 'strong', 'table', 'tbody', 'td', 'th',
  'thead', 'tr', 'ul',
];

const sanitizeOptions: sanitizeHtml.IOptions = {
  allowedTags,
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    code: ['class'],
    h1: ['id'],
    h2: ['id'],
    h3: ['id'],
    h4: ['id'],
    h5: ['id'],
    h6: ['id'],
    img: ['src', 'alt', 'title', 'loading'],
    td: ['style'],
    th: ['style'],
  },
  allowedClasses: {
    code: [/^language-[a-z0-9_+-]+$/i],
  },
  allowedStyles: {
    td: { 'text-align': [/^(?:left|center|right)$/i] },
    th: { 'text-align': [/^(?:left|center|right)$/i] },
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: {
    a: ['http', 'https', 'mailto'],
    img: ['http', 'https'],
  },
  allowedSchemesAppliedToAttributes: ['href', 'src'],
  allowProtocolRelative: false,
};

const slugger = () => {
  const used = new Set<string>();
  return (text: string) => {
    const base = text
      .normalize('NFKC')
      .toLocaleLowerCase('en-US')
      .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
      .replace(/^-+|-+$/g, '') || 'section';
    let slug = base;
    let counter = 2;
    while (used.has(slug)) slug = `${base}-${counter++}`;
    used.add(slug);
    return slug;
  };
};

const headingText = (children: Array<{ type: string; content: string }>) => children
  .map((token) => {
    if (token.type === 'image') return token.content;
    if (token.type === 'softbreak' || token.type === 'hardbreak') return ' ';
    return token.content;
  })
  .join('');

/** Render a complete Markdown document into HTML safe for SSR v-html and feeds. */
export const renderMarkdown = (source: string): string => {
  const tokens = markdown.parse(source.replace(/\r\n?/g, '\n'), {});
  const createHeadingId = slugger();

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (token.type !== 'heading_open') continue;

    const inline = tokens[index + 1];
    if (inline?.type !== 'inline' || !inline.children) continue;
    token.attrSet('id', createHeadingId(headingText(inline.children)));
  }

  return sanitizeHtml(markdown.renderer.render(tokens, markdown.options, {}), sanitizeOptions);
};
