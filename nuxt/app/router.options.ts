import type { RouterConfig } from 'nuxt/schema';
import defaults from '#default-router-options';

export default {
  scrollBehavior(to, from, savedPosition) {
    // Old micro-post links first reveal the list, then unfold their paper.
    // GlintStrip positions that final geometry; a router scroll here would
    // jump to the collapsed card (or a missing anchor) before it opens.
    const calendarDay = /^#glint-day:\d{4}-\d{2}-\d{2}$/.test(to.hash);
    if (['/glints', '/glints/'].includes(to.path) && to.hash && !calendarDay) return false;

    // Keep framework handling for chapters, back/forward positions, ordinary
    // page changes and clearing a fragment, including its transition timing.
    return defaults.scrollBehavior?.(to, from, savedPosition);
  },
} satisfies RouterConfig;
