import type { RouterConfig } from 'nuxt/schema';
import defaults from '#default-router-options';

export default {
  async scrollBehavior(to, from, savedPosition) {
    // Old micro-post links first reveal the list, then unfold their paper.
    // GlintStrip positions that final geometry; a router scroll here would
    // jump to the collapsed card (or a missing anchor) before it opens.
    const calendarDay = /^#glint-day:\d{4}-\d{2}-\d{2}$/.test(to.hash);
    if (['/glints', '/glints/'].includes(to.path) && to.hash && !calendarDay) return false;

    // Keep framework handling for chapters, back/forward positions, ordinary
    // page changes and clearing a fragment, including its transition timing.
    const position = await defaults.scrollBehavior?.(to, from, savedPosition);
    // After an out-in transition the document may already be back to smooth
    // scrolling. Don't let the letter unfold while its heading is offscreen.
    if (position && import.meta.client && to.path !== from.path && window.history.state?.postOffice &&
      (to.path === '/' || to.path.startsWith('/glints/'))) {
      return { ...position, behavior: 'instant' as const };
    }
    return position;
  },
} satisfies RouterConfig;
