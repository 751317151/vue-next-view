# Nuxt 4 implementation plan

The Nuxt 4 application is live on the main Cloudflare Pages project through GitHub automatic deployment. Nuxt uses `nuxt/` as its source directory and the official root `public/` directory. Nitro server routes are the canonical source for `/robots.txt`, `/sitemap.xml`, `/rss.xml`, and `/llms.txt`; the separate legacy Vite deployment retains its static files.

Set both `VITE_SITE_URL` and `NUXT_PUBLIC_SITE_URL` to the same HTTPS origin during the transition so canonical URLs are identical in both applications.

## Current slices

- Public shell and animated brand layout.
- The private desk now has a cat-envelope delivery note with per-drawer save receipts and finite incoming-letter feedback. A shared reader-collection store retains existing write guards and failed-session edits, while one client receiver adopts current complete localStorage snapshots only for clean, known baselines. Deletions are not unioned back; stale event payloads are ignored, corrupt snapshots preserve the last readable session, and conflicts lead to the existing backup recovery path. Passive removal restores focus only when the focused node actually disappears. Design and validation are scoped in docs/qa/2026-12-06-desk-signal.md.
- SSR homepage, archive, category, tag, search, and article routes.
- Returning readers get a ribbon bookmark with a finite ink reveal, saved chapter and real progress. Home, desk, compass, constellation and article share resumable/completed boundaries and percentage labels. Explicit resume transfers focus after removing the card; unavailable chapters fall back to stored progress. Excerpt returns now carry bounded article identity through a one-shot local bridge, support same-page replays without remounting comments, and locate complete text across inline nodes, preferring the saved chapter. A newer chapter choice cancels delayed excerpt landing. Design and validation are scoped in `docs/qa/2026-12-06-reading-return.md`.
- The private desk excerpt drawer now offers a paper folio and complete list, with local text/title/section search and source intersection. Native jump and looping controls stay above variable-height quotes; only the decorative leaf animates, respecting system/site reduced motion and ambient pause. Deletion restores neighboring or drawer focus, vanished sources retain an explicit empty option, and all-excerpt export/storage formats are preserved. Copy instances are keyed by excerpt identity to cancel stale receipts. Design and verification are scoped in `docs/qa/2026-12-05-excerpt-folio.md`.
- Article reading uses a single paper bookmark across breakpoints: native SSR chapter anchors, live chapter numbering, previous/next links and a bounded disclosure dock only within the body. Explicit navigation transfers focus; scroll tracking, resize and font/layout changes do not. Short landscapes and JavaScript-disabled pages retain an in-flow disclosure. Anchor offsets and excerpt-tool bounds account for the dock; root scrolling now honors the saved reduced-motion preference for native anchors as well. Design and verification are scoped in `docs/qa/2026-12-05-reading-waypoint.md`.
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
- The homepage now composes a personal observatory with native constellation destinations, explicit touch/keyboard scene choices and a featured paper-card story shelf. Pointer updates write CSS variables once per frame, while ambient orbit and parallax respect visibility, foreground and motion controls. Recent-story category filters use only the existing six-story snapshot and keep the complete SSR default. Design and current verification are scoped in `docs/qa/2026-12-05-observatory-experience.md`.
- The story shelf extends that observatory through finite, once-per-visit paper reveals and cancellable filter-height transitions. SSR content remains visible before JavaScript, rapid filters retain the latest real list, and focus restores natural geometry. Opt-in cover parallax moves only decorative layers; pointer frames stop offscreen, in the background or under either motion preference. Opaque story papers and a sparser homepage dot field improve both themes. Decisions and verification are scoped in `docs/qa/2026-12-05-paper-choreography.md`.
- A mood receiver replaces the homepage's plain explore call to action. Native radio presets and a GET form share the atlas's existing mood contract; a hydrated range slider, mechanical dial and finite oscilloscope scan make the choice tangible. CSS follows the real checked input even without JavaScript, hydration preserves an early native choice, and submission reads actual FormData. Reduced motion, ambient pause, background and offscreen states cancel the finite scan. Official-site research, implementation boundaries and current verification status are recorded in `docs/qa/2026-12-05-creative-receiver.md`.
- The explore atlas now continues that instrument language with a coordinate-driven sight and connected constellation ink. Keyboard-visible focus takes precedence over pointer preview, which falls back to the selected postcard; pointer activation releases stale keyboard modality. Native previous/next links traverse the current sheet and transfer focus only when their active endpoint link disappears. The page widens to 1080px on desktop while retaining its mobile layout. Finite transitions stop for either motion preference, ambient pause, background and offscreen states. Design and verification are scoped in `docs/qa/2026-12-05-atlas-observation.md`.
- A server-rendered latest-article letter now gives the illustrated homepage a direct reading entrance, using the existing publication snapshot and motion preferences. Friend-card and desk-excerpt copying share bounded, cancellable receipts and selectable manual recovery. Source research and verification are scoped in `docs/qa/2026-12-04-personal-site-inspiration.md`.
- Local Pages Worker Lighthouse baselines and a real JavaScript-disabled crawl, recorded in `docs/qa/2026-11-28-collection-performance.md`.
- Shared system/site motion preferences across Nuxt and legacy Vue components; live pointer feedback, bounded danmaku lifecycles, consistent reading jumps, and owned excerpt-highlight cleanup. Network and lifecycle coverage is recorded in `docs/qa/2026-11-28-motion-consistency.md`.
- Shared desktop/mobile ambient-pause controls keep the shortcut at the top of the mobile drawer and synchronize with settings and saved preferences. Pausing includes reading decorations and the standalone error mascot while preserving one-shot collection/encouragement feedback under the existing reduced-motion policy. Verification and archive-animation regression evidence are scoped in `docs/qa/2026-12-04-ambient-controls.md`.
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

