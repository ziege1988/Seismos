// Läuft jede Minute und erledigt dabei genau eine Aufgabe. So bleibt jeder Lauf
// innerhalb der 10 ms Rechenzeit des kostenlosen Cloudflare-Tarifs.
import { VULKANE, MIN, STD, TAG, TREMOR } from './config.js';
import * as Q from './quellen.js';
import { decodeMseed, tremorRms } from './mseed.js';
import { pdfPageText, parseUplift } from './pdf.js';
import { bebenEreignis, uhr } from './analyse.js';
import { schwaerme, auffaellig, waehleBilder } from './regeln.js';
import { tremorBasis } from './index.js';
import { melde, schwelle } from './push.js';
import { forschung } from './forschung.js';
import { ausfaelle, dauer, leseJobs } from './ausfall.js';

export function aufgabe(t) {
  const m = Math.floor(t / MIN), s = m % 5, i = Math.floor(m / 5) % 12;
  if (s < 4) return ['beben-flegrei', ['beben-vesuv', 'beben-etna', 'beben-stromboli', 'beben-laach'][i % 4], 'tremor-stromboli', 'tremor-etna'][s];
  return ['kamera-stromboli', 'vona', 'kamera-etna', 'kamera-stromboli', 'aufnahmen', 'waerme-N20', 'kamera-stromboli', 'vona', 'kamera-etna', 'kamera-stromboli', 'aufnahmen', Math.floor(t / STD) % 6 === 0 ? 'hebung' : Math.floor(t / STD) % 6 === 3 ? 'forschung' : 'waerme-N21'][i];
}

export async function cron(env, t) {
  const name = aufgabe(t), [art, v] = name.split('-'), z = { t: Date.now(), ok: true };
  try { z.info = await { beben, tremor, kamera, vona, waerme, hebung, aufnahmen, forschung: () => forschung(env) }[art](env, v, t); }
  catch (e) { const a = JSON.parse(await lies(env.DB, 'job:' + name) || 'null'); z.gut = a && (a.gut ?? (a.ok ? a.t : null)); z.ok = false; z.info = String(e.message || e).slice(0, 200); console.error(name, e); }
  await setze(env.DB, 'job:' + name, JSON.stringify(z));
}

const lies = async (db, k) => (await db.prepare('SELECT v FROM state WHERE k=?').bind(k).first())?.v;
const setze = (db, k, v) => db.prepare('INSERT OR REPLACE INTO state VALUES (?,?)').bind(k, String(v)).run();
const alle = async (db, sql, ...p) => (await db.prepare(sql).bind(...p).all()).results;

/** Speichert ein Ereignis. Push nur, wenn es neu oder stärker als bisher gemeldet und noch frisch ist. */
async function ereignis(env, e, frisch = Date.now() - e.t < (VULKANE[e.vulkan].frist || 6 * STD)) {
  const db = env.DB, a = await db.prepare('SELECT wert FROM events WHERE id=?').bind(e.id).first(), w = e.wert ?? null;
  if (!a) await db.prepare('INSERT INTO events (id, vulkan, kind, t, title, text, captured, wert) VALUES (?,?,?,?,?,?,?,?)').bind(e.id, e.vulkan, e.kind, e.t, e.title, e.text, VULKANE[e.vulkan].kamera ? 0 : 1, w).run();
  else if (w == null || a.wert === w || e.kind === 'tremor' && a.wert > w) return;
  else await db.prepare('UPDATE events SET title=?, text=?, wert=? WHERE id=?').bind(e.title, e.text, w, e.id).run();
  if (frisch && !(a && a.wert == null)) await melde(env, e, a?.wert ?? null);
}

/** Meldet Quellen, die seit über drei Stunden schweigen, je Ausfall genau einmal. */
async function pruefeAusfall(env) {
  const alle = ausfaelle(await leseJobs(env.DB), Date.now()), l = alle.filter(a => a.alter > 3 * STD), alt = JSON.parse(await lies(env.DB, 'ausfall') || '{}');
  if (l.some(a => alt[a.job] !== a.gut)) {
    const text = l.map(a => `${a.name}${a.vulkane.length === 1 ? ' ' + VULKANE[a.vulkane[0]].name : ''} seit ${dauer(a.alter)}`).join(', ');
    if (!await melde(env, { kind: 'ausfall', title: 'Daten nicht aktuell', text: `${text}. In dieser Zeit können Meldungen fehlen.` })) return;
  } else if (Object.keys(alt).length === l.length) return;
  await setze(env.DB, 'ausfall', JSON.stringify(Object.fromEntries(l.map(a => [a.job, a.gut]))));
}

