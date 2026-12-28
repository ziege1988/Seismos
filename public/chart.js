// Diagramme im Stil der Vorlage: feine Stiele, runde Köpfe, glühende Spitzenwerte.
const NS = 'http://www.w3.org/2000/svg';
export const el = (n, a = {}, t) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; return e; };
const de = (n, d = 1) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const ROM = o => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Rome', ...o });
const UHR = ROM({ hour: '2-digit', minute: '2-digit' }), DAT = ROM({ day: '2-digit', month: '2-digit' }), STDE = ROM({ hour: 'numeric', hourCycle: 'h23' }), LANG = ROM({ weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const uhr = t => UHR.format(t), tag = t => DAT.format(t), lang = t => LANG.format(t);
const STD = 36e5, TAG = 864e5;

function zeitmarken(von, bis) {
  const h = (bis - von) / STD;
  if (h <= 72) {
    const s = h <= 13 ? 2 : h <= 26 ? 4 : 12, out = [];
    for (let t = Math.ceil(von / STD) * STD; t <= bis; t += STD) if (parseInt(STDE.format(t)) % s === 0) out.push([t, uhr(t)]);
    return out;
  }
  const s = h <= 24 * 8 ? 1 : Math.ceil(h / 24 / 6), out = [];
  let t = Math.ceil(von / STD) * STD; while (parseInt(STDE.format(t)) !== 0) t += STD;
  for (; t <= bis; t += s * TAG) out.push([t, tag(t).replace(/\.$/, '.')]);
  return out;
}
const schritt = m => { const p = 10 ** Math.floor(Math.log10(m / 4)), r = m / 4 / p; return p * (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10); };

/**
 * @param o {von,bis,punkte:[{t,v}], art:'stiele'|'flaeche', max, betont(p), einheit, stellen, basis, tipp(p)}
 */
export function diagramm(o) {
  const W = 440, H = 280, L = 28, R = 10, T = 34, B = 30, w = W - L - R, h = H - T - B;
  const { von, bis, punkte: P } = o, d = o.stellen ?? 1;
  const roh = Math.max(o.max || 0, ...P.map(p => p.v), o.basis || 0) || 1, s = o.schritt || schritt(roh), oben = Math.max(o.max || 0, Math.ceil(roh / s - 1e-9) * s);
  const unten = Math.min(0, ...P.map(p => p.v));
  const x = t => L + (t - von) / (bis - von) * w, y = v => T + h - (v - unten) / (oben - unten) * h;
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': o.titel });
  const id = 'g' + Math.random().toString(36).slice(2, 8), defs = el('defs');
  const g = el('radialGradient', { id }); g.append(el('stop', { offset: 0, 'stop-color': '#ec8a4c', 'stop-opacity': .95 }), el('stop', { offset: .35, 'stop-color': '#d9713c', 'stop-opacity': .55 }), el('stop', { offset: 1, 'stop-color': '#d9713c', 'stop-opacity': 0 }));
  const f = el('linearGradient', { id: id + 'f', x1: 0, y1: 0, x2: 0, y2: 1 }); f.append(el('stop', { offset: 0, 'stop-color': '#8f9cd4', 'stop-opacity': .5 }), el('stop', { offset: 1, 'stop-color': '#8f9cd4', 'stop-opacity': .04 }));
  defs.append(g, f); svg.append(defs);
  const txt = (X, Y, t, a = {}) => el('text', { x: X, y: Y, fill: '#b4bbdc', 'font-size': 12.5, 'font-family': 'DM Sans', ...a }, t);

  for (let v = 0; v <= oben + 1e-9; v += s) {
    svg.append(el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: '#8f9cd4', 'stroke-opacity': v ? .16 : .6, 'stroke-width': v ? .8 : 1 }));
    svg.append(txt(L - 8, y(v) + 4, s < 1 ? de(v, s < .1 ? 2 : 1) : de(v, s % 1 ? 1 : 0), { 'text-anchor': 'end' }));
  }
  const mono = { 'font-family': 'DM Mono', 'font-size': 11.5, 'text-anchor': 'middle' };
  const rand = (bis - von) * (bis - von > 72 * STD ? .185 : .15);
  const kurz = bis - von <= 72 * STD, fmt = kurz ? uhr : tag;
  for (const [t, l] of zeitmarken(von, bis)) {
    svg.append(el('line', { x1: x(t), x2: x(t), y1: T, y2: y(0), stroke: '#8f9cd4', 'stroke-opacity': .25, 'stroke-width': .8, 'stroke-dasharray': '1.5 6' }));
    if (t - von > rand && bis - t > rand) svg.append(el('line', { x1: x(t), x2: x(t), y1: y(0), y2: y(0) + 5, stroke: '#8f9cd4', 'stroke-width': .8 }), txt(x(t), y(0) + 20, l, mono));
  }
  svg.append(txt(L - 12, y(0) + 20, fmt(von), { ...mono, 'text-anchor': 'start' }), txt(W - R + 6, y(0) + 20, fmt(bis), { ...mono, 'text-anchor': 'end' }));


  const stark = P.filter(o.betont || (() => false));
  if (o.art === 'flaeche') {
    const luecke = o.luecke || 40 * 6e4; let teil = [];
    const zeichne = () => {
      if (!teil.length) return;
      const l = teil.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
      svg.append(el('path', { d: `${l}L${x(teil.at(-1).t)} ${y(0)}L${x(teil[0].t)} ${y(0)}Z`, fill: `url(#${id}f)` }), el('path', { d: l, fill: 'none', stroke: '#b9c3f0', 'stroke-width': 1.3, 'stroke-linejoin': 'round' }));
      teil = [];
    };
    for (const p of P) { if (teil.length && p.t - teil.at(-1).t > luecke) zeichne(); teil.push(p); }
    zeichne();
  } else {
    const rad = P.length > 400 ? 1.3 : P.length > 150 ? 1.7 : 2.2;
    const st = el('g', { stroke: '#8f9cd4', 'stroke-width': P.length > 200 ? .6 : 1, 'stroke-opacity': P.length > 200 ? .45 : .7 }), kp = el('g', { fill: '#c9d2fb', stroke: '#10152f', 'stroke-width': .7 });
    for (const p of P) if (!stark.includes(p)) { st.append(el('line', { x1: x(p.t), x2: x(p.t), y1: y(0), y2: y(p.v) })); kp.append(el('circle', { cx: x(p.t), cy: y(p.v), r: rad })); }
    svg.append(st);
    for (const p of stark) svg.append(el('line', { x1: x(p.t), x2: x(p.t), y1: y(0), y2: y(p.v), stroke: '#e0a36c', 'stroke-width': 1.2 }));
    svg.append(kp);
  }
  if (o.basis) svg.append(el('line', { x1: L, x2: W - R, y1: y(o.basis), y2: y(o.basis), stroke: '#e9b578', 'stroke-width': .9, 'stroke-dasharray': '5 5', 'stroke-opacity': .7 }), txt(L + 5, y(o.basis) - 6, 'üblich', { fill: '#e9b578', 'font-size': 11.5, 'paint-order': 'stroke', stroke: '#0d1229', 'stroke-width': 4 }));
  // Glut und Beschriftung der Spitzenwerte, ohne Überlappung
  const max = Math.max(...stark.map(p => p.v)), belegt = stark.map(p => [x(p.t) - 6, y(p.v) - 6, x(p.t) + 6, y(p.v) + 6]);
  for (const p of stark) svg.append(el('circle', { cx: x(p.t), cy: y(p.v), r: p.v === max ? 19 : 14, fill: `url(#${id})` }));
  for (const p of stark) svg.append(el('circle', { cx: x(p.t), cy: y(p.v), r: 3.8, fill: '#f0c78c', stroke: '#1c1a33', 'stroke-width': 1.1 }));
  for (const p of [...stark].sort((a, b) => b.v - a.v).slice(0, 6)) {
    const gr = p.v === max ? 15.5 : 13, l = de(p.v, d), b = l.length * gr * .55, X = x(p.t), Y = y(p.v);
    const plaetze = [[X - b / 2, Y - 9, X], [X - b - 7, Y + gr * .35, X - b / 2 - 7], [X + 7, Y + gr * .35, X + b / 2 + 7]].map(([a, u, m]) => [Math.max(4, Math.min(W - b, a)), u, Math.max(4 + b / 2, Math.min(W - b / 2, m))]);
    for (const [a, u, m] of plaetze) {
      const k = [a - 2, u - gr * .8, a + b + 2, u + 3];
      if (belegt.some(q => !(k[2] < q[0] || k[0] > q[2] || k[3] < q[1] || k[1] > q[3]) && !(q[0] === X - 6 && q[1] === Y - 6))) continue;
      belegt.push(k); svg.append(txt(m, u, l, { fill: p.v === max ? '#efb47c' : '#f7dcb2', 'font-size': gr, 'font-weight': 600, 'text-anchor': 'middle' })); break;
    }
  }

  const box = document.createElement('div'); box.className = 'dia'; box.append(svg);
  const tip = document.createElement('div'); tip.className = 'tipp'; tip.hidden = true; box.append(tip);
  const ring = el('circle', { r: 8, fill: 'none', stroke: '#fdf6ec', 'stroke-width': 1.4, visibility: 'hidden' }); svg.append(ring);
  const zeige = e => {
    if (!P.length) return;
    const r = svg.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * W, my = (e.clientY - r.top) / r.height * H;
    let best, bd = Infinity; for (const p of P) { const q = (x(p.t) - mx) ** 2 + (o.art === 'flaeche' ? 0 : .15 * (y(p.v) - my) ** 2); if (q < bd) { bd = q; best = p; } }
    ring.setAttribute('cx', x(best.t)); ring.setAttribute('cy', y(best.v)); ring.setAttribute('visibility', 'visible');
    tip.replaceChildren(Object.assign(document.createElement('b'), { textContent: `${o.praefix || ''}${de(best.v, d)}${o.einheit ? ' ' + o.einheit : ''}` }), (o.nurTag ? tag : lang)(best.t) + (o.tipp ? ' · ' + o.tipp(best) : ''));
    tip.hidden = false; tip.style.left = Math.max(0, Math.min(r.width - tip.offsetWidth, x(best.t) / W * r.width - tip.offsetWidth / 2)) + 'px';
    tip.style.top = Math.max(-46, y(best.v) / H * r.height - tip.offsetHeight - 18) + 'px';
  };
  svg.addEventListener('pointerdown', zeige); svg.addEventListener('pointermove', zeige);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; ring.setAttribute('visibility', 'hidden'); });
  return box;
}

