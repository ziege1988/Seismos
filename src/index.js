import { VULKANE, TAG, STD } from './config.js';
import * as A from './analyse.js';
import { pruefeZugang, login } from './zugang.js';
import { cron } from './cron.js';
import { abonnieren, abmelden, testen, gespeichert } from './push.js';
import { stand as forschung } from './forschung.js';
import { ausfaelle, leseJobs } from './ausfall.js';

const json = (d, status = 200, h = {}) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
const bild = b => new Response(b instanceof ArrayBuffer ? b : new Uint8Array(b), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=604800, immutable' } });
const alle = async (db, sql, ...p) => (await db.prepare(sql).bind(...p).all()).results;
const eins = (db, sql, ...p) => db.prepare(sql).bind(...p).first();

export default {
  async fetch(req, env) {
    const u = new URL(req.url), p = u.pathname.split('/').slice(2);
    if (!u.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try {
      if (p[0] === 'login' && req.method === 'POST') return await login(req, env);
      const z = await pruefeZugang(req, env);
      if (z) return z;
      if (req.method === 'POST') {
        if (req.headers.get('origin') !== u.origin) return json({ fehler: 'Herkunft abgelehnt' }, 403);
        if (p[0] === 'push') return json(await ({ an: abonnieren, aus: abmelden, test: testen, stand: gespeichert }[p[1]] || (() => ({ fehler: 'unbekannt' })))(env, await req.json()));
        return json({ fehler: 'unbekannt' }, 404);
      }
      const bis = Math.min(+u.searchParams.get('bis') || Date.now(), Date.now());
      if (p[0] === 'uebersicht') return json(await uebersicht(env));
      if (p[0] === 'forschung') return json(await forschung(env));
      if (p[0] === 'archiv') return json(await archiv(env, u.searchParams.get('vulkan'), p[1] && decodeURIComponent(p[1])));
      if (p[0] === 'stand') return json({ vapid: env.VAPID_PUBLIC || null, jobs: (await alle(env.DB, "SELECT k, v FROM state WHERE k LIKE 'job:%'")).map(r => ({ name: r.k.slice(4), ...JSON.parse(r.v) })) });
      if (p[0] === 'bild') {
        const r = p[1] === 'ereignis' ? await eins(env.DB, 'SELECT jpg FROM event_frames WHERE event_id=? AND t=?', decodeURIComponent(p[2]), +p[3])
          : await eins(env.DB, 'SELECT jpg FROM frames WHERE vulkan=? AND cam=? AND t=?', p[1], p[2], +p[3]);
        return r ? bild(r.jpg) : json({ fehler: 'nicht gefunden' }, 404);
      }
      const v = p[1], c = Object.hasOwn(VULKANE, v || '') && VULKANE[v];
      if (p[0] === 'v' && c && (c.diagramme.includes(p[2]) || p[2] === 'kamera' && c.kamera)) {
        const h = Math.min(Math.max(+u.searchParams.get('h') || c.stunden, 1), 2160);
        return json(await { beben, tremor, waerme, hebung, kamera, so2: async () => ({}) }[p[2]](env, v, h, bis));
      }
      return json({ fehler: 'unbekannt' }, 404);
    } catch (e) { console.error(e); return json({ fehler: 'Interner Fehler' }, 500); }
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(cron(env, ev.scheduledTime)); },
};

async function beben(env, v, h, bis) {
  const von = bis - h * STD;
  const r = await alle(env.DB, 'SELECT id, t, lat, lon, depth, mag, level FROM quakes WHERE vulkan=? AND t>? AND t<=? ORDER BY t', v, von, bis);
  const m = await eins(env.DB, 'SELECT COUNT(*) n, MIN(t) a FROM quakes WHERE vulkan=? AND t>? AND t<=? AND mag IS NOT NULL', v, von - 28 * TAG, von);
  const tage = m.a ? (von - m.a) / TAG : 0;
  const q = r.filter(x => x.mag != null), auto = r.length - q.length;
  return { von, bis, h, punkte: q.map(x => ({ t: x.t, v: x.mag, tiefe: x.depth, lat: x.lat, lon: x.lon })), analyse: A.bebenAnalyse(v, h, q, auto, tage >= 14 ? m.n / 28 * h / 24 : null), ...A.bebenOrte(v, q) };
}

async function tremor(env, v, h, bis) {
  h = Math.min(h, 168); const von = bis - h * STD;
  const n = await alle(env.DB, 'SELECT station, COUNT(*) n FROM tremor WHERE vulkan=? AND t>? AND t<=? GROUP BY station ORDER BY n DESC', v, von, bis);
  const station = n[0]?.station;
  const p = station ? await alle(env.DB, 'SELECT t, rms v FROM tremor WHERE vulkan=? AND station=? AND t>? AND t<=? ORDER BY t', v, station, von, bis) : [];
  const basis = station && await tremorBasis(env.DB, v, station, bis);
  return { von, bis, h, station, basis, punkte: p, analyse: A.tremorAnalyse(v, h, p, basis) };
}

export async function tremorBasis(db, v, station, bis) {
  const a = [v, station, bis - 7 * TAG, bis];
  return (await eins(db, 'SELECT rms FROM tremor WHERE vulkan=?1 AND station=?2 AND t>?3 AND t<=?4 ORDER BY rms LIMIT 1 OFFSET (SELECT COUNT(*)/2 FROM tremor WHERE vulkan=?1 AND station=?2 AND t>?3 AND t<=?4)', ...a))?.rms ?? null;
}

async function waerme(env, v, h, bis) {
  const von = bis - 30 * TAG;
  const p = await alle(env.DB, 'SELECT t, frp v, points n, sat FROM heat WHERE vulkan=? AND t>? AND t<=? ORDER BY t', v, von, bis);
  return { von, bis, h: 720, punkte: p, analyse: A.waermeAnalyse(v, p) };
}

async function hebung(env, v) {
  const p = await alle(env.DB, 'SELECT t, rate v, err, total, url FROM uplift WHERE vulkan=? ORDER BY t DESC LIMIT 60', v);
  p.reverse();
  return { von: p[0]?.t ?? Date.now() - TAG, bis: p.at(-1)?.t ?? Date.now(), punkte: p, analyse: A.hebungAnalyse(p, [...p].reverse().find(x => x.total)), gesamt: A.gesamtAnalyse(p) };
}

async function kamera(env, v) {
  const c = VULKANE[v];
  const g = await alle(env.DB, 'SELECT cam, t, score FROM frames WHERE vulkan=? ORDER BY score DESC LIMIT 4', v);
  return { live: c.live, cam: c.kamera, galerie: g, vona: await eins(env.DB, 'SELECT t, color, url FROM vona WHERE vulkan=? ORDER BY t DESC LIMIT 1', v) };
}

async function archiv(env, v, id) {
  if (id) {
    const e = await eins(env.DB, 'SELECT id, vulkan, kind, t, title, text FROM events WHERE id=?', id);
    if (!e) return { fehler: 'nicht gefunden' };
    return { ...e, bilder: (await alle(env.DB, 'SELECT t FROM event_frames WHERE event_id=? ORDER BY t', id)).map(x => x.t) };
  }
  const f = Object.hasOwn(VULKANE, v || '') ? v : null;
  return alle(env.DB, 'SELECT id, vulkan, kind, t, title, text, (SELECT COUNT(*) FROM event_frames f WHERE f.event_id=events.id) bilder FROM events WHERE (?1 IS NULL OR vulkan=?1) ORDER BY t DESC LIMIT 200', f);
}

async function uebersicht(env) {
  const jetzt = Date.now(), db = env.DB, aus = ausfaelle(await leseJobs(db), jetzt);
  return Promise.all(Object.entries(VULKANE).map(async ([id, c]) => {
    const haupt = c.diagramme[0], hat = k => c.diagramme.includes(k);
    const [b, t, ereignisse, vona, h] = await Promise.all([
      haupt === 'beben' ? beben(env, id, c.stunden, jetzt) : null, hat('tremor') ? tremor(env, id, 24, jetzt) : null,
      alle(db, "SELECT e.id, e.kind, e.t, q.mag FROM events e LEFT JOIN quakes q ON q.vulkan=e.vulkan AND e.id = e.vulkan || '-beben-' || q.id WHERE e.vulkan=? AND e.t>?", id, jetzt - 7 * TAG),
      c.kamera ? eins(db, 'SELECT t, color, url FROM vona WHERE vulkan=? ORDER BY t DESC LIMIT 1', id) : null, hat('hebung') ? hebung(env, id) : null]);
    const d = b || t, warnungen = A.warnungen(id, { ereignisse, vona, hebung: h?.punkte || [], faktor: t?.analyse.faktor || 0, ausfall: aus.filter(a => a.vulkane.includes(id)) }, jetzt);
    return { id, name: c.name, ort: c.ort, haupt, stufe: Math.max(0, ...warnungen.map(w => w.stufe)), titel: d.analyse.titel, unter: d.analyse.unter, von: d.von, bis: d.bis, punkte: d.punkte.map(p => ({ t: p.t, v: p.v })), warnungen };
  }));
}
