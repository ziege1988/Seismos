// Liest miniSEED-Rohsignale (Steim1/2) und berechnet daraus die Tremorstärke.

/** @returns {{rate:number, samples:Float64Array}} */
export function decodeMseed(buf) {
  const dv = new DataView(buf);
  const parts = [];
  let total = 0, rate = 0, off = 0;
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
      const s = steim(dv, off + dataOff, off + len, n, enc === 11);
      parts.push(s);
      total += s.length;
    }
    off += len;
  }
  const samples = new Float64Array(total);
  let p = 0;
  for (const s of parts) { samples.set(s, p); p += s.length; }
  return { rate, samples };
}

function steim(dv, start, end, n, two) {
  const out = new Int32Array(n);
  const first = dv.getInt32(start + 4);
  let i = 0, x = first;
  const put = d => { if (i < n) { x = i === 0 ? first : (x + d) | 0; out[i++] = x; } };
  for (let f = start; f + 64 <= end && i < n; f += 64) {
    const ctl = dv.getUint32(f);
    for (let w = 1; w < 16; w++) {
      if (f === start && w < 3) continue;
      const c = (ctl >>> (30 - 2 * w)) & 3;
      if (!c) continue;
      const v = dv.getInt32(f + 4 * w);
      if (c === 1) { put(v >> 24); put((v << 8) >> 24); put((v << 16) >> 24); put((v << 24) >> 24); continue; }
      if (!two) { if (c === 2) { put(v >> 16); put((v << 16) >> 16); } else put(v); continue; }
      const d = v >>> 30;
      if (c === 2) {
        if (d === 1) put((v << 2) >> 2);
        else if (d === 2) for (let k = 0; k < 2; k++) put((v << (2 + 15 * k)) >> 17);
        else for (let k = 0; k < 3; k++) put((v << (2 + 10 * k)) >> 22);
      } else if (d === 0) for (let k = 0; k < 5; k++) put((v << (2 + 6 * k)) >> 26);
      else if (d === 1) for (let k = 0; k < 6; k++) put((v << (2 + 5 * k)) >> 27);
      else for (let k = 0; k < 7; k++) put((v << (4 + 4 * k)) >> 28);
    }
  }
  return i === n ? out : out.subarray(0, i);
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
