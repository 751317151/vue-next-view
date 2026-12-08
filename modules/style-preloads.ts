import { addServerTemplate, defineNuxtModule } from '@nuxt/kit';
import { createStyleDependencyMap } from '../server/utils/style-preloads';

export default defineNuxtModule({
  meta: { name: 'page-style-preloads' },
  setup(_options, nuxt) {
    let manifest: Parameters<typeof createStyleDependencyMap>[0] = {};
    nuxt.hook('build:manifest', (clientManifest) => {
      manifest = clientManifest;
    });
    // Nitro evaluates its virtual templates after the client build and all
    // manifest hooks. Development has no emitted files, so its map stays empty.
    addServerTemplate({
      filename: '#page-style-map',
      getContents: () => 'export default ' + JSON.stringify(createStyleDependencyMap(manifest)),
    });
  },
});