Glint dates now group every same-day record into a linked paper bundle, while
singleton days keep their direct destination. Counted date stickers preserve
native shareable day anchors and keyboard traversal; unique canonical glint
links remain on each individual record. UTC calendar construction is covered
across boundary time zones. Limited arrival ink follows reduced-motion and
ambient-pause settings; SSR still exposes every note. Current date, keyboard,
no-JavaScript, narrow-theme, direct-share and motion verification is recorded in
`docs/qa/2026-12-12-glint-calendar-bundles.md`.

The category and tag entrances now share a curiosity catalogue with distinct
folder and paper-tag shapes, truthful totals, local normalized lookup and
stable count/name sorting. Native theme links and the complete CollectionPage
remain server-rendered; hydration enables the tools without changing URLs or
requesting article bodies. Finite decorative feedback preserves hit geometry
and respects system/site reduced motion and ambient pause. Genuine empty,
unmatched and unavailable states stay distinct, with a native document reopen
after a failed request. Design and verification are scoped in
`docs/qa/2026-12-05-topic-index.md`.

The glints entrance now pairs its complete calendar and paper strip with a
five-frame contact sheet of real recent records. Native radios select the
visible preview through CSS before or without JavaScript; hydration reads an
early native selection instead of resetting it. Only the decorative scene has
a finite development animation, cancelled by system/site reduced motion or
ambient pause. The complete collection metadata and old fragment identity are
preserved, while unavailable and empty collections have distinct native paths.
Design and verification are scoped in `docs/qa/2026-12-05-glint-projector.md`.

The about-page growth rings now include a twelve-month specimen dial. Year and
month choices explore the existing metadata snapshot, mixing recent articles
and glints before selecting three previews, with native detail and complete-month
links. Empty months keep their own quiet state; snapshot refresh retains a valid
choice and falls back when its year disappears. Controls enable after hydration,
while default previews and the complete timeline remain server-rendered. Finite
decorative ink feedback follows system/site reduced motion and ambient pause.
Design and verification are scoped in `docs/qa/2026-12-05-growth-season-dial.md`.

The subscription post office now offers an address note and an OPML envelope
for the same complete RSS feed. Native radios, file preview and download remain
usable before or without JavaScript; hydration preserves an early choice. Mode
changes and closing the preview cancel pending copy feedback. A deterministic
public download shares canonical identity and headers across the runtime and
static build, without reader storage or personal data. Finite paper feedback
respects reduced motion and ambient pause. Design and verification are recorded
in `docs/qa/2026-12-05-subscription-delivery.md`.