async function beben(env, v) {
  const db = env.DB, c = VULKANE[v], gossip = c.beben === 'gossip';
  let neu, ab, etag;
  if (gossip) {
    const alt = await lies(db, 'etag:' + v);
    const r = await Q.hole(Q.gossipUrl(v), { headers: { Range: 'bytes=-24000', ...(alt ? { 'If-None-Match': alt } : {}) } });
    if (r.status === 304) return 'unverändert';
    neu = Q.leseGossip(await r.text(), r.status === 206);
    ab = Math.min(...neu.map(x => x.t));
    etag = r.headers.get('etag');
  } else if (c.beben === 'koeln') {
    const jetzt = new Date(), j = jetzt.getUTCFullYear(), alt = await lies(db, 'etag:' + v), kopf = { Range: 'bytes=0-30000' }; // Der Server beachtet den Ausschnitt nicht immer, daher unten zusätzlich gekürzt.
    if (jetzt.getUTCMonth()) {
      const r = await Q.hole(Q.koelnUrl(j), { headers: { ...kopf, ...(alt ? { 'If-None-Match': alt } : {}) } });
      if (r.status === 304) return 'unverändert';
      neu = Q.leseKoeln((await r.text()).slice(0, 30000), v); etag = r.headers.get('etag');
    } else { // Im Januar fehlt die neue Jahresdatei anfangs, das Vorjahr wird noch ergänzt.
      const l = await Promise.all([Q.hole(Q.koelnUrl(j), { headers: kopf }).then(r => r.text()).catch(e => { if (/404|416/.test(e.message)) return ''; throw e; }), Q.hole(Q.koelnUrl(j - 1), { headers: kopf }).then(r => r.text())]);
      neu = l.flatMap(t => Q.leseKoeln(t.slice(0, 30000), v));
    }
    if (!neu.length) throw new Error('Die Erdbebenliste aus Köln ist leer oder hat ein neues Format');
    ab = Math.min(...neu.map(x => x.t));
  } else {
    ab = Date.now() - 5 * TAG;
    neu = Q.leseFdsn(await (await Q.hole(Q.fdsnUrl(v, ab))).text());
  }
  const alt = new Map((await alle(db, 'SELECT id, t, depth, mag, level FROM quakes WHERE vulkan=? AND t>=?', v, ab)).map(x => [x.id, x]));
  const st = [], ins = db.prepare('INSERT OR REPLACE INTO quakes VALUES (?,?,?,?,?,?,?,?)');
  for (const x of neu) {
    const a = alt.get(x.id); alt.delete(x.id);
    if (!a || a.t !== x.t || a.mag !== x.mag || a.depth !== x.depth || a.level !== x.level) st.push(ins.bind(v, x.id, x.t, x.lat, x.lon, x.depth, x.mag, x.level));
  }
  // Vom INGV zurückgezogene Meldungen entfernen, aber nie bei leerer Antwort.
  if (neu.length) for (const x of alt.values()) if (x.t > ab) st.push(db.prepare('DELETE FROM quakes WHERE vulkan=? AND id=?').bind(v, x.id));
  if (st.length) await db.batch(st);
  const kand = neu.filter(x => x.mag >= 2 && x.t > Date.now() - 2 * TAG), ab2 = kand.length ? await schwelle(env, v, 'beben', c.pushMag) : 0;
  for (const x of kand) if (x.mag >= ab2) await ereignis(env, bebenEreignis(v, x));
  const letzter = (await db.prepare("SELECT MAX(t) t FROM events WHERE vulkan=? AND kind='schwarm'").bind(v).first())?.t || 0;
  for (const e of schwaerme(v, neu.filter(x => x.t > Date.now() - (c.frist || 6 * STD)), letzter)) await ereignis(env, e);
  if (etag) await setze(db, 'etag:' + v, etag);
  return `${st.length} Änderungen`;
}

