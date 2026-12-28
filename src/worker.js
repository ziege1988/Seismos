// Einstieg: liefert die Oberfläche aus dem Worker selbst und reicht /api/* weiter.
import app from './index.js';
import { dateien, kopf } from '../paket/dateien.js';

// Nur /tablet darf eingebettet werden (Home Assistant). Handy-Cookies gelten dort nicht (SameSite=Strict), die Seite hat eine eigene Anmeldung.
const kopfTablet = k => ({ ...k, 'content-security-policy': k['content-security-policy'].replace("frame-ancestors 'none'", 'frame-ancestors http: https:').replace("img-src 'self'", "img-src 'self' blob:") });
const ASSETS = {
  fetch(req) {
    const w = new URL(req.url).pathname, tablet = w === '/tablet', p = tablet ? '/tablet.html' : w, d = Object.hasOwn(dateien, p) && dateien[p];
    if (!d) return new Response('Nicht gefunden', { status: 404, headers: kopf });
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 });
    const h = { ...(tablet ? kopfTablet(kopf) : kopf), 'content-type': d[1], etag: d[2], 'cache-control': /\.(woff2|png)$/.test(p) ? 'public, max-age=604800' : 'no-cache' };
    const alt = (req.headers.get('if-none-match') || '').replaceAll('W/', '');
    return alt === d[2] ? new Response(null, { status: 304, headers: h }) : new Response(req.method === 'HEAD' ? null : d[0], { headers: h });
  },
};
export default { fetch: (req, env, ctx) => app.fetch(req, { ...env, ASSETS }, ctx), scheduled: app.scheduled };
