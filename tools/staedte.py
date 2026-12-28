#!/usr/bin/env python3
"""Erzeugt public/staedte.js: bebaute Fläche der Städte in der 3D-Ansicht als 100-m-Raster.
Grenzen: Nominatim, Bebauung: Farben der Standardkarte (OpenStreetMap-Mitwirkende, ODbL).
Aufruf: python3 tools/staedte.py <Zwischenspeicher>   (braucht numpy, scipy, Pillow; Kacheln werden nur einmal geladen)"""
import base64, io, json, math, os, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as N
C = sys.argv[1]; os.makedirs(C + '/k', exist_ok=True)
IT = 'it'  # In Italien fehlen Wohnflächen oft, dort zählen Gebäude und Straßennetz
# Name: Suche, OSM-Nummer, Zoom, Schwelle, Art, Ausschnitt (Süd, West) für den Hauptort
ST = {'neapel': ('Napoli, Campania, Italia', 40767, 14, .45, IT, None), 'pompeji': ('Pompei, Napoli, Campania, Italia', 40730, 14, .62, IT, None), 'pozzuoli': ('Pozzuoli, Napoli, Italia', 40808, 14, .6, IT, None),
      'catania': ('Catania, Sicilia, Italia', 39230, 14, .45, IT, None), 'taormina': ('Taormina, Messina, Italia', 39384, 14, .6, IT, (37.838, None)),
      'andernach': ('Andernach, Mayen-Koblenz, Deutschland', 541666, 14, .3, 'de', None), 'mayen': ('Mayen, Mayen-Koblenz, Deutschland', 541668, 14, .3, 'de', None), 'stromboli': ('Stromboli, Lipari, Italia', 898499112, 15, .3, 'insel', (None, 15.2245))}
FARBE = [(0xe0, 0xdf, 0xdf), (0xf2, 0xda, 0xd9), (0xeb, 0xdb, 0xe8), (0xff, 0xd6, 0xd1), (0xd9, 0xd0, 0xc9), (0xc5, 0xb8, 0xab), (0xff, 0xff, 0xe5)]
hole = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Seismos/1.0'}), timeout=30).read()
def datei(f, u, pause=0):
    if not os.path.exists(f): open(f, 'wb').write(hole(u)); time.sleep(pause)
    return open(f, 'rb').read()
def xy(la, lo, z): n = 2 ** z * 256; return (lo + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * n
aus = {}
for k, (q, nr, z, schwelle, art, teil) in ST.items():
    g = [x for x in json.loads(datei(f'{C}/{k}.json', 'https://nominatim.openstreetmap.org/search?format=jsonv2&polygon_geojson=1&limit=5&q=' + urllib.parse.quote(q), 1.3)) if x['osm_id'] == nr][0]
    s, n, w, e = map(float, g['boundingbox']); a, b = xy(n, w, z), xy(s, e, z); x0, y0, x1, y1 = [int(v // 256) for v in (*a, *b)]
    L = [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]; I = Image.new('RGB', ((x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256))
    with ThreadPoolExecutor(2) as t:
        for (x, y), m in zip(L, t.map(lambda p: datei(f'{C}/k/{z}_{p[0]}_{p[1]}.png', f'https://tile.openstreetmap.org/{z}/{p[0]}/{p[1]}.png'), L)): I.paste(Image.open(io.BytesIO(m)).convert('RGB'), ((x - x0) * 256, (y - y0) * 256))
    P = g['geojson']['coordinates']; P = [P] if g['geojson']['type'] == 'Polygon' else P; M = Image.new('L', I.size, 0); d = ImageDraw.Draw(M)
    for p in P:
        for r, ring in enumerate(p): d.polygon([(xy(la, lo, z)[0] - x0 * 256, xy(la, lo, z)[1] - y0 * 256) for lo, la in ring], fill=0 if r else 255)
    M = np.array(M) > 0; a = np.array(I).astype(np.int16); mpp = 156543.034 * math.cos(math.radians((s + n) / 2)) / 2 ** z
    haus = np.min([np.abs(a - np.array(f, dtype=np.int16)).max(2) for f in (FARBE if art != 'insel' else [FARBE[0], *FARBE[4:6]])], 0) <= 7
    gruen = (a[..., 1] > a[..., 0] + 6) | (a[..., 2] > a[..., 0] + 25)
    if art == IT:
        if schwelle > .5: gruen |= (a[..., 2] < a[..., 0] - 25) & (a[..., 1] > a[..., 0] - 3)
        haus |= (np.abs(a - np.array((0xf2, 0xef, 0xe9), dtype=np.int16)).max(2) > 3) & ~gruen
    if teil and teil[1]: haus[:, :int(xy(n, teil[1], z)[0] - x0 * 256)] = False
    if teil and teil[0]: haus[int(xy(teil[0], w, z)[1] - y0 * 256):] = False
    r = max(3, int(260 / mpp)); dichte = N.uniform_filter((haus & M).astype(np.float32), r) / (N.uniform_filter(M.astype(np.float32), r) + 1e-6)
    U = (dichte > schwelle) & M & ~(N.uniform_filter(gruen.astype(np.float32), r) > .6); U = N.binary_closing(U, iterations=max(1, int(100 / mpp))) & M
    F, m = N.label(U); A = N.sum(U, F, range(1, m + 1)) * mpp ** 2 / 1e6; U = np.isin(F, [i + 1 for i, v in enumerate(A) if v > max(.04, .06 * A.max())])
    # Raster mit 100 m Kantenlänge, Zeilen von Nord nach Süd
    dy = .1 / 111.2; dx = dy / math.cos(math.radians((s + n) / 2)); W, H = math.ceil((e - w) / dx), math.ceil((n - s) / dy)
    R = np.array([[U[min(U.shape[0] - 1, int(xy(n - (j + .5) * dy, w, z)[1] - y0 * 256)), min(U.shape[1] - 1, int(xy(n, w + (i + .5) * dx, z)[0] - x0 * 256))] for i in range(W)] for j in range(H)])
    aus[k] = {'w': round(w, 5), 'n': round(n, 5), 'dx': round(dx, 7), 'dy': round(dy, 7), 'b': W, 'h': H, 'd': base64.b64encode(np.packbits(R.ravel()).tobytes()).decode()}
    print(k, len(L), 'Kacheln, bebaut', round(float(R.sum()) / 100, 1), 'km²')
open(os.path.join(os.path.dirname(__file__), '../public/staedte.js'), 'w').write('// Erzeugt mit tools/staedte.py. Bebaute Flächen als Raster mit 100 m Kantenlänge, © OpenStreetMap-Mitwirkende (ODbL).\nexport default {\n' + ''.join(f'  {k}: {json.dumps(v)},\n' for k, v in aus.items()) + '};\n')
