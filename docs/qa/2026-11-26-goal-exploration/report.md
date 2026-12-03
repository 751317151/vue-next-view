# Dogfood Report: vue-next-view

| Field | Value |
|-------|-------|
| **Date** | 2026-11-26 |
| **App URL** | http://127.0.0.1:8789/ |
| **Session** | vue-next-view-afa97887e5e7 |
| **Scope** | Public blog pages, search, navigation, responsive layout, accessibility, and browser console |

## Summary

| Severity | Count |
|----------|-------|
| Critical | 0 |
| High | 0 |
| Medium | 0 |
| Low | 0 |
| **Total** | **0** |

## Issues

### ISSUE-001: Expanded companion bubble covers mobile search suggestions (resolved)

| Field | Value |
|-------|-------|
| **Severity** | medium |
| **Category** | visual / ux |
| **URL** | http://127.0.0.1:8789/search |
| **Repro Video** | videos/issue-001-repro-10fps.webm |

**Description**

This regression was observed before the route-reset fix. It is now resolved: the companion card collapses after a narrow-screen route or query change, while the orb and whisper entry remain available.

**Repro Steps**

1. Open the home page at a 390×844 viewport.
   ![Step 1](screenshots/issue-001-step-1-retry.png)

2. Open “小星星的悄悄话”.
   ![Step 2](screenshots/issue-001-step-2-retry.png)

3. Open the mobile menu.
   ![Step 3](screenshots/issue-001-step-3-retry.png)

4. Select “搜索”. Verify that the companion card is collapsed and the search suggestions remain unobscured.
   ![Result](screenshots/issue-001-result-retry.png)

---

## Follow-up — 2026-11-26

`MochiCompanion.vue` now collapses its speech card after a narrow-screen route or query change, and when the viewport becomes narrow. The orb and whisper entry remain available. The original flow was rerun against the local Nuxt preview at `http://127.0.0.1:8790/` with a `390×844` viewport: after opening the companion, opening the mobile menu, and selecting “搜索”, the card was collapsed and the search suggestions remained visible. The same route transition left focus on `#main-content`, confirming the new route-focus behavior.

The browser console reported 0 errors during this rerun.

`npm run release:check` and `npm run smoke:worker` passed after the implementation.
