import { defineNuxtModule } from '@nuxt/kit';

/** Keep Nuxt's own scroll behavior available when a page owns an animated anchor. */
export default defineNuxtModule({
  meta: { name: 'page-anchor-scroll' },
  setup(_options, nuxt) {
    nuxt.hook('pages:routerOptions', ({ files }) => {
      const defaults = files.find((file) => file.optional);
      if (!defaults) throw new Error('Nuxt default router options are required for page-anchor-scroll.');
      nuxt.options.alias['#default-router-options'] = defaults.path;
    });
  },
});
