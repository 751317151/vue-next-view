/** Author-maintained notes for the public /now page. Keep this factual and easy to refresh. */
export const nowPage = {
  updatedAt: '2026-12-19',
  focus: {
    kicker: '眼下在忙',
    title: '把功能的真实状态写清楚。',
    text: '最近在整理搜索、归档和首页入口：按钮说清会发生什么，空结果说明可以怎么继续，手机上按完以后焦点也有地方回。',
  },
  notes: [
    {
      id: 'words',
      label: '刚整理',
      title: '搜索与归档',
      text: '筛选改用文章、短记、方向和年份；加载失败、没有结果、翻页范围都直接显示出来。',
      mark: '⌕',
    },
    {
      id: 'mobile',
      label: '持续维护',
      title: '手机上的阅读路径',
      text: '继续检查触控目标、菜单交接和返回焦点，避免小屏上点完之后不知道停在哪里。',
      mark: '↔',
    },
    {
      id: 'next',
      label: '接下来',
      title: '给短记留好回访入口',
      text: '短记适合记下当天的小发现，也应该能按日期找回来，并自然连到相关长文。',
      mark: '✎',
    },
  ],
  details: [
    '归档保留时间线和纸页索引两种阅读方式，筛选结果和地址栏始终对应。',
    '动效优先回应点击、筛选和阅读进度；系统或站内减少动效时，装饰会停下来。',
    '最近发布的内容来自公开文章与短记列表，不在这页重复手工维护。',
  ],
} as const;
