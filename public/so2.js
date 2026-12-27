// Schwefeldioxid aus den Tageskarten von NASA GIBS (Sentinel-5P/TROPOMI).
// Die Werte werden aus den Kartenfarben zurückgerechnet, sind also Schätzungen.
const FARBEN = '082864083573083675083877083979083b7b083c7d083d7f083e8108408308418508428708438908458b08468d08488f084991084b93084c94084d96084e9808509a08519b09529c0a539d0b559f0c56a00d57a10e58a20f5aa3105ba4115ca5125da6135fa71460a81561a91662aa1764ab1865ac1966ad1a67ae1b69af1c6ab01d6bb11e6cb21f6eb3206fb32170b42271b52373b62474b62575b72676b82878b92979b92a7aba2b7bba2d7dbb2e7ebb3080bc3181bd3383be3484be3585bf3686c03888c13989c13a8ac23b8bc23d8dc33e8ec33f8fc44090c54292c64393c64594c74695c84896c94997c94b98ca4d99ca4f9bcb509ccb529dcc539ecd559fce56a0ce58a1cf5aa2cf5ca4d05da5d05fa6d160a7d262a8d363a9d365aad466abd468acd56aadd56caed66eafd670b1d772b2d774b3d876b4d878b5d97ab6d97cb7d97eb8d980b9da82bada84bbdb86bcdb88bedc8abfdc8cc0dd8ec1dd90c2de92c3de94c4df96c5df98c7e099c8e09bc9e09dcae09fcbe1a0cbe1a2cce2a4cce3a6cde4a7cde4a9cee5aacfe5acd0e6add0e6afd1e7b0d2e7b2d3e8b3d3e8b5d4e9b6d4e9b8d5eab9d5eabbd6ebbdd7ebbfd8ecc0d8ecc2d9edc3d9eec5daefc6daefc7dbefc8dcefc9ddf0caddf0cbdef0ccdff0cde0f1cee0f1cfe1f2d0e1f2d1e2f3d1e2f3d2e3f3d3e4f3d4e5f4d5e5f4d6e6f4d7e6f4d8e7f5d9e7f5dae8f5dbe9f5dceaf6ddeaf6deebf7dfebf7e0ecf8e1ecf8e2edf8e3eef8e4eff9e5eff9e6f0f9e7f0f9e8f1fae9f1faeaf2faebf3faecf4fbedf4fbeef5fceff5fcf0f6fdf1f6fdf2f7fdf3f8fdf4f9fef4f9fef5fafef6fafef7fbff'; // amtliche Farbskala: unter 2 DU, dann in Schritten von 0,15 DU
const wert = new Map();
for (let i = 0; i * 6 < FARBEN.length; i++) wert.set(parseInt(FARBEN.slice(i * 6, i * 6 + 6), 16), i ? 2 + (i - 1) * 0.15 : 1);

const EBENE = 'TROPOMI_L2_Sulfur_Dioxide_Total_Vertical_Column';
const wms = (bbox, w, h, ebenen, tag, mehr = '') => `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&SRS=EPSG:4326&BBOX=${bbox}&WIDTH=${w}&HEIGHT=${h}&FORMAT=image/png${mehr}&LAYERS=${ebenen}&TIME=${tag}`;
export const karte = tag => wms('12.3,35.8,17.1,39.4', 800, 600, `BlueMarble_ShadedRelief,${EBENE},Coastlines_15m`, tag);

/** Kräftigster Bereich (oberste 5 %) im Umkreis von rund 50 km um den Ätna, in Dobson-Einheiten. */
export async function tageswert(tag) {
  const r = await fetch(wms('14.4,37.2,15.6,38.2', 60, 50, EBENE, tag, '&TRANSPARENT=TRUE'));
  if (!r.ok || !/image/.test(r.headers.get('content-type'))) return null;
  const b = await createImageBitmap(await r.blob()), c = document.createElement('canvas');
  c.width = b.width; c.height = b.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data, v = [];
  for (let i = 0; i < d.length; i += 4) v.push(d[i + 3] ? wert.get((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]) || 0 : 0);
  v.sort((a, b) => b - a);
  const n = Math.round(v.length * .05);
  return Math.round(v.slice(0, n).reduce((a, b) => a + b, 0) / n * 10) / 10;
}
