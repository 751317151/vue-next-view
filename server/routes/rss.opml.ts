import { siteConfig } from '../../src/config/site-identity';
import { createSubscriptionOpml, subscriptionOpmlHeaders } from '../../src/utils/subscription-opml';
import { resolvePublicSiteUrl } from '../utils/site-url';

export default defineEventHandler((event) => {
  for (const [name, value] of Object.entries(subscriptionOpmlHeaders)) setResponseHeader(event, name, value);
  return createSubscriptionOpml(resolvePublicSiteUrl(event), siteConfig.name);
});
