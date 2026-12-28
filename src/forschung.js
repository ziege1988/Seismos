// Sucht alle drei Monate nach neuen Studien (Crossref) und offenen Messmodellen (Zenodo) zu den Magmakammern.
// Beide Verzeichnisse sind kostenlos und brauchen keinen Schlüssel. Beurteilt wird nur der Titel.
import { VULKANE, TAG } from './config.js';
import { hole } from './quellen.js';
import { melde } from './push.js';

const NAMEN = {
  flegrei: ['campi flegrei magma', /campi flegrei|phlegr(a|e|ae)+n|solfatara|pozzuoli/i], vesuv: ['vesuvius magma', /vesuvi/i],
  etna: ['etna magma', /\betna\b|\betnean\b/i], stromboli: ['stromboli magma', /stromboli\b/i], laach: ['laacher see eifel magma', /laacher|\beifel\b/i],
};
const MESSUNG = /tomogra|imaging|receiver function|magnetotelluric|resistivity|velocity (structure|model)|velocity anomal|attenuation|seismic structure|crustal structure|gravity (inversion|model)|muogra|crustal discontinuit|3-?d model/i;
const KAMMER = /magma\w* (chamber|reservoir|storage|system|plumbing|body|bodies|accumulation|pathway|ascent|supply)|plumbing|reservoir|melt (zone|lens|layer|fraction)|partial melt|crystal mush|\bmush\b|\bmoho\b|crust.mantle|underplating|magma\w* depth|storage depth|\b(magma\w*|crust\w*)\b.*\b(beneath|underneath|below|under)\b/i;

/** Art des Fundes oder null, wenn der Titel nicht zu Vulkan und Thema passt. */
export function einordnen(v, titel) { return !NAMEN[v][1].test(titel) || /^supplement/i.test(titel) ? null : MESSUNG.test(titel) ? 'messung' : KAMMER.test(titel) ? 'kammer' : null; }
const rein = s => String(s || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 240);
const tag = t => new Date(t).toISOString().slice(0, 10);

export const crossrefUrl = (v, ab) => `https://api.crossref.org/works?query.title=${encodeURIComponent(NAMEN[v][0])}&filter=from-created-date:${tag(ab)},type:journal-article,type:posted-content&rows=40&select=DOI,title,created,container-title`;
export const zenodoUrl = (v, ab) => `https://zenodo.org/api/records?size=10&sort=mostrecent&q=${encodeURIComponent(`title:(${{ flegrei: '"campi flegrei"', vesuv: 'vesuvius', etna: 'etna', stromboli: 'stromboli', laach: 'eifel OR laacher' }[v]}) AND title:(tomography OR velocity OR magma OR resistivity OR crust OR model) AND resource_type.type:dataset AND created:[${tag(ab)} TO *]`)}`;

export const leseCrossref = (d, v) => d.message.items.map(x => ({ id: x.DOI.toLowerCase(), titel: rein(x.title?.[0]), quelle: rein(x['container-title']?.[0]) || 'Vorabveröffentlichung', t: Date.parse(x.created?.['date-time']) || null })).map(x => ({ ...x, art: einordnen(v, x.titel) })).filter(x => x.art);
/** Offene Daten passen schon, wenn der Vulkan im Titel steht, das Thema prüft die Abfrage. */
export const leseZenodo = (d, v) => d.hits.hits.map(x => ({ id: (x.conceptdoi || x.doi).toLowerCase(), titel: rein(x.metadata.title), quelle: 'Zenodo', t: Date.parse(x.created) || null, art: 'modell' })).filter(x => NAMEN[v][1].test(x.titel));

/** Derselbe Tag drei Monate später. */
export function inDreiMonaten(t) { const d = new Date(t), m = d.getUTCMonth() + 3, n = new Date(d); n.setUTCDate(1); n.setUTCMonth(m); n.setUTCDate(Math.min(d.getUTCDate(), new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 0)).getUTCDate())); return n.getTime(); }

const lies = async db => JSON.parse((await db.prepare("SELECT v FROM state WHERE k='forschung'").first())?.v || '{}');
const setze = (db, s) => db.prepare("INSERT OR REPLACE INTO state VALUES ('forschung',?)").bind(JSON.stringify(s)).run();

/** Prüft alle Vulkane nacheinander. Bricht eine Abfrage ab, macht der nächste Aufruf dort weiter. */
export async function forschung(env, jetzt = Date.now(), pause = 1500) {
  const db = env.DB, s = await lies(db);
  if (!s.fertig && jetzt < (s.naechste || 0)) return s.offen ? await meldeFunde(env, s, jetzt) : `nächste Prüfung ab ${tag(s.naechste)}`;
  if (!s.fertig) { s.runde = jetzt; s.fertig = []; }
  const ab = (s.seit || jetzt - 92 * TAG) - 14 * TAG; // zwei Wochen Überlappung für späte Einträge
  for (const v of Object.keys(VULKANE).filter(x => !s.fertig.includes(x))) {
    const l = (await Promise.all([hole(crossrefUrl(v, ab)).then(r => r.json()).then(d => leseCrossref(d, v)), hole(zenodoUrl(v, ab)).then(r => r.json()).then(d => leseZenodo(d, v))])).flat();
    if (l.length) await db.batch(l.map(x => db.prepare('INSERT OR IGNORE INTO forschung VALUES (?,?,?,?,?,?,?)').bind(x.id, v, x.art, x.titel, x.quelle, x.t, s.runde)));
    s.fertig.push(v); await setze(db, s);
    await new Promise(r => setTimeout(r, pause)); // Crossref erlaubt eine Anfrage je Sekunde
  }
  const n = (await db.prepare('SELECT COUNT(*) n FROM forschung WHERE runde=?').bind(s.runde).first()).n;
  Object.assign(s, { seit: s.runde, naechste: inDreiMonaten(s.runde), offen: n > 0, fertig: undefined });
  await setze(db, s);
  return n ? await meldeFunde(env, s, jetzt) : 'nichts Neues';
}

/** Push nach einem Lauf mit Funden. Abends und nachts wird es beim nächsten Aufruf erneut versucht, höchstens drei Tage lang. */
async function meldeFunde(env, s, jetzt) {
  const { results: l } = await env.DB.prepare('SELECT vulkan, COUNT(*) n FROM forschung WHERE runde=? GROUP BY vulkan').bind(s.runde).all(), n = l.reduce((a, x) => a + x.n, 0);
  const z = await melde(env, { kind: 'forschung', title: 'Neues zu den Magmakammern', text: `${n} ${n === 1 ? 'neue Veröffentlichung' : 'neue Veröffentlichungen'}: ${l.map(x => `${VULKANE[x.vulkan].name} ${x.n}`).join(', ')}.` });
  if (z || jetzt - s.runde > 3 * TAG) await setze(env.DB, { ...s, offen: false });
  return `${n} Funde, Push an ${z} Geräte`;
}

/** Stand für die App: letzte abgeschlossene Prüfung mit ihren Funden. */
export async function stand(env) {
  const s = await lies(env.DB);
  return { letzte: s.seit || null, naechste: s.naechste || null, funde: s.seit ? (await env.DB.prepare('SELECT id, vulkan, art, titel, quelle, t FROM forschung WHERE runde=? ORDER BY vulkan, t DESC').bind(s.seit).all()).results : [] };
}
