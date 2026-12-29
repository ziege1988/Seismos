// 3D-Ansicht: Gelände mit Kartenbild, darunter Beben und vermutete Magmaspeicher. Reines WebGL, ohne Bibliothek.
import { lang, schritt } from '/chart.js';
import STADT from '/staedte.js';
import { MAGMA, koerperdaten, magmaTiefe, magmaBreite, SCHICHT, rand, dicke, schlote, windung } from '/magma.js';
const de = (n, d = 1) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const h = (n, c, t) => { const e = document.createElement(n); if (c) e.className = c; if (t != null) e.textContent = t; return e; };
// Städte zur Orientierung: [Name, Breite, Länge des Zentrums, bebaute Fläche in staedte.js, Name erst ab diesem Zoom]. weit = halbe Breite in km, damit die wichtigste Stadt im Bild ist.
const ORTE = {
  flegrei: { orte: [['Pozzuoli', 40.8233, 14.1216, 'pozzuoli'], ['Neapel', 40.8522, 14.2681, 'neapel']] },
  vesuv: { weit: 14, orte: [['Neapel', 40.8522, 14.2681, 'neapel'], ['Pompeji', 40.7497, 14.5005, 'pompeji']] },
  etna: { weit: 31, orte: [['Catania', 37.5023, 15.0873, 'catania'], ['Taormina', 37.8536, 15.2885, 'taormina']] },
  stromboli: { orte: [['Ort Stromboli', 38.803, 15.2381, 'stromboli', 1.8]] },
  laach: { orte: [['Andernach', 50.4311, 7.4043, 'andernach'], ['Mayen', 50.328, 7.2228, 'mayen']] },
};
const blick = {}; let vorige = null; // Blickwinkel bleibt beim Wechsel des Zeitraums erhalten

const mal = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function kamera(yaw, pitch, zoom, ratio, mitte) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), d = 5.2, f = 3.1 * zoom, n = .1, w = 30;
  // Welt: x Ost, y Nord, z oben. Erst um z drehen, dann kippen, dann nach hinten schieben.
  const dreh = new Float32Array([cy, sy * sp, -sy * cp, 0, -sy, cy * sp, -cy * cp, 0, 0, cp, sp, 0, 0, -mitte * cp, -mitte * sp - d, 1]);
  const s = ratio < 1 ? [f, f * ratio] : [f / ratio, f];
  return { mvp: mal(new Float32Array([s[0], 0, 0, 0, 0, s[1], 0, 0, 0, 0, -(w + n) / (w - n), -1, 0, 0, -2 * w * n / (w - n), 0]), dreh), auge: [-sy * cp, -cy * cp, sp] };
}
const GEL = [`attribute vec3 p; attribute vec3 n; uniform mat4 m; varying vec3 vn; varying vec2 uv; varying float vh; uniform float hz;
void main(){ gl_Position = m*vec4(p,1.); vn=n; uv=p.xy*.5+.5; vh=p.z/hz; }`,
`precision mediump float; varying vec3 vn; varying vec2 uv; varying float vh; uniform sampler2D karte; uniform float da, deck, seen;
void main(){ float l=.5+.6*max(0.,dot(normalize(vn),normalize(vec3(-.55,.45,.7)))); float k=1.-dot(texture2D(karte,uv).rgb,vec3(.333));
 float st=1.-normalize(vn).z; vec3 land=mix(mix(vec3(.36,.46,.25),vec3(.50,.50,.30),smoothstep(0.,.45,vh)),vec3(.56,.42,.34),smoothstep(.45,.95,vh)); land=mix(land,vec3(.42,.36,.29),smoothstep(.25,.7,st)*.6); vec3 c=land*l; c=mix(c,vec3(.93,.88,.80),da*smoothstep(.12,.75,k)*.7);
 if(vh<.0005) c=mix(vec3(.12,.36,.55),vec3(.6,.7,.9),da*smoothstep(.35,.8,k)*.5);
 vec3 f=texture2D(karte,uv).rgb, g=texture2D(karte,uv,3.).rgb; float see=da*seen*step(.0005,vh)*max(smoothstep(.09,.17,f.b-f.r)*smoothstep(.55,.7,f.g),smoothstep(.09,.13,g.b-g.r)); // Seen und Flüsse: Wasserfarbe der OpenStreetMap-Karte, damit stimmt der Umriss
 float hoch=smoothstep(.01,.06,vh); c=mix(c,mix(vec3(.12,.36,.55),vec3(.20,.56,.82),hoch),see); float o=mix(deck,.92,see*hoch); gl_FragColor=vec4(c*o,o); }`];
const WAN = [`attribute vec4 p; uniform mat4 m; varying vec2 t; void main(){ gl_Position=m*vec4(p.xyz,1.); t=p.zw; }`,
`precision highp float; varying vec2 t; uniform vec3 c[${SCHICHT.length}]; uniform float tief; float z(vec2 p){ return fract(sin(dot(p,vec2(12.99,78.23)))*43758.5); }
float r(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(z(i),z(i+vec2(1,0)),f.x),mix(z(i+vec2(0,1)),z(i+vec2(1,1)),f.x),f.y); }
void main(){ float u=t.y, d=-t.x/tief, n=${SCHICHT.length}.; vec3 f=c[0]; float linie=0.; // Gesteinsschichten, Illustration
 for(int k=1;k<${SCHICHT.length};k++){ float K=float(k), g=K/n+.016*sin(u*3.1+K*1.7)+.009*sin(u*7.3+K*2.6); if(d>g) f=c[k]; linie=max(linie,1.-smoothstep(0.,.006,abs(d-g))); }
 float fein=sin((d+.012*sin(u*5.)+.006*r(vec2(u*9.,d*30.)))*n*22.); f*=.86+.10*r(vec2(u*26.,d*70.))+.06*fein; f=mix(f,vec3(.09,.07,.11),linie*.7);
 f*=mix(1.12,.74,clamp(d,0.,1.)); gl_FragColor=vec4(f,1.); }`];
