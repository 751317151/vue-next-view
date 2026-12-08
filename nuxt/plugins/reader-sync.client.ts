import { useReadingTrail } from '../composables/useReadingTrail';
import { useStarJar } from '../composables/useStarJar';
import { useExcerpts } from '../composables/useExcerpts';
import { connectReaderSync } from '../utils/reader-sync';

export default defineNuxtPlugin((nuxtApp) => {
  const trail = useReadingTrail();
  const jar = useStarJar();
  const excerpts = useExcerpts();
  const connection = connectReaderSync(window, document, {
    'blackstar-reading-trail': trail.syncFromStorage,
    'blackstar-star-jar': jar.syncFromStorage,
    'blackstar-excerpts': excerpts.syncFromStorage,
  });
  nuxtApp.hook('app:mounted', connection.syncAll);
  nuxtApp.vueApp.onUnmount(connection.disconnect);
});
