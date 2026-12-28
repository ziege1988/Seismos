// 3D-Ansicht: Gelände mit Kartenbild, darunter Beben und vermutete Magmaspeicher. Reines WebGL, ohne Bibliothek.
import { lang, schritt } from '/chart.js';
import { MAGMA, magmaTiefe } from '/magma.js';
const de = (n, d = 1) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const h = (n, c, t) => { const e = document.createElement(n); if (c) e.className = c; if (t != null) e.textContent = t; return e; };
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
`precision mediump float; varying vec3 vn; varying vec2 uv; varying float vh; uniform sampler2D karte; uniform float da, deck;
void main(){ float l=.5+.6*max(0.,dot(normalize(vn),normalize(vec3(-.55,.45,.7)))); float k=1.-dot(texture2D(karte,uv).rgb,vec3(.333));
 vec3 land=mix(vec3(.25,.20,.36),vec3(.78,.50,.38),clamp(vh,0.,1.)); vec3 c=land*l; c=mix(c,vec3(.86,.85,.95),da*smoothstep(.12,.75,k)*.75);
 if(vh<.0005) c=mix(vec3(.20,.36,.62),vec3(.6,.7,.9),da*smoothstep(.35,.8,k)*.5); gl_FragColor=vec4(c*deck,deck); }`];
const PKT = [`attribute vec4 p; attribute float a; uniform mat4 m; uniform float q; varying float va; void main(){ gl_Position=m*vec4(p.xyz,1.); gl_PointSize=p.w*q/gl_Position.w; va=a; }`,
`precision mediump float; varying float va; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard;
 if(va>1.5){ float g=pow(1.-r,1.6); vec4 c=vec4(vec3(.93,.54,.30)*g*.95,g*.95); if(r<.24) c=vec4(.96,.80,.57,1.); gl_FragColor=c; }
 else { vec3 c=mix(vec3(.84,.86,1.),vec3(.07,.09,.2),smoothstep(.72,.95,r)); float o=va*(1.-smoothstep(.92,1.,r)); gl_FragColor=vec4(c*o,o); } }`];
const MAG = [`attribute vec3 p; uniform mat4 m; uniform vec3 o, g; varying vec3 vn; varying float x; uniform float rand; void main(){ vec3 w=o+p*g; x=max(abs(w.x),abs(w.y)); gl_Position=m*vec4(w,1.); vn=normalize(p/g); }`,
`precision mediump float; varying vec3 vn; varying float x; uniform vec3 auge; void main(){ if(x>1.) discard; float f=1.-abs(dot(normalize(vn),auge)); float a=.16+.42*f*f; gl_FragColor=vec4(vec3(.95,.42,.20)*a,a*.75); }`];
const LIN = [`attribute vec3 p; uniform mat4 m; void main(){ gl_Position=m*vec4(p,1.); }`, `precision mediump float; uniform vec4 f; void main(){ gl_FragColor=vec4(f.rgb*f.a,f.a); }`];