// Zwei Minuten Rohsignal je Wert: im Mittel gleich wie fünf Minuten, aber deutlich weniger Rechenzeit.
async function tremor(env, v) {
  const bis = Math.floor(Date.now() / (5 * MIN)) * 5 * MIN - 5 * MIN, c = VULKANE[v];
  for (const [s, skala] of Object.entries(c.stationen)) {
    const b = await (await Q.hole(Q.signalUrl(s, bis - 2 * MIN, bis))).arrayBuffer();
    const x = b.byteLength ? tremorRms(decodeMseed(b, 4), skala) : null;
    if (!x) continue;
    await env.DB.prepare('INSERT OR REPLACE INTO tremor VALUES (?,?,?,?)').bind(v, s, bis, Math.round(x * 1000) / 1000).run();
    await tremorAlarm(env, v, s, bis);
    return `${s}: ${x.toFixed(2)} µm/s`;
  }
  throw new Error('INGV liefert gerade keine Signale');
}

async function tremorAlarm(env, v, s, bis) {
  const k = `basis:${v}:${s}`; let b = JSON.parse(await lies(env.DB, k) || 'null');
  if (!b || bis - b.t > STD) { // Üblicher Wert, stündlich neu; frühestens nach zwei Tagen Daten
    const n = await env.DB.prepare('SELECT MIN(t) a FROM tremor WHERE vulkan=? AND station=?').bind(v, s).first();
    b = { t: bis, w: n.a && bis - n.a > 2 * TAG ? await tremorBasis(env.DB, v, s, bis) : null };
    await setze(env.DB, k, JSON.stringify(b));
  }
  if (!b.w) return;
  const l = await alle(env.DB, 'SELECT rms FROM tremor WHERE vulkan=? AND station=? AND t>? ORDER BY t DESC', v, s, bis - TREMOR.bins * 5 * MIN);
  if (l.length < TREMOR.bins) return;
  const f = Math.min(...l.map(x => x.rms)) / b.w;
  if (f < TREMOR.erhoeht || f < await schwelle(env, v, 'tremor', TREMOR.faktor)) return;
  const a = await env.DB.prepare("SELECT id, t FROM events WHERE vulkan=? AND kind='tremor' ORDER BY t DESC LIMIT 1").bind(v).first(), alt = a && bis - a.t < TREMOR.pause ? a : null;
  await ereignis(env, { id: alt?.id || `${v}-tremor-${bis / 1000}`, vulkan: v, kind: 'tremor', t: alt?.t || bis, wert: Math.round(f * 10) / 10, title: f >= TREMOR.faktor ? 'Tremor stark erhöht' : 'Tremor erhöht', text: `Seit mindestens 15 Minuten ${f.toLocaleString('de-DE', { maximumFractionDigits: 1 })}-fach über dem Üblichen (${uhr(bis)} Uhr Ortszeit). Kräftigere Ausbrüche sind möglich, sicher ist das nicht.` }, true);
}

const FARBE = { GREEN: 'Grün', YELLOW: 'Gelb', ORANGE: 'Orange', RED: 'Rot' };
async function vona(env) {
  const l = Q.leseVona(await (await Q.hole(Q.VONA_URL)).text(), 12); let n = 0;
  if (!l.length) throw new Error('VONA-Seite nicht lesbar');
  for (const x of l.reverse()) {
    const r = await env.DB.prepare('INSERT OR IGNORE INTO vona VALUES (?,?,?,?)').bind(x.vulkan, x.t, x.color, x.url).run();
    if (!r.meta.changes) continue;
    n++;
    if (x.t > Date.now() - 2 * TAG) await ereignis(env, { id: `${x.vulkan}-vona-${x.t / 1000}`, vulkan: x.vulkan, kind: 'vona', farbe: x.color, t: x.t, title: `Flugwarnstufe ${FARBE[x.color] || x.color}`, text: `Das INGV hat um ${uhr(x.t)} Uhr Ortszeit eine neue Meldung für die Luftfahrt veröffentlicht.` });
  }
  return `${n} neu`;
}

async function waerme(env, sat) {
  const l = Q.leseFirms(await (await Q.hole(Q.firmsUrl(sat, '24h'))).text(), sat);
  if (l.length) await env.DB.batch(l.map(x => env.DB.prepare('INSERT OR REPLACE INTO heat VALUES (?,?,?,?,?)').bind(x.vulkan, x.t, x.sat, x.frp, x.points)));
  return `${l.length} Überflüge mit Signal`;
}

