const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const REDUCED_MOTION_CLASS = 'bs-reduced-motion';

const hasBrowser = () => typeof window !== 'undefined' && typeof document !== 'undefined';
const sitePrefersReducedMotion = () => document.documentElement.classList.contains(REDUCED_MOTION_CLASS);

/** Both the OS and the pre-paint site setting can ask for a quiet experience. */
export function prefersReducedMotion() {
  return hasBrowser() && (sitePrefersReducedMotion() || window.matchMedia(REDUCED_MOTION_QUERY).matches);
}

/** Observe the effective preference, and dispose all native listeners together. */
export function onReducedMotionChange(callback: (reduced: boolean) => void) {
  if (!hasBrowser()) return () => {};

  const media = window.matchMedia(REDUCED_MOTION_QUERY);
  const readPreference = () => sitePrefersReducedMotion() || media.matches;
  let lastPreference = readPreference();
  const onChange = () => {
    const reduced = readPreference();
    if (reduced === lastPreference) return;
    lastPreference = reduced;
    callback(reduced);
  };
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  media.addEventListener('change', onChange);

  return () => {
    observer.disconnect();
    media.removeEventListener('change', onChange);
  };
}
