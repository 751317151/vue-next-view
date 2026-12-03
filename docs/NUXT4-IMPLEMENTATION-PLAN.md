# Nuxt 4 implementation plan

The Nuxt 4 application is live on the main Cloudflare Pages project through GitHub automatic deployment. Nuxt uses `nuxt/` as its source directory and the official root `public/` directory. Nitro server routes are the canonical source for `/robots.txt`, `/sitemap.xml`, `/rss.xml`, and `/llms.txt`; the separate legacy Vite deployment retains its static files.

Set both `VITE_SITE_URL` and `NUXT_PUBLIC_SITE_URL` to the same HTTPS origin during the transition so canonical URLs are identical in both applications.

## Current slices

- Public shell and animated brand layout.
- SSR homepage, archive, category, tag, search, and article routes.
- Nitro APIs for articles, categories, tags, search, and health checks.
- Explicit metadata-only article collections with bounded previews and shared word-count/reading-time metrics; full Markdown and HTML stay in article details.
- Server routes for robots, sitemap, RSS, and llms.txt.
- Shared SEO metadata and JSON-LD generation.
- Numeric article ID compatibility redirects to slug URLs.
- Complete server-side Markdown rendering for articles and glints, with stable Unicode heading IDs and an explicit HTML/URL allowlist before SSR or RSS output.
- Optional Cloudflare D1 article source with validated Markdown frontmatter export, request-scoped reads, derived taxonomy, and runtime-rendered article collections/crawler feeds.
- Optional D1-backed article comments as a client-only interaction island: anonymous names, one-level replies, source rate limiting, and one-time browser-held delete tokens. Retracting a root preserves its replies as top-level comments. The existing `MESSAGE_DB` binding stores both the message board and article comments.
- Rendered-route release gate that checks the HTML delivered to crawlers for a unique title, description, canonical URL, H1, and meaningful text.
- Browser coverage for companion toggle, mobile drawer keyboard focus cycling/restoration, search navigation, route focus, reduced-motion navigation, console errors, and homepage overflow from 320–1440px. The companion keeps its animated appearance while the button hit target remains stable.
- Conditional hero side-art loading: touch and reduced-motion visits download only the resting illustration; fine-pointer visits retain the three-image reveal. Browser network and live-settings regression checks cover both paths.
- Local Pages Worker Lighthouse baselines and a real JavaScript-disabled crawl, recorded in `docs/qa/2026-11-28-collection-performance.md`.
- Shared system/site motion preferences across Nuxt and legacy Vue components; live pointer feedback, bounded danmaku lifecycles, consistent reading jumps, and owned excerpt-highlight cleanup. Network and lifecycle coverage is recorded in `docs/qa/2026-11-28-motion-consistency.md`.
- Interaction-triggered NuxtLink prefetch instead of prefetching every visible destination, with production browser contracts for pointer, focus, touch navigation and preserved route focus.
- Consistent reader transactions: surprise draws use the visible year/category/mood intersection and cancel stale reveals; message retraction starts immediately, preserves recoverable notes/tokens, guards each pending note, and keeps local ownership after reload. Leave geometry, focus and async visual lifecycles have browser coverage in `docs/qa/2026-11-28-reader-interactions.md`.
- Article comment transactions now share that contract: an explicit cancellable reply composer sends the selected root, pending requests preserve new drafts, each retraction is guarded, and only confirmed success changes ownership. Atomic reply insertion and unconditional reply promotion protect interleaved root/reply removals. The comment island remains client-only; public article HTML and structured data stay server-rendered.
- A single responsive companion moves into a reserved header slot at 768px and below, preserving its mood and focus while freeing its former bottom-edge hit area. Expanded mobile cards keep the header visible and close when navigation/settings panels take over.
- Comment concurrency, new-draft ownership, paper geometry, mobile hit targets and breakpoint focus have release and visual evidence in `docs/qa/2026-11-28-comments-companion.md`.
- Article comments open the newest 20 records, with bounded timestamp/ID cursor pages and visible root context. The paper-stack control supports retry, keyboard focus, gentle motion and concurrent publishing/retraction without duplicates or resurrected papers. The compound page index avoids full tie-order sorting.
- Comment deletion checks the URL article as well as ID/token. A shared retraction-body reader also restores real DELETE JSON handling for comments and the message wall on the current Pages adapter. `npm run smoke:comments` verifies a temporary local Worker+D1, including 125 fixtures, pagination, root promotion and actual writes; it owns and cleans up its processes/storage.
- Pagination, real Worker DELETE compatibility, 57 browser regressions and the isolated storage gate are documented in `docs/qa/2026-11-28-comment-pagination.md`. The declared Node range matches the locked Nuxt runtime requirement.
- A responsive ReadingPocket already consolidates the star jar and excerpt shelf on narrow or short screens. Existing browser coverage checks full collections, both themes, motion settings, breakpoint focus transfer, panel handoff and real comment submission at the former bottom-corner hit areas.
- Article selection actions are isolated in `ExcerptToolbar`: measured viewport/header avoidance, keyboard entry and roving focus, source-focus restoration, honest clipboard errors, and guarded async cleanup. Shared excerpt session state preserves edits when localStorage rejects writes and exposes a persistent temporary-storage notice. Evidence and release scope are recorded in `docs/qa/2026-11-29-excerpt-selection.md`.
- Shared comments and messages offer private reports with a paper popover in the browser top layer, bounded positioning, recoverable drafts, and consistent motion preferences. `/community-guidelines` supplies server-rendered rules and native FAQ answers, indexed through sitemap and llms.txt. D1 reporting, source protection, owner resolution, rollout preparation, and browser evidence are recorded in `docs/qa/2026-11-29-community-reports.md`.

