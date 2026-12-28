// Einstieg: liefert die Oberfläche aus dem Worker selbst und reicht /api/* weiter.
import app from './index.js';
import { dateien, kopf } from '../paket/dateien.js';

const ASSETS = {
  fetch(req) {
    const p = new URL(req.url).pathname, d = Object.hasOwn(dateien, p) && dateien[p];
    if (!d) return new Response('Nicht gefunden', { status: 404, headers: kopf });
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 });
    const h = { ...kopf, 'content-type': d[1], etag: d[2], 'cache-control': /\.(woff2|png)$/.test(p) ? 'public, max-age=604800' : 'no-cache' };
    const alt = (req.headers.get('if-none-match') || '').replaceAll('W/', '');
    return alt === d[2] ? new Response(null, { status: 304, headers: h }) : new Response(req.method === 'HEAD' ? null : d[0], { headers: h });
  },
};
export default { fetch: (req, env, ctx) => app.fetch(req, { ...env, ASSETS }, ctx), scheduled: app.scheduled };
