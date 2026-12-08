/** Public subscription identity, shared by the download and its visible preview. */
export const subscriptionOpmlHeaders = {
  'content-type': 'text/x-opml; charset=utf-8',
  'content-disposition': `attachment; filename="blackstar.opml"; filename*=UTF-8''${encodeURIComponent('生活倒影.opml')}`,
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex',
  'cache-control': 'public, max-age=300',
} as const;

export const subscriptionLinks = (origin: string) => ({
  feed: new URL('/rss.xml', origin).href,
  home: new URL('/', origin).href,
});

const escapeXml = (value: string) => value
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;')
  .replace(/\t/g, '&#9;').replace(/\n/g, '&#10;').replace(/\r/g, '&#13;');

/** A single public feed; no timestamps, browser collections or third-party URLs. */
export const createSubscriptionOpml = (origin: string, name: string): string => {
  const { feed, home } = subscriptionLinks(origin);
  const title = escapeXml(`${name} · 文章与微光`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    '  <head>',
    `    <title>${title}</title>`,
    '  </head>',
    '  <body>',
    `    <outline type="rss" text="${title}" title="${title}" xmlUrl="${escapeXml(feed)}" htmlUrl="${escapeXml(home)}" />`,
    '  </body>',
    '</opml>',
    '',
  ].join('\n');
};
