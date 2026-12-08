# Personal-site inspiration · December 4, 2026

## Sources and research boundary

The source thread is https://linux.do/t/topic/3282172. Its personal-site URLs
were recovered from the earlier authenticated research in the chat
“完善创意博客产品并迁移Nuxt 4”. This pass could not refresh the authenticated
thread: direct requests timed out, the browser tab connection failed, and
Windows Computer Use stopped because it could not reliably identify the URL.
No further computer interaction was attempted.

The referenced sites' public HTML and their directly linked styles/scripts were
fetched again successfully. Local research captures are in the ignored
`logs/research-2026-12-04/` folder. These support structural and implementation
observations; this pass does not claim fresh visual or live interaction
verification of the external sites.

| Source | Verified idea | Adaptation |
| --- | --- | --- |
| https://eigentime.org/ | Its bilingual entrance includes real recent-article links beside the introduction. The Chinese homepage also distinguishes recent records and featured articles, with a native reading anchor. | Give our illustrated entrance one real latest-article link, styled as a small letter. Keep our existing full article list below. |
| https://eigentime.org/zh/links/ | The exchange details include an absolute site address, Logo and RSS feed. | Include absolute avatar and RSS URLs in our portable friend card, and give failed clipboard writes a selectable recovery path. |
| https://xiaoku2300.github.io/ | The observatory homepage separates recent writing and thematic/project entrances. | Retain our existing observatory and star-map narrative; avoid another navigation system or invented project history. |
| https://utenasama.art/ | The gallery scripts pause their filmstrip for pointer, keyboard, touch, offscreen and background states. | Keep the existing explicit ambient controls. This addition uses finite CSS feedback and native navigation rather than another automatic gallery. |
| https://tanix.cc/ | Year-grouped article links use a compact title, dotted leader and date. | Keep the existing archive as the dedicated timeline rather than duplicating the directory. |

## Implementation decisions

- `HomeLatestLetter` receives the first item of the existing homepage article
  snapshot. There is no extra request, editorial fixture or browser-only content
  gate. An empty publication renders no letter.
- Category, title, estimated reading time and destination come from the same
  public article item used below the hero. A native link keeps the entrance
  usable before hydration and without JavaScript.
- The perforated paper, star postage and folded corner extend our existing
  letter/observatory identity. Hover and keyboard focus share the same finite
  feedback; system and saved gentle-motion preferences remove travel.
- Short viewports may scroll the scene so the quote, letter and reading cue do
  not collide. The hero continues to use stable `svh` height on larger screens.
- Friend-card and desk-excerpt copies now use `CopyTextAction` and the existing
  clipboard utility. Only a confirmed write receives success. Failure reveals
  selectable recovery text; timeout releases the busy state; unmount aborts UI
  receipt handling. Native browser clipboard writes themselves cannot be
  cancelled after submission.
- Friend-card avatar and RSS fields use the same absolute public origin as the
  site's address, so the exchanged details remain meaningful on another site.

## Verification

- The warmed-server browser run passed **28/28** in 1.3 minutes, with one
  worker: latest-letter (6), copy actions (9), hero image loading (4), mobile
  navigation (7), and JavaScript-disabled crawl (2). Checks include current
  article data, empty publication, native article navigation, keyboard focus,
  both motion sources, 320px layouts in both themes, exact copied fields,
  permission denial, unavailable API, timeout/retry and late completion after
  route leave.
- After refreshing the font slices from the current rendered homepage,
  latest-letter and the complete motion-preferences suite passed again:
  **19/19** in 1.2 minutes. The clipboard utility's unit tests passed **4/4**.
- An initial pre-ready run encountered the cold development-server startup.
  During test development, a fixture bypass was added for Nuxt's extracted
  homepage payload, and the reduced-motion assertion was aligned with the
  existing global 0.01ms important rule. Those were test setup/assertion
  corrections, not evidence of fixed application regressions. The initial
  warmed batch also had one early hydration timeout; the final image-loading
  regression passed unchanged.
- Independent read-only review covered 20+ related files. It found low contrast
  in the letter's small text, which now uses deeper body ink and an underlined
  action. The final review found no further actionable issue.
- Inspected desktop light (1440×900), mobile dark (390×844), and the mobile
  friend-card manual-copy state. The 320×568 light/dark geometry checks verify
  the quote, letter and reading cue stay separate.
- Font subsets were regenerated with the current SSR homepage rather than the
  previous build's snapshot: home 112,332 bytes / 469 glyphs; site 230,064 bytes
  / 847 additional glyphs.
- Nuxt app/server typechecking and the legacy Vue typecheck both passed.
  Scaffold validation (36 required files), Pages build routing (4 cases),
  environment validation and the change analyzer passed. Environment validation
  retained its existing warning about the committed local-development
  `VITE_CRYPTO_KEY`; this slice does not alter environment configuration.
- The Cloudflare Pages production build completed successfully in 56 seconds.
  The generated SEO artifacts passed validation with 30 sitemap URLs. Rendered
  route validation passed for 8 static HTML pages and runtime collections;
  archive and explore remain runtime-only. These are local build-artifact
  checks, not deployed-runtime results.
- Final `git diff --check` passed. The isolated browser research session was
  closed; the existing user browser tab was preserved.

![Desktop latest letter](2026-12-04-personal-site-inspiration/desktop-light.png)
![Mobile latest letter in dark mode](2026-12-04-personal-site-inspiration/mobile-dark.png)
![Manual friend-card copying](2026-12-04-personal-site-inspiration/friend-manual-dark.png)

## Release boundary

This slice changes local source files only. It introduces no dependency, content
API, schema, Cloudflare binding or deployment change. Local browser results do
not establish deployed performance or whole-application coverage.
