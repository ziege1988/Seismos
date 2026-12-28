// Regelbasierte Kurztexte. Sie beschreiben Messwerte und sagen bewusst keine Eruption voraus.
import { VULKANE, STD, TAG, TREMOR } from './config.js';
import { dauer } from './ausfall.js';

const de = (n, d = 1) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const F = o => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Rome', ...o });
const FU = F({ hour: '2-digit', minute: '2-digit' }), FD = F({ day: 'numeric', month: 'numeric' });
export const uhr = t => FU.format(t);
export const datum = t => FD.format(t);
export const zeitraum = h => ({ 12: 'in zwölf Stunden', 24: 'in 24 Stunden', 168: 'in sieben Tagen', 720: 'in 30 Tagen', 2160: 'in 90 Tagen' })[h] || `in ${h} Stunden`;
const wann = (t, h) => (h > 24 ? `Am ${datum(t)} um ${uhr(t)} Uhr` : `Um ${uhr(t)} Uhr`);
const tiefe = d => (d < 1 ? `rund ${Math.max(100, Math.round(d * 10) * 100)} Meter tief` : `rund ${de(d, d < 10 ? 1 : 0)} Kilometer tief`);
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };

/** @param q Beben mit Magnitude  @param auto Zahl ungeprüfter Meldungen ohne Magnitude  @param mittel übliche Zahl im gleichen Zeitraum */
export function bebenAnalyse(v, h, q, auto, mittel) {
  const c = VULKANE[v], n = q.length;
  const kopf = { titel: `${n} Beben`, unter: zeitraum(h) };
  const kurz = n && Math.max(...q.map(x => x.mag)) >= 3 ? 'Weitere Nachbeben möglich' : v === 'stromboli' ? 'Selten Beben' : 'Weitere schwache Beben';
  const ausblick = n && Math.max(...q.map(x => x.mag)) >= 3
    ? 'Nach Beben dieser Stärke folgen in den nächsten Stunden häufig weitere, meist schwächere. Ein stärkeres ist nicht ausgeschlossen, lässt sich aber nicht vorhersagen.'
    : v === 'flegrei' ? 'Schwache Beben und kurze Schwärme gehören hier zur laufenden Bodenhebung. Einzelne spürbare Beben sind jederzeit möglich. Ein Hinweis auf einen Ausbruch lässt sich aus der Bebenzahl allein nicht ableiten.'
      : v === 'vesuv' ? 'Einzelne schwache, flache Beben unter dem Krater sind am Vesuv normal. Aus der Bebenzahl allein lässt sich kein Ausbruch ableiten.'
        : v === 'etna' ? 'Schwache Beben sind am Ätna alltäglich. Für die Ausbruchsaktivität ist der Tremor aussagekräftiger.'
          : v === 'laach' ? 'Schwache Beben sind in der Osteifel normal, die meisten entstehen an der Ochtendunger Störungszone. Der Vulkan schläft seit rund 13.000 Jahren. Aus der Bebenzahl allein lässt sich kein Erwachen ableiten.'
          : 'Beben ab Magnitude 1 sind am Stromboli selten. Maßgeblich für seine Aktivität ist der Tremor.';
  if (!n) return { ...kopf, titel: 'Keine Beben', haupt: 'In diesem Zeitraum ist kein Beben mit Magnitude gelistet.', neben: auto ? `${auto} automatische Meldungen warten noch auf Prüfung.` : '', bild: ['Es gibt nichts Auffälliges zu sehen.'], ausblick, kurz };
  const max = q.reduce((a, b) => (b.mag > a.mag ? b : a));
  const stark = q.filter(x => x.mag >= 3).length, schwach = q.filter(x => x.mag < 1).length;
  const bild = [];
  if (mittel != null) {
    const f = n / Math.max(mittel, 0.5);
    bild.push(f >= 2 && n >= 5 ? `Das sind deutlich mehr Beben als üblich. Im Mittel der vier Wochen davor waren es ${de(mittel, mittel < 10 ? 1 : 0)} im gleichen Zeitraum.`
      : f <= 0.5 && mittel >= 2 ? `Das ist ruhiger als üblich. Im Mittel der vier Wochen davor waren es ${de(mittel, mittel < 10 ? 1 : 0)}.`
        : `Die Zahl liegt im üblichen Bereich der vier Wochen davor (Mittel: ${de(mittel, mittel < 10 ? 1 : 0)}).`);
  }
  bild.push(stark ? `${stark === 1 ? 'Ein Beben erreichte' : `${stark} Beben erreichten`} mindestens Magnitude 3 und ${stark === 1 ? 'dürfte' : 'dürften'} im Umkreis spürbar gewesen sein.`
    : schwach > n / 2 ? 'Die meisten blieben unter Magnitude 1 und waren nur messbar, nicht spürbar.' : 'Alle blieben unter Magnitude 3.');
  const tief = median(q.filter(x => x.depth != null).map(x => x.depth));
  if (tief != null) bild.push(`Die typische Herdtiefe lag bei ${de(tief, tief < 10 ? 1 : 0)} Kilometern.`);
  if (auto) bild.push(`${auto} automatische ${auto === 1 ? 'Meldung hat' : 'Meldungen haben'} noch keine Magnitude und ${auto === 1 ? 'fehlt' : 'fehlen'} im Diagramm.`);
  return { ...kopf, haupt: `${wann(max.t, h)} war das stärkste Beben mit Magnitude ${de(max.mag)}.`, neben: max.depth == null ? '' : `Der Bebenherd lag ${tiefe(max.depth)}.`, bild, ausblick, kurz };
}