const PKT = [`attribute vec4 p; attribute float a; uniform mat4 m; uniform float q; varying float va; void main(){ gl_Position=m*vec4(p.xyz,1.); gl_PointSize=p.w*q/gl_Position.w; va=a; }`,
`precision mediump float; varying float va; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard;
 if(va>1.5){ float g=pow(1.-r,1.6); vec4 c=vec4(vec3(.93,.54,.30)*g*.95,g*.95); if(r<.24) c=vec4(.96,.80,.57,1.); gl_FragColor=c; }
 else { vec3 c=mix(vec3(.84,.86,1.),vec3(.07,.09,.2),smoothstep(.72,.95,r)); float o=va*(1.-smoothstep(.92,1.,r)); gl_FragColor=vec4(c*o,o); } }`];
const MAG = [`attribute vec3 p, n; attribute float k; uniform mat4 m; varying vec3 vn, vp; varying float kern; void main(){ gl_Position=m*vec4(p,1.); vn=n; vp=p; kern=k; }`,
`precision highp float; varying vec3 vn, vp; varying float kern; uniform vec3 auge, licht;
float z(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float r(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(z(i),z(i+vec3(1,0,0)),f.x),mix(z(i+vec3(0,1,0)),z(i+vec3(1,1,0)),f.x),f.y),mix(mix(z(i+vec3(0,0,1)),z(i+vec3(1,0,1)),f.x),mix(z(i+vec3(0,1,1)),z(i+vec3(1,1,1)),f.x),f.y),f.z); }
float w(vec3 p){ return r(p)*.55+r(p*2.1+7.)*.3+r(p*4.3+3.)*.15; }
void main(){ vec3 q=vp*4.5+40.; float a=w(q), b=w(q*1.3+a*1.8+11.), glut=pow(1.-abs(2.*b-1.),7.)*smoothstep(.35,.7,a); // helle Adern in dunkler Kruste, reine Oberfläche ohne Messwert
 vec3 n=normalize(vn+(vec3(r(q*2.4),r(q*2.4+19.),r(q*2.4+37.))-.5)*.45); float d=max(0.,dot(n,licht)), v=max(0.,dot(normalize(vn),auge));
 vec3 c=mix(vec3(.30,.07,.06),vec3(.74,.23,.09),a*1.1)*(.32+.95*d); c+=mix(vec3(.95,.28,.05),vec3(1.,.78,.36),glut)*glut*(.25+.35*v); c+=vec3(1.,.42,.08)*(1.-kern)*.10; c=mix(c,vec3(1.,.66,.20)*(.8+.35*a),kern*(.45+.45*b)); c+=vec3(1.,.4,.1)*pow(1.-v,3.)*.3;
 if(kern<-.5){ gl_FragColor=vec4(mix(vec3(.40,.12,.08),vec3(.66,.25,.12),a)*(.6+.55*d),1.); return; }
 gl_FragColor=vec4(c,1.)*mix(.72,.97,smoothstep(0.,.4,v)); }`];
