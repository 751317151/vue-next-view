import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { tryUseNuxt } from '@nuxt/kit';
import { subscriptionOpmlHeaders } from './src/utils/subscription-opml';

// The legacy Vite app uses root vue-router 4; resolve Nuxt imports through
// Nuxt's nested router 5 so its server and client routers share one runtime.
const nuxtRequire = createRequire(createRequire(import.meta.url).resolve('nuxt/package.json'));
const nuxtRouterRoot = dirname(nuxtRequire.resolve('vue-router/package.json'));

const siteUrl = process.env.NUXT_PUBLIC_SITE_URL || process.env.VITE_SITE_URL || process.env.SITE_URL || '';
const hasSiteUrl = Boolean(siteUrl);
// A D1-backed build must render article collections and crawler feeds at
// request time; prerendering them would freeze the repository's seed files.
const useD1Content = process.env.NUXT_CONTENT_SOURCE === 'd1';
const articleBackedRoutes = ['/', '/categories', '/tags'];
const articleBackedRouteRules = Object.fromEntries(
  articleBackedRoutes.map((route) => [route, useD1Content ? { swr: 300 } : { prerender: true }]),
);

// A production build without a public origin silently bakes `http://localhost`
// into every prerendered canonical and og:url. Crawlers would then be told the
// canonical address is localhost, which is worse than a build that refuses to
// run — so fail loudly, unless the caller explicitly accepts a local origin.
//
// The command has to be read from argv: `nuxt prepare` also runs with
// NODE_ENV=production, so keying off NODE_ENV would block type checking and
// every tool that prepares .nuxt before doing real work.
const nuxtCommand = process.argv[2];
const isBuildCommand = nuxtCommand === 'build' || nuxtCommand === 'generate';
// A cached document and its separately requested payload can span two edits.
// In development, always render both from the current Markdown snapshot.
const isDev = process.env.NODE_ENV === 'development';

if (isBuildCommand && !hasSiteUrl && process.env.NUXT_ALLOW_LOCAL_ORIGIN !== '1') {
  throw new Error(
    [
      'NUXT_PUBLIC_SITE_URL is required for a production build.',
      '',
      'Set it to the public HTTPS origin, e.g. NUXT_PUBLIC_SITE_URL=https://blog.example.com,',
      'so canonical, og:url, sitemap.xml and rss.xml never point at localhost.',
      'On Cloudflare Pages, add it under Settings → Environment variables.',
      'For a throwaway local build, set NUXT_ALLOW_LOCAL_ORIGIN=1.',
    ].join('\n'),
  );
}

// Crawler files are served by Nitro at request time by default. When a public
// site URL exists they can be prerendered safely; without one, prerendering
// would bake http://localhost into the sitemap and robots.txt.
const crawlerRoutes = ['/robots.txt', '/sitemap.xml', '/rss.xml', '/rss.opml', '/llms.txt', '/llms-full.txt'];
const crawlerRouteRules = Object.fromEntries(
  crawlerRoutes.map((route) => [
    route,
    hasSiteUrl && !useD1Content ? { prerender: true } : { cache: false as const },
  ]),
);