/** Texte zur Tiefen- und Kartenansicht. */
export function bebenOrte(v, q) {
  const c = VULKANE[v], t = q.filter(x => x.depth != null), o = q.filter(x => x.lat != null && x.lon != null), km = x => `${de(x, x < 10 ? 1 : 0)} km`, out = {};
  const frage = 'Einordnung', ausblick = 'Wandern Beben über Tage deutlich nach oben oder an einen neuen Ort, kann das auf Bewegung im Untergrund hinweisen. Einzelne Verschiebungen sind normal, denn schwache Beben lassen sich nur ungenau orten.';
  const leer = { haupt: 'In diesem Zeitraum gibt es keine Beben mit Ortsangabe.', neben: '', bild: [], kurz: 'Keine Einschätzung', ausblick, frage };
  if (!t.length) out.tiefe = leer;
  else {
    const m = median(t.map(x => x.depth)), h = t.length >> 1, a = median(t.slice(0, h).map(x => x.depth)), b = median(t.slice(h).map(x => x.depth)), d = b - a;
    const trend = t.length < 20 ? null : Math.abs(d) < Math.max(.4, .3 * a) ? 0 : Math.sign(d);
    out.tiefe = { haupt: `Die meisten Beben lagen um ${km(m)} Tiefe.`, neben: trend == null ? 'Für einen Trend sind es zu wenige Beben.' : trend ? `Zuletzt lagen sie ${trend < 0 ? 'flacher' : 'tiefer'}: ${km(b)} statt ${km(a)}.` : 'Die Tiefe ist gleich geblieben.',
      bild: [`Das flachste lag bei ${km(Math.min(...t.map(x => x.depth)))}, das tiefste bei ${km(Math.max(...t.map(x => x.depth)))}.`, 'Je größer der Punkt, desto stärker das Beben. Null ist die Höhe des Meeresspiegels.', ...(v === 'stromboli' && m > 50 ? ['So tiefe Beben gehören zur abtauchenden Erdplatte unter dem Tyrrhenischen Meer, nicht zum Vulkan selbst.'] : [])], kurz: trend ? `Beben ${trend < 0 ? 'zuletzt flacher' : 'zuletzt tiefer'}` : trend === 0 ? 'Tiefe unverändert' : 'Noch kein Trend', ausblick, frage };
  }
  if (!o.length) out.karte = leer;
  else {
    const la = median(o.map(x => x.lat)), lo = median(o.map(x => x.lon)), ab = (x, y) => [(x.lat - y.lat) * 111.2, (x.lon - y.lon) * 111.2 * Math.cos(y.lat * Math.PI / 180)];
    const [n, e] = ab({ lat: la, lon: lo }, c), r = Math.hypot(n, e), s = median(o.map(x => Math.hypot(...ab(x, { lat: la, lon: lo }))));
    const richtung = ['nördlich', 'nordöstlich', 'östlich', 'südöstlich', 'südlich', 'südwestlich', 'westlich', 'nordwestlich'][Math.round(((Math.atan2(e, n) * 180 / Math.PI + 360) % 360) / 45) % 8];
    out.karte = { haupt: o.length < 5 ? `${o.length === 1 ? 'Ein Beben' : `${o.length} Beben`} mit Ortsangabe, zu wenige für einen Schwerpunkt.` : r < .5 ? `Der Schwerpunkt lag direkt ${c.bezug[1]}.` : `Der Schwerpunkt lag rund ${km(r)} ${richtung} ${c.bezug[0]}.`, neben: o.length > 4 ? `Die Hälfte der Beben lag höchstens ${km(s)} davon entfernt.` : '', bild: ['Je größer der Punkt, desto stärker das Beben. Das stärkste ist hervorgehoben.'], kurz: o.length < 5 ? 'Zu wenige Beben für ein Muster' : s < c.km / 6 ? 'Beben eng beieinander' : 'Beben breit verteilt', ausblick, frage };
  }
  return out;
}

