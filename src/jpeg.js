// Bewertet Wärmebilder. Es wird nur der Gleichanteil jedes 8×8-Blocks dekodiert,
// also ein Bild in 1/8-Größe. Das spart fast die gesamte Rechenzeit.

const ZZ = 64;

export function decodeThumb(u8) {
  let p = 2, frame = null, ri = 0;
  const qt = [], hdc = [], hac = [];
  while (p < u8.length) {
    if (u8[p] !== 0xff) { p++; continue; }
    const m = u8[p + 1];
    if (m === 0xff) { p++; continue; }
    const len = (u8[p + 2] << 8) | u8[p + 3], s = p + 4, e = p + 2 + len;
    if (m === 0xdb) {
      for (let q = s; q < e;) { const pq = u8[q] >> 4, id = u8[q] & 15; qt[id] = pq ? (u8[q + 1] << 8) | u8[q + 2] : u8[q + 1]; q += 1 + ZZ * (pq + 1); }
    } else if (m === 0xc4) {
      for (let q = s; q < e;) {
        const cls = u8[q] >> 4, id = u8[q] & 15; let n = 0;
        for (let i = 1; i <= 16; i++) n += u8[q + i];
        (cls ? hac : hdc)[id] = huff(u8, q + 1, q + 17); q += 17 + n;
      }
    } else if (m === 0xc0 || m === 0xc1) {
      frame = { h: (u8[s + 1] << 8) | u8[s + 2], w: (u8[s + 3] << 8) | u8[s + 4], c: [] };
      for (let i = 0; i < u8[s + 5]; i++) { const o = s + 6 + 3 * i; frame.c.push({ id: u8[o], H: u8[o + 1] >> 4, V: u8[o + 1] & 15, q: u8[o + 2], pred: 0 }); }
    } else if (m === 0xc2) throw new Error('progressives JPEG nicht unterstützt');
    else if (m === 0xdd) ri = (u8[s] << 8) | u8[s + 1];
    else if (m === 0xda) {
      for (let i = 0; i < u8[s]; i++) { const c = frame.c.find(c => c.id === u8[s + 1 + 2 * i]); c.dc = hdc[u8[s + 2 + 2 * i] >> 4]; c.ac = hac[u8[s + 2 + 2 * i] & 15]; }
      return scan(u8, e, frame, qt, ri);
    }
    p = e;
  }
  throw new Error('kein Bildinhalt');
}

function huff(u8, counts, vals) { // 16-Bit-Nachschlagetabelle: (Wert<<8)|Länge
  const t = new Uint16Array(65536); let code = 0, k = vals;
  for (let l = 1; l <= 16; l++) {
    for (let i = 0; i < u8[counts + l - 1]; i++) { t.fill((u8[k++] << 8) | l, code << (16 - l), (code + 1) << (16 - l)); code++; }
    code <<= 1;
  }
  return t;
}

function scan(u8, p, f, qt, ri) {
  const Hm = Math.max(...f.c.map(c => c.H)), Vm = Math.max(...f.c.map(c => c.V));
  const mx = Math.ceil(f.w / (8 * Hm)), my = Math.ceil(f.h / (8 * Vm));
  for (const c of f.c) { c.w = mx * c.H; c.d = new Float32Array(c.w * my * c.V); }
  let acc = 0, bits = 0;
  const fill = () => {
    while (bits <= 16) {
      let b = p < u8.length ? u8[p] : 0;
      if (b === 0xff) { if (u8[p + 1] === 0) p += 2; else b = 0; } else p++;
      acc = ((acc << 8) | b) & 0xffffff | 0; bits += 8;
    }
  };
  const peek = () => (acc >>> (bits - 16)) & 0xffff;
  const get = n => { if (!n) return 0; fill(); const v = (acc >>> (bits - n)) & ((1 << n) - 1); bits -= n; return v; };
  let count = 0;
  for (let y = 0; y < my; y++) for (let x = 0; x < mx; x++) {
    if (ri && count && count % ri === 0) {
      bits = acc = 0;
      while (p < u8.length && !(u8[p] === 0xff && u8[p + 1] >= 0xd0 && u8[p + 1] <= 0xd7)) p++;
      p += 2; for (const c of f.c) c.pred = 0;
    }
    count++;
    for (const c of f.c) for (let v = 0; v < c.V; v++) for (let h = 0; h < c.H; h++) {
      fill(); let e = c.dc[peek()]; bits -= e & 255;
      const n = e >> 8;
      if (n) { const d = get(n); c.pred += d < 1 << (n - 1) ? d - (1 << n) + 1 : d; }
      c.d[(y * c.V + v) * c.w + x * c.H + h] = c.pred * qt[c.q] / 8 + 128;
      for (let k = 1; k < 64; k++) {
        fill(); e = c.ac[peek()]; bits -= e & 255;
        const rs = e >> 8, sz = rs & 15;
        if (sz) { k += rs >> 4; fill(); bits -= sz; } else if (rs === 0xf0) k += 15; else break;
      }
    }
  }
  return { w: Math.floor(f.w / 8), h: Math.floor(f.h / 8), Hm, Vm, c: f.c };
}

/** Anteil heißer Bildpunkte (gelb, rot, weiß) in Promille, ohne die Textzeile unten. */
export function heatScore(u8) {
  const t = decodeThumb(u8), [Y, B, R] = t.c;
  const rows = Math.floor(t.h * 0.9); let hot = 0;
  for (let y = 0; y < rows; y++) for (let x = 0; x < t.w; x++) {
    const l = Y.d[Math.floor(y * Y.V / t.Vm) * Y.w + Math.floor(x * Y.H / t.Hm)];
    const i = Math.floor(y * R.V / t.Vm) * R.w + Math.floor(x * R.H / t.Hm);
    const cr = R.d[i] - 128, cb = B.d[i] - 128;
    const r = l + 1.402 * cr, g = l - 0.344 * cb - 0.714 * cr;
    if (r > 190 && g > 60) hot += g > 180 ? 2 : 1; // weißglühend zählt doppelt
  }
  return Math.round(hot / (rows * t.w) * 1e5) / 100;
}

/** Bildklarheit 0–1 (Streuung der Helligkeit). Nacht- und Nebelbilder liegen nahe 0. */
export function detailScore(u8) {
  const Y = decodeThumb(u8).c[0], n = Math.floor(Y.d.length * 0.85);
  let a = 0, b = 0;
  for (let i = 0; i < n; i++) { a += Y.d[i]; b += Y.d[i] * Y.d[i]; }
  a /= n;
  return a < 40 ? 0 : Math.round(Math.min(1, Math.sqrt(Math.max(0, b / n - a * a)) / 100) * 100) / 100;
}
