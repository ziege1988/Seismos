// Füllt die Datenbank einmalig mit Vergangenheitsdaten, aufgeteilt in unabhängige Teile:
//   node tools/seed.mjs beben|tremor-etna|tremor-stromboli|hebung|rest|kamera > teil.sql
import { VULKANE, TAG, MIN, STD, SCHWARM } from '../src/config.js';
import * as Q from '../src/quellen.js';
import { decodeMseed, tremorRms } from '../src/mseed.js';
import { pdfPageText, parseUplift } from '../src/pdf.js';
import { bebenEreignis } from '../src/analyse.js';
import { schwaerme, auffaellig, waehleBilder } from '../src/regeln.js';

const jetzt = Date.now(), log = (...a) => console.error(...a);
const s = x => (x == null ? 'NULL' : typeof x === 'number' ? x : x instanceof Uint8Array ? `X'${Buffer.from(x).toString('hex')}'` : `'${String(x).replaceAll("'", "''")}'`);
const ein = (tab, zeilen, n = 100) => { for (let i = 0; i < zeilen.length; i += n) console.log(`INSERT OR REPLACE INTO ${tab} VALUES ${zeilen.slice(i, i + n).map(z => `(${z.map(s).join(',')})`).join(',')};`); };
async function pool(items, n, f) { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; try { out[k] = await f(items[k]); } catch (e) { log('übersprungen:', e.message); } } })); return out.filter(x => x != null); }

async function beben(v) {
  const c = VULKANE[v], ab = jetzt - 125 * TAG;
  const j = new Date().getUTCFullYear(), q = (c.beben === 'koeln' ? (await Promise.all([j - 1, j].map(async y => Q.leseKoeln(await (await Q.hole(Q.koelnUrl(y))).text(), v)))).flat() : c.beben === 'gossip' ? Q.leseGossip(await (await Q.hole(Q.gossipUrl(v))).text(), false) : Q.leseFdsn(await (await Q.hole(Q.fdsnUrl(v, ab))).text())).filter(x => x.t > ab);
  ein('quakes', q.map(x => [v, x.id, x.t, x.lat, x.lon, x.depth, x.mag, x.level]));
  const ev = [...q.filter(x => x.mag >= c.pushMag).map(x => bebenEreignis(v, x)), ...schwaerme(v, q)];
  ein('events', ev.map(e => [e.id, v, e.kind, e.t, e.title, e.text, 1, e.wert ?? null]));
  log(v, q.length, 'Beben,', ev.length, 'Ereignisse:', ev.filter(e => e.kind === 'schwarm').length, 'Schwärme');
}
async function tremor(v) {
  const st = Object.entries(VULKANE[v].stationen)[0], bins = [], z = Math.floor(jetzt / (5 * MIN)) * 5 * MIN - 5 * MIN;
  for (let t = z; t > z - 26 * STD; t -= 15 * MIN) bins.push(t);
  for (let t = z - 26 * STD; t > z - 7 * TAG; t -= STD) bins.push(t);
  const r = await pool(bins, 5, async t => { const b = await (await Q.hole(Q.signalUrl(st[0], t - 5 * MIN, t))).arrayBuffer(); const x = b.byteLength && tremorRms(decodeMseed(b, 4), st[1]); return x ? [v, st[0], t, Math.round(x * 1000) / 1000] : null; });
  ein('tremor', r); log(v, r.length, 'von', bins.length, 'Tremorwerten');
}
async function hebung() {
  const j = new Date().getUTCFullYear();
  const l = (await pool([j - 1, j], 2, async y => (await Promise.all([0, 20, 40].map(async n => Q.leseBulletinListe(await (await Q.hole(Q.BULLETIN_LISTE(y) + '?start=' + n)).text())))).flat())).flat().filter((b, i, a) => a.findIndex(x => x.t === b.t) === i);
  const r = await pool(l, 5, async b => {
    const pdf = await (await Q.hole(b.url)).arrayBuffer(); const u = parseUplift(await pdfPageText(pdf, 0)); let total = null;
    for (let p = 1; p < 6 && !total; p++) total = parseUplift(await pdfPageText(pdf, p))?.total;
    return u ? ['flegrei', b.t, u.rate, u.err, total ?? null, b.url] : null;
  });
  ein('uplift', r); log(r.length, 'von', l.length, 'Bulletins', r.sort((a, b) => a[1] - b[1]).map(x => `${new Date(x[1]).toISOString().slice(5, 10)}:${x[2]}±${x[3]}${x[4] ? '/' + x[4] + 'cm' : ''}`).join(' '));
}
async function rest() {
  const h = await pool(['N20', 'N21'], 2, async sat => Q.leseFirms(await (await Q.hole(Q.firmsUrl(sat, '7d'))).text(), sat));
  ein('heat', h.flat().map(x => [x.vulkan, x.t, x.sat, x.frp, x.points])); log(h.flat().length, 'Wärmesignale');
  const vo = Q.leseVona(await (await Q.hole(Q.VONA_URL)).text(), 400);
  ein('vona', vo.map(x => [x.vulkan, x.t, x.color, x.url])); log(vo.length, 'VONA');
}
async function kamera(v) {
  const c = VULKANE[v], z = Math.floor(jetzt / (3 * MIN)) * 3 * MIN - 6 * MIN, cam = c.sicht || c.kamera, schritt = c.sicht ? 5 : 1, g = new Map();
  await pool(Array.from({ length: 960 / schritt }, (_, i) => z - i * schritt * 3 * MIN), 8, async t => { g.set(t, +(await Q.hole(Q.kameraUrl(cam, t), { method: 'HEAD' })).headers.get('content-length')); });
  const w = waehleBilder(auffaellig(g, !!c.sicht), 4, c.galerieAbstand);
  console.log(`DELETE FROM frames WHERE vulkan='${v}';`);
  ein('frames', await pool(w, 4, async x => [v, cam, x.t, x.score, new Uint8Array(await (await Q.hole(Q.kameraUrl(cam, x.t))).arrayBuffer())]), 1);
  log(v, g.size, 'Aufnahmen verglichen, Galerie:', w.map(x => `${new Date(x.t).toISOString().slice(5, 16)}=${x.score}`).join(' '));
}
const TEILE = { beben: () => Promise.all(Object.keys(VULKANE).map(beben)), 'tremor-etna': () => tremor('etna'), 'tremor-stromboli': () => tremor('stromboli'), hebung, rest, 'kamera-etna': () => kamera('etna'), 'kamera-stromboli': () => kamera('stromboli') };
if (!TEILE[process.argv[2]]) { log('Teil angeben:', Object.keys(TEILE).join(', ')); process.exit(2); }
await TEILE[process.argv[2]]();
