# Ambient controls · December 4, 2026

## Scope and decisions

The desktop navigation and mobile drawer now use the same
`AmbientMotionToggle`. The mobile shortcut sits directly below the drawer
heading, so a reader can pause ambient motion without scrolling through the
navigation. Both controls share settings and local persistence through
`useAppearance`. A fixed accessible name and `aria-pressed` expose the toggle
state; the visible label and action badge explain the current choice.

The explicit ambient-pause allowlist now includes drawer stars, reading
progress, comment decoration, companion whisper text and the standalone error
mascot. Companion collection feedback and the mascot encouragement remain
finite responses to a reader action. System/site reduced-motion rules still
apply to those responses. No content API, routing or metadata contract changed.

## Browser and logic verification

- The focused post-change run passed 6 cases, including the existing archive
  and persistence cases plus four new mobile/reading/recovery cases. The initial
  attempt timed out starting the development server before reaching assertions;
  it is not pre-fix failing-test evidence.
- The complete `motion-preferences.spec.ts`, `mobile-navigation.spec.ts`,
  `home-hero-loading.spec.ts` and `no-javascript-crawl.spec.ts` run passed 26/26
  cases against the warmed development server, with one worker (1.8 minutes).
- After the decorative stacking adjustment, both mobile ambient cases passed
  again (2/2, 8.3 seconds). These cover 320×568 light and 390×844 dark views,
  keyboard Space/Enter, focus restoration, scroll lock, persistence, desktop
  and settings synchronization, overflow, and console/hydration errors.
- Reading/recovery cases use real collection and encouragement buttons. A
  mutation observer captures the short collection response when its class
  changes; node-count assertions prevent empty decoration checks. The recovery
  case also checks HTTP 404, robots metadata and live system reduced motion.
- `node --experimental-strip-types --test tests/motion.test.mjs`: 4/4 passed.
- `node node_modules/vite-node/dist/cli.mjs tests/archive.test.mjs`: 11/11 passed.
- `node node_modules/vue-tsc/bin/vue-tsc.js --noEmit`: legacy application
  typecheck passed.
- `npm run typecheck:nuxt`: type generation and both application/server
  typechecks passed.
- `npm run build:cf`: Cloudflare Pages build passed (1 minute 12 seconds).
  After it completed, `validate-public-seo.mjs` passed for 30 sitemap URLs and
  `validate-rendered-routes.mjs` passed for eight static HTML pages plus runtime
  collection constraints, including archive/explore remaining runtime-only.
- Scaffold validation (36 files), Pages target routing (four cases), environment
  validation, the change analyzer and `git diff --check` passed. Environment
  validation retained its existing local-development credential-shaped-name
  warning. The build emitted plugin timing and prerender cache-driver resolution
  warnings; the final Worker bundle contains no cache-driver or absolute
  workspace-file imports.

## Archive regression

Repeating the original immediate computed-style check reproduced the previous
failure twice in five runs: `animationIterationCount` was an empty string.
Separate diagnostic reads showed connected current nodes with `0.45s` and one
iteration, but did not capture node connection state at the failure. A detached
node is a timing hypothesis, not an established cause.

The archive transition can replace keyed chapters. The test now retries a
complete snapshot from a connected node, checking animation name, exactly one
iteration, and a duration greater than zero and no more than 650ms together.
These bounds remain unchanged; no archive production code was modified.

After the final assertion and mobile-copy changes, the archive case and both
mobile cases passed five repetitions each: 15/15 in 1.8 minutes, with one worker
and a 90-second per-test timeout. The complete output is retained locally in
`logs/2026-12-04-ambient-final-repeat.log`.
The complete motion suite then passed again: 13/13 in 45.3 seconds, with output
in `logs/2026-12-04-motion-final.log`. Independent read-only review found no
actionable issues in the controls, pause selectors or final retry assertions.

## Visual inspection

Inspected both themes at 320×568 and the desktop header at 1440×900. The mobile
button retains a 44px minimum target and fits the narrow drawer. Its shortened
hint avoids a single-character wrap, and its positioned wrapper keeps background
stars behind the control. The captures below show the
mobile playing and paused states; these are Chromium checks.

![Mobile ambient control, light theme](2026-12-04-ambient-controls/mobile-light.png)
![Mobile ambient control, dark theme](2026-12-04-ambient-controls/mobile-dark.png)

## Release boundary

This change is local and has not been deployed. It does not change dependencies,
Cloudflare bindings or production data. The browser results above use the
development server; they do not establish deployed performance or whole-app
test coverage.
