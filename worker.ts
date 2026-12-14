import { events } from './src/app/core/events';

interface Bindings {
  COUNTS: { writeDataPoint(point: { blobs: string[] }): void };
}

export default {
  fetch(request: Request, env: Bindings): Response {
    const url = new URL(request.url);
    const event = request.headers.get('X-Santify-Event');
    // WebKit sends Origin: null for no-referrer POSTs, even on the same site.
    const sameOrigin = request.headers.get('Origin') === url.origin ||
      request.headers.get('Sec-Fetch-Site') === 'same-origin';
    if (url.pathname !== '/events' || request.method !== 'POST' || url.search ||
        !sameOrigin ||
        (request.body && request.headers.get('Content-Length') !== '0') ||
        !event || !events.some(name => name === event)) {
      return new Response(null, { status: 404 });
    }
    if (request.headers.get('DNT') !== '1' && request.headers.get('Sec-GPC') !== '1') {
      const page = request.headers.get('X-Santify-Page');
      // Older installed clients send only the event. Keep their source unknown.
      env.COUNTS.writeDataPoint({ blobs: page === 'home' || page === 'team' ? [event, page] : [event] });
    }
    return new Response(null, { status: 204 });
  },
};
