# Article sharing and code-copy verification — 2026-11-30

## Shipped scope

- Replaced article-local sharing logic with `ArticleShareNote`: a paper note, copy stamp, an unfolding local PNG preview, and an explicit download action. It uses the existing paper, ink, accent and motion tokens.
- The permanent article address remains present in server-rendered HTML. Browser-only actions are initially disabled and become available after mounting. The initial guidance uses the same Vue markup for SSR and hydration.
- System-share cancellation has no clipboard side effect. Refusal offers explicit alternatives; browsers without system sharing copy the title, description and permanent address together.
- Clipboard receipts follow confirmed writes. Unavailable, refused or timed-out writes expose selected text for manual recovery. Timers, abort listeners, DOM listeners and page-owned additions are disposed on navigation.
- The canvas renderer measures each text region, preserves graphemes, wraps long Latin tokens and CJK text, and exports 1200×630 pixels independently of device pixel ratio. It uses the site's WenKai subsets with a bounded font wait.
- The PNG contains the article title, summary, category, date and author/site signatures. The usable permanent URL is displayed separately in the page.
- Code copying follows the same confirmed-receipt and manual-recovery contract. Chapter permalinks are native keyboard links. Article SEO metadata, structured data, comments and reading records retain their existing paths.
- Busy actions use `aria-disabled` with operation guards, preserving keyboard focus without forcing it back after a reader moves elsewhere. Initial pre-hydration controls remain natively disabled.

## Release checks

`npm run release:check` passed on the final application source. It includes the existing static suites, both TypeScript checks, the Cloudflare Pages build, SEO validation of 30 sitemap URLs, and rendered-route validation of 12 HTML pages. The new pure clipboard/canvas suite passed 14/14. No dependencies were added or upgraded.

The final built Pages Worker at `http://127.0.0.1:8789` passed **68/68** browser cases with one Chromium worker: article sharing (23), code actions (7), excerpt selection (18), motion preferences (8), JavaScript-disabled crawling (2), and subscription (10). The run used the existing test timeout and assertions, including the new focus contracts. It covers real browser clipboard readback, missing/refused/stalled APIs, native-share outcomes, route cleanup, font wait timeout/cleanup, actual PNG downloads at DPR 1 and 3, and narrow dark/reduced-motion layouts.

`PAGES_URL=http://127.0.0.1:8789 npm run smoke:worker` also passed: crawlable SSR HTML for all 30 sitemap routes, robots/private-page exclusions, article/taxonomy JSON-LD, server-rendered search, and article collection/detail contracts.

## Visual inspection

Inspected screenshots of the final built Worker with the PNG preview open:

- [Desktop light, 1440×1100](2026-11-30-article-sharing/desktop-light.png): paper preview, actual WenKai lettering, multiline title, metadata and download actions fit their regions. Both site font subsets reported loaded.
- [Mobile dark, 320×960 with reduced motion](2026-11-30-article-sharing/mobile-dark.png): permanent address wraps, controls and preview remain within the viewport, and the paper uses the site's dark palette. The document and viewport widths both measured 320px.

Both previews reported a natural image width of 1200; browser tests separately checked the downloaded PNG's exact 1200×630 header dimensions.

## Issues found and corrected during verification

- A real SSR hydration mismatch caused by component `noscript` markup was removed. Subsequent development responses still contained old markup in the Nitro route cache, so release evidence uses a clean production build served by the local Pages Worker.
- An early broad Worker run passed 60/62. The two unchanged subscription/motion cases failed during initial readiness under local load; both passed when rerun unchanged. Later runs used one browser worker.
- A later 65-case run passed 64/65 and exposed a real keyboard focus loss after copying. Native busy-state disabling was replaced for both article sharing and code copying. Regression coverage now verifies preserved focus, ignored repeated activation, and no focus theft after keyboard navigation.
- Visual inspection revealed a nonexistent canvas font-family name. The renderer now uses the actual WenKai subset family names; unresolved font loading is bounded and navigation prevents late drawing.

## Limits

- The browser's native clipboard write cannot be physically cancelled. Timeout/disposal settle the UI transaction and ignore later native results; a late browser write remains a platform limitation.
- A font request exceeding the bounded wait may render the card with a system fallback.
- Download handoff does not establish that the user saved a file. The interface asks readers to confirm their browser's saved result and also supports long-press image saving.
- Chromium browser coverage and selected viewport checks do not establish full device coverage or a complete WCAG audit.
- This batch retains the existing Cloudflare Pages project and D1 binding. It performs no production database test writes.