/** @param o {vulkan, punkte, ort:{lat,lon,name}, km, magma:boolean} */
export async function raumkarte({ vulkan, punkte, ort, km, magma }) {
  const { default: G } = await import(`/gelaende/${vulkan}.js`), roh = Uint8Array.from(atob(G.daten), c => c.charCodeAt(0));
  const gy = 111.2, gx = gy * Math.cos(ort.lat * Math.PI / 180);
  const P = punkte.filter(p => p.lat != null && p.lon != null && p.tiefe != null).map(p => ({ p, x: (p.lon - ort.lon) * gx, y: (p.lat - ort.lat) * gy, z: Math.max(0, p.tiefe) }));
  const weit = P.map(q => Math.max(Math.abs(q.x), Math.abs(q.y))).sort((a, b) => a - b), R = Math.min(G.km, Math.max(km / 2, (weit[Math.ceil(weit.length * .95) - 1] || 0) * 1.1));
  let drin = P.filter(q => Math.max(Math.abs(q.x), Math.abs(q.y)) <= R); const ausserhalb = P.length - drin.length, mt = magma ? magmaTiefe(vulkan) : 0;
  // Beben weit unter dem Vulkan würden den Magmaspeicher unsichtbar klein machen.
  const nah = magma && Math.max(0, ...drin.map(q => q.z)) > 6 * mt, alleN = drin.length; if (nah) drin = drin.filter(q => q.z <= mt);
  const max = Math.max(1, mt, ...drin.map(q => q.z)), s = schritt(max), unten = Math.ceil(max / s - 1e-9) * s;
  const kz = Math.min(1 / R, 1.25 / unten), hoch = G.hoch / 1000;

  // Höhe an einer Stelle, bilinear aus dem Raster
  const hoehe = (x, y) => { const u = Math.max(0, Math.min(G.n - 1.001, (x / G.km + 1) / 2 * (G.n - 1))), v = Math.max(0, Math.min(G.n - 1.001, (1 - y / G.km) / 2 * (G.n - 1))), i = u | 0, j = v | 0, a = u - i, b = v - j, w = (p, q) => roh[q * G.n + p]; return (w(i, j) * (1 - a) * (1 - b) + w(i + 1, j) * a * (1 - b) + w(i, j + 1) * (1 - a) * b + w(i + 1, j + 1) * a * b) / 255 * hoch; };
  const N = 128, H = new Float32Array(N * N); let gipfel = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) gipfel = Math.max(gipfel, H[j * N + i] = hoehe((i / (N - 1) * 2 - 1) * R, (j / (N - 1) * 2 - 1) * R));
  const kh = Math.max(.13 / gipfel, Math.min(.42 / gipfel, 1 / R)), massstab = Math.abs(kh * R - 1) < .1 && Math.abs(kz * R - 1) < .1;
  const gel = new Float32Array(N * N * 6), ix = new Uint16Array((N - 1) * (N - 1) * 6), an = (i, j) => H[Math.max(0, Math.min(N - 1, j)) * N + Math.max(0, Math.min(N - 1, i))] * kh;
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++) { gel.set([i / (N - 1) * 2 - 1, j / (N - 1) * 2 - 1, an(i, j), (an(i - 1, j) - an(i + 1, j)) * N / 4, (an(i, j - 1) - an(i, j + 1)) * N / 4, 1], (j * N + i) * 6); if (i < N - 1 && j < N - 1) { const a = j * N + i; ix.set([a, a + 1, a + N, a + 1, a + N + 1, a + N], k); k += 6; } }
  const top = drin.reduce((a, q) => (!a || q.p.v > a.p.v ? q : a), null), ordnung = [...drin.filter(q => q !== top), ...(top ? [top] : [])];
  const ort3 = q => [q.x / R, q.y / R, -q.z * kz], pkt = new Float32Array(ordnung.flatMap(q => [...ort3(q), q === top ? 46 : 5 + Math.max(0, q.p.v) * 4, q === top ? 2 : drin.length > 150 ? .6 : .85]));
  // Rahmen: Bodenquadrat, Kanten und je Tiefenmarke ein Ring
  const ring = z => { const e = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; return e.flatMap((a, i) => [...a, z, ...e[(i + 1) % 4], z]); }, B = -unten * kz, marken = []; for (let z = s; z <= unten + 1e-9; z += s) marken.push(z);
  const lin = new Float32Array([...ring(B), ...ring(0), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(e => [...e, 0, ...e, B]), ...marken.slice(0, -1).flatMap(z => ring(-z * kz)), ...(top ? [...ort3(top).slice(0, 2), 0, ...ort3(top)] : [])]), fest = 24;
  const kugel = [], kix = []; for (let j = 0; j <= 24; j++) for (let i = 0; i <= 40; i++) { const t = j / 24 * Math.PI, f = i / 40 * 2 * Math.PI; kugel.push(Math.sin(t) * Math.cos(f), Math.sin(t) * Math.sin(f), Math.cos(t)); if (j < 24 && i < 40) { const a = j * 41 + i; kix.push(a, a + 1, a + 41, a + 1, a + 42, a + 41); } }

  const box = h('div', 'raum'), c = h('canvas'), tip = h('div', 'tipp'), zurueck = h('button', 'heim', 'Zurücksetzen'), osm = h('a', 'osm', '© OpenStreetMap-Mitwirkende'); tip.hidden = true; zurueck.hidden = true;
  Object.assign(osm, { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' });
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Drehbare 3D-Ansicht mit ${drin.length} Beben unter dem Gelände`);
  const schild = (t, x, y, z, k = '') => { const e = h('span', 'schild ' + k, t); box.append(e); return { e, p: [x, y, z] }; };
  box.append(c);
  const schilder = [schild('N', 0, 1.09, 0), schild('S', 0, -1.09, 0), schild('O', 1.09, 0, 0), schild('W', -1.09, 0, 0), schild(ort.name, 0, 0, hoehe(0, 0) * kh + .1, 'name')];
  if (top) schilder.push(schild(de(top.p.v), ...ort3(top), 'spitze'));
  if (magma) { const t = MAGMA[vulkan].teile.at(-1); schilder.push(schild('Magma, geschätzt', 0, 0, -t.bis * kz, 'glut')); }
  const tiefen = [0, ...marken].map(z => ({ ...schild(de(z, z % 1 ? 1 : 0) + ' km', 0, 0, -z * kz, 'tiefe'), z: -z * kz }));
  box.append(tip, zurueck, osm);
  const start = { yaw: -.55, pitch: .42, zoom: 1 }, b = blick[vulkan] ||= { ...start };

  const gl = c.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true }); if (!gl) throw new Error('Dieses Gerät kann die 3D-Ansicht nicht darstellen.');
  vorige?.(); vorige = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  let X, bild = null, auswahl = null, geplant = 0, mvp;
  function aufbau() {
    const prog = ([v, f]) => { const p = gl.createProgram(); for (const [t, q] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const z = gl.createShader(t); gl.shaderSource(z, q); gl.compileShader(z); if (!gl.getShaderParameter(z, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(z)); gl.attachShader(p, z); } gl.linkProgram(p); return { p, a: n => gl.getAttribLocation(p, n), u: n => gl.getUniformLocation(p, n) }; };
    const puf = (d, t = gl.ARRAY_BUFFER) => { const z = gl.createBuffer(); gl.bindBuffer(t, z); gl.bufferData(t, d, gl.STATIC_DRAW); return z; };
    X = { gel: prog(GEL), pkt: prog(PKT), mag: prog(MAG), lin: prog(LIN), bg: puf(gel), ig: puf(ix, gl.ELEMENT_ARRAY_BUFFER), bp: puf(pkt), bl: puf(lin), bk: puf(new Float32Array(kugel)), ik: puf(new Uint16Array(kix), gl.ELEMENT_ARRAY_BUFFER), tex: gl.createTexture() };
    textur();
  }
  function textur() {
    gl.bindTexture(gl.TEXTURE_2D, X.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    if (bild) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bild); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    if (bild) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, bild ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  const attr = (pr, n, g, schrittw, ab) => { const l = pr.a(n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, g, gl.FLOAT, false, schrittw * 4, ab * 4); return l; };
  function male() {
    geplant = 0; if (!box.isConnected || gl.isContextLost()) return;
    const w = c.clientWidth, hh = c.clientHeight, q = Math.min(devicePixelRatio || 1, 2.5); if (!w) return;
    if (c.width !== Math.round(w * q)) { c.width = Math.round(w * q); c.height = Math.round(hh * q); }
    const k = kamera(b.yaw, b.pitch, b.zoom, w / hh, (gipfel * kh + B) / 2 - .1), mvpN = mvp = k.mvp;
    gl.viewport(0, 0, c.width, c.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);
    const frei = l => l.forEach(x => gl.disableVertexAttribArray(x));
    gl.useProgram(X.lin.p); gl.bindBuffer(gl.ARRAY_BUFFER, X.bl); let l = [attr(X.lin, 'p', 3, 3, 0)]; gl.uniformMatrix4fv(X.lin.u('m'), false, mvpN);
    const n = lin.length / 3, spur = top ? 2 : 0; gl.uniform4f(X.lin.u('f'), .56, .61, .83, .5); gl.drawArrays(gl.LINES, 0, fest); gl.uniform4f(X.lin.u('f'), .56, .61, .83, .2); gl.drawArrays(gl.LINES, fest, n - fest - spur);
    if (spur) { gl.uniform4f(X.lin.u('f'), .91, .71, .47, .6); gl.drawArrays(gl.LINES, n - 2, 2); } frei(l);
    if (magma) {
      gl.useProgram(X.mag.p); gl.bindBuffer(gl.ARRAY_BUFFER, X.bk); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, X.ik); l = [attr(X.mag, 'p', 3, 3, 0)]; gl.uniformMatrix4fv(X.mag.u('m'), false, mvpN); gl.uniform3fv(X.mag.u('auge'), k.auge);
      for (const t of MAGMA[vulkan].teile) { gl.uniform3f(X.mag.u('o'), 0, 0, -(t.von + t.bis) / 2 * kz); gl.uniform3f(X.mag.u('g'), t.r / R, t.r / R, (t.bis - t.von) / 2 * kz); gl.drawElements(gl.TRIANGLES, kix.length, gl.UNSIGNED_SHORT, 0); } frei(l);
    }
    gl.useProgram(X.pkt.p); gl.bindBuffer(gl.ARRAY_BUFFER, X.bp); l = [attr(X.pkt, 'p', 4, 5, 0), attr(X.pkt, 'a', 1, 5, 4)]; gl.uniformMatrix4fv(X.pkt.u('m'), false, mvpN); gl.uniform1f(X.pkt.u('q'), q * 5.2 * Math.sqrt(b.zoom)); gl.drawArrays(gl.POINTS, 0, ordnung.length); frei(l);
    // Gelände zuletzt und durchscheinend: erst nur Tiefe, dann Farbe, damit sich Hänge nicht doppelt überlagern
    gl.useProgram(X.gel.p); gl.bindBuffer(gl.ARRAY_BUFFER, X.bg); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, X.ig); l = [attr(X.gel, 'p', 3, 6, 0), attr(X.gel, 'n', 3, 6, 3)]; gl.uniformMatrix4fv(X.gel.u('m'), false, mvpN); gl.uniform1f(X.gel.u('hz'), gipfel * kh); gl.uniform1f(X.gel.u('da'), bild ? 1 : 0); gl.uniform1f(X.gel.u('deck'), .62);
    gl.bindTexture(gl.TEXTURE_2D, X.tex); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.colorMask(false, false, false, false); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0); gl.colorMask(true, true, true, true); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0); frei(l);
    // Beschriftung als HTML, bleibt dadurch beim Zoomen scharf
    const setze = (e, p) => { const [x, y] = aufBild(p); e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; };
    for (const t of schilder) setze(t.e, t.p);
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
    if (F.size === 1) { dreh(dx * .009); if (e.pointerType === 'mouse') kipp(dy * .007); }
    else if (F.size === 2) { const o = [...F].find(([i]) => i !== e.pointerId)[1], v = [a[0] - o[0], a[1] - o[1]], w = [n[0] - o[0], n[1] - o[1]]; zoome(Math.hypot(...w) / Math.max(20, Math.hypot(...v))); let t = Math.atan2(w[1], w[0]) - Math.atan2(v[1], v[0]); if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; dreh(t); kipp(dy * .004); }
    F.set(e.pointerId, n); neu();
  });
  const ende = e => { if (F.delete(e.pointerId) && e.type === 'pointerup' && !F.size && weg < 8) waehle(e); };
  c.addEventListener('pointerup', ende); c.addEventListener('pointercancel', ende);
  for (const t of ['touchstart', 'touchmove']) c.addEventListener(t, e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  for (const t of ['gesturestart', 'gesturechange']) c.addEventListener(t, e => e.preventDefault());
  c.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoome(Math.exp(-e.deltaY * .01)); neu(); }, { passive: false });
  zurueck.addEventListener('click', () => { Object.assign(b, start); neu(); });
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
