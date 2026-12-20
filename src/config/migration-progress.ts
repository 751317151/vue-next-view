/**
 * Public, author-maintained progress for the Nuxt 4 migration.
 * Keep each line factual and short enough to work as a status card.
 */
export const migrationProgress = {
  updatedAt: '2026-12-19',
  intro: '旧站的页面已经搬进 Nuxt 4，剩下的工作集中在体验收口和旧入口退场。',
  tracks: [
    {
      id: 'shell',
      title: '页面骨架',
      status: '已完成',
      progress: 100,
      mark: '01',
      detail: '路由、默认布局和错误页统一由 Nuxt 4 接管，站内链接可以直接分享。',
    },
    {
      id: 'content',
      title: '内容边界',
      status: '已完成',
      progress: 100,
      mark: '02',
      detail: '文章、短记、搜索和订阅都走 Nitro Server Routes，首屏和爬虫拿到同一份内容。',
    },
    {
      id: 'reading',
      title: '阅读体验',
      status: '进行中',
      progress: 82,
      mark: '03',
      detail: '继续收紧移动端导航、焦点回收和阅读进度，让每一次点击都有明确的下一步。',
    },
    {
      id: 'legacy',
      title: '旧入口收尾',
      status: '下一步',
      progress: 46,
      mark: '04',
      detail: '保留旧 Vite 应用作为对照和兼容构建，逐页确认行为后再删掉重复实现。',
    },
  ],
} as const;

export const migrationProgressTotal = Math.round(
  migrationProgress.tracks.reduce((sum, track) => sum + track.progress, 0) / migrationProgress.tracks.length,
);
