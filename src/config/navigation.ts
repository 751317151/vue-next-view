/** Reader-facing destinations only; crawlability stays owned by the SEO routes. */
export const navigationGroups = [
  { id: 'read', title: '随心翻一翻', note: '沿着故事，走一小段。', mark: '01', tone: 'lilac' },
  { id: 'visit', title: '坐下来做个客', note: '打个招呼，也认识这里。', mark: '02', tone: 'pink' },
  { id: 'keep', title: '留一条回来的路', note: '把喜欢的故事，慢慢收好。', mark: '03', tone: 'mint' },
] as const;

type NavigationGroup = typeof navigationGroups[number]['id'];
interface SiteDestination {
  id: string;
  to: string;
  label: string;
  hint: string;
  emoji: string;
  keywords: string;
  group: NavigationGroup;
}

export const siteDestinations = [
  { id: 'home', to: '/', label: '首页', hint: '回到故事开始的地方', emoji: '🌙', keywords: 'home index start 首页', group: 'keep' },
  { id: 'explore', to: '/explore', label: '文章漫游', hint: '按文章方向、分类和年份筛选', emoji: '🌠', keywords: 'explore articles browse 文章漫游 分类 年份 随机', group: 'read' },
  { id: 'glints', to: '/glints', label: '微光', hint: '生活里值得记一笔的小事', emoji: '🕯️', keywords: 'glints micro moments 微光 日常 生活', group: 'read' },
  { id: 'archive', to: '/archive', label: '归档', hint: '按年份浏览文章和短记', emoji: '📚', keywords: 'archive timeline 归档 时间 文章 短记', group: 'read' },
  { id: 'categories', to: '/categories', label: '分类', hint: '每间小房间的主题', emoji: '🏠', keywords: 'categories 分类 目录', group: 'read' },
  { id: 'tags', to: '/tags', label: '标签', hint: '灵感串起的小线索', emoji: '🏷️', keywords: 'tags 标签', group: 'read' },
  { id: 'desk', to: '/desk', label: '我的书桌', hint: '接着读、收藏与摘抄', emoji: '🕯️', keywords: 'desk personal reading trail star jar excerpt 书桌 收藏 摘抄 足迹', group: 'keep' },
  { id: 'search', to: '/search', label: '搜索', hint: '搜索文章、短记或页面', emoji: '🔍', keywords: 'search 搜索 查找 文章 短记 页面', group: 'read' },
  { id: 'message', to: '/message', label: '留言板', hint: '贴上一张温柔的便利贴', emoji: '✉️', keywords: 'message guestbook 留言 留言板', group: 'visit' },
  { id: 'friend', to: '/friend', label: '资源小街', hint: '常用的官方工具与文档', emoji: '🫧', keywords: 'resources links official tools docs 资源 小街 工具 文档', group: 'visit' },
  { id: 'about', to: '/about', label: '关于', hint: '认识写这些字的人', emoji: '🌿', keywords: 'about profile 关于 作者', group: 'visit' },
  { id: 'colophon', to: '/colophon', label: '制作说明', hint: '看看这张纸的材料与取舍', emoji: '🖋️', keywords: 'colophon making design materials 制作 设计 材料 技术', group: 'visit' },
  { id: 'now', to: '/now', label: '最近在做', hint: '看看这个博客现在在忙什么', emoji: '📌', keywords: 'now recent current status 最近 正在做 当前 项目', group: 'visit' },
  { id: 'subscribe', to: '/subscribe', label: '订阅 · 星光投递所', hint: '把完整故事寄到 RSS 阅读器', emoji: '📮', keywords: 'subscribe rss opml feed 订阅 投递 阅读器', group: 'keep' },
  { id: 'guidelines', to: '/community-guidelines', label: '社区小约定', hint: '一起照顾这片小天地', emoji: '🌱', keywords: 'community guidelines rules report 社区 约定 规则 举报', group: 'visit' },
] as const satisfies readonly SiteDestination[];

export const drawerDestinations = siteDestinations
  .filter((item) => item.id !== 'home' && item.id !== 'guidelines');
