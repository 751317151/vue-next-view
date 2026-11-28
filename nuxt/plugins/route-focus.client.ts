export default defineNuxtPlugin((nuxtApp) => {
  let pendingFocus = false;

  nuxtApp.$router.afterEach((to, from, failure) => {
    if (failure) return;
    // Preserve native in-page anchor behavior. Full route changes still move
    // focus to the page landmark once the view transition has settled.
    pendingFocus = to.hash ? false : to.fullPath !== from.fullPath;
  });

  nuxtApp.hook('page:transition:finish', () => {
    if (!pendingFocus) return;
    pendingFocus = false;

    requestAnimationFrame(() => {
      // A route can be changed programmatically while a dialog remains open.
      // Let its focus trap keep ownership until the dialog closes.
      if (document.querySelector('[aria-modal="true"]')) return;

      document.getElementById('main-content')?.focus({ preventScroll: true });
    });
  });
});
