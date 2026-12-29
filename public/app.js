import { el, diagramm, funke, uhr, tag, lang } from '/chart.js';
import { karte, tageswert } from '/so2.js';
import { bebenkarte } from '/karte.js';
import { querschnitt } from '/schnitt.js';
import { MAGMA, koerperdaten } from '/magma.js';

const TAG = 864e5, app = document.getElementById('app'); let angemeldet = true;
// /tablet läuft eingebettet in Home Assistant. Dort kommen keine Cookies an, deshalb merkt sich diese Ansicht den Zugang selbst.
const TAFEL = document.documentElement.classList.contains('tafel'); let zugang = null; if (TAFEL) try { zugang = localStorage.getItem('zugang'); } catch { /* ohne Speicher gilt die Anmeldung bis zum Schließen */ }
const V = {
  flegrei: { name: 'Campi Flegrei', ort: 'bei Neapel', dia: ['beben', 'hebung'], h: 24, p: [.82, .3], krater: { lat: 40.827, lon: 14.139, name: 'Solfatara' }, km: 9 },
  vesuv: { name: 'Vesuv', ort: 'bei Neapel', dia: ['beben'], h: 168, p: [.78, .36], krater: { lat: 40.821, lon: 14.426, name: 'Vesuv' }, km: 9 },
  etna: { name: 'Ätna', ort: 'Sizilien', dia: ['beben', 'tremor', 'waerme', 'so2'], cam: ['Emov', 'Emot'], h: 720, p: [.86, .26], krater: { lat: 37.751, lon: 14.994, name: 'Ätna' }, km: 50 },
  stromboli: { name: 'Stromboli', ort: 'Äolische Inseln', dia: ['tremor', 'waerme', 'beben'], cam: ['Scv', 'Sct'], h: 2160, p: [.76, .28], krater: { lat: 38.789, lon: 15.213, name: 'Stromboli' }, km: 30 },
  laach: { name: 'Laacher See', ort: 'Osteifel', dia: ['beben'], h: 2160, p: [.84, .32], krater: { lat: 50.412, lon: 7.270, name: 'Laacher See' }, km: 24 },
};
const K = { beben: 'Beben', hebung: 'Bodenhebung', tremor: 'Tremor', waerme: 'Wärme', so2: 'Schwefeldioxid' };
const BEREICH = { diagramme: 'Diagramme', webcams: 'Webcams', archiv: 'Archiv' };
const ZEIT = { beben: [[12, '12 Std.'], [24, '24 Std.'], [168, '7 Tage'], [720, '30 Tage'], [2160, '90 Tage']], tremor: [[12, '12 Std.'], [24, '24 Std.'], [168, '7 Tage']] };
const STUFE = ['Keine Warnung', 'Erhöht', 'Akut'];
const SICHT = { beben: [['staerke', 'Stärke'], ['tiefe', 'Tiefe'], ['karte', 'Karte']], hebung: [['monat', 'Pro Monat'], ['gesamt', 'Gesamt']] };
/** Der wichtigste Grund steht direkt neben der Stufe. */
const grund = k => { const w = k.warnungen[0]; return !w ? STUFE[0] : w.ausfall ? w.titel : `${STUFE[k.stufe]} · ${w.titel}`; };

