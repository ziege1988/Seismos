// Abruf und Einlesen der offenen Datenquellen. Reine Funktionen, ohne Datenbank.
import { VULKANE, MIN } from './config.js';

const UA = { 'User-Agent': 'Seismos/1.0' };
export async function hole(url, init = {}) {
  const r = await fetch(url, { ...init, headers: { ...UA, ...init.headers }, signal: AbortSignal.timeout(25000) });
  if (!r.ok && r.status !== 304) throw new Error(`HTTP ${r.status} von ${new URL(url).host}`);
  return r;
}
const utc = s => Date.parse(s.trim().replaceAll('/', '-').replace(' ', 'T').slice(0, 23).replace(/(\.\d{3})\d*$/, '$1') + 'Z');
const zahl = s => (s === '' || s == null || s === '--' ? null : +s);

export const gossipUrl = v => `https://terremoti.ov.ingv.it/gossip/${VULKANE[v].gossip || v}/events.csv`;

/** GOSSIP-CSV. `teil` = Ausschnitt vom Dateiende, dessen erste Zeile unvollständig sein kann. */
export function leseGossip(csv, teil) {
  const z = csv.split('\n');
  if (teil) z.shift();
  const out = [];
  for (const l of z) {
    if (!l || l[0] === '#') continue;
    const f = l.split(',');
    if (f.length < 10 || f[8] !== 'earthquake') continue;
    const t = utc(f[1]);
    if (t) out.push({ id: +f[0], t, lat: zahl(f[2]), lon: zahl(f[3]), depth: zahl(f[4]), mag: zahl(f[5]), level: f[9].trim() });
  }
  return out;
}

export function fdsnUrl(v, start) {
  const c = VULKANE[v];
  return `https://webservices.ingv.it/fdsnws/event/1/query?format=text&starttime=${new Date(start).toISOString().slice(0, 19)}&lat=${c.lat}&lon=${c.lon}&maxradiuskm=${c.km}&minmag=-1`;
}
export function leseFdsn(txt) {
  return txt.split('\n').filter(l => l && l[0] !== '#').map(l => l.split('|')).filter(f => f[13]?.trim() === 'earthquake')
    .map(f => ({ id: +f[0], t: utc(f[1].replace('T', ' ')), lat: +f[2], lon: +f[3], depth: zahl(f[4]), mag: zahl(f[10]), level: 'INGV' }));
}

export const koelnUrl = jahr => `https://www.seismo.uni-koeln.de/data/${jahr}.js`;
/** Jahresliste der Erdbebenstation Bensberg, neueste zuerst. Sprengungen und Bergbau (M, S) bleiben außen vor. */
export function leseKoeln(txt, v) {
  const c = VULKANE[v], grad = 111.2 * Math.cos(c.lat * Math.PI / 180), out = [];
  for (const m of txt.matchAll(/EventArray\[\d+\]="(\d\d)\.(\d\d)\.(\d{4}) +(\d+): *(\d+): *([\d.]+) +([\d.]+) +([\d.]+) +(-?[\d.]+)(F?) *(-?[\d.]+) +(\w) /g)) {
    const [, d, mo, j, h, mi, s, la, lo, z, fest, mag, art] = m, lat = +la, lon = +lo;
    if (art !== 'Q' || Math.hypot((lat - c.lat) * 111.2, (lon - c.lon) * grad) > c.km) continue;
    const t = Date.UTC(+j, mo - 1, +d, +h, +mi) + Math.round(s * 1000);
    // F = Tiefe vorgegeben statt gemessen
    out.push({ id: Math.floor(t / 1000), t, lat, lon, depth: fest ? null : +z, mag: +mag, level: 'BNS' });
  }
  return out;
}

export function signalUrl(station, von, bis) {
  const i = t => new Date(t).toISOString().slice(0, 19);
  return `https://webservices.ingv.it/fdsnws/dataselect/1/query?net=IV&sta=${station}&cha=HHZ&start=${i(von)}&end=${i(bis)}`;
}

/** Wärmepunkte der letzten Tage, je Überflug zusammengefasst. */
export const firmsUrl = (sat, tage) => `https://firms.modaps.eosdis.nasa.gov/data/active_fire/${sat === 'N20' ? 'noaa-20-viirs-c2/csv/J1' : 'noaa-21-viirs-c2/csv/J2'}_VIIRS_C2_Europe_${tage}.csv`;
export function leseFirms(csv, sat) {
  const g = {};
  for (const l of csv.split('\n')) {
    const lat = parseFloat(l);
    if (!(lat > 37.5 && lat < 38.9)) continue;
    const f = l.split(','), lon = +f[1];
    for (const v of ['etna', 'stromboli']) {
      const b = VULKANE[v].box;
      if (lat < b[0] || lat > b[1] || lon < b[2] || lon > b[3]) continue;
      const hm = f[6].padStart(4, '0'), t = Date.parse(`${f[5]}T${hm.slice(0, 2)}:${hm.slice(2)}:00Z`);
      const e = (g[v + t] ||= { vulkan: v, t, sat, frp: 0, points: 0 });
      e.frp += +f[11]; e.points++;
    }
  }
  return Object.values(g).map(e => ({ ...e, frp: Math.round(e.frp * 100) / 100 }));
}

export const VONA_URL = 'https://www.ct.ingv.it/sezioniesterne/Comunicati/ComunicatiVonaN.php';
export function leseVona(html, max = 40) {
  const re = />(ETNA|STROMBOLI)<\/td><td[^>]*>([\d-]+ [\d:]+)<\/td><td[^>]*>Aviation Color Code: (\w+)<\/td>.*?href='\.\.\/\.\.\/(dati\/[^']+\.pdf)'/g;
  const out = []; let m;
  while (out.length < max && (m = re.exec(html))) out.push({ vulkan: m[1].toLowerCase(), t: utc(m[2]), color: m[3], url: 'https://www.ct.ingv.it/' + m[4] });
  return out;
}

export const BULLETIN_LISTE = j => `https://www.ov.ingv.it/index.php/monitoraggio-e-infrastrutture/bollettini-tutti/boll-sett-flegrei/anno-${j}`;
export function leseBulletinListe(html) {
  const s = new Map();
  for (const m of html.matchAll(/href="([^"]*bollettino-flegrei-(\d{4}-\d\d-\d\d)\/file)"/g)) s.set(m[2], 'https://www.ov.ingv.it' + m[1].replace(/^https?:\/\/[^/]+/, ''));
  return [...s].map(([d, url]) => ({ t: Date.parse(d + 'T12:00:00Z'), url })).sort((a, b) => b.t - a.t);
}

/** INGV-Kameras legen alle 3 Minuten ein Bild ab: Kürzel + laufende Nummer des Tages (UTC). */
export function kameraUrl(cam, t) {
  const d = new Date(Math.floor(t / (3 * MIN)) * 3 * MIN), i = d.toISOString();
  const n = (d.getUTCHours() * 60 + d.getUTCMinutes()) / 3;
  return `https://www.ct.ingv.it/dati/webcams/${cam}/${i.slice(0, 10).replaceAll('-', '')}/${i.slice(11, 13)}00/${cam}${String(n).padStart(4, '0')}.jpg`;
}
