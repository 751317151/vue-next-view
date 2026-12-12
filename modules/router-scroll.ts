import { defineNuxtModule } from '@nuxt/kit';
import { fileURLToPath } from 'node:url';
import { normalize } from 'node:path';

/** Keep Nuxt's own scroll behavior available when a page owns an animated anchor. */
export default defineNuxtModule({
  meta: { name: 'page-anchor-scroll' },
  setup(_options, nuxt) {
    nuxt.hook('pages:routerOptions', ({ files }) => {
      const defaults = files.find((file) => file.optional);
      if (!defaults) throw new Error('Nuxt default router options are required for page-anchor-scroll.');
      nuxt.options.alias['#default-router-options'] = defaults.path;
      // This app uses an explicit srcDir. Register the file instead of relying
      // on the layer's app-directory convention to discover it.
      const options = fileURLToPath(new URL('../nuxt/app/router.options.ts', import.meta.url));
      if (!files.some((file) => normalize(file.path) === normalize(options))) files.push({ path: options });
    });
  },
});