- A local DeskLuggage on `/desk` exports all three reader collections as a versioned JSON file and previews a non-destructive, capacity-aware merge before confirmation. Whitelisted fields keep message/comment ownership tokens out of the backup. Shared stores retain temporary data after quota failures, reject writes after unreadable initial data or detected storage conflicts, and offer download/retry recovery; `docs/READER-DATA.md` documents capacities and the limits of independent localStorage writes.

- Article sharing now lives in `ArticleShareNote`: explicit system-share cancellation/refusal, a bounded clipboard receipt with selectable recovery, an inline local PNG preview and honest browser-download wording. `useArticleBodyActions` owns Markdown code-copy actions and keyboard chapter permalinks, including all page-scoped listeners/timers. The independently tested canvas layout preserves graphemes, measures every text region and exports fixed 1200×630 pixels using the site's WenKai subsets. See `docs/qa/2026-11-30-article-sharing.md` for verification scope.

The standalone error document now follows the paper-and-mascot design as a
lost-star shelter, with native navigation/search exits, status-specific safe
metadata, explicit hard-reload retry and validated previous-page paths. Detail
pages preserve real HTTP failures and taxonomy list dependencies fail visibly.
Pure, browser and isolated local D1 fault evidence is scoped in
docs/qa/2026-11-30-error-recovery.md.

Published content now keeps an empty article publication empty instead of loading
legacy demo records. Markdown and the optional D1 exporter share a strict,
case-insensitive draft flag; invalid values fail before publishing. Existing
glints pin their original slugs so title, body and file edits retain IDs,
permalinks and RSS GUIDs. Authoring, withdrawal and build-time date semantics are
documented in `docs/CONTENT-PUBLISHING.md`. Legacy glint hash links reveal and
locate the matching paper after hydration, including router-only navigation and
history, while unknown fragments preserve the manually chosen view. Focused
verification is recorded in `docs/qa/2026-11-30-content-identity.md`.

The search office now pages the complete matching publication through
`/api/search/page`, keeping true type counts and global recent sorting even
beyond 40 matches. Its 12-clue paper dossiers retain native GET navigation,
runtime SSR, explicit retry, cancellable filter changes and owned keyboard
focus. The compass keeps the original bounded array endpoint. Real local
Worker/D1, browser and crawler verification is scoped in
`docs/qa/2026-11-30-search-dossier.md`; `npm run smoke:search` reruns the isolated
47-match API/SSR gate.

Article canonical, sharing and structured-data identities now resolve through
one public origin, including a configured trailing slash. Composable tests
compare the real sitemap/RSS handlers, and the Worker crawler gate also checks
Open Graph, BlogPosting and social-image identity. Verification is recorded in
`docs/qa/2026-12-01-article-canonical.md`.