/** Geschlossener Körper als Netz mit Normalen. Was über den Ausschnitt hinausreicht, wird an dessen Rand glatt abgeschnitten. */
function koerper(t, R, kz) {
  const A = 72, B = 18, p = [], ix = [], m = -(t.von + t.bis) / 2 * kz, rz = (t.bis - t.von) / 2 * kz, k = x => Math.max(-1, Math.min(1, x));
  for (const o of [1, -1]) { const s = p.length; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const w = i / A * 2 * Math.PI, r = Math.sin(j / B * Math.PI / 2), q = t.r / R * r * (1 + (rand(w) - 1) * r), h = dicke(r) * (1 + .1 * Math.sin(w * 3 + r * 6) * r); p.push([k(q * Math.cos(w)), k(q * Math.sin(w)), m + o * rz * h, 1 - r]); if (j < B && i < A) { const a = s + j * (A + 1) + i, b = a + A + 1; ix.push(...(o > 0 ? [[a, b, a + 1], [a + 1, b, b + 1]] : [[a, a + 1, b], [a + 1, b + 1, b]])); } } }
  return netz(p, ix);
}
/** Erdmantel als durchgehende Schicht über die ganze Grundfläche. Kern -1 schaltet im Shader auf glühendes, festes Gestein. */
function platte(o, u) {
  const e = [[-1, -1], [1, -1], [1, 1], [-1, 1]], p = [...e.map(q => [...q, o, -1]), ...e.map(q => [...q, u, -1])], ix = [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; ix.push([i, i + 4, j], [j, i + 4, j + 4]); }
  return netz(p, ix);
}
/** Gewundener Schlot von unten nach oben, Höhen im Bildmaß. spitz = läuft oben aus. */
function rohr(z0, z1, dick, spitz, strich) {
  const A = 14, B = 40, p = [], ix = [];
  for (let j = 0; j <= B; j++) { const f = j / B, z = z0 + (z1 - z0) * f, e = Math.sin(f * Math.PI) * .035, r = dick * (spitz ? 1 - .92 * f : 1), x = windung(z * 7) * e, y = windung(z * 7 + 3) * e; for (let i = 0; i <= A; i++) { const w = i / A * 2 * Math.PI; p.push([x + r * Math.cos(w), y + r * Math.sin(w), z, .8]); if (j < B && i < A && !(strich && j % 6 > 2)) { const a = j * (A + 1) + i, b = a + A + 1; ix.push([a, a + 1, b], [a + 1, b + 1, b]); } } }
  return netz(p, ix);
}
/** Gemessener Körper aus public/koerper/, am Rand des Ausschnitts abgeschnitten. */
function ausMessung(f, R, kz) {
  const b = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer, q = new Int16Array(b(f.p)), i = new Uint16Array(b(f.i)), k = x => Math.max(-1, Math.min(1, x / 200 / R)), p = [], d = [];
  for (let a = 0; a < q.length; a += 3) p.push([k(q[a]), k(q[a + 1]), -Math.max(0, q[a + 2] / 200) * kz]);
  for (let a = 0; a < i.length; a += 3) d.push([i[a], i[a + 1], i[a + 2]]);
  return netz(p, d);
}
/** Dreiecke mit eigenen Ecken; Normalen werden nur zwischen ähnlich geneigten Nachbarflächen gemittelt, Schnittkanten bleiben scharf. */
function netz(p, ix) {
  const key = q => q.slice(0, 3).map(x => Math.round(x * 4096)).join(), an = new Map(), fl = [];
  for (const d of ix) { const [a, b, c] = d.map(i => p[i]), u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); if (l < 1e-9) continue; const f = { e: [a, b, c], n, l }; fl.push(f); for (const q of f.e) { const k = key(q); an.has(k) ? an.get(k).push(f) : an.set(k, [f]); } }
  return new Float32Array(fl.flatMap(f => f.e.flatMap(q => { const s = [0, 0, 0]; for (const g of an.get(key(q))) if ((g.n[0] * f.n[0] + g.n[1] * f.n[1] + g.n[2] * f.n[2]) / (g.l * f.l) > .5) for (let i = 0; i < 3; i++) s[i] += g.n[i]; const l = Math.hypot(...s) || 1; return [q[0], q[1], q[2], s[0] / l, s[1] / l, s[2] / l, q[3] || 0]; })));
}
/** Miniaturstadt in echter Größe und Form: Häuserblöcke füllen die bebaute Fläche aus OpenStreetMap, im Kern höher. Die einzelnen Häuser sind Illustration. bebaut(x, y) = liegt dort Stadt, boden(x, y) = Höhe im Bildmaß oder null über Wasser. */
function stadt(x0, y0, flaeche_, [xa, ya, xb, yb], bebaut, boden) {
  const weit = Math.sqrt(flaeche_ / Math.PI), gross = Math.min(1, weit / .4), Z = Math.max(.0088, Math.sqrt(flaeche_ / 2000)), F = Z / .0088, hoch = Math.sqrt(F), o = []; let g = Math.round(Math.abs(x0 * 7919 + y0 * 104729) * 1000) % 2147483647 || 1;
  const z = () => (g = g * 48271 % 2147483647) / 2147483647; // fester Zufall, damit die Stadt immer gleich aussieht
  const dreh = z() * 1.57, co = Math.cos(dreh), si = Math.sin(dreh), f1 = z() * 6, ort = (u, v) => [x0 + u * co - v * si, y0 + u * si + v * co];
  const biegung = v => .075 * weit * Math.sin(v / weit * 1.4 + f1), n = Math.ceil(Math.max(...[[xa, ya], [xb, ya], [xa, yb], [xb, yb]].map(([x, y]) => Math.hypot(x - x0, y - y0))) / Z) + 1, mitte = [0, 0, 0];
  const flaeche = (ton, art, ...e) => { const [a, b, c] = e, u = b.map((q, i) => q - a[i]), v = c.map((q, i) => q - a[i]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) || 1; for (let i = 2; i < e.length; i++) for (const q of [e[0], e[i - 1], e[i]]) o.push(...q, m[0] / l, m[1] / l, m[2] / l, ton + art); };
  // Haus mit Rechteck-Grundriss; dach > 0 = Giebeldach. art im Shader: 0 Wand, 2 Dach, 4 Straße
  const haus = (u, v, b, t, h, dach, ton) => {
    const m = boden(...ort(u, v)); if (m == null) return; const e = [[-b, -t], [b, -t], [b, t], [-b, t]].map(([p, q]) => ort(u + p, v + q)), un = e.map(q => [...q, m - .004]), ob = e.map(q => [...q, m + h]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; flaeche(ton, 0, un[i], un[j], ob[j], ob[i]); }
    if (!dach) return flaeche(ton, 0, ...ob);
    const l = [...ort(u - b, v), m + h + dach], k = [...ort(u + b, v), m + h + dach]; flaeche(ton, 2, ob[0], ob[1], k, l); flaeche(ton, 2, ob[2], ob[3], l, k); flaeche(ton, 0, ob[1], ob[2], k); flaeche(ton, 0, ob[3], ob[0], l);
  };
  const haeuser = [];
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const v = j * Z, u = i * Z + biegung(v), [mx, my] = ort(u, v); if (mx < xa || mx > xb || my < ya || my > yb || !bebaut(mx, my)) continue; const k = Math.min(1, Math.hypot(u, v) / weit / 1.4); mitte[0] += mx; mitte[1] += my; mitte[2]++;
    const e = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(([p, q]) => { const [x, y] = ort((i + p) * Z + biegung((j + q) * Z), (j + q) * Z), m = boden(x, y); return m == null ? null : [x, y, m + .0016 * hoch]; });
    if (e.every(Boolean)) flaeche(.62, 4, ...e); // Straßen und Plätze zwischen den Häusern
    const strasse = i % 4 === 0 && n > 5 || j % 5 === 0 && n > 5, zufall = z(), ton = .78 + z() * .22, bb = z(), tt = z(), hh = z(), quer = z() < .5; if (strasse || !i && !j || zufall > .95 - k * .25) continue;
    const kern = Math.max(0, 1 - k * 1.25), b = Z * (.33 + bb * .13), t = Z * (.27 + tt * .13), h = hoch * (.0032 + hh * .0028 + kern * (.003 + gross * .009 * (.4 + hh))), flach = hh < .18 + gross * .45;
    haeuser.push([k, () => haus(u + (bb - .5) * .001, v + (tt - .5) * .001, quer ? b : t, quer ? t : b, h, flach ? 0 : .0026 * hoch, ton)]);
  }
  for (const q of haeuser) q[1]();
  // Kirche in der Mitte: Schiff mit Giebel und Turm mit Spitze
  if (bebaut(x0, y0)) {
    const kh = hoch * (.008 + gross * .005), q = F * .0021; haus(.0035 * F, 0, .0062 * F, .0034 * F, kh * .8, .004 * hoch, .96); haus(-.0045 * F, 0, q, q, kh * 1.9, 0, 1);
    const m = boden(...ort(-.0045 * F, 0)); if (m != null) { const e = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, t]) => [...ort(-.0045 * F + p * q * 1.2, t * q * 1.2), m + kh * 1.9]), sp = [...ort(-.0045 * F, 0), m + kh * 1.9 + .009 * hoch]; for (let i = 0; i < 4; i++) flaeche(.8, 2, e[i], e[(i + 1) % 4], sp); }
  }
  return { d: new Float32Array(o), weit: Math.min(.04, weit), mitte: mitte[2] ? [mitte[0] / mitte[2], mitte[1] / mitte[2]] : null };
}
const HAUS = [`attribute vec3 p, n; attribute float k; uniform mat4 m; varying vec3 vn; varying float t; void main(){ gl_Position=m*vec4(p,1.); vn=n; t=k; }`,
`precision mediump float; varying vec3 vn; varying float t; uniform float o; void main(){ vec3 n=normalize(vn); float l=.5+.6*max(0.,dot(n,normalize(vec3(-.55,.45,.7)))), a=t>3.5?t-4.:t>1.5?t-2.:t; // Licht wie beim Gelände
 if(t>3.5){ float q=o*.75; gl_FragColor=vec4(vec3(.47,.46,.40)*l*q,q); return; } // Stadtfläche durchscheinend, zum Rand hin auslaufend
 vec3 c=t>1.5?vec3(.62,.53,.47):vec3(.86,.84,.78); gl_FragColor=vec4(c*a*mix(.3,1.,l)*o,o); }`];
