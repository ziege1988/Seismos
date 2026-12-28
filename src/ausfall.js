// Erkennt veraltete Daten, damit Stille nicht mit Ruhe verwechselt wird.
import { VULKANE, STD, TAG } from './config.js';

const QUELLEN = {
  ...Object.fromEntries(Object.keys(VULKANE).map(v => ['beben-' + v, { name: 'Beben', v: [v], grenze: STD }])),
  ...Object.fromEntries(Object.entries(VULKANE).filter(([, c]) => c.stationen).map(([v]) => ['tremor-' + v, { name: 'Tremor', v: [v], grenze: STD }])),
  vona: { name: 'Flugwarnungen', v: Object.keys(VULKANE).filter(v => VULKANE[v].kamera), grenze: 3 * STD },
  hebung: { name: 'Bodenhebung', v: ['flegrei'], grenze: 3 * TAG },
};
export const dauer = ms => (ms < 2 * TAG ? `${Math.max(1, Math.floor(ms / STD))} Std.` : `${Math.floor(ms / TAG)} Tagen`);

/** @param jobs {name: {t, ok, gut}}  `gut` = letzter erfolgreicher Abruf */
export function ausfaelle(jobs, jetzt) {
  const out = [];
  for (const [job, q] of Object.entries(QUELLEN)) {
    const j = jobs[job], gut = j && (j.gut ?? (j.ok ? j.t : null));
    if (gut != null && jetzt - gut > q.grenze) out.push({ job, name: q.name, vulkane: q.v, gut, alter: jetzt - gut });
  }
  return out;
}
export const leseJobs = async db => Object.fromEntries((await db.prepare("SELECT k, v FROM state WHERE k LIKE 'job:%'").all()).results.map(r => [r.k.slice(4), JSON.parse(r.v)]));