export function tremorAnalyse(v, h, p, basis) {
  const kopf = { titel: 'Tremor', unter: zeitraum(h) };
  let kurz = v === 'stromboli' ? 'Kleine Ausbrüche wie üblich' : 'Keine auffällige Änderung';
  const ausblick = v === 'stromboli'
    ? 'Der Stromboli ist dauerhaft aktiv, kleine Ausbrüche alle paar Minuten sind normal. Steigt der Tremor über Stunden stark an, sind kräftigere Ausbrüche oder Lavaströme möglich.'
    : 'Ein rascher, anhaltender Anstieg des Tremors geht am Ätna oft Lavafontänen voraus. Schwankungen durch Wind und Wetter an der Gipfelstation sind normal.';
  if (!p.length || !basis) return { ...kopf, titel: 'Keine Daten', haupt: 'Für diesen Zeitraum liegen noch keine Signale vor.', neben: '', bild: [], ausblick, kurz: 'Noch keine Einschätzung', faktor: null };
  const jetzt = median(p.slice(-3).map(x => x.v)), f = jetzt / basis, max = p.reduce((a, b) => (b.v > a.v ? b : a));
  const wort = f >= TREMOR.faktor ? 'Stark erhöht' : f >= TREMOR.erhoeht ? 'Erhöht' : f <= 0.6 ? 'Ruhig' : 'Normal';
  const k = Math.max(6, p.length >> 2), vor = median(p.slice(-2 * k, -k).map(x => x.v)), nun = median(p.slice(-k).map(x => x.v));
  const trend = nun / vor > 1.25 ? 'Zuletzt steigt er an.' : nun / vor < 0.8 ? 'Zuletzt geht er zurück.' : 'Zuletzt verläuft er gleichmäßig.';
  if (f >= TREMOR.erhoeht) kurz = v === 'stromboli' ? 'Kräftigere Ausbrüche möglich' : 'Lavafontänen möglich';
  return {
    ...kopf, titel: wort, faktor: f, unter: `${de(f)}-fach des Üblichen`,
    haupt: `Der Tremor liegt aktuell bei ${de(jetzt)} µm/s.`, neben: trend,
    bild: [`Üblich sind an dieser Station ${de(basis)} µm/s (Median der letzten sieben Tage).`, `Der höchste Wert lag am ${datum(max.t)} um ${uhr(max.t)} Uhr bei ${de(max.v)} µm/s.`], ausblick, kurz,
  };
}

