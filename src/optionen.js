// Push-Einstellungen eines Geräts. Reine Funktionen, damit sie testbar bleiben.
import { VULKANE, TREMOR } from './config.js';

const BEBEN = [2, 2.5, 3, 3.5, 4, 4.5], TREM = [0, 2, 3, 5]; // 0 = aus
/** Ergänzt und prüft gespeicherte oder gesendete Einstellungen. `alt` = frühere reine Vulkanauswahl. */
export function optionen(o, alt) {
  o = o && typeof o === 'object' ? o : {};
  const stunde = (x, d) => (Number.isInteger(x) && x >= 0 && x < 24 ? x : d), v = {};
  for (const [id, c] of Object.entries(VULKANE)) {
    const e = o.vulkane?.[id] || {};
    v[id] = { an: typeof e.an === 'boolean' ? e.an : !alt || alt.includes(id), beben: BEBEN.includes(e.beben) ? e.beben : c.pushMag };
    if (c.stationen) v[id].tremor = TREM.includes(e.tremor) ? e.tremor : TREMOR.faktor;
  }
  return { vulkane: v, schwarm: o.schwarm !== false, vona: o.vona !== false, ausfall: o.ausfall !== false, forschung: o.forschung !== false, ruhe: { an: o.ruhe?.an === true, von: stunde(o.ruhe?.von, 22), bis: stunde(o.ruhe?.bis, 7) } };
}

const STUNDE = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: 'numeric', hourCycle: 'h23' });
export function ruhezeit({ ruhe: r }, t) {
  if (!r.an || r.von === r.bis) return false;
  const h = parseInt(STUNDE.format(t));
  return r.von < r.bis ? h >= r.von && h < r.bis : h >= r.von || h < r.bis;
}

/** Ereignisse, die auch in der Nachtruhe gemeldet werden. */
export const stark = e => (e.kind === 'beben' ? e.wert >= (VULKANE[e.vulkan].stark || 4) : e.kind === 'tremor' ? e.wert >= 5 : e.kind === 'vona' && e.farbe === 'RED');

/** Soll dieses Gerät die Meldung bekommen? `vorher` = zuletzt gemeldete Stärke, falls das Ereignis schon bekannt war. */
export function melden(opt, e, vorher, t) {
  const ueber = g => g > 0 && e.wert >= g && !(vorher != null && vorher >= g);
  const v = opt.vulkane[e.vulkan];
  if (e.kind === 'ausfall') return opt.ausfall && !ruhezeit(opt, t);
  if (e.kind === 'forschung') return opt.forschung && !ruhezeit(opt, t) && !ruhezeit({ ruhe: { an: true, von: 21, bis: 8 } }, t); // nie eilig
  if (!v?.an) return false;
  if (!{ beben: () => ueber(v.beben), tremor: () => ueber(v.tremor), schwarm: () => opt.schwarm, vona: () => opt.vona }[e.kind]?.()) return false;
  return stark(e) || !ruhezeit(opt, t);
}
