import { siteConfig } from '../config/site-identity.ts';

/** One public identity for the visible card, clipboard and native JSON download. */
export const createFriendCard = (siteUrl: string) => {
  const parsed = new URL(siteUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new TypeError('The friend card requires an HTTP(S) origin.');
  const origin = parsed.origin;
  return {
    name: siteConfig.name,
    link: new URL('/', origin).href,
    avatar: new URL('/luffy.jpg', origin).href,
    descr: '把技术、生活和灵感，写成会发光的小故事。',
    rss: new URL('/rss.xml', origin).href,
  };
};

export const formatFriendCard = (card: ReturnType<typeof createFriendCard>) => [
  '名称：' + card.name, '链接：' + card.link, '一句介绍：' + card.descr,
  '头像：' + card.avatar, '订阅：' + card.rss,
].join('\n');