export default defineNuxtConfig({
  // Pinned so Nitro's runtime behaviour does not drift with each Nuxt release.
  compatibilityDate: '2026-11-23',
  // Parallel migration mode: the Vite app is deployed separately while Nuxt
  // progressively takes over the public blog.
  srcDir: 'nuxt/',
  modules: ['./modules/style-preloads', './modules/router-scroll'],
  // Legacy shared components and stores still import from the Vite root (`src/`).
  alias: {
    '@': fileURLToPath(new URL('./src', import.meta.url)),
    'vue-router': nuxtRouterRoot,
  },
  components: [
    { path: '~/components', pathPrefix: false },
  ],
  // Nuxt 的 tsconfig 会带上仓库根的 *.d.ts，而其中 components.d.ts /
  // auto-imports.d.ts 属于 Vite 应用，会把 src/ 下同名的 ReadingProgress、
  // ThemeToggle 也声明进来，与 Nuxt 自动导入的组件打架。这里在生成类型时
  // 把它们排除，让 Nuxt 只认自己 components/ 下的版本。
  hooks: {
    'nitro:config': (config) => {
      // Prepend after Nuxt registers its own error handler so all other routes
      // retain the framework's HTML/JSON error handling.
      const reportErrorHandler = fileURLToPath(new URL('./server/report-error-handler.ts', import.meta.url)).replaceAll('\\', '/');
      const handlers = Array.isArray(config.errorHandler) ? config.errorHandler
        : config.errorHandler ? [config.errorHandler] : [];
      config.errorHandler = [reportErrorHandler, ...handlers.filter((handler) => handler !== reportErrorHandler)];
    },
    'prepare:types': ({ tsConfig }) => {
      const excluded = ['../components.d.ts', '../auto-imports.d.ts'];
      tsConfig.exclude = Array.from(new Set([...(tsConfig.exclude ?? []), ...excluded]));
    },
    // Nuxt's runtime and generated router types use its vue-router 5 alias,
    // while the legacy Vite app keeps using the root vue-router 4 package.
    // Register after Nuxt modules have populated the generated editor plugins.
    'modules:done': () => {
      const nuxt = tryUseNuxt();
      if (!nuxt) return;
      nuxt.hook('prepare:types', ({ tsConfig }) => {
        const vueOptions = tsConfig.vueCompilerOptions as { plugins?: Array<string | { name: string }> } | undefined;
        if (!vueOptions?.plugins) return;
        // This repository does not use `<route>` SFC blocks; the route-block
        // editor plugin has no runtime role and conflicts with the pinned
        // vue-tsc release. Keep the Nuxt router alias and generated API types.
        vueOptions.plugins = vueOptions.plugins.filter((plugin) => {
          const name = typeof plugin === 'string' ? plugin : plugin.name;
          return name !== 'vue-router/volar/sfc-route-blocks';
        });
      });
    },
  },
  vite: {
    $client: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: {
              groups: [{
                // These import-side-effect-free tools used to create five
                // tiny requests on the article's critical module graph.
                // Keep these tools independent of the framework runtime.
                name: 'reader-primitives',
                test: /(?:^|[/\\])(?:nuxt[/\\]utils[/\\](?:article-art|clipboard|content-page-error)|src[/\\]utils[/\\](?:motion|reading-progress))\.ts$/,
              }, {
                // Consolidate the shared runtime instead of making the browser
                // queue tiny framework chunks. Static dependencies stay with
                // it; page/layout dynamic imports keep their lazy boundaries.
                name: 'nuxt-runtime',
                test: /[/\\]node_modules[/\\](?:@vue[/\\]|vue[/\\]|nuxt[/\\]dist[/\\]app[/\\])/,
              }],
            },
          },
        },
      },
    },
  },
  devtools: { enabled: false },
  experimental: {
    defaults: {
      nuxtLink: {
        // A screen of navigation/cards should not fetch every destination
        // while the reader is still hydrating the current page. Warm only
        // the link they point at or focus; normal clicks/taps still navigate.
        prefetchOn: { visibility: false, interaction: true },
      },
    },
  },
  css: [
    '~/../src/assets/css/font-subsets.css',
    '~/../src/assets/css/visual-system.css',
  ],
  app: {
    // Unified, mochi-soft route transitions defined in visual-system.css.
    pageTransition: { name: 'page-mochi', mode: 'out-in' },
    head: {
      // Runs before first paint so a dark-mode visitor never sees a white
      // flash. Kept inline and tiny on purpose: it must not be a request, and
      // it must tolerate localStorage being unavailable.
      script: [
        {
          key: 'bs-theme-boot',
          tagPosition: 'head',
          innerHTML: `(function(){try{var m=localStorage.getItem('blackstar-theme')||'system';var d=m==='dark'||(m==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;if(d)r.classList.add('bs-dark');r.dataset.themeMode=m;if(localStorage.getItem('blackstar-motion')==='reduced')r.classList.add('bs-reduced-motion');if(localStorage.getItem('blackstar-ambient-motion')==='paused')r.classList.add('bs-motion-paused');}catch(e){}})();`,
        },
      ],
    },
  },
  runtimeConfig: {
    public: {
      siteUrl,
      apiBase: process.env.NUXT_PUBLIC_API_BASE || '/api',
    },
  },
  routeRules: {
    // D1 publication must update the visible timeline and ProfilePage together.
    '/about': useD1Content
      ? { prerender: false, cache: false, headers: { 'cache-control': 'no-store' } }
      : { prerender: true },
    '/now': useD1Content
      ? { prerender: false, cache: false, headers: { 'cache-control': 'no-store' } }
      : { prerender: true },
    // The subscription preview reads the latest published article and glint.
    // Keep the content-backed build static, but render D1-backed content per
    // request so the mailbag cannot freeze at deploy time.
    '/subscribe': useD1Content
      ? { prerender: false, cache: false, headers: { 'cache-control': 'no-store' } }
      : { prerender: true },
    '/api/growth': { cache: false },
    // URL filters and pages must render independently, including without JS.
    '/archive': { prerender: false, cache: false, headers: { 'cache-control': 'no-store' } },
    '/explore': { prerender: false, cache: false, headers: { 'cache-control': 'no-store' } },
    '/api/archive': { cache: false },
    '/api/explore': { cache: false },
    '/api/explore/draw': { cache: false },
    ...articleBackedRouteRules,
    '/glints/**': isDev ? { cache: false } : { swr: 3600 },
    '/categories/**': isDev ? { cache: false } : { swr: useD1Content ? 300 : 3600 },
    '/tags/**': isDev ? { cache: false } : { swr: useD1Content ? 300 : 3600 },
    // 书桌内容全部来自 localStorage，服务端只需输出一张空桌面；
    // 不能走 SWR 缓存，否则每次导航都可能读到别人构建时的空态。
    '/desk': { prerender: true },
    '/article/**': isDev ? { cache: false } : { swr: useD1Content ? 300 : 3600 },
    '/admin/**': { ssr: false },
    // The search page reads ?q= and must never be baked as a static shell.
    '/search': { prerender: false },
    ...crawlerRouteRules,
    // Pages serves a prerendered .xml as application/xml unless its static
    // response headers are explicit. Keep static and D1 runtime feeds identical.
    '/rss.xml': {
      ...crawlerRouteRules['/rss.xml'],
      headers: {
        'content-type': 'application/rss+xml; charset=utf-8',
        'cache-control': 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600',
      },
    },
    // Preserve attachment, XML and noindex headers on the prerendered file too.
    '/rss.opml': { ...crawlerRouteRules['/rss.opml'], headers: subscriptionOpmlHeaders },
    '/api/articles': { cache: isDev ? false : { maxAge: 300 } },
    '/api/articles/**': { cache: isDev ? false : { maxAge: 300 } },
    '/api/articles/**/comments': { cache: false },
    '/api/categories/**': { cache: { maxAge: 900 } },
    '/api/tags/**': { cache: { maxAge: 900 } },
    '/api/search': { cache: false },
    '/api/health': { cache: false },
    // 留言是用户生成内容，任何一层缓存都会让新留言迟迟不出现。
    '/api/messages': { cache: false },
    '/api/messages/**': { cache: false },
    // 举报属于社区审核请求，不可由浏览器、边缘或 SWR 缓存复用。
    '/api/community/reports': { cache: false },
  },
  nitro: {
    serverAssets: [
      { baseName: 'articles', dir: 'content/articles' },
      { baseName: 'glints', dir: 'content/glints' },
    ],
    prerender: {
      routes: [
        ...(!useD1Content ? ['/'] : []),
        '/glints',
        '/desk',
        ...(!useD1Content ? ['/about'] : []),
        '/colophon',
        ...(!useD1Content ? ['/now'] : []),
        '/friend',
        '/message',
        '/community-guidelines',
        ...(!useD1Content ? ['/subscribe'] : []),
        ...(useD1Content ? [] : articleBackedRoutes),
        ...(hasSiteUrl && !useD1Content ? crawlerRoutes : []),
      ],
    },
  },
});