async function hebung(env) {
  const l = Q.leseBulletinListe(await (await Q.hole(Q.BULLETIN_LISTE(new Date().getUTCFullYear()))).text())[0];
  if (!l || (await lies(env.DB, 'bulletin')) === l.url) return 'kein neues Bulletin';
  const pdf = await (await Q.hole(l.url)).arrayBuffer(), u = parseUplift(await pdfPageText(pdf, 0));
  if (!u) throw new Error('Hebungsrate im Bulletin nicht gefunden');
  await env.DB.prepare('INSERT OR REPLACE INTO uplift VALUES (?,?,?,?,?,?)').bind('flegrei', l.t, u.rate, u.err, u.total, l.url).run();
  await setze(env.DB, 'bulletin', l.url);
  return `${u.rate} ± ${u.err} mm/Monat`;
}

const ladeBild = async (cam, t) => { try { return new Uint8Array(await (await Q.hole(Q.kameraUrl(cam, t))).arrayBuffer()); } catch { return null; } };

const bildGroesse = async (cam, t) => { try { return +(await Q.hole(Q.kameraUrl(cam, t), { method: 'HEAD' })).headers.get('content-length') || 0; } catch { return 0; } };

/** Hält die vier auffälligsten Aufnahmen der letzten zwei Tage vor. Verglichen werden nur Dateigrößen. */
async function kamera(env, v) {
  const c = VULKANE[v], cam = c.sicht || c.kamera, z = Math.floor(Date.now() / (3 * MIN)) * 3 * MIN - 6 * MIN;
  const zeiten = Array.from({ length: c.sicht ? 3 : 10 }, (_, i) => z - i * (c.sicht ? 9 : 3) * MIN), g = new Map();
  for (let i = 0; i < zeiten.length; i += 5) await Promise.all(zeiten.slice(i, i + 5).map(async t => { const b = await bildGroesse(cam, t); if (b) g.set(t, b); }));
  if (!g.size) return 'keine Aufnahmen verfügbar';
  const alt = await alle(env.DB, 'SELECT cam, t, score FROM frames WHERE vulkan=?', v);
  const neu = auffaellig(g, !!c.sicht).filter(n => !alt.some(a => a.t === n.t));
  const wahl = waehleBilder([...alt.filter(x => x.t > Date.now() - 2 * TAG), ...neu], 4, c.galerieAbstand);
  // Alte Bilder erst verdrängen, wenn genug neue da sind.
  const behalte = [...wahl, ...alt.filter(a => !wahl.includes(a)).sort((a, b) => b.t - a.t).slice(0, 4 - wahl.length)], st = [];
  for (const x of behalte) if (!alt.includes(x)) {
    const jpg = await ladeBild(cam, x.t);
    if (jpg) st.push(env.DB.prepare('INSERT OR REPLACE INTO frames VALUES (?,?,?,?,?)').bind(v, cam, x.t, x.score, jpg.buffer));
  }
  const n = st.length;
  if (n === behalte.filter(x => !alt.includes(x)).length) for (const a of alt) if (!behalte.includes(a)) st.push(env.DB.prepare('DELETE FROM frames WHERE vulkan=? AND cam=? AND t=?').bind(v, a.cam, a.t));
  if (st.length) await env.DB.batch(st);
  return `${n} neue Aufnahmen`;
}

/** Sichert zu einem Ereignis die Kamerabilder von 30 Minuten davor bis 30 Minuten danach. */
async function aufnahmen(env) {
  await pruefeAusfall(env);
  const e = await env.DB.prepare('SELECT id, vulkan, t FROM events WHERE captured=0 AND t<? ORDER BY t LIMIT 1').bind(Date.now() - 40 * MIN).first();
  if (!e) return 'nichts zu sichern';
  const cam = VULKANE[e.vulkan].kamera, st = [];
  const zeiten = Array.from({ length: 21 }, (_, i) => Math.floor(e.t / (3 * MIN)) * 3 * MIN + (i - 10) * 3 * MIN);
  for (let i = 0; i < zeiten.length; i += 6) for (const [t, b] of await Promise.all(zeiten.slice(i, i + 6).map(async t => [t, await ladeBild(cam, t)]))) if (b) st.push(env.DB.prepare('INSERT OR REPLACE INTO event_frames VALUES (?,?,?,?)').bind(e.id, cam, t, b.buffer));
  st.push(env.DB.prepare('UPDATE events SET captured=1 WHERE id=?').bind(e.id));
  await env.DB.batch(st);
  return `${st.length - 1} Bilder zu ${e.id}`;
}
