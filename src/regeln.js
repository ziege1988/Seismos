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

/**
 * Auffälligkeit je Aufnahmezeit, nur aus den Dateigrößen (Map Zeit → Bytes).
 * Wärmekamera: Ein Ausbruch dauert Sekunden und macht genau ein Bild größer als
 * seine Nachbarn, Wolken verändern alle ähnlich. Sichtkamera: Klare Sicht enthält
 * mehr Details als Nebel oder Nacht und ergibt größere Dateien.
 */
export function auffaellig(groessen, sicht) {
  const out = [];
  for (const [t, b] of groessen) {
    if (sicht) { out.push({ t, score: b }); continue; }
    const n = [-2, -1, 1, 2].map(i => groessen.get(t + i * 3 * MIN)).filter(Boolean).sort((a, b) => a - b);
    if (n.length >= 3) { const d = b - n[n.length >> 1]; if (d > 500) out.push({ t, score: d }); }
  }
  return out;
}

/** Die vier auffälligsten Bilder mit zeitlichem Abstand. */
export function waehleBilder(b, n = 4, abstand = 30 * MIN) {
  const out = [];
  for (const x of [...b].sort((a, b) => b.score - a.score || b.t - a.t)) {
    if (out.every(o => Math.abs(o.t - x.t) >= abstand)) out.push(x);
    if (out.length === n) break;
  }
  return out;
}
