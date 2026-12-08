/** Curated public resources, not claims of reciprocal personal friendships. */
export const friendSites = [
  { id: 'vue', name: 'Vue.js 官方', url: 'https://vuejs.org', description: '本站的骨架，一起把界面写得更优雅。', mark: 'V', tone: 'pink', category: '界面工坊', note: '组件与响应式的灵感，慢慢翻，慢慢试。' },
  { id: 'typescript', name: 'TypeScript', url: 'https://www.typescriptlang.org', description: '让重构变得有底气的语言。', mark: 'T', tone: 'mint', category: '类型研究室', note: '给一个想法画好轮廓，再安心把它写出来。' },
  { id: 'mdn', name: 'MDN Web Docs', url: 'https://developer.mozilla.org', description: '每晚都会去翻的文档手册。', mark: 'M', tone: 'lilac', category: 'Web 小书屋', note: '想弄懂一个浏览器细节时，来这里找找线索。' },
  { id: 'nuxt', name: 'Nuxt', url: 'https://nuxt.com', description: 'SSR、SEO 和幸福感的来源。', mark: 'N', tone: 'yellow', category: '全栈车站', note: '从一个页面出发，让故事被更多人看见。' },
] as const;
