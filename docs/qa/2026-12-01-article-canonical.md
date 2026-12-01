# Article public identity — 2026-12-01

## Scope

The article page used to concatenate the configured public URL and the article
path. A valid origin ending in `/` therefore produced `//article/...`, while
the sitemap and feed used `/article/...`. Sharing constructed the same address
separately. The production origin currently has no trailing slash; this was a
configuration edge case, not evidence of an existing production outage.

The page now passes encoded article and category paths to `useArticleSeo`. That
composable resolves them against the configured public origin, falling back to
the request origin only when there is no public configuration. It also resolves
the social image. The sharing island receives the resulting canonical, so it
uses the same article identity as Open Graph and JSON-LD.

## Regression coverage

`npm run test:articles` includes five tests that execute the real composable and
the real sitemap/RSS route handlers. Only their Nuxt head/request and repository
boundaries are stubbed. They compare trailing-slash and slash-free configuration
under localhost and preview requests, Unicode and reserved slug characters,
request-origin fallback without request queries/fragments, relative and CDN
covers, JSON-LD breadcrumbs and revision links. All five passed, along with the
18 existing article collection, recommendation and revision cases.

`npm run smoke:worker` now also compares each article's `og:url` and BlogPosting
identity with its sitemap URL, and requires its Open Graph, Twitter and JSON-LD
images to agree. This exercises the rendered Worker response rather than only
checking source patterns.

The complete `npm run release:check` passed: static suites, both TypeScript
paths, the Cloudflare Pages production build, 30 sitemap URLs and 12 rendered
public pages.

The built Pages Worker ran locally with an explicit
`--binding NUXT_PUBLIC_SITE_URL=https://blog.blackstar.cc.cd/`. Its serialized
public runtime configuration retained that trailing slash, while the returned
article canonical was `https://blog.blackstar.cc.cd/article/nuxt4-seo-checklist`.
The strengthened crawler gate passed all 30 sitemap routes against this Worker.
Four focused browser cases also passed: canonical copy receipts, the real
browser clipboard, native sharing data, and home/search/article reading with
JavaScript disabled.

## Release boundary

Use the existing master GitHub push and Cloudflare Pages automatic integration.
No production D1 writes, dependency upgrades, deployment binding changes or UI
redesign are included. The user's requested checkpoint is to commit, push,
verify the automatic deployment and then pause the ongoing goal.