const LIN = [`attribute vec3 p; uniform mat4 m; void main(){ gl_Position=m*vec4(p,1.); }`, `precision mediump float; uniform vec4 f; void main(){ gl_FragColor=vec4(f.rgb*f.a,f.a); }`];

/** @param o {vulkan, punkte, ort:{lat,lon,name}, km, magma:boolean} */
export async function raumkarte({ vulkan, punkte, ort, km, magma }) {
  const [{ default: G }, form] = await Promise.all([import(`/gelaende/${vulkan}.js`), magma ? koerperdaten(vulkan) : null]), roh = Uint8Array.from(atob(G.daten), c => c.charCodeAt(0));
  const gy = 111.2, gx = gy * Math.cos(ort.lat * Math.PI / 180);
  const P = punkte.filter(p => p.lat != null && p.lon != null && p.tiefe != null).map(p => ({ p, x: (p.lon - ort.lon) * gx, y: (p.lat - ort.lat) * gy, z: Math.max(0, p.tiefe) }));
  const weit = P.map(q => Math.max(Math.abs(q.x), Math.abs(q.y))).sort((a, b) => a - b), R = Math.min(G.km, Math.max(km / 2, ORTE[vulkan].weit || 0, magma ? magmaBreite(vulkan) : 0, (weit[Math.ceil(weit.length * .95) - 1] || 0) * 1.1));
  let drin = P.filter(q => Math.max(Math.abs(q.x), Math.abs(q.y)) <= R); const ausserhalb = P.length - drin.length, mt = magma ? magmaTiefe(vulkan) : 0;
  // Am Stromboli liegen fast alle Beben weit im Erdmantel. Nur dort reicht die Zeichnung mit Magma bis mindestens 300 km: die Erdkruste im Maßstab der Fläche, damit die Kammern ihre Form behalten, der Mantel darunter gestaucht und vorn offen.
  const tief = magma && vulkan === 'stromboli';
  // Sonst endet die Zeichnung mit Magma am Erdmantel, tiefere Beben zeigt die Ansicht ohne Magma.
  const nah = magma && !tief, alleN = drin.length; if (nah) drin = drin.filter(q => q.z <= mt);
  const max = Math.max(1, tief ? 300 : mt, ...drin.map(q => q.z)), s = schritt(max), unten = !tief && mt || Math.ceil(max / s - 1e-9) * s;
  const moho = MAGMA[vulkan].moho, kz = Math.min(1 / R, tief ? 1 / moho : 1.25 / unten), hoch = G.hoch / 1000;
  const T = z => (tief && z > moho ? moho * kz + (z - moho) / (unten - moho) * 1.1 : z * kz); // Tiefe in km im Bildmaß

  // Höhe an einer Stelle, bilinear aus dem Raster
  const hoehe = (x, y) => { const u = Math.max(0, Math.min(G.n - 1.001, (x / G.km + 1) / 2 * (G.n - 1))), v = Math.max(0, Math.min(G.n - 1.001, (1 - y / G.km) / 2 * (G.n - 1))), i = u | 0, j = v | 0, a = u - i, b = v - j, w = (p, q) => roh[q * G.n + p]; return (w(i, j) * (1 - a) * (1 - b) + w(i + 1, j) * a * (1 - b) + w(i, j + 1) * (1 - a) * b + w(i + 1, j + 1) * a * b) / 255 * hoch; };
  const N = 128, H = new Float32Array(N * N); let gipfel = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) gipfel = Math.max(gipfel, H[j * N + i] = hoehe((i / (N - 1) * 2 - 1) * R, (j / (N - 1) * 2 - 1) * R));
  const kh = Math.max(.13 / gipfel, Math.min(.42 / gipfel, 1 / R)), massstab = Math.abs(kh * R - 1) < .1 && Math.abs(kz * R - 1) < .1;
  const gel = new Float32Array(N * N * 6), ix = new Uint16Array((N - 1) * (N - 1) * 6), an = (i, j) => H[Math.max(0, Math.min(N - 1, j)) * N + Math.max(0, Math.min(N - 1, i))] * kh;
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++) { gel.set([i / (N - 1) * 2 - 1, j / (N - 1) * 2 - 1, an(i, j), (an(i - 1, j) - an(i + 1, j)) * N / 4, (an(i, j - 1) - an(i, j + 1)) * N / 4, 1], (j * N + i) * 6); if (i < N - 1 && j < N - 1) { const a = j * N + i; ix.set([a, a + 1, a + N, a + 1, a + N + 1, a + N], k); k += 6; } }
  // Vier Seitenwände bis zur Geländekante und der Boden. Gezeichnet werden nur die hinteren, vorn bleibt der Block offen.
  const W4 = [[0, -1], [1, 0], [0, 1], [-1, 0]], waende = new Float32Array(W4.flatMap(([a, b], s) => Array.from({ length: N }, (_, i) => { const u = i / (N - 1) * 2 - 1, x = a || u, y = b || u, h = an(Math.round((x + 1) / 2 * (N - 1)), Math.round((y + 1) / 2 * (N - 1))), w = x + y * 2.3; return [x, y, h, w, x, y, -T(unten), w]; }).flat()).concat([-1, -1, 1, -1, -1, 1, 1, 1].flatMap((x, i, l) => i % 2 ? [] : [x, l[i + 1], -T(unten), x + l[i + 1] * 2.3])));
  const top = drin.reduce((a, q) => (!a || q.p.v > a.p.v ? q : a), null), ordnung = [...drin.filter(q => q !== top), ...(top ? [top] : [])];
  const ort3 = q => [q.x / R, q.y / R, -T(q.z)], pkt = new Float32Array(ordnung.flatMap(q => [...ort3(q), q === top ? 46 : 5 + Math.max(0, q.p.v) * 4, q === top ? 2 : drin.length > 150 ? .6 : .85]));
  // Rahmen: Bodenquadrat, Kanten und je Tiefenmarke ein Ring
  const ring = z => { const e = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; return e.flatMap((a, i) => [...a, z, ...e[(i + 1) % 4], z]); }, B = -T(unten), marken = tief ? [5, 10, moho] : []; for (let z = s; z <= unten + 1e-9; z += s) marken.push(z);
  const lin = new Float32Array([...ring(B), ...ring(0), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(e => [...e, 0, ...e, B]), ...marken.filter(z => z < unten - 1e-6).flatMap(z => ring(-T(z))), ...(tief ? drin.filter(q => q !== top).flatMap(q => [...ort3(q).slice(0, 2), 0, ...ort3(q)]) : []), ...(top ? [...ort3(top).slice(0, 2), 0, ...ort3(top)] : [])]), fest = 24;
  const glut = magma ? MAGMA[vulkan].teile.map(t => { const d = koerper(t, R, kz); return { d, n: d.length / 7 }; }) : [];
  if (magma) for (const [a, o, strich] of schlote(vulkan)) { const oben = o == null ? hoehe(0, 0) * kh : -o * kz, d = rohr(-Math.min(a, unten) * kz, oben, .017, o != null && !MAGMA[vulkan].teile.some(t => o >= t.von), strich); glut.push({ d, n: d.length / 7 }); }
  if (magma) { const d = platte(-T(moho), -T(unten)); glut.push({ d, n: d.length / 7, offen: tief }); }
  if (form) { const d = ausMessung(form, R, kz); glut.push({ d, n: d.length / 7 }); }

  const box = h('div', 'raum'), c = h('canvas'), tip = h('div', 'tipp'), zurueck = h('button', 'heim', 'Zurücksetzen'), auf = h('button', 'auf', 'Groß öffnen'), osm = h('a', 'osm', '© OpenStreetMap-Mitwirkende'); tip.hidden = true; zurueck.hidden = true;
  Object.assign(osm, { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' });
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Drehbare 3D-Ansicht mit ${drin.length} Beben unter dem Gelände`);
  const schild = (t, x, y, z, k = '') => { const e = h('span', 'schild ' + k, t); box.append(e); return { e, p: [x, y, z] }; };
  box.append(c);
  const schilder = [schild('N', 0, 1.09, 0), schild('S', 0, -1.09, 0), schild('O', 1.09, 0, 0), schild('W', -1.09, 0, 0), schild(ort.name, 0, 0, hoehe(0, 0) * kh + .1, 'name')];
  if (top) schilder.push(schild(de(top.p.v), ...ort3(top), 'spitze'));
  const einzeln = magma ? MAGMA[vulkan].teile.filter(t => t.name) : []; for (const t of einzeln) schilder.push(schild(t.name, 0, 0, -t.bis * kz, 'glut'));
  if (magma && !einzeln.length) { const M = MAGMA[vulkan], t = M.teile.at(-1), [x, y] = form ? M.mess.mitte : [0, 0]; schilder.push(schild(M.name || 'Magma, geschätzt', x / R, y / R, -(form ? M.mess.oben ?? M.mess.bis : t.bis) * kz, form && M.mess.oben ? 'glut oben' : 'glut')); }
  if (magma) { const M = MAGMA[vulkan]; schilder.push(schild(`Erdmantel, ab etwa ${M.moho} km`, 0, 0, tief ? -T(60) : -(T(M.moho) + T(unten)) / 2, 'glut')); if (M.ohneForm) schilder.push(schild(M.ohneForm.name, 0, 0, -M.ohneForm.tief * kz, 'glut')); }
  const boden = (x, y) => { if (Math.max(Math.abs(x), Math.abs(y)) > .985) return null; if (hoehe(x * R, y * R) <= 0) return null;
    // Höhe genau auf den gezeichneten Geländedreiecken, sonst versinken Häuser an steilen Hängen
    const u = (x + 1) / 2 * (N - 1), v = (y + 1) / 2 * (N - 1), i = u | 0, j = v | 0, a = u - i, b = v - j, p = an(i + 1, j), q = an(i, j + 1); return a + b < 1 ? an(i, j) * (1 - a - b) + p * a + q * b : an(i + 1, j + 1) * (a + b - 1) + p * (1 - b) + q * (1 - a); };
  const staedte = ORTE[vulkan].orte.map(([name, la, lo, k, ab = 0]) => {
    const M = STADT[k], bit = Uint8Array.from(atob(M.d), c => c.charCodeAt(0)), x = (lo - ort.lon) * gx / R, y = (la - ort.lat) * gy / R, u0 = (M.w - ort.lon) * gx / R, v0 = (M.n - ort.lat) * gy / R, du = M.dx * gx / R, dv = M.dy * gy / R, K = .985;
    const bebaut = (p, q) => { const i = Math.floor((p - u0) / du), j = Math.floor((v0 - q) / dv), n = j * M.b + i; return i >= 0 && j >= 0 && i < M.b && j < M.h && Math.max(Math.abs(p), Math.abs(q)) < K && (bit[n >> 3] >> (7 - n % 8) & 1) === 1; };
    let n = 0; for (let j = 0; j < M.h; j++) for (let i = 0; i < M.b; i++) if (bebaut(u0 + (i + .5) * du, v0 - (j + .5) * dv)) n++;
    if (n * du * dv < .0004) return null; // liegt nicht im Ausschnitt
    const s = stadt(x, y, n * du * dv, [Math.max(-K, u0), Math.max(-K, v0 - M.h * dv), Math.min(K, u0 + M.b * du), Math.min(K, v0)], bebaut, boden), [sx, sy] = bebaut(x, y) ? [x, y] : s.mitte || [x, y];
    return { ...schild(name, sx, sy, hoehe(sx * R, sy * R) * kh, 'ort'), ...s, ab };
  }).filter(Boolean);
  const haeuser = new Float32Array(staedte.reduce((n, t) => n + t.d.length, 0)); staedte.reduce((n, t) => { haeuser.set(t.d, n); return n + t.d.length; }, 0);
  const tiefen = [0, ...marken].map(z => ({ ...schild(de(z, z % 1 ? 1 : 0) + ' km', 0, 0, -T(z), 'tiefe'), z: -T(z) }));
  box.append(tip, zurueck, auf, osm); let gross = false;
  const steil = { laach: .26, etna: .12 }[vulkan] || 0, klein = { yaw: -.42, pitch: .24 + steil, zoom: tief ? .9 : 1.06 }, hochkant = { yaw: -.42, pitch: .3 + steil, zoom: 1.22 }; /* Laacher See steiler, sonst verdeckt der Kraterrand das Wasser */ let start = klein; const b = blick[vulkan + (tief ? '-tief' : '')] ||= { ...klein };

  const gl = c.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true }); if (!gl) throw new Error('Dieses Gerät kann die 3D-Ansicht nicht darstellen.');
  vorige?.(); vorige = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  let X, bild = null, auswahl = null, geplant = 0, mvp;
  function aufbau() {
    const prog = ([v, f]) => { const p = gl.createProgram(); for (const [t, q] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const z = gl.createShader(t); gl.shaderSource(z, q); gl.compileShader(z); if (!gl.getShaderParameter(z, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(z)); gl.attachShader(p, z); } gl.linkProgram(p); return { p, a: n => gl.getAttribLocation(p, n), u: n => gl.getUniformLocation(p, n) }; };
    const puf = (d, t = gl.ARRAY_BUFFER) => { const z = gl.createBuffer(); gl.bindBuffer(t, z); gl.bufferData(t, d, gl.STATIC_DRAW); return z; };
    X = { gel: prog(GEL), pkt: prog(PKT), mag: prog(MAG), haus: prog(HAUS), bh: puf(haeuser), wan: prog(WAN), bw: puf(waende), lin: prog(LIN), bg: puf(gel), ig: puf(ix, gl.ELEMENT_ARRAY_BUFFER), bp: puf(pkt), bl: puf(lin), tex: gl.createTexture() };
    for (const g of glut) g.b = puf(g.d);
    textur();
  }
  function textur() {
    gl.bindTexture(gl.TEXTURE_2D, X.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    if (bild) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bild); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    if (bild) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, bild ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  const attr = (pr, n, g, schrittw, ab) => { const l = pr.a(n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, g, gl.FLOAT, false, schrittw * 4, ab * 4); return l; };
  // Höhe, auf die die Kamera schaut: die Mitte des Blocks, in der tiefen Ansicht beim Heranzoomen zunehmend die Kammern
  const blickhoehe = () => { const m = (gipfel * kh + B) / 2 - .1; if (!tief) return m; const t = Math.max(0, Math.min(1, (b.zoom - start.zoom) / 2)); return m + (-T(5) - m) * t * t * (3 - 2 * t); };
  function male() {
    geplant = 0; if (!box.isConnected || gl.isContextLost()) return;
    const w = c.clientWidth, hh = c.clientHeight, q = Math.min(devicePixelRatio || 1, 2); if (!w) return;
    if (c.width !== Math.round(w * q) || c.height !== Math.round(hh * q)) { c.width = Math.round(w * q); c.height = Math.round(hh * q); }
    const k = kamera(b.yaw, b.pitch, b.zoom, w / hh, blickhoehe()), mvpN = mvp = k.mvp;
    gl.viewport(0, 0, c.width, c.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);
    const frei = l => l.forEach(x => gl.disableVertexAttribArray(x));
    { gl.useProgram(X.wan.p); gl.bindBuffer(gl.ARRAY_BUFFER, X.bw); const lw = [attr(X.wan, 'p', 4, 4, 0)]; gl.uniformMatrix4fv(X.wan.u('m'), false, mvpN); gl.uniform1f(X.wan.u('tief'), T(tief ? moho : unten)); gl.uniform3fv(X.wan.u('c'), SCHICHT.flatMap(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255)));
      const a = k.auge, mz = blickhoehe(), ort = [a[0] * 5.2, a[1] * 5.2, mz + a[2] * 5.2]; if (ort[2] > B) gl.drawArrays(gl.TRIANGLE_STRIP, 4 * 2 * N, 4); W4.forEach(([x, y], s) => { if (x * ort[0] + y * ort[1] < 1) gl.drawArrays(gl.TRIANGLE_STRIP, s * 2 * N, 2 * N); }); frei(lw); }
    let l; const linien = () => { gl.useProgram(X.lin.p); gl.bindBuffer(gl.ARRAY_BUFFER, X.bl); l = [attr(X.lin, 'p', 3, 3, 0)]; gl.uniformMatrix4fv(X.lin.u('m'), false, mvpN);
    const n = lin.length / 3, spur = top ? 2 : 0; gl.uniform4f(X.lin.u('f'), .56, .61, .83, .5); gl.drawArrays(gl.LINES, 0, fest); gl.uniform4f(X.lin.u('f'), .56, .61, .83, .2); gl.drawArrays(gl.LINES, fest, n - fest - spur);
    if (spur) { gl.uniform4f(X.lin.u('f'), .91, .71, .47, .6); gl.drawArrays(gl.LINES, n - 2, 2); } frei(l); }; if (!tief) linien();
    if (magma) {
      gl.useProgram(X.mag.p); gl.uniformMatrix4fv(X.mag.u('m'), false, mvpN); gl.uniform3fv(X.mag.u('auge'), k.auge);
      // Licht kommt von links oben hinter der Kamera und dreht mit, dadurch bleibt die Wölbung aus jeder Richtung sichtbar
      const [ax, ay, az] = k.auge, q = Math.hypot(ax, ay) || 1, li = [ax * .55 + ay / q * .55, ay * .55 - ax / q * .55, az * .55 + .65], ll = Math.hypot(...li); gl.uniform3fv(X.mag.u('licht'), li.map(x => x / ll));
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      for (const g of glut) { gl.bindBuffer(gl.ARRAY_BUFFER, g.b); l = [attr(X.mag, 'p', 3, 7, 0), attr(X.mag, 'n', 3, 7, 3), attr(X.mag, 'k', 1, 7, 6)]; if (g.offen) { gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); } gl.drawArrays(gl.TRIANGLES, 0, g.n); gl.disable(gl.CULL_FACE); frei(l); }
      gl.disable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); if (tief) linien();
    }
    gl.useProgram(X.pkt.p); gl.bindBuffer(gl.ARRAY_BUFFER, X.bp); l = [attr(X.pkt, 'p', 4, 5, 0), attr(X.pkt, 'a', 1, 5, 4)]; gl.uniformMatrix4fv(X.pkt.u('m'), false, mvpN); gl.uniform1f(X.pkt.u('q'), q * 5.2 * Math.sqrt(b.zoom)); gl.drawArrays(gl.POINTS, 0, ordnung.length); frei(l);
    // Gelände zuletzt und durchscheinend: erst nur Tiefe, dann Farbe, damit sich Hänge nicht doppelt überlagern
    gl.useProgram(X.gel.p); gl.bindBuffer(gl.ARRAY_BUFFER, X.bg); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, X.ig); l = [attr(X.gel, 'p', 3, 6, 0), attr(X.gel, 'n', 3, 6, 3)]; gl.uniformMatrix4fv(X.gel.u('m'), false, mvpN); gl.uniform1f(X.gel.u('hz'), gipfel * kh); gl.uniform1f(X.gel.u('da'), bild ? 1 : 0); gl.uniform1f(X.gel.u('deck'), magma ? .56 : .62); gl.uniform1f(X.gel.u('seen'), vulkan === 'stromboli' ? 0 : 1);
    gl.bindTexture(gl.TEXTURE_2D, X.tex); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.colorMask(false, false, false, false); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0); gl.colorMask(true, true, true, true); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0); frei(l);
    if (haeuser.length) { gl.useProgram(X.haus.p); gl.bindBuffer(gl.ARRAY_BUFFER, X.bh); gl.uniformMatrix4fv(X.haus.u('m'), false, mvpN); l = [attr(X.haus, 'p', 3, 7, 0), attr(X.haus, 'n', 3, 7, 3), attr(X.haus, 'k', 1, 7, 6)]; gl.uniform1f(X.haus.u('o'), .72); gl.colorMask(false, false, false, false); gl.drawArrays(gl.TRIANGLES, 0, haeuser.length / 7); gl.colorMask(true, true, true, true); gl.drawArrays(gl.TRIANGLES, 0, haeuser.length / 7); frei(l); }
    // Beschriftung als HTML, bleibt dadurch beim Zoomen scharf
    const setze = (e, p) => { const [x, y] = aufBild(p); e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; };
    for (const t of schilder) setze(t.e, t.p);
    // Städtenamen weichen den übrigen Beschriftungen aus; ist kein Platz, bleiben nur die Häuser
    const belegt = schilder.map(t => { const [x, y] = aufBild(t.p), g = t.g ||= (m => [t.e.offsetWidth / 2, t.e.offsetHeight / 2, parseFloat(m.marginLeft) || 0, parseFloat(m.marginTop) || 0])(getComputedStyle(t.e)); return [x + g[2] - g[0], y + g[3] - g[1], x + g[2] + g[0], y + g[3] + g[1]]; });
    for (const t of staedte) {
      t.e.hidden = b.zoom < t.ab; if (t.e.hidden) continue; const [x, y] = aufBild(t.p), g = t.g ||= [t.e.offsetWidth, t.e.offsetHeight], [ox, oy, oz] = t.p, rand = [[t.weit, 0], [0, t.weit]].map(([c, d]) => aufBild([ox + c, oy + d, oz])).reduce((m, q) => [Math.max(m[0], Math.abs(q[0] - x)), Math.max(m[1], Math.abs(q[1] - y))], [0, 0]), dx = rand[0] + 4 + g[0] / 2, dy = rand[1] + 4 + g[1] / 2;
      const platz = [[0, -dy], [dx, 0], [-dx, 0], [0, dy]].map(([c, d]) => [x + c - g[0] / 2, y + d - g[1] / 2, x + c + g[0] / 2, y + d + g[1] / 2]).find(p => p[0] > 2 && p[2] < w - 2 && !belegt.some(q => p[0] < q[2] + 2 && p[2] > q[0] - 2 && p[1] < q[3] + 1 && p[3] > q[1] - 1));
      t.e.style.visibility = platz ? '' : 'hidden'; if (platz) { t.e.style.transform = `translate(${platz[0].toFixed(1)}px,${platz[1].toFixed(1)}px)`; belegt.push(platz); }
    }
    const ecke = [[-1, -1], [1, -1], [1, 1], [-1, 1]].reduce((a, e) => (aufBild([...e, B / 2])[0] < aufBild([...a, B / 2])[0] ? e : a)); for (const t of tiefen) { const [x, y] = aufBild([...ecke, t.z]); t.e.style.transform = `translate(${Math.max(3, x - 34).toFixed(1)}px,${y.toFixed(1)}px) translate(0,-50%)`; }
    if (auswahl) { const [x, y] = aufBild(ort3(auswahl)); tip.style.left = Math.max(4, Math.min(w - tip.offsetWidth - 4, x - tip.offsetWidth / 2)) + 'px'; tip.style.top = Math.max(4, y - tip.offsetHeight - 14) + 'px'; }
    zurueck.hidden = b.yaw === start.yaw && b.pitch === start.pitch && b.zoom === start.zoom;
  }
  const aufBild = ([x, y, z]) => { const v = i => mvp[i] * x + mvp[4 + i] * y + mvp[8 + i] * z + mvp[12 + i], w = v(3); return [(v(0) / w + 1) / 2 * c.clientWidth, (1 - v(1) / w) / 2 * c.clientHeight]; };
  const neu = () => { geplant ||= requestAnimationFrame(male); };

  // Ein Finger dreht (senkrecht wischen scrollt weiter die Seite), zwei Finger zoomen, kippen und drehen. Maus: ziehen und Rad.
  const F = new Map(); let weg = 0;
  const dreh = d => { b.yaw += d; }, kipp = d => { b.pitch = Math.max(.02, Math.min(1.5, b.pitch + d)); }, zoome = f => { b.zoom = Math.max(.6, Math.min(6, b.zoom * f)); };
  c.addEventListener('pointerdown', e => { if (!F.size) weg = 0; F.set(e.pointerId, [e.clientX, e.clientY]); if (e.pointerType === 'mouse') c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', e => {
    const a = F.get(e.pointerId); if (!a) return; const n = [e.clientX, e.clientY], dx = n[0] - a[0], dy = n[1] - a[1]; weg += Math.abs(dx) + Math.abs(dy);
    if (F.size === 1) { dreh(dx * .009); if (gross || e.pointerType === 'mouse') kipp(dy * .007); }
    else if (F.size === 2) { const o = [...F].find(([i]) => i !== e.pointerId)[1], v = [a[0] - o[0], a[1] - o[1]], w = [n[0] - o[0], n[1] - o[1]]; zoome(Math.hypot(...w) / Math.max(20, Math.hypot(...v))); let t = Math.atan2(w[1], w[0]) - Math.atan2(v[1], v[0]); if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; dreh(t); kipp(dy * .004); }
    F.set(e.pointerId, n); neu();
  });
  const ende = e => { if (F.delete(e.pointerId) && e.type === 'pointerup' && !F.size && weg < 8) gross ? waehle(e) : fenster(); };
  c.addEventListener('pointerup', ende); c.addEventListener('pointercancel', ende);
  for (const t of ['touchstart', 'touchmove']) c.addEventListener(t, e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  for (const t of ['gesturestart', 'gesturechange']) c.addEventListener(t, e => e.preventDefault());
  c.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoome(Math.exp(-e.deltaY * .01)); neu(); }, { passive: false });
  zurueck.addEventListener('click', () => { Object.assign(b, start); neu(); });
  // Dieselbe Ansicht wandert ins Fenster und beim Schließen zurück, Blickwinkel und Bild bleiben dadurch erhalten
  const wechsel = neuStart => { const unberuehrt = ['yaw', 'pitch', 'zoom'].every(k => b[k] === start[k]); start = neuStart; if (unberuehrt) Object.assign(b, start); };
  function fenster() {
    const d = document.getElementById('raumfenster'), platz = box.parentNode, zu = h('button', 'kreuz'), kopf = h('div', 'blattkopf'); if (d.open) return;
    zu.setAttribute('aria-label', 'Schließen'); zu.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    zu.addEventListener('click', () => d.close()); kopf.append(h('b', '', ort.name), zu); gross = true; F.clear(); d.replaceChildren(kopf, box, h('p', 'quelle', 'Ein Finger dreht und kippt, zwei Finger zoomen. Beben antippen für Details.'));
    d.addEventListener('close', () => { gross = false; wechsel(klein); auswahl = null; tip.hidden = true; F.clear(); platz.append(box); d.replaceChildren(); neu(); }, { once: true });
    d.showModal(); if (d.clientHeight > d.clientWidth) wechsel(hochkant); neu();
  }
  auf.addEventListener('click', fenster);
  function waehle(e) {
    const r = c.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top; let d = 24 ** 2; auswahl = null;
    for (const q of drin) { const [x, y] = aufBild(ort3(q)), k = (x - mx) ** 2 + (y - my) ** 2; if (k < d) { d = k; auswahl = q; } }
    tip.hidden = !auswahl; if (auswahl) tip.replaceChildren(h('b', '', `Magnitude ${de(auswahl.p.v)}`), `${lang(auswahl.p.t)} · ${de(auswahl.p.tiefe)} km tief`); neu();
  }
  c.addEventListener('webglcontextlost', e => e.preventDefault()); c.addEventListener('webglcontextrestored', () => { aufbau(); neu(); });
  aufbau(); new ResizeObserver(neu).observe(c);
  kartenbild(ort, R, gx, gy).then(x => { bild = x; if (!gl.isContextLost()) { textur(); neu(); } }).catch(() => {});
  return { box, ausserhalb, ohneOrt: punkte.length - P.length, tiefer: nah ? alleN - drin.length : 0, massstab };
}

/** Setzt die Kartenkacheln für den Ausschnitt zu einem Bild zusammen. */
async function kartenbild(ort, R, gx, gy) {
  const welt = (la, lo) => [(lo + 180) / 360, (1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2], a = welt(ort.lat + R / gy, ort.lon - R / gx), b = welt(ort.lat - R / gy, ort.lon + R / gx);
  const z = Math.min(16, Math.floor(Math.log2(1024 / 256 / (b[0] - a[0])) + .35)), n = 2 ** z, c = document.createElement('canvas'), x = c.getContext('2d'), jobs = []; c.width = c.height = 1024;
  x.fillStyle = '#fff'; x.fillRect(0, 0, 1024, 1024); const sx = 1024 / (b[0] - a[0]), sy = 1024 / (b[1] - a[1]);
  for (let i = Math.floor(a[0] * n); i < b[0] * n; i++) for (let j = Math.floor(a[1] * n); j < b[1] * n; j++) jobs.push(new Promise(ok => { const m = new Image(); m.crossOrigin = 'anonymous'; m.onload = () => { x.drawImage(m, (i / n - a[0]) * sx, (j / n - a[1]) * sy, sx / n + .5, sy / n + .5); ok(); }; m.onerror = ok; m.src = `https://tile.openstreetmap.org/${z}/${i}/${j}.png`; }));
  await Promise.all(jobs); return c;
}
