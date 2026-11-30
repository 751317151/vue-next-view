/** Prefer Nuxt 4's status while remaining compatible with legacy Nuxt errors. */
export const getRecoveryStatus = (error: { status?: unknown; statusCode?: unknown }): number => {
  for (const value of [error.status, error.statusCode]) {
    if (typeof value === 'number' && Number.isInteger(value) && value >= 400 && value <= 599) return value;
  }
  return 500;
};

export const getRecoveryCopy = (status: number) => {
  if (status === 404) return { title: '这条路好像走丢了', hint: '这页故事没有找到。也许地址写错了，也许它已经搬家。小灯还亮着，我们换条路试试。', retry: false };
  if (status === 410) return { title: '这颗星星已经迁居', hint: '这份内容已不再提供。谢谢你曾经惦记它，还有其他故事在这里等你。', retry: false };
  if (status === 403 || status === 401) return { title: '这扇门暂时打不开', hint: '暂时无法查看这份内容。你可以先去公开的故事里逛逛，或回到首页歇一会儿。', retry: false };
  if (status === 429) return { title: '星星邮路有点拥挤', hint: '请求来得有些密了，请稍等片刻再试。小星星会陪你等，不用一直刷新。', retry: true };
  if (status >= 500) return { title: '服务器打了个小盹', hint: '这份故事暂时没能送到，并不代表它消失了。可以稍后再试一次，或先去别处逛逛。', retry: true };
  return { title: '页面暂时走神了', hint: '这次请求没能顺利完成。可以检查一下地址，或从首页重新出发。', retry: status === 408 };
};

/** Vue Router's back entry must be a different, same-origin application path. */
export const getSafeRecoveryPath = (value: unknown, currentHref: string): string => {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || Array.from(value).some((char) => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127 || char.charCodeAt(0) === 92)) return '';
  try {
    const current = new URL(currentHref);
    const previous = new URL(value, current);
    if (previous.origin !== current.origin || !['http:', 'https:'].includes(previous.protocol)) return '';
    if (previous.pathname === '/__nuxt_error' || (previous.pathname === current.pathname && previous.search === current.search)) return '';
    return previous.pathname + previous.search + previous.hash;
  } catch { return ''; }
};
