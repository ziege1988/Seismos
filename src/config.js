// Alle Vulkane, Quellen und Schwellen an einer Stelle.
export const MIN = 60e3, STD = 36e5, TAG = 864e5;

export const VULKANE = {
  flegrei: {
    name: 'Campi Flegrei', ort: 'bei Neapel', lat: 40.827, lon: 14.139, km: 12, bezug: ['von der Solfatara', 'an der Solfatara'],
    diagramme: ['beben', 'hebung'], beben: 'gossip', pushMag: 3, stunden: 24,
  },
  vesuv: {
    name: 'Vesuv', ort: 'bei Neapel', gossip: 'vesuvio', lat: 40.821, lon: 14.426, km: 10, bezug: ['vom Krater', 'am Krater'],
    diagramme: ['beben'], beben: 'gossip', pushMag: 2.5, stark: 3, stunden: 168,
  },
  etna: {
    name: 'Ätna', ort: 'Sizilien', lat: 37.751, lon: 14.994, km: 30, bezug: ['vom Gipfel', 'am Gipfel'],
    diagramme: ['beben', 'tremor', 'waerme', 'so2'], beben: 'fdsn', pushMag: 3, stunden: 720,
    stationen: { ECNE: 621200000, EMFS: 621200000 }, kamera: 'Emot', sicht: 'Emov', galerieAbstand: 120 * MIN, live: 'c6c70a03-e711-4eed-9835-1d02f5a5ec58',
    box: [37.6, 37.9, 14.8, 15.2],
  },
  stromboli: {
    name: 'Stromboli', ort: 'Äolische Inseln', lat: 38.789, lon: 15.213, km: 20, bezug: ['von der Insel', 'an der Insel'],
    diagramme: ['tremor', 'waerme', 'beben'], beben: 'fdsn', pushMag: 3, stunden: 2160,
    stationen: { STRE: 1199520000, STRC: 1199520000 }, kamera: 'Sct', galerieAbstand: 30 * MIN, live: '8790a7a8-211c-4794-bcb2-41e24cd2e322',
    box: [38.75, 38.83, 15.15, 15.27],
  },
  laach: {
    name: 'Laacher See', ort: 'Osteifel', lat: 50.412, lon: 7.270, km: 20, bezug: ['vom Laacher See', 'am Laacher See'],
    // Die Kölner Liste wird von Hand gepflegt und kommt bis zu einen Tag später, daher die längere Frist für Meldungen.
    diagramme: ['beben'], beben: 'koeln', pushMag: 2, stark: 3, frist: 48 * STD, stunden: 2160, quelle: 'der Erdbebenstation Bensberg',
  },
};

export const SCHWARM = { anzahl: 15, fenster: 2 * STD, pause: 12 * STD };
export const TREMOR = { faktor: 3, erhoeht: 2, bins: 3, pause: 12 * STD };