export function waermeAnalyse(v, p) {
  const kopf = { titel: `${p.length} ${p.length === 1 ? 'Überflug' : 'Überflüge'}`, unter: 'mit Signal in 30 Tagen' };
  const kurz = v === 'stromboli' ? 'Weitere Wärmesignale' : p.length ? 'Weitere Signale möglich' : 'Vorerst kein Lavasignal';
  const ausblick = 'Satelliten überfliegen den Gipfel nur wenige Male am Tag, und Wolken verdecken das Signal. Eine Lücke bedeutet daher nicht, dass keine Lava zu sehen war.';
  if (!p.length) return { ...kopf, titel: 'Kein Signal', unter: 'in 30 Tagen', haupt: 'Die Satelliten haben am Gipfel keine Wärme erkannt.', neben: '', bild: [], ausblick, kurz };
  const max = p.reduce((a, b) => (b.v > a.v ? b : a)), l = p[p.length - 1];
  return { ...kopf, haupt: `Am ${datum(max.t)} war das Signal mit ${de(max.v)} Megawatt am stärksten.`, neben: `Zuletzt am ${datum(l.t)} um ${uhr(l.t)} Uhr: ${de(l.v)} Megawatt.`, bild: [v === 'stromboli' ? 'Regelmäßige schwache Wärmesignale passen zu den glühenden Schloten des Stromboli.' : 'Wärmesignale am Gipfel deuten auf Lava oder heiße Schlote nahe der Oberfläche hin.', 'Der Wert fasst alle Wärmepunkte eines Überflugs zusammen.'], ausblick, kurz };
}

export function hebungAnalyse(p, gesamt) {
  const kopf = { titel: '–', unter: 'pro Monat' };
  let kurz = 'Hebung hält an';
  const ausblick = 'Die Hebung verläuft in Phasen. Wird sie schneller, nehmen Beben häufig zu. Der jeweils neueste Wert ist laut INGV oft noch vorläufig.';
  if (!p.length) return { ...kopf, haupt: 'Noch kein Bulletin eingelesen.', neben: '', bild: [], ausblick, kurz };
  const l = p[p.length - 1], vor = [...p].reverse().find(x => x.t <= l.t - 28 * TAG);
  const dv = vor ? l.v - vor.v : 0;
  if (dv > 2) kurz = 'Mehr Beben möglich';
  return {
    ...kopf, titel: `${de(l.v, 0)} mm`,
    haupt: dv > 2 ? `Der Boden hebt sich schneller als vor vier Wochen (${de(vor.v, 0)} mm).` : dv < -2 ? `Der Boden hebt sich langsamer als vor vier Wochen (${de(vor.v, 0)} mm).` : 'Der Boden hebt sich gleichmäßig weiter.',
    neben: gesamt ? `Seit Januar 2025 sind es rund ${de(gesamt.total, gesamt.total % 1 ? 1 : 0)} Zentimeter.` : '',
    bild: [`Gemessen wird mit GPS an der Station RITE in Pozzuoli. Die Unsicherheit beträgt ±${de(l.err, 0)} mm.`, `Stand: Wochenbulletin vom ${datum(l.t)}${gesamt ? `, Gesamtwert vom ${datum(gesamt.t)}` : ''}`], ausblick, kurz,
  };
}

/** Text zur Gesamthebung seit Januar 2025. */
export function gesamtAnalyse(p) {
  const g = p.filter(x => x.total), l = g.at(-1), a = l && [...g].reverse().find(x => x.t <= l.t - 84 * TAG);
  if (!l) return null;
  return { titel: `${de(l.total)} cm`, unter: 'seit Januar 2025', haupt: `Der Boden liegt rund ${de(l.total)} cm höher als im Januar 2025.`, neben: a ? `In den letzten zwölf Wochen kamen ${de(l.total - a.total)} cm dazu.` : '', bild: ['Gemessen wird mit GPS an der Station RITE in Pozzuoli.', `Der letzte Gesamtwert stammt vom ${datum(l.t)}. Nicht jedes Wochenbulletin nennt einen, und kleine Rücksprünge sind nachträgliche Korrekturen.`] };
}

