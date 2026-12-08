import styles from '#page-style-map';
import { getPageStylePreloads } from '../utils/style-preloads';

export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('render:html', (html) => {
    html.head.push(...getPageStylePreloads(html.head, styles));
  });
});
