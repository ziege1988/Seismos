// Vermutete Magmaspeicher. teile = schematisch, nur der Tiefenbereich ist aus Studien bekannt (von/bis und Radius r in km).
// mess = gemessener Körper aus einem seismischen 3D-Modell (public/koerper/), bis = seine größte Tiefe, mitte = Ort der Beschriftung, oben = Tiefe der Oberkante, falls die Beschriftung darüber stehen soll.
export const MAGMA = {
  flegrei: { schlot: 'ruht', teile: [{ von: 7, bis: 8, r: 3.5 }], text: 'Seismische Messungen zeigen teilweise geschmolzenes Gestein als flache Schicht in etwa 7 bis 8 km Tiefe. Einige neuere Arbeiten vermuten Schmelze schon ab etwa 5 km.', quelle: 'De Landro und andere 2025, mit Bezug auf Zollo 2008', url: 'https://iris.unina.it/retrieve/16c9a87a-9b4a-4ff8-af65-8ffd930b1f99/DeLandroetal2025.pdf' },
  vesuv: { schlot: 'ruht', teile: [{ von: 8, bis: 8.7, r: 11.3 }], text: 'Unter dem Vesuv liegt ab etwa 8 bis 10 km Tiefe eine sehr breite, aber dünne Schicht, die als Magma in festem Gestein gedeutet wird: mindestens 400 Quadratkilometer groß und nach einer Studie höchstens 350 m dick. Hier ist sie zur Erkennbarkeit dicker gezeichnet. Ihr Umriss ist unbekannt, vielleicht reicht sie bis unter die Campi Flegrei. Andere Messungen bestätigen sie nicht.', quelle: 'Größe: Auger und andere 2001, Science (Bericht bei ScienceDaily)', url: 'https://sciencedaily.com/releases/2001/11/011116065452.htm', quelle2: 'Dicke: Nunziata und andere 2006', url2: 'https://arts.units.it/handle/11368/1698582' },
  etna: { schlot: 'offen', teile: [{ von: 3, bis: 9, r: 2.5 }], mess: { bis: 17.5, oben: 5.4, weit: 14.5, mitte: [-9, 7] }, name: 'Weiche Zone', text: 'Der große Körper westlich des Gipfels ist gemessen: Erdbebenwellen laufen dort mindestens 6 % langsamer als üblich. Das spricht für heißes, teilweise geschmolzenes Gestein, nicht für eine mit Magma gefüllte Höhle. Der kleine Körper unter dem Gipfel ist schematisch. Dort ergeben sich aus Hebungen und Senkungen des Bodens zwei Speicher in 3 bis 9 km Tiefe.', quelle: '3D-Modell: Zhang und andere, CC BY 4.0', url: 'https://doi.org/10.5281/zenodo.17569039', quelle2: 'Speicher unter dem Gipfel: Palano und andere 2024', url2: 'https://www.nature.com/articles/s43247-024-01267-0' },
  stromboli: { schlot: 'offen', teile: [{ von: .5, bis: 3, r: .9 }, { von: 7, bis: 11, r: 1.8 }], text: 'Magma steht hier in zwei Bereichen: flach oberhalb von etwa 3 km, wo die ständigen kleinen Ausbrüche entstehen, und tief bei etwa 7 bis 11 km, woher die heftigsten Ausbrüche kommen. Andere Arbeiten nennen für den tiefen 6 bis 9 km.', quelle: 'Insinga und andere 2025', url: 'https://iris.unipa.it/bitstream/10447/688703/2/Insinga%20et%20al%202025.pdf' },
  laach: { teile: [], mess: { bis: 11, weit: 8, mitte: [3.5, -3.5] }, name: 'Magma oder Fluide', text: 'Der Körper ist gemessen: Erdbebenwellen zeigen einen schrägen Schlot, der vom See nach Südosten bis in etwa 11 km Tiefe zieht. Er könnte Restmagma des letzten Ausbruchs sein. Ob es Magma oder heiße Fluide sind, ist offen.', quelle: '3D-Modell: Zhang 2025, GFZ Potsdam, CC BY 4.0', url: 'https://doi.org/10.5281/zenodo.14843290' },
};
/** Tiefe, die mit eingeblendetem Magma mindestens sichtbar sein muss. */
export const magmaTiefe = v => Math.max(MAGMA[v].mess?.bis || 0, ...MAGMA[v].teile.map(t => t.bis)) * 1.08;
/** Halbe Breite in km, die der Ausschnitt mindestens haben muss, damit die ganze Kammer zu sehen ist. */
export const magmaBreite = v => Math.max(MAGMA[v].mess?.weit || 0, ...MAGMA[v].teile.map(t => t.r * 1.23));
/** Gemessener Körper oder null, wenn es für den Vulkan keinen gibt. */
export const koerperdaten = async v => MAGMA[v].mess ? (await import(`/koerper/${v}.js`)).default : null;

// Zeichenstil für Querschnitt und 3D. Schichten, Schlote und ausgefranste Ränder sind Illustration, keine Messung.
export const SCHICHT = ['#7d6650', '#8f7d5e', '#6b5a50', '#766c66', '#5d4b45', '#58565c', '#453f47'];
/** Wellige Schichtgrenze: u = Ort (-1 bis 1), k = Nummer; Ergebnis als Anteil der Gesamttiefe. */
export const grenze = (u, k) => k / SCHICHT.length + .016 * Math.sin(u * 3.1 + k * 1.7) + .009 * Math.sin(u * 7.3 + k * 2.6);
/** Unregelmäßiger Rand einer Linse je Richtung und ihre Dicke von der Mitte (0) bis zum spitzen Rand (1). */
export const rand = w => 1 + .1 * Math.sin(w * 3 + .6) + .06 * Math.sin(w * 5 + 2.1) + .035 * Math.sin(w * 11);
export const dicke = r => Math.pow(Math.max(0, 1 - r * r), .8);
/** Schlote: leicht gewundene Wege [Tiefe unten, Tiefe oben]. Bei ruhenden Vulkanen endet der Schlot unter der Oberfläche. */
export const schlote = (v, tief) => { const M = MAGMA[v], t = M.teile; if (!t.length) return []; const w = t.map((x, i) => [x.von + (x.bis - x.von) * .3, i ? t[i - 1].bis - (t[i - 1].bis - t[i - 1].von) * .3 : M.schlot === 'offen' ? null : x.von * .22]); const l = t.at(-1); if (!M.mess) w.push([tief, l.bis - (l.bis - l.von) * .3]); return w; };
export const windung = z => .5 * Math.sin(z * 1.9) + .3 * Math.sin(z * 4.3 + 1);
