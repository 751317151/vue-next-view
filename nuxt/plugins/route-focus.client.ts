export default defineNuxtPlugin((nuxtApp) => {
  let pendingFocus = '';
  // The home entry remembers a collected letter even if the reader later
  // opens the same note from the ordinary list. Only a letter visit has
  // matching state on both sides of the navigation.
  let previousLetter: string | undefined = window.history.state?.postOffice?.slug;

  nuxtApp.$router.afterEach((to, from, failure) => {
    if (failure) return;
    // Preserve native in-page anchor behavior. Full route changes still move
    // focus to the page landmark once the view transition has settled.
    const letter = window.history.state?.postOffice?.slug;
    const returningToPost = to.path === '/' && from.path.startsWith('/glints/') &&
      (!to.hash || to.hash === '#home-post-office') && letter && previousLetter === letter;
    previousLetter = letter;
    pendingFocus = returningToPost ? '#home-post-office .post__letter'
      : !to.hash && to.fullPath !== from.fullPath ? '#main-content' : '';
  });

  nuxtApp.hook('page:transition:finish', () => {
    if (!pendingFocus) return;
    const target = pendingFocus;
    pendingFocus = '';

    requestAnimationFrame(() => {
      // A route can be changed programmatically while a dialog remains open.
      // Let its focus trap keep ownership until the dialog closes.
      if (document.querySelector('[aria-modal="true"]')) return;

      const element = document.querySelector<HTMLElement>(target) || document.getElementById('main-content');
      element?.focus({ preventScroll: true });
    });
  });
});
