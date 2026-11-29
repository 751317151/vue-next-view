import { send, setResponseHeaders, setResponseStatus } from 'h3';
import { defineNitroErrorHandler } from 'nitropack/runtime';

export default defineNitroErrorHandler(async (error, event, { defaultHandler }) => {
  const pathname = event.path.split('?', 1)[0];
  if (pathname !== '/api/community/reports' && pathname !== '/api/community/reports/') return;

  // Nitro overrides even an explicit no-store on 404s and sends errors before
  // beforeResponse hooks. Keep its JSON and security headers, then restore
  // the private endpoint's policy at the point the error response is sent.
  const response = await defaultHandler(error, event, { json: true });
  setResponseHeaders(event, { ...response.headers, 'cache-control': 'no-store' });
  setResponseStatus(event, response.status, response.statusText);
  await send(event, typeof response.body === 'string' ? response.body : JSON.stringify(response.body, null, 2));
});
