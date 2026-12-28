// Querschnitt von West nach Ost: oben die Landschaft, darunter die Beben in ihrer Tiefe.
import { el, lang, schritt } from '/chart.js';
import { PROFIL } from '/profile.js';
import { MAGMA, magmaTiefe, magmaBreite, SCHICHT, grenze, rand as saumform, dicke, schlote, windung } from '/magma.js';
const de = (n, d = 1) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const W = 440, H = 330, L = 28, R = 10, B = 30, MEER = 76; // MEER = Höhe des Meeresspiegels im Bild

/** @param o {vulkan, punkte:[{t,v,lat,lon,tiefe}], ort:{lat,lon,name}, km: kleinste Breite} */
export function querschnitt({ vulkan, punkte, ort, km, magma, form }) {
  const { km: halb, m } = PROFIL[vulkan], grad = 111.2 * Math.cos(ort.lat * Math.PI / 180);
  const P = punkte.filter(p => p.lon != null && p.tiefe != null).map(p => ({ p, x: (p.lon - ort.lon) * grad, z: Math.max(0, p.tiefe) }));
  const weit = P.map(q => Math.abs(q.x)).sort((a, b) => a - b), rand = Math.min(halb, Math.max(km / 2, magma ? magmaBreite(vulkan) : 0, (weit[Math.ceil(weit.length * .95) - 1] || 0) * 1.12));
  let drin = P.filter(q => Math.abs(q.x) <= rand); const mt = magma ? magmaTiefe(vulkan) : 0, ausserhalb = P.length - drin.length, alleN = drin.length;
  // Mit Magma endet die Zeichnung am Erdmantel, tiefere Beben zeigt die Ansicht ohne Magma.
  const nah = magma; if (nah) drin = drin.filter(q => q.z <= mt);
  const roh = Math.max(1, mt, ...drin.map(q => q.z)), s = schritt(roh), unten = mt || Math.ceil(roh / s - 1e-9) * s;
  const X = x => L + (x + rand) / (2 * rand) * (W - L - R), Y = z => MEER + z / unten * (H - B - MEER);
  // Landschaft im selben Maßstab wie die Tiefe, solange sie dabei erkennbar bleibt und ins Bild passt.
  const land = m.map((h, i) => [(i / (m.length - 1) * 2 - 1) * halb, h / 1000]).filter(([x]) => Math.abs(x) <= rand + 2 * halb / m.length), hoch = Math.max(...land.map(l => l[1]));
  const echt = (H - B - MEER) / unten, f = Math.max(26 / hoch, Math.min(52 / hoch, echt)), YL = h => MEER - Math.max(0, h) * f;

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Querschnitt mit ${drin.length} Beben unter der Landschaft` }), id = 's' + Math.random().toString(36).slice(2, 8), defs = el('defs');
  const verlauf = (n, stufen, a, rund) => { const g = el(a && !rund ? 'linearGradient' : 'radialGradient', { id: id + n, ...a }); g.append(...stufen.map(([o, c, d]) => el('stop', { offset: o, 'stop-color': c, 'stop-opacity': d }))); return g; }, senk = { x1: 0, y1: 0, x2: 0, y2: 1 };
  const kasten = el('clipPath', { id: id + 'c' }); kasten.append(el('rect', { x: L, y: 0, width: W - L - R, height: H - B }));
  defs.append(kasten, verlauf('s', [[0, '#10132c', .12], [1, '#10132c', .55]], senk), verlauf('g', [[0, '#ec8a4c', .95], [.35, '#d9713c', .55], [1, '#d9713c', 0]]), verlauf('b', [[0, '#5a3a4a', .85], [.3, '#33294f', .75], [1, '#141a3c', .55]], senk), verlauf('l', [[0, '#7f8f5a', 1], [.55, '#66704a', 1], [1, '#5f5a42', 1]], senk));
  svg.append(defs);
  const bild = el('g', { 'clip-path': `url(#${id}c)` }); svg.append(bild);
  bild.append(el('rect', { x: L, y: MEER, width: W - L - R, height: H - B - MEER, fill: `url(#${id}b)` }));
  const tief = H - B - MEER, wellen = k => Array.from({ length: 45 }, (_, i) => { const u = i / 22 - 1; return `${(L + (u + 1) / 2 * (W - L - R)).toFixed(1)} ${(MEER + Math.max(0, grenze(u, k)) * tief).toFixed(1)}`; }).join('L');
  SCHICHT.forEach((c, k) => bild.append(el('path', { d: `M${k ? wellen(k) : `${L} ${MEER}L${W - R} ${MEER}`}L${W - R} ${H - B}L${L} ${H - B}Z`, fill: c, 'fill-opacity': .62, stroke: '#1b1620', 'stroke-width': k ? .9 : 0, 'stroke-opacity': .6 })));
  for (let k = 0; k < SCHICHT.length; k++) for (const f of [.35, .68]) bild.append(el('path', { d: 'M' + wellen(k + f), fill: 'none', stroke: '#1b1620', 'stroke-width': .5, 'stroke-opacity': .3, 'stroke-dasharray': f < .5 ? '26 7 12 9' : '40 11' }));
  bild.append(el('rect', { x: L, y: MEER, width: W - L - R, height: tief, fill: `url(#${id}s)` }));
  const linie = land.map(([x, h], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${YL(h).toFixed(1)}`).join('');
  bild.append(el('path', { d: `${linie}L${X(land.at(-1)[0])} ${MEER + .5}L${X(land[0][0])} ${MEER + .5}Z`, fill: `url(#${id}l)` }));
  if (magma) {
    const M = MAGMA[vulkan], ym = Y(M.moho); defs.append(verlauf('e', [[0, '#c2502a', 1], [1, '#6e2219', 1]], senk));
    bild.append(el('rect', { x: L, y: ym, width: W - L - R, height: H - B - ym, fill: `url(#${id}e)` }), el('line', { x1: L, x2: W - R, y1: ym, y2: ym, stroke: '#ff9a5c', 'stroke-width': 1.2 }));
    for (const [a, b] of schlote(vulkan).filter(w => w[2])) bild.append(el('line', { x1: X(0), x2: X(0), y1: Y(a), y2: Y(b), stroke: '#ff8a4a', 'stroke-width': 2.2, 'stroke-dasharray': '5 5' }));
    // Weicher Rand und heller Kern: Die Übergänge sind auch in Wirklichkeit fließend
    defs.append(verlauf('m', [[0, '#ffe08a', 1], [.35, '#ffb13d', .95], [.7, '#f5641e', .8], [1, '#d8431a', 0]], { cx: '50%', cy: '50%', r: '50%' }, 1));
    const weich = el('filter', { id: id + 'w', x: '-30%', y: '-30%', width: '160%', height: '160%' }), hof = el('filter', { id: id + 'h', x: '-60%', y: '-60%', width: '220%', height: '220%' }); weich.append(el('feGaussianBlur', { stdDeviation: .8 })); hof.append(el('feGaussianBlur', { stdDeviation: 7 })); defs.append(weich, hof);
    const linse = t => { const m = (t.von + t.bis) / 2, d = (t.bis - t.von) / 2, o = [], u = []; for (let i = -30; i <= 30; i++) { const r = i / 30, x = X(t.r * r * saumform(r < 0 ? Math.PI : 0)), w = 1 + .1 * Math.sin(r * 9 + 1) + .07 * Math.sin(r * 17); o.push(`${x.toFixed(1)} ${Y(m - d * dicke(r) * w).toFixed(1)}`); u.unshift(`${x.toFixed(1)} ${Y(m + d * dicke(r) * w).toFixed(1)}`); } return `M${o.join('L')}L${u.join('L')}Z`; };
    const gang = ([a, b]) => { const l = [], r = [], y0 = Y(Math.min(a, unten * 1.02)), y1 = b == null ? YL(land.reduce((x, q) => (Math.abs(q[0]) < Math.abs(x[0]) ? q : x))[1]) : Y(b), offen = b == null; for (let i = 0; i <= 26; i++) { const f = i / 26, y = y0 + (y1 - y0) * f, x = X(0) + windung(y / 22) * 5 * Math.sin(f * Math.PI), w = offen ? 3 - f * 1.2 : 3.2 * (b > .01 && !MAGMA[vulkan].teile.some(t => b >= t.von) ? 1 - f * .9 : 1); l.push(`${(x - w).toFixed(1)} ${y.toFixed(1)}`); r.unshift(`${(x + w).toFixed(1)} ${y.toFixed(1)}`); } return `M${l.join('L')}L${r.join('L')}Z`; };
    const koerper = [...schlote(vulkan).filter(w => !w[2]).map(w => ({ d: gang(w) })), ...MAGMA[vulkan].teile.map(t => ({ d: linse(t) }))];
    if (form) koerper.unshift({ d: form.umriss.map(([x, z], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(z).toFixed(1)}`).join('') + 'Z' });
    for (const a of koerper) bild.append(el('path', { ...a, fill: '#ff5a1c', 'fill-opacity': .55, filter: `url(#${id}h)` }));
    for (const a of koerper) bild.append(el('path', { ...a, fill: '#d8431a', stroke: '#ff6a24', 'stroke-width': 1.6, filter: `url(#${id}w)` }));
    for (const a of koerper.slice(-MAGMA[vulkan].teile.length - (form ? 0 : 0) || undefined)) bild.append(el('path', { ...a, fill: `url(#${id}m)`, filter: `url(#${id}w)` }));
    if (form) bild.append(el('path', { ...koerper[0], fill: `url(#${id}m)`, filter: `url(#${id}w)` }));
  }
  const text = (x, y, t, a = {}) => el('text', { x, y, fill: '#b4bbdc', 'font-size': 11.5, 'font-family': 'DM Sans', 'text-anchor': 'middle', ...a }, t), saum = { 'paint-order': 'stroke', stroke: '#15183a', 'stroke-width': 3.5, 'stroke-linejoin': 'round' };
  for (let z = s; z <= unten + 1e-9; z += s) svg.append(el('line', { x1: L, x2: W - R, y1: Y(z), y2: Y(z), stroke: '#8f9cd4', 'stroke-opacity': .16, 'stroke-width': .8 }), text(L - 8, Y(z) + 4, de(z, z % 1 ? 1 : 0), { 'text-anchor': 'end', 'font-size': 12.5 }));
  svg.append(text(L - 8, MEER + 4, '0', { 'text-anchor': 'end', 'font-size': 12.5 }));
  // Erdoberfläche: Land als helle Kante, Meer als blauer Streifen
  bild.append(el('path', { d: linie, fill: 'none', stroke: '#f0c9a0', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }));
  let a = null; const meere = [];
  land.forEach(([x, h], i) => { const see = h <= 0; if (see && a == null) a = x; if (a != null && (!see || i === land.length - 1)) { meere.push([Math.max(a, -rand), Math.min(x, rand)]); a = null; } });
  for (const [v, b] of meere) if (X(b) - X(v) > 6) {
    bild.append(el('rect', { x: X(v), y: MEER - 1, width: X(b) - X(v), height: 6, fill: '#5b8fd0', 'fill-opacity': .75 }));
    if (X(b) - X(v) > 60) svg.append(text((X(v) + X(b)) / 2, MEER - 7, 'Meer', { fill: '#9dbfe8' }));
  }
  const mitte = land.reduce((x, l, i) => (Math.abs(l[0]) < Math.abs(land[x][0]) ? i : x), 0), spiegel = land[mitte][1]; let i0 = mitte, i1 = mitte;
  while (land[i0 - 1]?.[1] === spiegel) i0--; while (land[i1 + 1]?.[1] === spiegel) i1++;
  if (spiegel > 0 && land[i1][0] - land[i0][0] > 1) bild.append(el('rect', { x: X(land[i0][0]), y: YL(spiegel) - .7, width: X(land[i1][0]) - X(land[i0][0]), height: 4, fill: '#5b8fd0' }));
  const ks = schritt(rand * 1.6), kd = ks % 1 ? 1 : 0;
  for (let x = Math.ceil(-rand / ks) * ks; x <= rand; x += ks) {
    svg.append(el('line', { x1: X(x), x2: X(x), y1: H - B, y2: H - B + 5, stroke: '#8f9cd4', 'stroke-width': .8 }));
    if (X(x) > L + 12 && X(x) < W - R - 14) svg.append(text(X(x), H - B + 20, Math.abs(x) < 1e-9 ? '0' : de(Math.abs(x), kd) + ' km', { 'font-family': 'DM Mono' }));
  }
  svg.append(el('line', { x1: L, x2: W - R, y1: H - B, y2: H - B, stroke: '#8f9cd4', 'stroke-opacity': .6 }), text(L + 2, 14, 'West', { 'text-anchor': 'start' }), text(W - R - 2, 14, 'Ost', { 'text-anchor': 'end' }));

  const top = drin.reduce((x, q) => (!x || q.p.v > x.p.v ? q : x), null);
  for (const q of drin) if (q !== top) bild.append(el('circle', { cx: X(q.x), cy: Y(q.z), r: 1.6 + Math.max(0, q.p.v) * 1.3, fill: '#d6dcff', 'fill-opacity': drin.length > 150 ? .5 : .78, stroke: '#10152f', 'stroke-width': .6 }));
  const gipfel = Math.min(...land.filter(([x]) => Math.abs(x) < rand * .06 + .15).map(l => YL(l[1])));
  svg.append(text(X(0), gipfel - 8, ort.name, { fill: '#fdf6ec', 'font-size': 12.5, 'font-weight': 600, ...saum }));
  if (top) {
    const x = X(top.x), y = Y(top.z), r = x < W - 60;
    svg.append(el('circle', { cx: x, cy: y, r: 19, fill: `url(#${id}g)` }), el('circle', { cx: x, cy: y, r: 4, fill: '#f0c78c', stroke: '#1c1a33', 'stroke-width': 1.1 }), text(x + (r ? 9 : -9), y + 5, de(top.p.v), { fill: '#efb47c', 'font-size': 15, 'font-weight': 600, 'text-anchor': r ? 'start' : 'end', ...saum }));
  }

  if (magma) {
    const M = MAGMA[vulkan], t = M.teile.at(-1), name = M.name || 'Magma, geschätzt', stil = { fill: '#ffd9b8', ...saum };
    svg.append(text((L + W - R) / 2, (Y(M.moho) + H - B) / 2 + 4, `Erdmantel, ab etwa ${M.moho} km`, stil)); if (M.ohneForm) svg.append(text(X(0), Y(M.ohneForm.ab + 5), M.ohneForm.name, stil));
    if (form) svg.append(text(Math.max(L + 58, X(M.mess.mitte[0])), M.mess.oben ? Y(M.mess.oben) - 7 : Math.min(H - B - 6, Y(M.mess.bis) + 14), name, stil)); else for (const q of M.teile.filter(q => q.name).length ? M.teile.filter(q => q.name) : t ? [t] : []) { const breit = X(q.r) - X(0); svg.append(text(X(0), breit < 60 ? Y(q.bis) + 15 : Y((q.von + q.bis) / 2) + 4, q.name || name, stil)); }
  }

  const box = document.createElement('div'), tip = document.createElement('div'), ring = el('circle', { r: 8, fill: 'none', stroke: '#fdf6ec', 'stroke-width': 1.4, visibility: 'hidden' });
  box.className = 'dia'; tip.className = 'tipp'; tip.hidden = true; svg.append(ring); box.append(svg, tip);
  const zeige = e => {
    const r = svg.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * W, my = (e.clientY - r.top) / r.height * H;
    let b, d = 900; for (const q of drin) { const k = (X(q.x) - mx) ** 2 + (Y(q.z) - my) ** 2; if (k < d) { d = k; b = q; } }
    tip.hidden = !b; ring.setAttribute('visibility', b ? 'visible' : 'hidden'); if (!b) return;
    ring.setAttribute('cx', X(b.x)); ring.setAttribute('cy', Y(b.z));
    tip.replaceChildren(Object.assign(document.createElement('b'), { textContent: `${de(b.p.tiefe)} km tief` }), `${lang(b.p.t)} · Magnitude ${de(b.p.v)}`);
    tip.style.left = Math.max(0, Math.min(r.width - tip.offsetWidth, X(b.x) / W * r.width - tip.offsetWidth / 2)) + 'px'; tip.style.top = Y(b.z) / H * r.height - tip.offsetHeight - 16 + 'px';
  };
  svg.addEventListener('pointerdown', zeige); svg.addEventListener('pointermove', zeige); svg.addEventListener('pointerleave', () => { tip.hidden = true; ring.setAttribute('visibility', 'hidden'); });
  return { box, ausserhalb, tiefer: nah ? alleN - drin.length : 0, ohneOrt: punkte.length - P.length, massstab: Math.abs(f / echt - 1) < .1 };
}
