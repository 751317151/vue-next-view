import { siteDestinations } from '../config/navigation.ts';

export interface NavigationLocation {
  label: string;
  destinationId: typeof siteDestinations[number]['id'] | null;
  exact: boolean;
}

/** A section is a location, not a claim that its index is the current page. */
export function navigationLocation(path: string): NavigationLocation {
  const pathname = path.split(/[?#]/)[0]!.replace(/\/+$/, '') || '/';
  const exact = siteDestinations.find((item) => item.to === pathname);
  if (exact) return { label: exact.label, destinationId: exact.id, exact: true };
  const section = siteDestinations.find((item) =>
    (item.id === 'categories' || item.id === 'tags' || item.id === 'glints')
    && pathname.startsWith(item.to + '/'));
  if (section) return { label: section.label, destinationId: section.id, exact: false };
  return { label: pathname.startsWith('/article/') ? '故事书页' : '散步途中', destinationId: null, exact: false };
}
