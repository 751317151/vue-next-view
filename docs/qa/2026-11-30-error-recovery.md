# Lost-star recovery verification — 2026-11-30

## Shipped scope

- Reworked the standalone Nuxt error document into a paper lost-star shelter,
  using the existing WenKai fonts, paper/ink/accent tokens and CSS mascot.
- Native home, archive and glint links plus a labelled GET search form work
  without JavaScript. The form shares the search feature's 120-character limit.
- Fixed status-specific copy and titles distinguish 404, 410, access errors,
  rate limiting and server failures. Error metadata uses noindex, nofollow and
  does not expose arbitrary backend messages or failed request addresses.
- Temporary failures offer an explicit hard reload of the original URL.
  Previous-page navigation only appears for a validated, different, same-origin
  router history path. There are no automatic retry timers or history-length
  guesses.
- An optional, reversible encouragement button changes the mascot and stamp
  locally. It never implies the failed page was repaired. Browser-only actions
  remain disabled before mounting.
- Article, glint, category and tag details now retain valid HTTP error statuses.
  Network/no-status failures become 503, absent primary content becomes 404,
  and a missing required taxonomy article list cannot masquerade as a successful
  empty shelf. Dependency 404s become 503.
- System, saved site and live site reduced-motion preferences stop the page's
  decorative animations. The generated site font subset includes the new copy.

## Final checks

- npm run release:check passed: static suites, both TypeScript paths, Cloudflare
  Pages build, 30-URL SEO artifacts and 12 rendered HTML page checks.
- npm run test:recovery passed 16/16 pure status, safe-message and back-path cases.
- The final built local Pages Worker passed 31/31 Chromium browser cases with
  one worker: error recovery (21), existing motion preferences (8) and the
  JavaScript-disabled crawl (2). Existing timeouts and assertions were retained.
- PAGES_URL=http://127.0.0.1:8789 npm run smoke:worker passed for all 30 sitemap
  routes, robots exclusions, article/taxonomy structured data and SSR search.
- No dependencies were added/upgraded. The existing Pages project, Git-triggered
  release path and production database bindings are retained.

## Real server failure evidence

An additional isolated local Worker on port 8790 used an uninitialized local
BLOG_CONTENT_DB binding and separate persistence storage. No remote D1 commands
or production database writes were involved. The article, a real category and a
real tag each returned HTTP 500 with the shelter, a 500-specific title, noindex,
native home link, retry control and Cache-Control: no-cache. The internal SQL
failure reason was absent from the HTML.

Restarting that local Worker without the failing optional content binding,
using the same persistence directory and URLs, returned HTTP 200 for all three
pages and removed error noindex metadata. This proves the SSR server-failure
path separately from the client-injected 503 tests.

## Browser injection boundaries

The raw SSR test requests unknown routes and missing article/glint/category/tag
HTML and checks genuine HTTP 404 responses. It does not mock HTML or the renderer.
Client failure cases follow actual NuxtLinks. They fail only the optional detail
payload transport so Nuxt falls back to the content API, then inject API status
responses. Assertions require actual API calls and preserve the document during
client navigation. Retry removes both faults and verifies a new HTTP 200 document,
normal article title/canonical/OG metadata and removal of noindex.

The first run exposed a real reduced-motion CSS scoping issue, now fixed by
scoping the complete global descendant selector. It also exposed two test
assumptions: detail payloads bypassed the API, and Unicode category paths needed
URL normalization. The final run includes the corrected contracts.

## Visual inspection and limits

- [Desktop light, 1440×1000](2026-11-30-error-recovery/desktop-light.png): paper
  split, CSS companion, native search controls and the two WenKai subsets render
  together without horizontal overflow.
- [Mobile dark, 320×960](2026-11-30-error-recovery/mobile-dark.png): encouragement
  feedback and stamp, stacked search controls and navigation fit the paper.
  Viewport and document both measured 320px; running animations measured zero
  with the saved reduced-motion preference.

Chromium and these viewports do not establish complete device coverage or a full
accessibility audit. The isolated server test proves HTTP 500; exact 403/410/429/503
classification is covered by pure tests and client API injection, not by causing
those failures on production. Full-page native recovery deliberately reloads the
application so it can also escape a failed router or fatal Nuxt error state.
