interface StyleManifestChunk {
  file: string;
  imports?: string[];
  css?: string[];
}

export type StyleDependencyMap = Record<string, string[]>;

// Follow static imports only. Walking dynamicImports would preload unrelated
// routes and first-open tools, competing with the page the visitor requested.
export function createStyleDependencyMap(manifest: Record<string, StyleManifestChunk>): StyleDependencyMap {
  const result: StyleDependencyMap = {};
  for (const chunk of Object.values(manifest)) {
    if (!chunk.file.endsWith('.js')) continue;
    const css = new Set<string>(result[chunk.file]);
    const visited = new Set<StyleManifestChunk>();
    const visit = (current: StyleManifestChunk) => {
      if (visited.has(current)) return;
      visited.add(current);
      for (const file of current.css || []) css.add(file);
      for (const key of current.imports || []) {
        const dependency = manifest[key];
        if (dependency) visit(dependency);
      }
    };
    visit(chunk);
    result[chunk.file] = [...css];
  }
  return result;
}

const assetUrl = (value: string) => value.replaceAll('&amp;', '&').split('#', 1)[0] || '';
const moduleUrl = (value: string) => assetUrl(value).split('?', 1)[0] || '';
const escapeAttribute = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function attribute(tag: string, name: string): string {
  const attributes = tag.matchAll(/\s([a-z][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi);
  for (const match of attributes) {
    if (match[1]?.toLowerCase() === name) return match[2] ?? match[3] ?? match[4] ?? '';
  }
  return '';
}

// Seed from the scripts Nuxt already chose for this document. Inline CSS stays
// available for first paint; these hints only advance the matching external
// files that Vite's later dynamic imports would otherwise discover.
export function getPageStylePreloads(head: string[], styles: StyleDependencyMap): string[] {
  // These strings come from the SSR renderer, rather than a browser DOM.
  // Ignore raw text so examples in inline code or comments cannot seed hints.
  const markup = head.join('')
    .replace(/<!--[\s\S]*?-->|<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '')
    .replace(/(<script\b[^>]*>)[\s\S]*?<\/script\s*>/gi, '$1');
  const tags = markup.match(/<(?:link|script)\b[^>]*>/gi) || [];
  const existing = new Set<string>();
  const scripts = new Set<string>();
  for (const tag of tags) {
    const rel = attribute(tag, 'rel').toLowerCase().split(/\s+/);
    const href = assetUrl(attribute(tag, 'href'));
    if (rel.includes('stylesheet') || (rel.includes('preload') && attribute(tag, 'as').toLowerCase() === 'style')) existing.add(href);
    if (rel.includes('modulepreload') && href) scripts.add(moduleUrl(href));
    if (/^<script\b/i.test(tag) && attribute(tag, 'type').toLowerCase() === 'module') {
      const src = moduleUrl(attribute(tag, 'src'));
      if (src) scripts.add(src);
    }
  }
  const hints: string[] = [];
  const files = Object.keys(styles).sort((a, b) => b.length - a.length);
  for (const script of scripts) {
    const file = files.find((candidate) => script.endsWith('/' + candidate));
    if (!file) continue;
    const base = script.slice(0, -file.length);
    for (const css of styles[file] || []) {
      const href = base + css;
      if (existing.has(href)) continue;
      existing.add(href);
      hints.push('<link rel="preload" as="style" crossorigin href="' + escapeAttribute(href) + '">');
    }
  }
  return hints;
}