const STUFEN = { YELLOW: ['Gelb', 'Der Vulkan zeigt Anzeichen erhöhter Unruhe.'], ORANGE: ['Orange', 'Erhöhte Unruhe oder ein Ausbruch mit wenig oder ohne Asche.'], RED: ['Rot', 'Ein Ausbruch mit viel Asche steht bevor oder läuft.'] };
/** Warnmeldungen eines Vulkans, wichtigste zuerst. stufe 2 = akut, 1 = erhöht. */
export function warnungen(v, { ereignisse, vona, hebung, faktor, ausfall = [] }, jetzt) {
  ereignisse = ereignisse.filter(e => e.kind !== 'beben' || e.mag >= VULKANE[v].pushMag);
  const out = [], b = ereignisse.filter(e => e.kind === 'beben'), s = ereignisse.filter(e => e.kind === 'schwarm').length;
  const frisch = ereignisse.some(e => (e.kind === 'beben' || e.kind === 'schwarm') && jetzt - e.t < TAG) ? 2 : 1;
  if (b.length) {
    const m = b.reduce((x, y) => (y.mag > x.mag ? y : x)), r = b.length - 1;
    const mehr = [r && `${r} ${r === 1 ? 'weiteres stärkeres Beben' : 'weitere stärkere Beben'}`, s && (s === 1 ? 'ein Bebenschwarm' : `${s} Bebenschwärme`)].filter(Boolean).join(' und ');
    out.push({ stufe: frisch, titel: `Beben der Stärke\u00a0${de(m.mag)}`, text: `Am ${datum(m.t)} um ${uhr(m.t)} Uhr.${mehr ? ` Dazu ${mehr} in den letzten sieben Tagen.` : ''}`, quelle: `Eigene Auswertung, Daten ${VULKANE[v].quelle ? 'von ' + VULKANE[v].quelle : 'vom INGV'}`, id: m.id });
  } else if (s) out.push({ stufe: frisch, titel: s === 1 ? 'Bebenschwarm' : `${s} Bebenschwärme`, text: `In den letzten sieben Tagen, zuletzt am ${datum(Math.max(...ereignisse.map(e => e.t)))}.`, quelle: `Eigene Auswertung, Daten ${VULKANE[v].quelle ? 'von ' + VULKANE[v].quelle : 'vom INGV'}` });
  if (faktor >= TREMOR.erhoeht) out.push({ stufe: faktor >= TREMOR.faktor ? 2 : 1, titel: faktor >= TREMOR.faktor ? 'Tremor stark erhöht' : 'Tremor erhöht', text: `Aktuell ${de(faktor)}-fach über dem Üblichen. Kräftigere Ausbrüche sind möglich, sicher ist das nicht.`, quelle: 'Eigene Berechnung aus INGV-Signalen' });
  if (vona && STUFEN[vona.color]) { const [f, t] = STUFEN[vona.color]; out.push({ stufe: vona.color === 'RED' ? 2 : 1, titel: `Flugwarnstufe ${f}`, text: `${t} Gilt seit ${datum(vona.t)}`, quelle: 'Amtliche Meldung des INGV für die Luftfahrt', url: vona.url }); }
  if (hebung.length) {
    const l = hebung.at(-1), a = [...hebung].reverse().find(x => x.t <= l.t - 28 * TAG);
    if (a && l.v - a.v >= 3) out.push({ stufe: 1, titel: 'Schnellere Hebung', text: `${de(l.v, 0)} mm pro Monat statt ${de(a.v, 0)} mm vor vier Wochen. Der neue Wert ist noch vorläufig.`, quelle: `Wochenbulletin des INGV vom ${datum(l.t)}`, url: l.url });
  }
  if (ausfall.length) out.push({ stufe: 0, ausfall: true, titel: `${ausfall.length > 1 ? 'Daten' : ausfall[0].name} seit ${dauer(Math.max(...ausfall.map(a => a.alter)))} nicht aktuell`, text: `Letzter erfolgreicher Abruf: ${ausfall.map(a => `${a.name} am ${datum(a.gut)} um ${uhr(a.gut)} Uhr`).join(', ')}. Bis die Quelle wieder antwortet, können Werte und Meldungen fehlen.`, quelle: 'Seismos versucht es laufend erneut' });
  return out.sort((x, y) => y.stufe - x.stufe);
}

export function bebenEreignis(v, q) {
  const c = VULKANE[v];
  return { id: `${v}-beben-${q.id}`, vulkan: v, kind: 'beben', t: q.t, wert: q.mag, title: `Beben der Stärke\u00a0${de(q.mag)}`, text: `Um ${uhr(q.t)} Uhr Ortszeit, ${c.name}${q.depth == null ? '' : `, ${tiefe(q.depth)}`}. Weitere, meist schwächere Beben sind in den nächsten Stunden möglich.` };
}
