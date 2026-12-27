// Kleiner Textleser für die INGV-Bulletins (Google-Docs-PDF, Schrift mit ToUnicode-Tabelle).
// Er springt über die Querverweistabelle direkt zu den benötigten Objekten.

const dec = new TextDecoder('latin1');

export async function pdfPageText(buf, pageIndex) {
  const u8 = new Uint8Array(buf);
  const tail = dec.decode(u8.subarray(-1500));
  let xr = +(/startxref\s+(\d+)/.exec(tail) || [])[1];
  const root = +(/\/Root (\d+) 0 R/.exec(tail) || [])[1];
  if (!xr || !root) throw new Error('PDF-Aufbau unbekannt');
  const head = dec.decode(u8.subarray(xr, xr + 60));
  const h = /^xref\s+0 (\d+)\s+/.exec(head);
  if (!h) throw new Error('PDF-Querverweise unbekannt');
  xr += h[0].length;
  const off = n => +dec.decode(u8.subarray(xr + 20 * n, xr + 20 * n + 10));
  const dict = (n, size = 4000) => { const s = dec.decode(u8.subarray(off(n), off(n) + size)); const i = s.search(/endobj|stream\r?\n/); return i < 0 ? s : s.slice(0, i); };
  const stream = async n => {
    const s = dict(n), len = +(/\/Length (\d+)/.exec(s) || [])[1], o = off(n) + s.length + (u8[off(n) + s.length + 6] === 13 ? 8 : 7);
    const raw = u8.subarray(o, o + len);
    if (!/FlateDecode/.test(s)) return dec.decode(raw);
    return dec.decode(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  };
  const pages = [];
  const walk = n => { const d = dict(n, 20000), k = /\/Kids\s*\[([^\]]*)\]/.exec(d); if (k) for (const m of k[1].matchAll(/(\d+) 0 R/g)) walk(+m[1]); else pages.push(d); };
  walk(+/\/Pages (\d+) 0 R/.exec(dict(root))[1]);
  const page = pages[pageIndex];
  if (!page) return '';
  const fonts = {};
  const fd = /\/Font\s*<<(.*?)>>/s.exec(page);
  for (const m of (fd ? fd[1] : '').matchAll(/\/(\w+) (\d+) 0 R/g)) {
    const tu = /\/ToUnicode (\d+) 0 R/.exec(dict(+m[2]));
    if (tu) fonts[m[1]] = cmap(await stream(+tu[1]));
  }
  const body = await stream(+/\/Contents (\d+) 0 R/.exec(page)[1]);
  let map = {}, out = '';
  for (const m of body.matchAll(/\/(\w+) [\d.]+ Tf|<([0-9A-Fa-f]+)>|\b(ET)\b|T[dm]\b/g)) {
    if (m[1]) map = fonts[m[1]] || {};
    else if (m[2]) for (let i = 0; i < m[2].length; i += 4) out += map[parseInt(m[2].slice(i, i + 4), 16)] ?? '';
    else if (m[3]) out += ' ';
  }
  return out.replace(/[\u200b\s]+/g, ' ');
}

function cmap(s) {
  const map = {}, ch = h => String.fromCharCode(...h.match(/.{4}/g).map(x => parseInt(x, 16)));
  for (const b of s.matchAll(/beginbfchar(.*?)endbfchar/gs)) for (const m of b[1].matchAll(/<(\w+)>\s*<(\w+)>/g)) map[parseInt(m[1], 16)] = ch(m[2]);
  for (const b of s.matchAll(/beginbfrange(.*?)endbfrange/gs)) for (const m of b[1].matchAll(/<(\w+)>\s*<(\w+)>\s*(?:<(\w+)>|\[([^\]]*)\])/g)) {
    const a = parseInt(m[1], 16), z = parseInt(m[2], 16), list = m[4] && [...m[4].matchAll(/<(\w+)>/g)].map(x => x[1]);
    for (let i = a; i <= z; i++) map[i] = list ? ch(list[i - a]) : String.fromCharCode(parseInt(m[3].slice(-4), 16) + i - a);
  }
  return map;
}

/** Letzte im Text genannte Hebungsrate, z. B. „15±1 mm/mese“. */
export function parseUplift(text) {
  const t = text.replace(/\s+/g, ' ');
  const all = [...t.matchAll(/(\d+(?:[.,]\d+)?)\s*±\s*(\d+)\s*mm\s*\/\s*mese/g)];
  const tot = [...t.matchAll(/sollevamento totale[^.]{0,120}?circa (\d+(?:[.,]\d+)?)\s*cm da(?:l)? gennaio 2025/g)];
  const num = s => +s.replace(',', '.');
  if (!all.length) return null;
  const l = all[all.length - 1];
  return { rate: num(l[1]), err: +l[2], total: tot.length ? num(tot[0][1]) : null };
}
