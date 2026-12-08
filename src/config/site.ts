export { siteConfig } from './site-identity';

export const getSiteUrl = () => {
  if (typeof window !== 'undefined') {
    return import.meta.env.VITE_SITE_URL || window.location.origin;
  }
  return import.meta.env.VITE_SITE_URL || import.meta.env.VITE_WEB_URL || '';
};