The search office now turns explicitly submitted words into five local return
tickets. Native revisit links reset filters and pagination; ordinary activation
promotes a clue, while modified clicks keep native browser behavior. Drafts and
shared URLs are not recorded. Failed writes preserve session clues only while
the persisted snapshot stays unchanged, so another tab's clear takes priority.
Escape clears the input without changing the global compass shortcuts. Finite
decorative ink respects system/site reduced motion and ambient pause. Design
and verification are recorded in `docs/qa/2026-12-06-search-revisit.md`.

The message wall now offers an origami letter desk with native inspiration
radios, explicit blank-only starter insertion and a collapsible plain-text
preview. A scoped writing session freezes each submitted snapshot and protects
newer text revisions, including edit-and-undo and active IME composition. Loading
blocks accidental local sends; failures retain writing for an explicit retry.
Native input written before hydration is captured without changing the first
client render and restored after mounting. Unmounting invalidates UI receipts
without interrupting the board's token persistence. Finite paper-bird and stamp
feedback follows system/site reduced motion and ambient pause. The existing
API, moderation and token-based withdrawal contracts are unchanged; this slice
adds no draft persistence or automatic publishing. Design and verification are
recorded in `docs/qa/2026-12-06-message-letter.md`.

The friend page now offers a small illustrated street of real official resources,
explicitly distinguished from reciprocal personal links. Native radios select
static CSS previews before or without JavaScript; hydration preserves an early
choice, and only a separate visit link opens a new page. The complete native
address book remains server-rendered. Visible, copied and downloadable JSON
cards share one public identity with normalized HTTP(S) origin and no reader
state. The JSON is configuration reference, not an automatic exchange or a
universal import contract. Finite decorative ink respects system/site reduced
motion and ambient pause. Design and verification are recorded in
`docs/qa/2026-12-06-friend-neighborhood.md`.

The shared destination catalog now supplies the mobile drawer, compass and a
server-rendered footer walking station. Its thirteen local destinations are
grouped into reading, visiting and keeping a route home, with exact-page versus
section-location markers. A native open-by-default paper map keeps existing
footer links visible without JavaScript, adopts early folding before hydration,
and retains its local fold across client navigation. The small conductor wave
and paper entrance are finite and follow all three motion preferences. The
catalog does not own SEO indexing or sitemap inclusion. Design and verification
are recorded in docs/qa/2026-12-06-walking-station.md.

Article typography now lives in a folded reading studio before the body. Native
radio groups, a paper specimen and the article share one size/leading catalog;
updates preserve body nodes, code tools and comment drafts. Controls enable only
after the existing device preferences initialize, while an early native unfold
is adopted before hydration. Confirmed per-setting snapshots prevent a successful
write from hiding an unsaved companion choice, including across client navigation.
No new storage keys or remote persistence are introduced. Finite book and ink
feedback follow all three motion preferences. Scope and verification are recorded
in docs/qa/2026-12-06-reading-studio.md.
Production cleanup now removes both root and nested generated Nitro response
caches, with isolated fixtures protecting unrelated Nuxt and source files.

Article recommendations now form a small paper bookstall in the existing footer
position. Always-visible native title links and separate details let readers
peek at real summaries before choosing their next story, including without
JavaScript. Early disclosure state remains browser-owned through hydration.
Shared tag/category affinity supplies both ranking and visible reasons; blank
tags no longer inflate relevance, while date/slug ties and the public API stay
stable. The shelf uses at most four actual recommendations, hides when empty,
and adds no reader storage or request. Finite page-turn feedback follows all
three motion preferences. Scope and verification are recorded in
docs/qa/2026-12-07-next-books.md.

## Next slices

Priority follow-up from the December 7 production checks remains the article's
client startup resource chain before adding more reading widgets. Preserve the
bookstall's mixed results: 13 focused passes, 3 readiness timeouts out of 88,
9 out of 27 on affected-suite rerun, and 6 diagnostic passes with the original
timeout (docs/qa/2026-12-07-next-books.md).

