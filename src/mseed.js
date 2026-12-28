// Liest miniSEED-Rohsignale (Steim1/2) und berechnet daraus die Tremorstärke.

/** `teiler` mittelt je n Messwerte gleich beim Lesen. Das spart beim Filtern fast die ganze Rechenzeit.
 *  @returns {{rate:number, samples:Float64Array}} */
export function decodeMseed(buf, teiler = 1) {
  const dv = new DataView(buf);
  let z = null, rate = 0, off = 0;
  while (off + 64 <= buf.byteLength) {
    const n = dv.getUint16(off + 30);
    const rf = dv.getInt16(off + 32), rm = dv.getInt16(off + 34);
    const dataOff = dv.getUint16(off + 44);
    let bo = dv.getUint16(off + 46), enc = 11, len = 512;
    while (bo) {
      if (dv.getUint16(off + bo) === 1000) {
        enc = dv.getUint8(off + bo + 4);
        len = 1 << dv.getUint8(off + bo + 6);
      }
      const next = dv.getUint16(off + bo + 2);
      if (next <= bo) break;
      bo = next;
    }
    if (off + len > buf.byteLength) break;
    if (n && dataOff) {
      if (enc !== 10 && enc !== 11) throw new Error('miniSEED-Kodierung ' + enc + ' nicht unterstützt');
      const r = (rf > 0 ? rf : -1 / rf) * (rm > 0 ? rm : rm < 0 ? -1 / rm : 1);
      rate ||= r;
      z ||= { out: new Float64Array(Math.ceil(buf.byteLength * 7 / 4 / teiler)), j: 0, s: 0, c: 0, n: teiler };
      steim(dv, off + dataOff, off + len, n, enc === 11, z);
    }
    off += len;
  }
  return { rate: rate / teiler, samples: z ? z.out.subarray(0, z.j) : new Float64Array(0) };
}

// Steim2: Bitbreite und Anzahl der Differenzen je Kennung (c, d)
const BREITE = [[], [], [0, 30, 15, 10], [6, 5, 4, 0]], ANZAHL = [[], [], [0, 1, 2, 3], [5, 6, 7, 0]];
function steim(dv, start, end, n, two, z) {
  const out = z.out, t = z.n;
  let x = dv.getInt32(start + 4), i = 0, s = z.s, c = z.c, j = z.j;
  for (let f = start; f + 64 <= end && i < n; f += 64) {
    const ctl = dv.getUint32(f);
    for (let w = f === start ? 3 : 1; w < 16; w++) {
      const k = (ctl >>> (30 - 2 * w)) & 3;
      if (!k) continue;
      const v = dv.getInt32(f + 4 * w);
      let b, m;
      if (k === 1) { b = 8; m = 4; } else if (!two) { b = k === 2 ? 16 : 32; m = k === 2 ? 2 : 1; } else { b = BREITE[k][v >>> 30]; m = ANZAHL[k][v >>> 30]; }
      const r = 32 - b;
      for (let q = m - 1; q >= 0 && i < n; q--, i++) {
        if (i) x = (x + ((v << (r - b * q)) >> r)) | 0; // die erste Differenz gehört zum vorigen Block
        s += x;
        if (++c === t) { out[j++] = s / t; s = 0; c = 0; }
      }
    }
  }
  z.s = s; z.c = c; z.j = j;
}

function biquad(x, fs, f0, high) {
  const w = 2 * Math.PI * f0 / fs, c = Math.cos(w), a = Math.sin(w) / Math.SQRT2;
  const a0 = 1 + a, b1 = (high ? -(1 + c) : 1 - c) / a0, b0 = Math.abs(b1) / 2;
  const a1 = -2 * c / a0, a2 = (1 - a) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i], y = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y;
  }
}

/** Tremorstärke in µm/s: Bandpass 0,5–5 Hz, Median der 10-Sekunden-Effektivwerte.
 *  Der Median blendet kurze Stöße (Beben, Einzelexplosionen) aus. */
export function tremorRms({ rate, samples }, scale) {
  const need = 60 * rate;
  if (!rate || samples.length < need) return null;
  let m = 0;
  for (let i = 0; i < samples.length; i++) m += samples[i];
  m /= samples.length;
  for (let i = 0; i < samples.length; i++) samples[i] -= m;
  biquad(samples, rate, 0.5, true);
  biquad(samples, rate, 5, false);
  const w = Math.round(10 * rate), r = [];
  for (let i = w; i + w <= samples.length; i += w) { // erstes Fenster = Einschwingen
    let s = 0;
    for (let k = i; k < i + w; k++) s += samples[k] * samples[k];
    r.push(Math.sqrt(s / w));
  }
  r.sort((a, b) => a - b);
  const v = r[r.length >> 1] / scale * 1e6;
  return v > 0 ? v : null;
}