/** Baut Elemente; Texte landen immer als Text im Dokument, nie als HTML. */
const h = (n, a = {}, ...k) => { const e = document.createElement(n); for (const [x, v] of Object.entries(a || {})) if (x.startsWith('on')) e.addEventListener(x.slice(2), v); else if (v === true) e.setAttribute(x, ''); else if (v != null && v !== false) e.setAttribute(x, v); e.append(...k.flat(Infinity).filter(x => x != null && x !== '')); return e; };
class Anmeldung extends Error {}
const ausweis = () => (zugang ? { authorization: 'Bearer ' + zugang } : {});
/** Setzt ein gespeichertes Bild. Auf dem Tablet geht der Zugang beim Laden mit. */
function quelle(im, u) {
  if (!TAFEL) { im.src = u; return im; }
  fetch(u, { headers: ausweis() }).then(r => (r.ok ? r.blob() : null)).then(b => { if (b) { const o = URL.createObjectURL(b); aufraeumen.push(() => URL.revokeObjectURL(o)); im.src = o; } }).catch(() => {});
  return im;
}
/** Auf dem Tablet liegt der Inhalt in Spalten, am Handy bleibt er untereinander. */
const wand = (art, k) => (TAFEL ? [h('div', { class: 'wand ' + art }, k)] : k);
const gruppen = (k, neu) => k.flat(Infinity).filter(x => x).reduce((g, x) => { if (!g.length || neu(x)) g.push([]); g.at(-1).push(x); return g; }, []).map(g => h('div', {}, g));
async function api(p, post) {
  const r = await fetch('/api/' + p, post ? { method: 'POST', headers: { 'content-type': 'application/json', ...ausweis() }, body: JSON.stringify(post) } : { headers: ausweis() });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && p !== 'login') throw new Anmeldung();
  if (!r.ok) throw new Error(d.fehler || 'Der Server antwortet nicht. Bitte später erneut versuchen.');
  return d;
}
const zahl = (n, d = 1) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const heute = () => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Rome', day: 'numeric', month: 'long', year: 'numeric' }).format(Date.now());
const zahnrad = () => {
  const z = Array.from({ length: 32 }, (_, i) => { const w = (i - .5) / 32 * 2 * Math.PI, r = i % 4 < 2 ? 10 : 7.4; return `${(12 + r * Math.sin(w)).toFixed(2)} ${(12 - r * Math.cos(w)).toFixed(2)}`; }).join('L');
  const s = el('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'aria-hidden': 'true' }); s.append(el('path', { d: `M${z}Z` }), el('circle', { cx: 12, cy: 12, r: 3.2 })); return s;
};
const kopf = () => h('header', { class: 'kopf' }, h('a', { href: '#/' }, h('img', { src: '/logo.svg', alt: 'Seismos, zur Startseite', width: 128, height: 34 })), h('time', { class: 'mono' }, heute()), h('a', { class: 'zahnrad', href: '#/einstellungen', 'aria-label': 'Einstellungen' }, zahnrad()));
const kameraUrl = (cam, t) => { const d = new Date(Math.floor(t / 18e4) * 18e4), i = d.toISOString(), n = (d.getUTCHours() * 60 + d.getUTCMinutes()) / 3; return `https://www.ct.ingv.it/dati/webcams/${cam}/${i.slice(0, 10).replaceAll('-', '')}/${i.slice(11, 13)}00/${cam}${String(n).padStart(4, '0')}.jpg`; };

// Höhenlinien im Hintergrund, je Vulkan mit eigenem Zentrum
function linien([px, py]) {
  const c = document.getElementById('linien'), r = c.getBoundingClientRect(), q = Math.min(devicePixelRatio || 1, 3), x = c.getContext('2d');
  c.width = r.width * q; c.height = r.height * q; x.scale(q, q);
  const X = r.width * px, Y = r.height * py, R = 230;
  const g = x.createRadialGradient(X, Y, 0, X, Y, 90); g.addColorStop(0, 'rgba(236,138,76,.75)'); g.addColorStop(.3, 'rgba(217,113,60,.32)'); g.addColorStop(1, 'rgba(217,113,60,0)'); x.fillStyle = g; x.fillRect(0, 0, r.width, r.height);
  for (let i = 1; i < 34; i++) {
    const b = i / 34 * R + 4; x.beginPath();
    for (let a = 0; a <= 180; a++) { const w = a / 90 * Math.PI, z = i / 34, k = b * (1 + z * (.2 * Math.sin(2 * w + px * 9) + .13 * Math.sin(3 * w + 1.3 + i * .05) + .05 * Math.sin(7 * w + i * .16))); x.lineTo(X + Math.cos(w) * k * 1.12, Y + Math.sin(w) * k); }
    x.strokeStyle = `rgba(233,165,110,${(.5 * (1 - i / 34) ** 1.15).toFixed(3)})`; x.lineWidth = .8; x.stroke();
  }
  x.fillStyle = '#fff1dc'; x.beginPath(); x.arc(X, Y, 4.5, 0, 7); x.fill();
}

const ABSTAND = 6e5; let beruehrt = 0;
const unberuehrt = () => !document.hidden && Date.now() - beruehrt > 12e4 && !document.querySelector('dialog[open]');
let lauf = 0, aufraeumen = [], danach = null; // danach = einmalig nach dem Aufbau der Seite
async function zeige() {
  const nr = ++lauf; aufraeumen.forEach(f => f()); aufraeumen = [];
  const w = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent), v = Object.hasOwn(V, w[0]) ? w[0] : null;
  angemeldet = true;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  linien(v ? V[v].p : [.84, .24]);
  try {
    const s = v ? await vulkan(v, w[1] === 'archiv' || w[1] === 'webcams' && V[v].cam ? w[1] : 'diagramme') : w[0] === 'archiv' && w[1] ? await ereignis(w[1]) : w[0] === 'einstellungen' || w[0] === 'push' ? await einstellungen() : await start();
    if (nr !== lauf) return;
    app.replaceChildren(...s); scrollTo(0, 0); danach?.(); danach = null;
    app.querySelector('.reiter [aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  } catch (e) {
    if (nr !== lauf) return;
    if (e instanceof Anmeldung) return anmelden();
    app.replaceChildren(kopf(), h('p', { class: 'kern' }, 'Die Daten konnten nicht geladen werden.'), h('p', { class: 'fehler' }, e.message), h('button', { class: 'knopf', onclick: zeige }, 'Erneut laden'));
  }
}

function anmelden() {
  angemeldet = false;
  const f = h('p', { class: 'fehler', role: 'alert' }), i = h('input', { type: 'password', autocomplete: 'current-password', id: 'code', required: true });
  app.replaceChildren(h('form', { class: 'anmelden', onsubmit: async e => { e.preventDefault(); try { const r = await api('login', { code: i.value, tafel: TAFEL }); if (TAFEL) { zugang = r.zugang; try { localStorage.setItem('zugang', zugang); } catch { /* siehe oben */ } } zeige(); } catch (x) { f.textContent = x.message; } } },
    h('img', { src: '/logo.svg', alt: 'Seismos' }), h('label', { for: 'code' }, 'Zugangscode'), i, h('button', { class: 'knopf' }, 'Öffnen'), f));
}

const warnfenster = (k, w) => fenster(k.name, w.titel, h('div', { class: 'stufe s' + w.stufe }, h('i'), w.ausfall ? 'Daten nicht aktuell' : STUFE[w.stufe]), h('div', { class: 'text' }, h('p', {}, w.text)),
  h('p', { class: 'quelle' }, w.url ? link(w.url, w.quelle) : w.quelle), h('a', { class: 'knopf', href: w.id ? '#/archiv/' + encodeURIComponent(w.id) : '#/' + k.id }, w.id ? 'Diagramm zum Ereignis' : `Zu ${k.name}`));

const ART = { messung: 'Neue Messung oder Abbildung', kammer: 'Magmaspeicher und Schlote', modell: 'Offene Messdaten' };
/** Funde der letzten vierteljährlichen Prüfung, mit Text zum Einfügen in den Chat. */
function forschungsfenster(f) {
  const n = f.funde.length, st = h('p', { role: 'status', class: 'neben' });
  const kopie = async () => {
    const t = `Seismos hat ${n === 1 ? 'eine neue Veröffentlichung' : n + ' neue Veröffentlichungen'} zu den Magmakammern gefunden. Bitte prüfen, ob sich dadurch Zeichnungen oder Angaben ändern:\n` + f.funde.map(x => `- ${V[x.vulkan].name}: ${x.titel} (${x.quelle}), https://doi.org/${x.id}`).join('\n');
    try { await navigator.clipboard.writeText(t); st.textContent = 'Kopiert. Du kannst die Liste jetzt im Chat einfügen.'; } catch { st.textContent = 'Kopieren hat nicht geklappt.'; }
  };
  fenster('Magmakammern', n === 1 ? 'Eine neue Veröffentlichung' : `${n} neue Veröffentlichungen`, h('div', { class: 'text' }, h('p', {}, `Gefunden bei der Prüfung am ${new Date(f.letzte).toLocaleDateString('de-DE')}. Ausgewählt ist nur nach dem Titel. Ob sich an den Zeichnungen etwas ändert, ist noch nicht geprüft.`)),
    Object.keys(V).map(v => { const l = f.funde.filter(x => x.vulkan === v); return l.length ? [h('h3', {}, V[v].name), h('ul', { class: 'liste' }, l.map(x => h('li', {}, h('a', { href: 'https://doi.org/' + x.id, target: '_blank', rel: 'noopener' }, h('b', { lang: 'en' }, x.titel), h('span', {}, `${ART[x.art]} · ${x.quelle}`)))))] : []; }),
    h('button', { class: 'knopf', onclick: kopie }, 'Liste für den Chat kopieren'), st);
}

/** Steht die Sonne am Vulkan höher als drei Grad unter dem Horizont? Dann zeigt die Sichtkamera etwas. */
const hell = ({ lat, lon }, t) => {
  const r = Math.PI / 180, tage = t / TAG - 10957.5, L = (280.46 + .9856474 * tage) * r, g = (357.528 + .9856003 * tage) * r, l = L + (1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * r, e = 23.439 * r;
  const dek = Math.asin(Math.sin(e) * Math.sin(l)), ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), stunde = (280.46062 + 360.98564737 * tage + lon) * r - ra;
  return Math.asin(Math.sin(lat * r) * Math.sin(dek) + Math.cos(lat * r) * Math.cos(dek) * Math.cos(stunde)) > -3 * r;
};
/** Webcam auf der Tablet-Übersicht: tags Sichtkamera, nachts Wärmekamera, alle drei Minuten neu. */
function webcam(v) {
  const im = h('img', { alt: '' }), text = h('span', {}, V[v].name), k = h('a', { class: 'webcam ' + v, href: `#/${v}/webcams`, 'aria-label': `Webcams ${V[v].name}` }, im, text); let n, cam, t;
  const lade = () => { t = Math.floor((Date.now() - n * 18e4) / 18e4) * 18e4; im.src = kameraUrl(cam, t); };
  const neu = () => { n = 2; cam = V[v].cam[hell(V[v].krater, Date.now()) ? 0 : 1]; lade(); };
  im.addEventListener('load', () => { im.hidden = false; text.textContent = `${V[v].name} · ${CAM[cam]} · ${uhr(t)} Uhr`; });
  im.addEventListener('error', () => { if (n < 8) { n++; lade(); } else { im.hidden = true; text.textContent = `${V[v].name} · gerade kein Kamerabild`; } });
  neu(); const iv = setInterval(() => { if (!document.hidden) neu(); }, 18e4); aufraeumen.push(() => clearInterval(iv));
  return k;
}

async function start() {
  const [d, f] = await Promise.all([api('uebersicht'), api('forschung').catch(e => { if (e instanceof Anmeldung) throw e; return null; })]), neu = f?.funde.length > 0, ruhig = d.filter(k => !k.warnungen.length).map(k => k.name);
  // Das Info-Fenster öffnet sich je Prüfung einmal von selbst, danach bleibt die Zeile unter den Warnmeldungen.
  if (neu && !TAFEL && localStorage.getItem('forschung') !== String(f.letzte)) danach = () => { localStorage.setItem('forschung', f.letzte); forschungsfenster(f); };
  const hinweis = h('p', { class: 'hinweis' }, 'Die Einstufung ist eine eigene Auswertung offener Messdaten und keine amtliche Warnung. Maßgeblich sind INGV und Zivilschutz, für die Eifel der Landeserdbebendienst Rheinland-Pfalz.');
  const karten = h('div', { class: 'karten' }, d.map(k => h('a', { class: 'karte', href: '#/' + k.id },
    h('div', {}, h('h2', {}, k.name), h('div', { class: 'ort' }, k.ort)),
    h('div', { class: 'wert' }, h('b', {}, k.haupt === 'tremor' ? 'Tremor: ' + k.titel : k.titel), h('em', {}, k.unter)),
    h('div', { class: 'vorschau' }, h('small', {}, k.haupt === 'tremor' ? 'µm/s' : 'Magnitude'), funke({ ...k, flaeche: k.haupt === 'tremor', max: k.haupt === 'beben' ? 3 : 0 })),
    h('div', { class: 'stufe s' + k.stufe }, h('i'), h('span', {}, grund(k))))));
  const warnungen = h('section', { class: 'warnungen' }, h('h2', {}, 'Warnmeldungen'),
    d.filter(k => k.warnungen.length).sort((a, b) => b.stufe - a.stufe).map(k => h('article', { class: 'warnung w' + k.stufe }, h('h3', {}, h('a', { href: '#/' + k.id }, k.name)),
      k.warnungen.map(w => h('button', { class: 'meldung s' + w.stufe, 'aria-haspopup': 'dialog', onclick: () => warnfenster(k, w) }, h('i'), h('b', {}, w.titel))))),
    ruhig.length ? h('p', { class: 'ruhig' }, `${new Intl.ListFormat('de').format(ruhig)}: keine Warnmeldungen.`) : '');
  const neues = neu ? h('div', { class: 'zeilen' }, h('button', { 'aria-haspopup': 'dialog', onclick: () => forschungsfenster(f) }, h('b', {}, 'Neues zu den Magmakammern'), h('span', {}, String(f.funde.length)))) : '';
  return TAFEL ? [kopf(), ...wand('uebersicht', [karten, h('div', { class: 'seite' }, warnungen, neues), Object.keys(V).filter(v => V[v].cam).map(webcam), h('p', { class: 'hinweis' }, hinweis.textContent, ' Kamerabilder: INGV, Osservatorio Etneo (CC BY 4.0).')])] : [kopf(), karten, warnungen, neues, hinweis];
}

const kopfVulkan = (v, b) => { const [k, ...z] = titelzeile(v, b); return TAFEL ? [k, h('div', { class: 'titelzeile' }, z)] : [k, ...z]; };
const titelzeile = (v, b) => [kopf(), h('a', { class: 'zurueck', href: '#/' }, '‹ Alle Vulkane'), h('h1', {}, V[v].name, h('em', {}, V[v].ort)),
  h('nav', { class: 'reiter', 'aria-label': 'Bereiche ' + V[v].name }, Object.keys(BEREICH).filter(k => k !== 'webcams' || V[v].cam).map(k => h('a', { href: `#/${v}${k === 'diagramme' ? '' : '/' + k}`, 'aria-current': k === b && 'page' }, BEREICH[k])))];
const titel = (kat, a, b) => [h('div', { class: 'kicker' }, K[kat]), h('h2', { class: 'gross' }, a, h('em', {}, b))];
const achse = (l, r) => h('div', { class: 'achse' }, h('b', {}, l), h('span', {}, r));
/** Rundes Kreuz, in allen Fenstern gleich. */
const kreuz = d => { const s = el('svg', { viewBox: '0 0 24 24', width: 20, height: 20, 'aria-hidden': 'true' }); s.append(el('path', { d: 'M6 6l12 12M18 6L6 18', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round' })); return h('button', { class: 'kreuz', 'aria-label': 'Schließen', onclick: () => d.close() }, s); };
/** Fenster, das von unten aufgeht. Schließt per Knopf, Tippen daneben oder Escape. */
function fenster(kicker, titel, ...inhalt) {
  const d = document.getElementById('blatt');
  d.replaceChildren(h('div', { class: 'blattkopf' }, h('div', { class: 'kicker' }, kicker), kreuz(d)), h('h2', { id: 'blatt-titel' }, titel), ...inhalt.flat(Infinity).filter(x => x));
  d.showModal(); d.scrollTop = 0;
}
/** Zwei schmale Zeilen unter jedem Diagramm, die Einzelheiten öffnen sich als Fenster. */
const texte = (name, a, mehr = []) => h('div', { class: 'zeilen' },
  h('button', { 'aria-haspopup': 'dialog', onclick: () => fenster(name, 'Was du siehst', a.haupt && h('p', { class: 'kern' }, a.haupt), a.neben && h('p', { class: 'neben' }, a.neben), h('div', { class: 'text' }, a.bild.map(x => h('p', {}, x))), mehr) }, h('b', {}, 'Was du siehst')),
  h('button', { 'aria-haspopup': 'dialog', onclick: () => fenster(name, a.frage || 'Was zu erwarten ist', h('p', { class: 'kern' }, a.kurz + '.'), h('div', { class: 'text' }, h('p', {}, a.ausblick))) }, h('span', {}, a.frage || 'Zu erwarten'), h('b', {}, a.kurz)));
const tabelle = (kopfz, z) => h('details', {}, h('summary', {}, 'Werte als Tabelle'), h('table', {}, h('tr', {}, kopfz.map(x => h('th', { scope: 'col' }, x))), z.map(r => h('tr', {}, r.map(x => h('td', {}, x))))));
const link = (u, t) => h('a', { href: u, target: '_blank', rel: 'noopener' }, t);

async function vulkan(v, b) {
  if (b === 'webcams') return [...kopfVulkan(v, b), ...await kamera(v).then(k => (TAFEL ? wand('webcams', gruppen(k, x => x.tagName === 'H2')) : k))];
  if (b === 'archiv') return [...kopfVulkan(v, b), ...wand('archiv', await archiv(v))];
  return [...kopfVulkan(v, b), ...wand('diagramme', await Promise.all(V[v].dia.map((k, i) => abschnitt(v, k, i === 0))))];
}

const FORM = {}; // gemessene Magmakörper
/** Ein Diagramm mit Text. Jeder Abschnitt lädt für sich, ein Ausfall betrifft nur ihn. */
async function abschnitt(v, kat, warten) {
  const box = h('section', { class: 'abschnitt', 'aria-label': K[kat] }, h('div', { class: 'kicker' }, K[kat]), h('p', { class: 'quelle' }, 'Wird geladen …'));
  let std = kat === 'beben' ? V[v].h : 24, nr = 0, sicht = SICHT[kat]?.[0][0], d;
  const wahlen = { tiefe: 'schnitt', karte: 'raum', magma: { raum: true, schnitt: v !== 'stromboli' } }; // Am Stromboli liegen die Beben viel tiefer als der Magmaspeicher, der Querschnitt zeigt dort zuerst die Beben
  const male = () => {
    const zeit = ZEIT[kat] && h('div', { class: 'zeit', role: 'group', 'aria-label': 'Zeitraum ' + K[kat] }, ZEIT[kat].map(([x, t]) => h('button', { 'aria-pressed': String(x === std), onclick: () => { std = x; lade(); } }, t)));
    const wahl = SICHT[kat] && (kat !== 'hebung' || d.gesamt) && h('div', { class: 'sicht', role: 'group', 'aria-label': 'Ansicht ' + K[kat] }, SICHT[kat].map(([x, t]) => h('button', { 'aria-pressed': String(x === sicht), onclick: () => { sicht = x; male(); } }, t)));
    const U = { tiefe: [['schnitt', 'Querschnitt'], ['verlauf', 'Zeitverlauf']], karte: [['raum', '3D'], ['flach', 'Von oben']] }[sicht], jetzt = wahlen[sicht];
    const unter = U && h('div', { class: 'unterreiter' }, U.map(([x, t]) => h('button', { 'aria-pressed': String(x === jetzt), onclick: () => { wahlen[sicht] = x; male(); } }, t)),
      (jetzt === 'schnitt' || jetzt === 'raum') && h('button', { class: 'glutwahl', 'aria-pressed': String(wahlen.magma[jetzt]), onclick: () => { wahlen.magma[jetzt] = !wahlen.magma[jetzt]; male(); } }, h('i'), 'Magma') || '');
    box.replaceChildren(...ansicht(v, kat, d, zeit, wahl, sicht, unter, wahlen).filter(x => x));
  };
  const lade = async () => {
    const n = ++nr; box.querySelector('.dia')?.classList.add('laedt');
    try {
      if (kat === 'so2') return box.replaceChildren(...await so2(v));
      const r = await api(`v/${v}/${kat}?h=${std}`); if (n !== nr) return;
      if (kat === 'beben') FORM[v] ??= await koerperdaten(v).catch(() => null);
      d = r; male();
    } catch (e) {
      if (e instanceof Anmeldung) return anmelden();
      box.replaceChildren(h('div', { class: 'kicker' }, K[kat]), h('p', { class: 'fehler' }, e.message), h('button', { class: 'knopf zwei', onclick: lade }, 'Erneut laden'));
    }
  };
  if (TAFEL) { const iv = setInterval(() => { if (unberuehrt()) lade(); }, ABSTAND); aufraeumen.push(() => clearInterval(iv)); }
  const l = lade(); if (warten) await l;
  return box;
}

function ansicht(v, kat, d, zeit, wahl, sicht, unter, wahlen) {
  const a = d.analyse, P = d.punkte, bis = d.bis, von = d.von;
  const spanne = `${tag(von)}, ${uhr(von)} Uhr bis ${tag(bis)}, ${uhr(bis)} Uhr`;
  const t = titel(kat, a.titel, a.unter), O = v === 'laach' ? 'Ortszeit' : 'Ortszeit in Italien';
  if (kat === 'beben') {
    const max = Math.max(...P.map(p => p.v)), g = v === 'flegrei' || v === 'vesuv';
    const info = [h('p', { class: 'quelle' }, `Eigene Auswertung · ${spanne}`, h('br'), v === 'laach' ? 'Erdbebenstation Bensberg, Universität zu Köln. Maßgeblich ist der Landeserdbebendienst Rheinland-Pfalz.' : g ? 'Vorläufige Daten · INGV, Osservatorio Vesuviano · GOSSIP' : 'Vorläufige Daten · INGV, Erdbebendienst (FDSN)'), tabelle(['Zeit', 'Tiefe', 'Magnitude'], [...P].reverse().slice(0, 150).map(p => [lang(p.t), p.tiefe == null ? '–' : zahl(p.tiefe) + ' km', zahl(p.v)]))];
    const fehlt = m => [m.ausserhalb && `${m.ausserhalb} ${m.ausserhalb === 1 ? 'liegt' : 'liegen'} außerhalb des Ausschnitts`, m.ohneOrt && `${m.ohneOrt} ${m.ohneOrt === 1 ? 'hat' : 'haben'} keine Ortsangabe`, m.tiefer && `${m.tiefer} ${m.tiefer === 1 ? 'liegt' : 'liegen'} tiefer im Erdmantel und ${m.tiefer === 1 ? 'erscheint' : 'erscheinen'} ohne Magma`].filter(Boolean).join(', ');
    const M = MAGMA[v], magma = wahlen.magma[wahlen[sicht]] && [h('h3', {}, 'Magma'), h('div', { class: 'text' }, h('p', {}, M.text), M.tiefer && h('p', {}, M.tiefer), h('p', {}, M.mantel + ' Der Mantel ist sehr heiß, aber größtenteils fest und nur zu einem kleinen Teil geschmolzen. Aus ihm stammt das Magma letztlich.'), h('p', {}, (M.mess ? 'Der Rand ist in Wirklichkeit fließend.' : 'Die Form ist schematisch. Bekannt ist nur der ungefähre Tiefenbereich.') + ' Gesteinsschichten und Schlote sind Illustration.')), h('p', { class: 'quelle' }, link(M.url, M.quelle), M.url2 && [h('br'), link(M.url2, M.quelle2)], M.url3 && [h('br'), link(M.url3, M.quelle3)], M.url4 && [h('br'), link(M.url4, M.quelle4)], h('br'), link(M.urlM, M.quelleM))];
    if (sicht === 'tiefe' && wahlen.tiefe === 'schnitt') {
      const m = querschnitt({ vulkan: v, punkte: P, ort: V[v].krater, km: V[v].km, magma: wahlen.magma.schnitt, form: FORM[v] }), f = fehlt(m);
      return [...t, wahl, zeit, unter, achse('Tiefe (km)', 'Blick nach Norden'), m.box, f && h('p', { class: 'quelle' }, f + '.'),
        texte(K[kat], { ...d.tiefe, bild: [...d.tiefe.bild, `Der Schnitt läuft von West nach Ost durch ${v === 'flegrei' ? 'die Solfatara' : v === 'laach' ? 'den Laacher See' : 'den Vulkan'}. Beben nördlich und südlich davon sind auf diese Ebene übertragen. Unten steht die Entfernung in Kilometern.`, m.massstab ? 'Landschaft und Tiefe haben denselben Maßstab.' : 'Die Landschaft ist zur besseren Erkennbarkeit nicht im Maßstab der Tiefe gezeichnet.'] }, [magma, ...info, h('p', { class: 'quelle' }, 'Geländehöhen: SRTM über NASA GIBS')])];
    }
    if (sicht === 'tiefe') {
      const T = P.filter(p => p.tiefe != null).map(p => ({ t: p.t, v: p.tiefe, mag: p.v })), top = T.reduce((x, p) => (!x || p.mag > x.mag ? p : x), null);
      return [...t, wahl, zeit, unter, achse('Tiefe (km)', O), diagramm({ von, bis, punkte: T, art: 'tiefe', max: 1, betont: p => p === top, marke: p => zahl(p.mag), kopf: p => `${zahl(p.v)} km tief`, tipp: p => `Magnitude ${zahl(p.mag)}`, titel: 'Tiefe der Beben' }), texte(K[kat], d.tiefe, info)];
    }
    if (sicht === 'karte' && wahlen.karte === 'raum') {
      const platz = h('div', { class: 'raumplatz' }, h('p', { class: 'quelle' }, '3D-Ansicht wird geladen …')), fuss = h('p', { class: 'quelle' }, 'Antippen öffnet die Karte groß.' + (v === 'stromboli' && wahlen.magma.raum ? ' Ab 15 km ist die Tiefe gestaucht, damit auch die Beben ins Bild passen.' : '')), zusatz = h('p', {});
      import('/raum.js').then(r => r.raumkarte({ vulkan: v, punkte: P, ort: V[v].krater, km: V[v].km, magma: wahlen.magma.raum })).then(m => {
        platz.replaceChildren(m.box); const f = fehlt(m); if (f) fuss.append(h('br'), f + '.');
        zusatz.textContent = v === 'stromboli' && wahlen.magma.raum ? 'Bis 15 km Tiefe gilt derselbe Maßstab wie für die Fläche, darunter ist die Tiefe stark gestaucht. Der Berg ist rund doppelt so hoch gezeichnet, wie er ist.' : m.massstab ? 'Höhe und Tiefe haben denselben Maßstab wie die Fläche.' : 'Höhe und Tiefe sind zur besseren Erkennbarkeit anders skaliert als die Fläche.';
      }).catch(e => platz.replaceChildren(h('p', { class: 'fehler' }, e.message)));
      return [...t, wahl, zeit, unter, platz, fuss, texte(K[kat], d.karte, [h('div', { class: 'text' }, zusatz, h('p', {}, 'Die grauen Häuser zeigen Städte zur Orientierung. Ihre Fläche entspricht der echten bebauten Fläche nach OpenStreetMap, die einzelnen Häuser sind nur Symbole.')), magma, ...info, h('p', { class: 'quelle' }, 'Gelände: SRTM über NASA GIBS')])];
    }
    if (sicht === 'karte') {
      const m = bebenkarte({ punkte: P, ort: V[v].krater, km: V[v].km }), f = fehlt(m);
      return [...t, wahl, zeit, unter, achse('Orte der Beben', f ? '' : 'Punktgröße nach Stärke'), m.box, f && h('p', { class: 'quelle' }, f + '.'), texte(K[kat], d.karte, info)];
    }
    return [...t, wahl, zeit, achse(g ? 'Magnitude (Md)' : 'Magnitude', O), diagramm({ von, bis, punkte: P, max: Math.max(3, Math.ceil(max)), schritt: 1, betont: p => p.v >= 3 || p.v === max, praefix: 'Magnitude ', tipp: p => p.tiefe == null ? '' : zahl(p.tiefe) + ' km tief', titel: `${a.titel} ${a.unter}` }), texte(K[kat], a, info)];
  }
  if (kat === 'tremor') {
    const m = P.length ? Math.max(...P.map(p => p.v)) : 0;
    return [...t, zeit, achse('Bodenschwingung (µm/s)', O), diagramm({ von, bis, punkte: P, art: 'flaeche', luecke: d.h > 24 ? 2 * 36e5 : 40 * 6e4, basis: d.basis, betont: p => p.v === m, einheit: 'µm/s', stellen: 1, titel: 'Tremorverlauf' }),
      texte(K[kat], a, [h('p', { class: 'quelle' }, `Eigene Berechnung · 0,5 bis 5 Hz · Station ${d.station || '–'}`, h('br'), 'Rohsignale: INGV, Netz IV (EIDA)'), tabelle(['Zeit', 'µm/s'], [...P].reverse().slice(0, 100).map(p => [lang(p.t), zahl(p.v, 2)]))])];
  }
  if (kat === 'waerme') {
    const m = P.length ? Math.max(...P.map(p => p.v)) : 0;
    return [...t, achse('Strahlungsleistung (MW)', O), diagramm({ von, bis, punkte: P, betont: p => p.v === m, einheit: 'MW', tipp: p => `${p.n} Punkte`, titel: 'Wärmesignale' }),
      texte(K[kat], a, [h('p', { class: 'quelle' }, 'Satelliten NOAA-20 und NOAA-21 · NASA FIRMS, vorläufig', h('br'), 'Aufzeichnung in Seismos seit 20. Dezember 2026'), tabelle(['Überflug', 'Punkte', 'MW'], [...P].reverse().map(p => [lang(p.t), p.n, zahl(p.v)]))])];
  }
  const l = P.at(-1);
  const pdf = [h('p', { class: 'quelle' }, 'INGV, Osservatorio Vesuviano · ', l && link(l.url, 'aktuelles Wochenbulletin (PDF)'))];
  if (sicht === 'gesamt') {
    const G = P.filter(p => p.total).map(p => ({ t: p.t, v: p.total })), q = d.gesamt;
    return [...titel(kat, q.titel, q.unter), wahl, achse('Gesamthebung (cm)', 'Wochenbulletins'), diagramm({ von: G[0].t, bis: G.at(-1).t + 5 * TAG, punkte: G, art: 'flaeche', luecke: Infinity, betont: p => p === G.at(-1), einheit: 'cm', nurTag: true, titel: 'Gesamthebung seit Januar 2025' }),
      texte(K[kat], { ...q, kurz: a.kurz, ausblick: a.ausblick }, [...pdf, tabelle(['Bulletin', 'cm'], [...G].reverse().map(p => [new Date(p.t).toLocaleDateString('de-DE'), zahl(p.v)]))])];
  }
  return [...t, wahl, achse('Hebung (mm pro Monat)', 'Wochenbulletins'), diagramm({ von: von - 5 * TAG, bis: bis + 5 * TAG, punkte: P, max: 10, betont: p => p === l || p.v === Math.max(...P.map(q => q.v)) && p === P.find(q => q.v === p.v), stellen: 0, einheit: 'mm pro Monat', nurTag: true, tipp: p => `±${zahl(p.err, 0)} mm`, titel: 'Bodenhebung' }),
      texte(K[kat], a, [h('p', { class: 'quelle' }, 'INGV, Osservatorio Vesuviano · ', l && link(l.url, 'aktuelles Wochenbulletin (PDF)')), tabelle(['Bulletin', 'Unsicherheit', 'mm pro Monat'], [...P].reverse().map(p => [new Date(p.t).toLocaleDateString('de-DE'), '±' + zahl(p.err, 0), zahl(p.v, 0)]))])];
}

async function so2(v) {
  const tage = Array.from({ length: 14 }, (_, i) => new Date(Date.now() - (13 - i) * TAG).toISOString().slice(0, 10));
  const r = await Promise.all(tage.map(t => tageswert(t).catch(() => null)));
  const P = tage.map((t, i) => ({ t: Date.parse(t + 'T12:00:00Z'), v: r[i], tag: t })).filter(p => p.v != null);
  if (!P.length) throw new Error('Die NASA-Karten sind gerade nicht erreichbar.');
  const m = P.reduce((a, b) => (b.v > a.v ? b : a)), l = P.at(-1), wahl = P.filter(p => p.v > 0).at(-1) || l;
  const bild = h('img', { alt: '' }), cap = h('p', { class: 'quelle' });
  const setze = p => { bild.src = karte(p.tag); bild.alt = `Schwefeldioxid über Sizilien am ${tag(p.t)}`; cap.textContent = `Karte vom ${tag(p.t)}: Je heller das Blau, desto mehr Schwefeldioxid.`; };
  setze(wahl);
  const knoepfe = h('div', { class: 'zeit', role: 'group', 'aria-label': 'Kartentag' }, P.slice(-6).map(p => h('button', { 'aria-pressed': String(p === wahl), onclick: e => { knoepfe.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', 'false')); e.currentTarget.setAttribute('aria-pressed', 'true'); setze(p); } }, tag(p.t))));
  const mittel = P.reduce((a, b) => a + b.v, 0) / P.length;
  return [...titel('so2', `${zahl(l.v)} DU`, l.tag === tage.at(-1) ? 'Schwefeldioxid heute' : 'Schwefeldioxid zuletzt'), achse('SO₂ (Dobson-Einheiten)', 'Tageswerte'),
    diagramm({ von: P[0].t - .48 * TAG, bis: l.t + .4 * TAG, punkte: P, betont: p => p === m, einheit: 'DU', nurTag: true, max: 4, titel: 'Schwefeldioxid am Ätna' }),
    knoepfe, h('div', { class: 'karteso2' }, bild), cap,
    texte(K.so2, {
      haupt: `Am ${tag(m.t)} war die Gaswolke mit ${zahl(m.v)} DU am stärksten.`, neben: l.v > mittel * 1.5 ? 'Zuletzt liegt der Wert über dem Zwei-Wochen-Mittel.' : 'Zuletzt liegt der Wert im Rahmen der zwei Wochen.',
      bild: ['Gezeigt ist der kräftigste Bereich im Umkreis von rund 50 Kilometern um den Gipfel.'], kurz: 'Weiter schwankende Werte',
      ausblick: 'Der Ätna gibt ständig Schwefeldioxid ab. Mehrere hohe Tage in Folge sprechen für stärkeres Entgasen. Wolken und Rauschen verfälschen einzelne Tage, ein einzelner Wert sagt daher wenig.',
    }, [h('p', { class: 'quelle' }, 'Sentinel-5P/TROPOMI über NASA GIBS · Werte aus den Kartenfarben geschätzt'), tabelle(['Tag', 'DU'], [...P].reverse().map(p => [tag(p.t), zahl(p.v)]))])];
}

const CAM = { Sct: 'Wärmekamera', Emot: 'Wärmekamera', Emov: 'Sichtkamera', Scv: 'Sichtkamera' };
function lupe(src, text) {
  const d = document.getElementById('lupe');
  d.replaceChildren(kreuz(d), h('img', { src, alt: text }), h('p', {}, text)); d.showModal();
}
async function kamera(v) {
  const d = await api(`v/${v}/kamera`);
  const still = h('img', { class: 'standbild', alt: `Aktuelles Wärmebild ${V[v].name}` }); let n = 2;
  still.addEventListener('error', () => { if (n < 8) still.src = kameraUrl(d.cam, Date.now() - ++n * 18e4); });
  const neu = () => { n = 2; still.src = kameraUrl(d.cam, Date.now() - n * 18e4); }; neu();
  const iv = setInterval(neu, 18e4); aufraeumen.push(() => clearInterval(iv));
  const F = { GREEN: 'Grün', YELLOW: 'Gelb', ORANGE: 'Orange', RED: 'Rot' };
  return [h('h2', {}, 'Live'),
    h('div', { class: 'live' }, h('iframe', { src: `https://garr.tv/videos/embed/${d.live}?autoplay=1&muted=1&title=0&warningTitle=0&peertubeLink=0`, title: `Livekanal ${V[v].name}`, allow: 'autoplay; fullscreen', allowfullscreen: true, sandbox: 'allow-same-origin allow-scripts allow-popups' })),
    h('p', { class: 'quelle' }, v === 'stromboli' ? 'INGV-Livekanal der Äolischen Inseln. Er zeigt im Wechsel auch Vulcano.' : 'INGV-Livekanal mit allen Ätna-Kameras.'),
    h('h2', {}, 'Interessanteste Aufnahmen'),
    d.galerie.length ? h('div', { class: 'galerie' }, d.galerie.map(g => { const s = `/api/bild/${v}/${g.cam}/${g.t}`, t = `${lang(g.t)} Uhr · ${CAM[g.cam] || g.cam}`; const im = quelle(h('img', { alt: '', loading: 'lazy' }), s); return h('button', { onclick: () => lupe(im.src, t), 'aria-label': 'Vergrößern: ' + t }, im, h('span', {}, `${tag(g.t)} ${uhr(g.t)}`)); })) : h('p', {}, 'Noch keine Aufnahmen.'),
    h('p', { class: 'quelle' }, v === 'stromboli' ? 'Letzte zwei Tage, automatisch gewählt. Am Stromboli sind das meist Ausbrüche.' : 'Letzte zwei Tage, automatisch nach klarer Sicht gewählt.'),
    h('h2', {}, 'Aktuelles Wärmebild'), h('button', { onclick: () => lupe(still.src, 'Aktuelles Wärmebild'), 'aria-label': 'Wärmebild vergrößern', style: 'display:block;width:100%' }, still),
    d.vona && h('p', { class: 'kern' }, `Flugwarnstufe ${F[d.vona.color] || d.vona.color} seit ${tag(d.vona.t)}`), d.vona && h('p', { class: 'quelle' }, link(d.vona.url, 'INGV-Meldung für die Luftfahrt (PDF, Englisch)')),
    h('p', { class: 'quelle' }, 'Bilder: INGV, Osservatorio Etneo (CC BY 4.0) · Livebild über garr.tv')];
}

async function archiv(v) {
  const d = await api('archiv?vulkan=' + v);
  return [d.length ? h('ul', { class: 'liste' }, d.map(e => h('li', {}, h('a', { href: '#/archiv/' + encodeURIComponent(e.id) }, h('b', {}, e.title), h('span', {}, lang(e.t)), e.bilder ? h('span', {}, `Zeitraffer mit ${e.bilder} Bildern`) : '')))) : h('p', {}, 'Hier erscheinen besondere Ereignisse, sobald sie auftreten.')];
}
async function ereignis(id) {
  const e = await api('archiv/' + encodeURIComponent(id)); if (e.fehler) throw new Error('Dieses Ereignis gibt es nicht mehr.');
  const kat = e.kind === 'tremor' || e.kind === 'vona' ? 'tremor' : 'beben', d = await api(`v/${e.vulkan}/${kat}?h=12&bis=${e.t + 6 * 36e5}`), a = d.analyse, max = Math.max(...d.punkte.map(p => p.v));
  const out = [kopf(), h('a', { class: 'zurueck', href: `#/${e.vulkan}/archiv` }, `‹ Archiv ${V[e.vulkan].name}`), h('div', { class: 'kicker' }, `${V[e.vulkan].name} · ${V[e.vulkan].ort}`), h('h1', { style: 'font-size:clamp(26px,7.4vw,38px)' }, e.title, h('em', {}, lang(e.t) + ' Uhr')), h('p', { class: 'neben' }, e.text)];
  if (e.bilder.length) {
    const im = h('img', { alt: 'Zeitraffer der Wärmekamera' }), sl = h('input', { type: 'range', min: 0, max: e.bilder.length - 1, value: 0, 'aria-label': 'Bild im Zeitraffer' }), cap = h('p', { class: 'quelle' }); let i = 0, spielt = true;
    const vor = e.bilder.map(t => quelle(new Image(), `/api/bild/ereignis/${encodeURIComponent(id)}/${t}`));
    const s = () => { im.src = vor[i].src; sl.value = i; cap.textContent = `Zeitraffer, Bild von ${uhr(e.bilder[i])} Uhr`; }; s(); sl.addEventListener('input', () => { spielt = false; i = +sl.value; s(); });
    const iv = setInterval(() => { if (spielt) { i = (i + 1) % vor.length; s(); } }, 220); aufraeumen.push(() => clearInterval(iv)); out.push(h('div', { class: 'film' }, im), sl, cap);
  }
  out.push(achse(kat === 'beben' ? 'Magnitude' : 'Bodenschwingung (µm/s)', 'Sechs Stunden davor und danach'), diagramm({ von: d.von, bis: d.bis, punkte: d.punkte, art: kat === 'tremor' ? 'flaeche' : 'stiele', basis: d.basis, max: kat === 'beben' ? Math.max(3, Math.ceil(max)) : 0, schritt: kat === 'beben' ? 1 : 0, betont: p => p.v === max || kat === 'beben' && p.v >= 3, titel: e.title }), texte(V[e.vulkan].name, a));
  return TAFEL ? [out[0], ...wand('ereignis', gruppen(out.slice(1), x => x.classList.contains('achse')))] : out;
}

const datenstand = s => [h('h2', {}, 'Datenstand'), s.jobs.length ? h('table', {}, s.jobs.filter(j => j.name !== 'forschung' || !j.ok).sort((a, b) => a.name.localeCompare(b.name)).map(j => h('tr', {}, h('td', {}, NAME(j.name)), h('td', {}, (j.ok ? '' : 'Störung · ') + lang(j.t))))) : h('p', {}, 'Noch kein automatischer Abruf gelaufen.')];
async function einstellungen() {
  if (TAFEL) return [kopf(), h('a', { class: 'zurueck', href: '#/' }, '‹ Alle Vulkane'), h('h1', {}, 'Einstellungen'), ...wand('stand', [...datenstand(await api('stand')), h('p', { class: 'quelle' }, 'Push stellst du in Seismos auf dem Handy ein.')])];
  const [s, f] = await Promise.all([api('stand'), api('forschung').catch(() => null)]), installiert = matchMedia('(display-mode: standalone)').matches || navigator.standalone, kann = 'serviceWorker' in navigator && 'PushManager' in window;
  const st = h('p', { role: 'status', class: 'neben' }), reg = kann && await navigator.serviceWorker.ready, abo = reg && await reg.pushManager.getSubscription();
  const { aktiv, opts: o } = await api('push/stand', { endpoint: abo?.endpoint });
  const haken = (t, an, neu) => h('label', {}, t, h('input', { type: 'checkbox', checked: an, onchange: e => neu(e.target.checked) }));
  const liste = (t, werte, ist, neu) => h('label', { class: 'unter' }, t, h('select', { onchange: e => neu(+e.target.value) }, werte.map(([w, n]) => h('option', { value: w, selected: w === ist }, n))));
  const STAERKE = [2, 2.5, 3, 3.5, 4, 4.5].map(x => [x, 'ab ' + zahl(x)]), TREMOR = [[2, 'ab 2-fach'], [3, 'ab 3-fach'], [5, 'ab 5-fach'], [0, 'aus']], UHR = Array.from({ length: 24 }, (_, i) => [i, i + ' Uhr']);
  const klapp = (an, ...k) => { const b = h('div', {}, k); b.hidden = !an; return b; };
  const vulkane = Object.entries(o.vulkane).map(([k, x]) => {
    const mehr = klapp(x.an, liste('Beben', STAERKE, x.beben, w => { x.beben = w; }), x.tremor != null && liste('Tremor', TREMOR, x.tremor, w => { x.tremor = w; }) || '');
    return [haken(V[k].name, x.an, w => { x.an = w; mehr.hidden = !w; }), mehr];
  });
  const nacht = klapp(o.ruhe.an, liste('Von', UHR, o.ruhe.von, w => { o.ruhe.von = w; }), liste('Bis', UHR, o.ruhe.bis, w => { o.ruhe.bis = w; }), h('p', { class: 'quelle' }, 'Durch kommen nur Beben ab 4,0 (Vesuv und Laacher See ab 3,0), Tremor ab 5-fach und Flugwarnstufe Rot. Alles andere wird nicht nachgeholt, steht aber im Archiv.'));
  const felder = h('div', { class: 'wahl' }, vulkane, h('h3', {}, 'Außerdem melden'), haken('Bebenschwärme', o.schwarm, w => { o.schwarm = w; }), haken('Flugwarnungen', o.vona, w => { o.vona = w; }), haken('Datenausfall über drei Stunden', o.ausfall, w => { o.ausfall = w; }), haken('Neues zu den Magmakammern', o.forschung, w => { o.forschung = w; }), f?.naechste && h('p', { class: 'quelle' }, `Suche nach neuen Studien alle drei Monate. Nächste Prüfung: ${new Date(f.naechste).toLocaleDateString('de-DE')}.`) || '',
    h('h3', {}, 'Nachtruhe'), haken('Nachts nur starke Ereignisse', o.ruhe.an, w => { o.ruhe.an = w; nacht.hidden = !w; }), nacht);
  const an = async () => {
    try {
      if (await Notification.requestPermission() !== 'granted') { st.textContent = 'Mitteilungen sind in den iPhone-Einstellungen für Seismos gesperrt.'; return; }
      const key = Uint8Array.from(atob(s.vapid.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
      const r = await api('push/an', { abo: (await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })).toJSON(), opts: o });
      st.textContent = r.ok ? 'Gespeichert. Push ist aktiv.' : r.fehler;
    } catch (e) { st.textContent = 'Das hat nicht geklappt: ' + e.message; }
  };
  const test = async () => { const a = await reg.pushManager.getSubscription(); const r = a ? await api('push/test', { endpoint: a.endpoint }) : { fehler: 'Push ist noch nicht aktiv.' }; st.textContent = r.ok ? 'Testnachricht ist unterwegs.' : r.fehler; };
  const aus = async () => { const a = await reg.pushManager.getSubscription(); if (a) { await api('push/aus', { endpoint: a.endpoint }); await a.unsubscribe(); } st.textContent = 'Push ist aus.'; };
  return [kopf(), h('a', { class: 'zurueck', href: '#/' }, '‹ Alle Vulkane'), h('h1', {}, 'Einstellungen'), h('h2', {}, 'Push'),
    !kann || !installiert && /iPhone|iPad/.test(navigator.userAgent) ? h('p', { class: 'kern' }, 'Öffne in Safari das Teilen-Menü und wähle „Zum Home-Bildschirm“. Starte Seismos danach von dort, dann kannst du Push einschalten.')
      : !s.vapid ? h('p', { class: 'kern' }, 'Push ist auf dem Server noch nicht eingerichtet.') : [felder, h('button', { class: 'knopf', onclick: an }, aktiv ? 'Speichern' : 'Push einschalten'), h('button', { class: 'knopf zwei', onclick: test }, 'Testnachricht senden'), abo && h('button', { class: 'knopf zwei', onclick: aus }, 'Push ausschalten')], st,
    ...datenstand(s)].flat().filter(x => x);
}
const NAME = n => { const [a, b] = n.split('-'); return ({ beben: 'Beben', tremor: 'Tremor', kamera: 'Kamera', vona: 'Flugwarnungen', waerme: 'Wärme', hebung: 'Bodenhebung', aufnahmen: 'Archivbilder', forschung: 'Studiensuche' }[a] || a) + (V[b] ? ' ' + V[b].name : b ? ' ' + b : ''); };

document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
addEventListener('hashchange', zeige);
let zuletzt = Date.now();
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - zuletzt > 5 * 6e4 && angemeldet) zeige(); zuletzt = Date.now(); });
// Das Tablet bleibt oft an: alle zehn Minuten neue Daten, aber nur solange es sichtbar ist und gerade niemand davor sitzt.
if (TAFEL) {
  for (const n of ['pointerdown', 'wheel', 'scroll', 'keydown']) addEventListener(n, () => { beruehrt = Date.now(); }, { passive: true, capture: true });
  setInterval(() => { if (unberuehrt() && angemeldet && (/^#?\/?$/.test(location.hash) || app.querySelector(':scope > .fehler'))) zeige(); }, ABSTAND);
} else if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
zeige();
