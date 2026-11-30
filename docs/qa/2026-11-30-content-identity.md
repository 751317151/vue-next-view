# Publication boundaries and permanent identities — 2026-11-30

## Shipped scope

- An empty Markdown publication remains empty. Removing the final published
  article, marking every article as a draft, or using only future dates cannot
  expose the legacy SPA demo articles through the public repository.
- The Markdown loader and optional D1 SQL exporter share a strict draft parser.
  True/false are case-insensitive; empty or invalid values fail before publishing.
- All five existing glints pin their original shipped slugs. Editing a title,
  body, filename or asset order retains the numeric ID, permalink and RSS GUID.
  Legacy files without an explicit slug keep the previous derivation rule;
  empty, noncanonical and duplicate explicit slugs fail validation.
- Old /glints#slug arrivals retain the SSR calendar through hydration, then
  reveal, expand and scroll to the matching paper. Same-document router changes
  and browser history also update the target. Raw fragments are decoded exactly
  once; unknown, malformed and double-encoded fragments preserve manual choices.
- The existing paper design and normal/reduced motion behavior are retained.
  JavaScript-free readers and crawlers use the existing full detail pages.
- Author guidance documents withdrawal, stable identities, the optional D1
  source and the rebuild needed after a future publication date arrives.

## Local verification

- npm run release:check passed on the final runtime source: static suites, both
  TypeScript paths, Cloudflare Pages build, 30 sitemap URLs and 12 rendered pages.
- test:content passed 19/19 cases: store (8), actual SQL exporter (4), and
  isolated real-repository/API/crawler publication scenarios (7).
- test:feed passed 10/10 cases: RSS contracts (5) and permanent glint identity (5).
- The built local Pages Worker passed the five content-identity browser tests:
  five original APIs/IDs and JavaScript-free detail pages; all five original
  hash links in both motion modes, each in a fresh document; real router hash
  changes and history without document replacement; invalid-fragment handling.
  Assertions cover actual viewport entry, expanded bodies and clean hydration.
- The same build passed 20 existing browser regressions: subscription (10),
  JavaScript-free crawl (2) and motion preferences (8). Browser controls are
  tested after hydration; no assertion or timeout was weakened.
- PAGES_URL=http://127.0.0.1:8789 npm run smoke:worker passed all 30 sitemap
  routes, robots/private exclusions, article/taxonomy JSON-LD, SSR search and
  article collection/detail contracts.
- The pre-fix Worker reproduced the legacy-link defect: the linked paper was
  absent because the default calendar never mounted the hash-aware strip.
- Independent review found no remaining release-blocking P1/P2 in this slice.
  git diff --check passed.

## Release boundary

The release path remains a master GitHub push followed by Cloudflare Pages'
automatic Git integration. Deployment verification must match the exact commit
and github:push trigger before formal-domain crawler and browser acceptance.
No production D1 writes, schema changes, dependency upgrades, font changes or
deployment binding changes are needed for this slice. SQL tests use temporary
projects and in-memory SQLite, not the remote database.

These checks cover the stated content rules and existing identities. They do not
implement automatic scheduled publishing, slug-renaming redirects, removal of
external cached copies, or synchronization of deleted Markdown files into D1.
