# 响应式顶栏与焦点交接

日期：2026-12-10。平板宽度使用已有纸页菜单，避免九个故事入口与工具按钮把固定顶栏挤成两行。

## 行为约定

- 视口宽度不超过 1024px 时，顶栏收起横向导航，展示紧凑菜单；1025px 起恢复桌面导航。
- 桌面与紧凑入口之间缩放时，只有焦点控件因断点隐藏才转交焦点。读者主动移开焦点后再缩放，不会把焦点抢回顶栏。
- 抽屉和从抽屉开启的星海罗盘关闭时，优先聚焦当前可见的菜单按钮；桌面模式则聚焦当前路由链接或第一条导航链接。
- 抽屉保持已有的纸页入场、键盘焦点圈和滚动锁；导航交互不新增另一套动画。

## 验证

推送 0374aa0 后运行：

| 检查 | 结果 |
| --- | --- |
| 平板、移动导航与陪伴组件浏览器回归，单 worker | 12 / 12 通过 |
| Nuxt Node、应用与服务端类型检查 | 通过 |
| Git 分支与远端 | master 和 origin/master 均为 0374aa0 |

浏览器命令：npx playwright test tests/browser/tablet-navigation.spec.ts tests/browser/mobile-navigation.spec.ts tests/browser/companion-docking.spec.ts --workers=1。
