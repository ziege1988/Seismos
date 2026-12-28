// Bebenkarte: abgedunkelte OpenStreetMap-Kacheln, darüber die Beben als Punkte.
import { el, lang } from '/chart.js';
const de = n => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const h = (n, a = {}, t) => { const e = document.createElement(n); for (const k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; return e; };
const W = 440, H = 340;
const welt = (lat, lon) => [(lon + 180) / 360, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2];

/** @param o {punkte:[{t,v,lat,lon,tiefe}], ort:{lat,lon,name}, km: kleinste Breite des Ausschnitts} */
export function bebenkarte({ punkte, ort, km }) {
  const P = punkte.filter(p => p.lat != null && p.lon != null).map(p => ({ p, w: welt(p.lat, p.lon) })), O = welt(ort.lat, ort.lon);
  // Ausschnitt: Vulkan und 95 % der Beben. Einzelne weit entfernte Beben sollen ihn nicht sprengen.
  const nah = [...P].sort((a, b) => Math.hypot(a.w[0] - O[0], a.w[1] - O[1]) - Math.hypot(b.w[0] - O[0], b.w[1] - O[1])).slice(0, Math.ceil(P.length * .95)).map(q => q.w).concat([O]);
  const X = nah.map(q => q[0]), Y = nah.map(q => q[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
  const breite = Math.max(km / (40075 * Math.cos(ort.lat * Math.PI / 180)), (x1 - x0) * 1.3, (y1 - y0) * 1.3 * W / H), f = W / breite;
  const li = (x0 + x1) / 2 - breite / 2, ob = (y0 + y1) / 2 - breite * H / W / 2, pos = w => [(w[0] - li) * f, (w[1] - ob) * f];

  const box = h('div', { class: 'dia bebenkarte' }), grund = h('div', { class: 'kacheln' });
  const z = Math.min(17, Math.ceil(Math.log2(f / 256))), n = 2 ** z, g = f / n;
  for (let i = Math.floor(li * n); i * g < li * f + W; i++) for (let j = Math.floor(ob * n); j * g < ob * f + H; j++) {
    const b = h('img', { src: `https://tile.openstreetmap.org/${z}/${i}/${j}.png`, alt: '', draggable: 'false' });
    b.style.cssText = `left:${(i * g - li * f) / W * 100}%;top:${(j * g - ob * f) / H * 100}%;width:${(g + .4) / W * 100}%`;
    b.addEventListener('error', () => b.remove()); grund.append(b);
  }
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Karte mit ${P.length} Beben` });
  const id = 'k' + Math.random().toString(36).slice(2, 8), v = el('radialGradient', { id }), defs = el('defs');
  v.append(el('stop', { offset: 0, 'stop-color': '#ec8a4c', 'stop-opacity': .95 }), el('stop', { offset: .4, 'stop-color': '#d9713c', 'stop-opacity': .5 }), el('stop', { offset: 1, 'stop-color': '#d9713c', 'stop-opacity': 0 })); defs.append(v); svg.append(defs);
  const text = (x, y, t, a) => el('text', { x, y, 'font-family': 'DM Sans', 'text-anchor': 'middle', 'paint-order': 'stroke', stroke: '#0d1229', 'stroke-width': 3.5, 'stroke-linejoin': 'round', ...a }, t);
  const drin = P.map(q => ({ p: q.p, xy: pos(q.w) })).filter(({ xy: [x, y] }) => x > 0 && x < W && y > 0 && y < H), top = drin.reduce((a, b) => (!a || b.p.v > a.p.v ? b : a), null);
  for (const q of drin) if (q !== top) svg.append(el('circle', { cx: q.xy[0], cy: q.xy[1], r: 1.8 + Math.max(0, q.p.v) * 1.3, fill: '#c9d2fb', 'fill-opacity': drin.length > 150 ? .45 : .7, stroke: '#10152f', 'stroke-width': .7 }));
  const [ox, oy] = pos(O);
  svg.append(el('path', { d: `M${ox} ${oy - 6}l6 10h-12z`, fill: '#fdf6ec', stroke: '#10152f', 'stroke-width': 1 }), text(ox, oy + 17, ort.name, { fill: '#fdf6ec', 'font-size': 12, 'font-weight': 600 }));
  if (top) {
    const [x, y] = top.xy, unten = y < 34;
    svg.append(el('circle', { cx: x, cy: y, r: 20, fill: `url(#${id})` }), el('circle', { cx: x, cy: y, r: 4.2, fill: '#f0c78c', stroke: '#1c1a33', 'stroke-width': 1.1 }), text(Math.max(16, Math.min(W - 16, x)), unten ? y + 22 : y - 11, de(top.p.v), { fill: '#efb47c', 'font-size': 15, 'font-weight': 600 }));
  }
  const ring = el('circle', { r: 9, fill: 'none', stroke: '#fdf6ec', 'stroke-width': 1.4, visibility: 'hidden' }), tip = h('div', { class: 'tipp' }); tip.hidden = true; svg.append(ring);
  svg.addEventListener('pointerdown', e => {
    const r = svg.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * W, my = (e.clientY - r.top) / r.height * H;
    let b, d = 900; for (const q of drin) { const k = (q.xy[0] - mx) ** 2 + (q.xy[1] - my) ** 2; if (k < d) { d = k; b = q; } }
    tip.hidden = !b; ring.setAttribute('visibility', b ? 'visible' : 'hidden'); if (!b) return;
    ring.setAttribute('cx', b.xy[0]); ring.setAttribute('cy', b.xy[1]);
    tip.replaceChildren(h('b', {}, `Magnitude ${de(b.p.v)}`), lang(b.p.t) + (b.p.tiefe == null ? '' : ` · ${de(b.p.tiefe)} km tief`));
    tip.style.left = Math.max(4, Math.min(r.width - tip.offsetWidth - 4, b.xy[0] / W * r.width - tip.offsetWidth / 2)) + 'px';
    const o = b.xy[1] / H * r.height; tip.style.top = (o > tip.offsetHeight + 16 ? o - tip.offsetHeight - 14 : o + 14) + 'px';
  });
  box.append(grund, h('div', { class: 'ton' }), svg, tip, h('a', { class: 'osm', href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, '© OpenStreetMap-Mitwirkende'));
  return { box, ausserhalb: P.length - drin.length, ohneOrt: punkte.length - P.length };
}
