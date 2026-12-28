"""Erzeugt aus veröffentlichten seismischen 3D-Modellen die Körper für public/koerper/.

Aufruf: python3 tools/magma.py <Ordner mit dV.dat und velocity_eifel.npz>   (braucht numpy, scipy, scikit-image)
Quellen (beide CC BY 4.0):
  Ätna          Zhang und andere 2025, https://doi.org/10.5281/zenodo.17569039  Datei dV.dat, S-Wellen mindestens 6 % langsamer als üblich
  Laacher See   Zhang 2025, https://doi.org/10.5281/zenodo.14843290  velocity_eifel.npz, Verhältnis Vp/Vs mindestens 1,75
Koordinaten: km östlich, km nördlich, km Tiefe, bezogen auf den Punkt aus src/config.js.
"""
import base64, json, math, pathlib, sys
import numpy as np
from scipy import ndimage
from scipy.interpolate import RegularGridInterpolator as RGI
from skimage import measure

ein, aus = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).parent.parent / 'public/koerper'
aus.mkdir(exist_ok=True)

def schreibe(name, F, t, g, grenze, punkt):
    """Zusammenhängender Bereich über der Grenze, der den Punkt (Ost, Nord, Tiefe) enthält."""
    marke, _ = ndimage.label(F > grenze)
    nr = marke[abs(t - punkt[2]).argmin(), abs(g - punkt[0]).argmin(), abs(g - punkt[1]).argmin()]
    assert nr, 'Punkt liegt außerhalb des Körpers'
    umfeld = ndimage.binary_dilation(marke == nr)
    K = np.pad(np.where(umfeld, F, np.minimum(F, grenze - 1e-3)), 1, constant_values=grenze - .02 * abs(grenze))
    dt, dg = t[1] - t[0], g[1] - g[0]
    v, f, _, _ = measure.marching_cubes(K, grenze, step_size=1)
    p = np.stack([g[0] + (v[:, 1] - 1) * dg, g[0] + (v[:, 2] - 1) * dg, t[0] + (v[:, 0] - 1) * dt], 1)
    netz = [set() for _ in p]
    for a, b, c in f: netz[a] |= {b, c}; netz[b] |= {a, c}; netz[c] |= {a, b}
    for _ in range(4): p = np.array([.5 * p[i] + .5 * p[list(n)].mean(0) if n else p[i] for i, n in enumerate(netz)])  # Rasterstufen glätten
    # Umriss von Süden gesehen, für den Querschnitt
    schatten = np.pad((marke == nr).any(2).astype(float), 3); schatten = ndimage.gaussian_filter(schatten, 1)
    k = max(measure.find_contours(schatten, .5), key=len)[::2]
    umriss = [[round(float(g[0] + (x - 3) * dg), 2), round(float(max(0, t[0] + (y - 3) * dt)), 2)] for y, x in k]
    assert len(p) < 65536
    b = lambda a, typ: base64.b64encode(np.asarray(a, typ).tobytes()).decode()
    (aus / f'{name}.js').write_text(f"// Erzeugt mit tools/magma.py, dort stehen die Quellen (CC BY 4.0). Punkte in 5-Meter-Schritten.\nexport default {{ p: '{b(np.round(p * 200), '<i2')}', i: '{b(f, '<u2')}', umriss: {json.dumps(umriss, separators=(',', ':'))} }};\n")
    print(name, len(p), 'Punkte', len(f), 'Flächen', round((marke == nr).sum() * dt * dg * dg), 'km³, Tiefe', p[:, 2].min().round(1), 'bis', p[:, 2].max().round(1), (aus / f'{name}.js').stat().st_size, 'Bytes')

def gitter(lat, lon, km, n, t, ref=None):
    g = np.linspace(-km, km, n); c = math.cos(math.radians(lat))
    return g, (lon + g / 111.2 / c, lat + g / 111.2) if ref is None else ((lon - ref[0]) * 111.2 * c + g, (lat - ref[1]) * 111.2 + g)

d = np.genfromtxt(ein / 'dV.dat', delimiter=',', skip_header=1)
D, O, A = [np.unique(d[:, i]) for i in range(3)]
V = np.full((len(D), len(O), len(A)), np.nan); V[tuple(np.searchsorted(u, d[:, i]) for i, u in enumerate((D, O, A)))] = d[:, 6]
t = np.arange(-1, 21.1, .8); g, (x, y) = gitter(37.751, 14.994, 26, 66, t)
schreibe('etna', -RGI((D, O, A), V)(np.stack(np.meshgrid(t, x, y, indexing='ij'), -1)), t, g, 6, (-9, 7, 8))

z = np.load(ein / 'velocity_eifel.npz', allow_pickle=False)
t = np.arange(0, 13.1, .5); g, (x, y) = gitter(50.412, 7.270, 15, 61, t, (7.3, 50.4))
schreibe('laach', RGI((z['x'], z['y'], z['z']), z['sp'])(np.stack(np.meshgrid(t, x, y, indexing='ij'), -1)[..., [1, 2, 0]]), t, g, 1.75, (3, -3, 6))