The about-page creation rings now use one metadata-only public snapshot for
their visible counts, UTC receipt and reactive ProfilePage Dataset. File mode
retains prerendering; optional D1 mode explicitly keeps about runtime-only and
uncached, bypassing the article API cache after publication and withdrawal.
Glint-only, genuinely empty and unavailable states remain distinct, with a
native GET retry and motion-aware paper interaction. Authoring and cache
semantics are recorded in `docs/CONTENT-PUBLISHING.md`; isolated D1, browser and
visual evidence is scoped in `docs/qa/2026-12-01-growth.md`.

The time-capsule archive now uses URL-addressed type/year filters and bounded
18-entry pages through `/api/archive`. Both Markdown and D1 builds explicitly
leave archive HTML runtime-only and uncached. Native links retain independent
facets, refresh/history behavior and no-JavaScript browsing. The page renders
only current-page clues and global ItemList positions, normalizes canonical
queries, and keeps filtered facets `noindex, follow`. Warm failure/retry and
genuine empty states remain distinct. Paper unfolding, year postmarks and
keyboard focus follow the existing site themes and motion preferences. See
`docs/qa/2026-12-02-archive.md` for the release verification boundary.

The explore atlas now uses URL-addressed mood/category/year filters and bounded
12-star sheets through `/api/explore`. Independent facets retain the other
choices, while `/api/explore/draw` samples the complete filtered publication.
Old star coordinates resolve their true sheet, and native filters, pagination
and article links preserve no-JavaScript discovery. Both content modes keep
explore runtime-only and uncached with direct repository reads; unavailable
503 responses remain separate from real empty collections. Current-page
CollectionPage positions, normalized canonicals and filtered `noindex, follow`
follow the archive policy. Bounded constellations, keyboard selection and owned
motion/reveal lifecycles retain the site's paper-and-star visual language.
`test:explore` and the isolated local `smoke:explore` gate cover the public
projection, facets, pagination, draw scope and live publication boundary.

## Next slices

1. Continue testing fixed controls against newly added content and real mobile selection behavior. ReadingPocket and the article selection toolbar now have focused collision coverage; this does not establish that every device's native text-selection handles or every future fixed panel avoids all underlying content.
2. Owner moderation and recovery now have a Wrangler-authenticated terminal workflow (docs/COMMUNITY-OPERATIONS.md): bounded review, scoped reversible hiding/restoration, private full SQL exports, and isolated empty-database recovery drills. Private reports and the public community guidelines now extend that workflow with source HMAC, atomic limits, pending deduplication, and owner-only resolution. Continue evaluating moderation load, data retention, and operational feedback before introducing public author accounts or a network-accessible admin UI; public comments remain anonymous and token-based.
3. Keep validating each Git-triggered deployment against the formal domain, including crawler routes and the shared D1 binding. The main Nuxt project is already in production, and the shared-message schema has been initialized. Repeat Lighthouse and the JavaScript-disabled browser crawl against deployed previews when measuring performance; local Worker baselines do not establish deployed device performance. `npm run smoke:worker` and `npm run test:browser:worker` provide the crawler and browser checks.

## Font maintenance

The warm LXGW WenKai webfont is split into two generated WOFF2 slices:

- `public/fonts/lxgw-wenkai-home.woff2` — glyphs used by the rendered homepage; this is the only font preloaded site-wide (about 106 KB).
- `public/fonts/lxgw-wenkai-site.woff2` — every other character currently used by the site; loaded only when a page needs one of those glyphs.

`src/assets/css/font-subsets.css` contains matching `unicode-range` declarations and is generated too. The original `public/fonts/lxgw-wenkai.woff2` remains the build source and is never linked from CSS.

After publishing articles or changing substantial UI copy, run `npm run fonts:build` and commit the regenerated WOFF2 files plus `src/assets/css/font-subsets.css`. The script reads `dist/index.html` when present, otherwise fetches `FONT_HOME_URL` (default `http://127.0.0.1:8794/`). It uses `subset-font` + `fontkit`, so it needs no Python or native tooling. Glyphs outside both slices fall back to the system font, which keeps future content functional before the slices are refreshed.

## Dependency note

Nuxt and its server-rendered content dependencies are declared in `package.json` and locked in `package-lock.json`. Keep Vite scripts available for the legacy deployment while the Nuxt build remains the primary Pages target. The legacy Vite configuration lives in `vite.legacy.config.ts`; its scripts opt into that file explicitly so Nuxt does not treat it as project configuration.
