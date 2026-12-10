const isVisible = (element: HTMLElement | null): element is HTMLElement =>
  Boolean(element?.isConnected && element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden');

/** Find the header navigation destination that is currently available. */
export const getResponsiveNavigationReturnTarget = () => {
  const menu = document.querySelector<HTMLElement>('.site-shell__menu-btn');
  if (isVisible(menu)) return menu;

  const desktopNav = document.querySelector<HTMLElement>('.site-shell__desktop-nav');
  if (isVisible(desktopNav)) {
    const activeLink = desktopNav.querySelector<HTMLElement>('a.router-link-active');
    const firstLink = desktopNav.querySelector<HTMLElement>('a[href]');
    if (isVisible(activeLink)) return activeLink;
    if (isVisible(firstLink)) return firstLink;
  }

  return document.querySelector<HTMLElement>('.site-shell__brand');
};

/** Keep keyboard focus inside navigation when a breakpoint hides its active control. */
export const installResponsiveNavigationFocusHandoff = () => {
  const compactQuery = window.matchMedia('(max-width: 1024px)');
  let lastFocusedNavigationItem: HTMLElement | null = null;
  let pendingHandoff: HTMLElement | null = null;
  let handoffFrame = 0;

  const isNavigationItem = (element: HTMLElement) =>
    element.matches('.site-shell__menu-btn') || Boolean(element.closest('.site-shell__desktop-nav'));

  const onFocusIn = (event: FocusEvent) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || target === document.body) return;

    if (isNavigationItem(target)) {
      lastFocusedNavigationItem = target;
    } else {
      lastFocusedNavigationItem = null;
      pendingHandoff = null;
    }
  };

  const onFocusOut = (event: FocusEvent) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || target !== lastFocusedNavigationItem) return;

    if (isVisible(target)) {
      // An ordinary blur should not be replayed if the visitor resizes later.
      lastFocusedNavigationItem = null;
      pendingHandoff = null;
    } else {
      // CSS hid the focused control at the breakpoint; retain it just long
      // enough for the queued frame to move focus to the newly visible entry.
      pendingHandoff = target;
    }
  };

  const onBreakpointChange = () => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && isNavigationItem(active)) {
      lastFocusedNavigationItem = active;
      pendingHandoff = active;
    }
    if (handoffFrame) window.cancelAnimationFrame(handoffFrame);
    handoffFrame = window.requestAnimationFrame(() => {
      handoffFrame = 0;
      const previous = pendingHandoff;
      if (!previous) return;

      const current = document.activeElement;
      if (current !== document.body && !(current === previous && !isVisible(previous))) {
        pendingHandoff = null;
        if (current !== previous) lastFocusedNavigationItem = null;
        return;
      }

      const next = getResponsiveNavigationReturnTarget();
      pendingHandoff = null;
      if (!isVisible(next)) return;
      next.focus({ preventScroll: true });
      lastFocusedNavigationItem = next;
    });
  };

  document.addEventListener('focusin', onFocusIn);
  document.addEventListener('focusout', onFocusOut);
  compactQuery.addEventListener('change', onBreakpointChange);

  return () => {
    document.removeEventListener('focusin', onFocusIn);
    document.removeEventListener('focusout', onFocusOut);
    compactQuery.removeEventListener('change', onBreakpointChange);
    if (handoffFrame) window.cancelAnimationFrame(handoffFrame);
  };
};
