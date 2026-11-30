# Search dossier pagination — 2026-11-30

## Shipped scope

- Search now counts the complete matching publication before filtering, sorting
  and paging. A lower-ranked glint or the newest body-only match cannot disappear
  behind the previous 40-result cutoff.
- `/api/search/page` returns at most 12 public clues, complete all/article/glint
  counts, the filtered total and bounded page metadata. Invalid pages normalize
  to page 1; valid oversized pages clamp to the final page. Empty sets have page
  1 and zero total pages. Repeated options use their first value.
- The original `/api/search` array and its 40-result relevance limit remain
  compatible with the star compass. Both endpoints share the same public-content
  loader; drafts and future publications remain excluded. Snippets are generated
  only for the rows returned, with no full body in the response.
- The search office keeps its existing paper design. A stacked dossier receipt
  shows the current range and total, with native previous/next links, continuous
  result numbers and a brief star-stamp animation. Site and system gentle-motion
  preferences stop the decorative motion.
- Query, kind, sort and page live in shareable GET URLs. Changing a clue, type or
  order resets the page. Failed turns retain their address and offer explicit
  retry. Keyboard page turns restore the result receipt or retry focus while
  preserving a reader's newly focused input and draft.
- Search remains runtime SSR with its public canonical and `noindex, follow`.
  Its native GET form and pagination anchors are present in the initial HTML.

## Reproduced defects and fixes

The original full-text function returned only 40 of 47 matching fixtures. A
matching glint and the newest article were outside that array, so client filters
and recent sorting could not recover them. The paged contract applies those
operations to the full match set instead.

A held second-page browser response also exposed a real cancellation issue in
the installed Nuxt async-data parameter watcher. Its internal debounced refresh
queued the newer type filter behind the pending request. The trace contained no
glint request until that response completed. A local watcher now calls the public
`refresh({ dedupe: 'cancel' })` directly. The test requires the newer glint results
to appear before releasing the old response; it then verifies that the old page
cannot replace them. GET retries are disabled for this page so a 503 produces the
visible, user-controlled retry state tested in the browser.

## Local verification

- `npm run check:static` passed on the final runtime source, including both
  TypeScript paths and the existing static suites.
- `npm run test:search` includes 17 pure cases and 4 isolated real-repository,
  loader and API cases. Coverage includes more than 40 matches, global recent
  ordering, filtered glints, stable complete pages, Unicode, malformed/repeated
  options, empty sets, bounded excerpts and withheld content.
- The final Cloudflare Pages production build passed. `validate:seo` checked 30
  sitemap URLs; `validate:rendered` checked 12 rendered public pages.
- `npm run smoke:search` passed 14 HTTP contracts against a built local Pages
  Worker and an independently seeded local D1: 47 unique matches across 4 pages,
  results 13–24 on page 2, result 47 reachable on page 4, global recent order,
  excluded drafts/future dates, bounded responses and the old 40-row contract.
  Five raw SSR responses were checked after stripping scripts, including actual
  previous/next requests, GET fields, kind/sort preservation, canonical and
  noindex. The script owns and removes its temporary database and processes; it
  accepts no remote target or command arguments.
- The final local Worker passed 46 browser cases: 8 new search dossier cases plus
  38 existing mobile navigation, error recovery, JavaScript-disabled crawl and
  motion regressions. These cover keyboard/history navigation, explicit 503
  retry, superseded requests, preserved draft/focus, light desktop and dark
  320/390px layouts, 44px page targets and live system/saved motion preferences.
  The added result/header clearance assertion also passed separately.
- Light desktop and dark 320px dossier screenshots were visually inspected.
  Existing fonts, colors and paper conventions are retained; the site WenKai
  subset and matching CSS were regenerated for the new copy.
- `PAGES_URL=http://127.0.0.1:8789 npm run smoke:worker` passed all 30 sitemap
  routes, crawler/private exclusions, article/taxonomy JSON-LD, SSR search and
  collection/detail contracts. Independent review found no remaining blocker.

## Release boundary

Use the existing master GitHub push and Cloudflare Pages automatic integration.
Verify the exact commit and `github:push` trigger before accepting the production
deployment and checking the formal domain. No production D1 data/schema writes,
dependency upgrades or deployment binding changes are part of this release.

This remains a scan of the published repository, not a persistent search index.
The 47-record integration fixture establishes paging correctness, not large-site
latency or deployed device performance. Client fixtures test interactions; the
separate real Worker/D1 gate supplies the deep-page API and SSR evidence.