/** Kleine Vorschau für die Vulkankarten. */
export function funke(o) {
  const s = el('svg', { viewBox: '0 0 200 84', preserveAspectRatio: 'none', 'aria-hidden': 'true' }), P = o.punkte;
  s.append(el('line', { x1: 0, x2: 200, y1: 80, y2: 80, stroke: '#8f9cd4', 'stroke-opacity': .5, 'vector-effect': 'non-scaling-stroke' }));
  if (!P.length) return s;
  const m = Math.max(o.max || 0, ...P.map(p => p.v)), x = t => (t - o.von) / (o.bis - o.von) * 200, y = v => 80 - Math.max(0, v) / m * 72, top = P.reduce((a, b) => (b.v > a.v ? b : a));
  if (o.flaeche) { const l = P.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.v).toFixed(1)}`).join(''); s.append(el('path', { d: `${l}L${x(P.at(-1).t)} 80L${x(P[0].t)} 80Z`, fill: '#8f9cd4', 'fill-opacity': .22 }), el('path', { d: l, fill: 'none', stroke: '#b9c3f0', 'stroke-width': 1.2, 'vector-effect': 'non-scaling-stroke' })); } else for (const p of P) s.append(el('line', { x1: x(p.t), x2: x(p.t), y1: 80, y2: y(p.v), stroke: p === top ? '#e9b578' : '#8f9cd4', 'stroke-width': p === top ? 1.6 : 1, 'stroke-opacity': p === top ? 1 : .7, 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke' }));
  return s;
}
