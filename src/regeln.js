// Erkennung besonderer Ereignisse. Reine Funktionen, damit sie testbar bleiben.
import { SCHWARM, MIN, VULKANE } from './config.js';
import { uhr } from './analyse.js';

/** Bebenschwarm: mindestens `anzahl` Beben im gleitenden Zeitfenster, danach Pause. */
export function schwaerme(v, q, letzter = 0) {
  const t = q.map(x => x.t).sort((a, b) => a - b), out = [];
  for (let i = SCHWARM.anzahl - 1; i < t.length; i++) {
    const a = t[i - SCHWARM.anzahl + 1];
    if (t[i] - a > SCHWARM.fenster || t[i] - letzter < SCHWARM.pause) continue;
    letzter = t[i];
    out.push({ id: `${v}-schwarm-${Math.round(t[i] / 1000)}`, vulkan: v, kind: 'schwarm', t: t[i], title: 'Bebenschwarm', text: `${SCHWARM.anzahl} Beben zwischen ${uhr(a)} und ${uhr(t[i])} Uhr Ortszeit, ${VULKANE[v].name}. Schwärme können Stunden bis Tage anhalten.` });
  }
  return out;
}

/** Die fünf auffälligsten Bilder mit mindestens 30 Minuten Abstand, bei reinen Sichtbildern zwei Stunden. */
export function waehleBilder(b, n = 5, abstand = 30 * MIN) {
  const out = [];
  for (const x of [...b].sort((a, b) => b.score - a.score || b.t - a.t)) {
    if (out.every(o => Math.abs(o.t - x.t) >= (x.score < 1 ? 4 : 1) * abstand)) out.push(x);
    if (out.length === n) break;
  }
  return out;
}