The next investigation reduced the initial article graph from 19 scripts /
374,740 decoded bytes to 9 / 372,394 without absorbing unrelated page imports.
A standalone production check now enforces 10 scripts, 380,000 decoded bytes
and one actual DCL-based five-second readiness deadline. It starts no dev
server and performs no retries. The earlier version passed once, but the latest
strict DCL-based run failed; startup is not yet stable. Six-round final-build
observations had a 2.506-second median, slower than the intermediate tools-only
group's roughly 1.25 seconds, so do not claim a monotonic timing improvement.
The tools-only reading run was 95 passed / 6 failed; the final runtime run was
stopped after 34 passed / 2 failed out of a planned 138, not a completed suite.
Direct asset probes reproduce body-delivery delays without browser rendering,
including with gzip disabled. This narrows investigation to the local Worker
asset path compared with an in-memory HTTP control, without isolating a
specific runtime layer or proving deployed performance. Preserve all failures,
investigate CSS discovery and asset delivery, and do not extend timeouts to
obtain a pass. Scope, measurements and remaining limits are recorded in
docs/qa/2026-12-07-client-startup.md.

The following CSS discovery investigation retained SSR inline styles and added
document-scoped hints from the emitted manifest's static dependency graph.
The external-CSS experiment was withdrawn after its FCP median worsened.
Target CSS now appears in the initial HTML without following unrelated route
imports, covered by 16 unit checks and two production style checks. After the
Worker became reachable, one strict startup run passed; 21 selected interaction
checks also passed. Preserve the initial two connection-refused failures and
the earlier startup failures. Overall speed is still unproven: the independent
preload group's ready median was 15.61s, and the same-artifact buffered
interleaved comparison was 5.42s with hints versus 3.40s without. The config
typecheck exposed a widened cache boolean; its literal type is now preserved
and Node config checking joins the regular Nuxt type command. Full methods,
negative samples, warning and validation scope are recorded in
docs/qa/2026-12-07-style-delivery.md. Continue with controlled preview measurements
before expanding preloads or treating startup as resolved.

1. Continue testing fixed controls against newly added content and real mobile selection behavior. ReadingPocket and the article selection toolbar now have focused collision coverage; this does not establish that every device's native text-selection handles or every future fixed panel avoids all underlying content.
2. Owner moderation and recovery now have a Wrangler-authenticated terminal workflow (docs/COMMUNITY-OPERATIONS.md): bounded review, scoped reversible hiding/restoration, private full SQL exports, and isolated empty-database recovery drills. Private reports and the public community guidelines now extend that workflow with source HMAC, atomic limits, pending deduplication, and owner-only resolution. Continue evaluating moderation load, data retention, and operational feedback before introducing public author accounts or a network-accessible admin UI; public comments remain anonymous and token-based.
3. Keep validating each Git-triggered deployment against the formal domain, including crawler routes and the shared D1 binding. The main Nuxt project is already in production, and the shared-message schema has been initialized. Repeat Lighthouse and the JavaScript-disabled browser crawl against deployed previews when measuring performance; local Worker baselines do not establish deployed device performance. `npm run smoke:worker` and `npm run test:browser:worker` provide the crawler and browser checks.

## Font maintenance

The warm LXGW WenKai webfont is split into two generated WOFF2 slices:

- `public/fonts/lxgw-wenkai-home.woff2` — glyphs used by the rendered homepage; this is the only font preloaded site-wide (about 130 KiB).
- `public/fonts/lxgw-wenkai-site.woff2` — every other character currently used by the site; loaded only when a page needs one of those glyphs.

`src/assets/css/font-subsets.css` contains matching `unicode-range` declarations and is generated too. The original `public/fonts/lxgw-wenkai.woff2` remains the build source and is never linked from CSS.

After publishing articles or changing substantial UI copy, run `npm run fonts:build` and commit the regenerated WOFF2 files plus `src/assets/css/font-subsets.css`. The script reads `dist/index.html` when present, otherwise fetches `FONT_HOME_URL` (default `http://127.0.0.1:8794/`). It uses `subset-font` + `fontkit`, so it needs no Python or native tooling. Glyphs outside both slices fall back to the system font, which keeps future content functional before the slices are refreshed.

## Dependency note

Nuxt and its server-rendered content dependencies are declared in `package.json` and locked in `package-lock.json`. Keep Vite scripts available for the legacy deployment while the Nuxt build remains the primary Pages target. The legacy Vite configuration lives in `vite.legacy.config.ts`; its scripts opt into that file explicitly so Nuxt does not treat it as project configuration.
