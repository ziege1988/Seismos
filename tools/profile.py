"""Liest einmalig die Geländehöhen: Profil für den Querschnitt (public/profile.js) und Relief für die 3D-Ansicht (public/gelaende/).
Quelle: NASA GIBS, SRTM-Höhenkarte; die Höhen werden aus den amtlichen Kartenfarben zurückgerechnet.
Aufruf: python3 tools/profile.py (braucht Pillow)"""
import base64, io, json, math, pathlib, re, urllib.request
from PIL import Image

ORTE = {'flegrei': (40.827, 14.139, 12), 'vesuv': (40.821, 14.426, 14), 'etna': (37.751, 14.994, 34), 'stromboli': (38.794, 15.211, 26), 'laach': (50.412, 7.270, 22)}
N, F = 241, 4
hole = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Seismos/1.0'}), timeout=30).read()
farben = {tuple(map(int, a.split(','))): max(0, (int(b) + int(c)) // 2) for a, b, c in re.findall(r'rgb="([\d,]+)"[^>]*? value="\[(-?\d+),(-?\d+)\)"', hole('https://gibs.earthdata.nasa.gov/colormaps/v1.3/SRTM_Color_Index.xml').decode())}
out = {}
for v, (lat, lon, km) in ORTE.items():
    d = km / (111.2 * math.cos(math.radians(lat))); g = 2 * d / (N * F)
    u = f'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&SRS=EPSG:4326&BBOX={lon-d},{lat-2*g},{lon+d},{lat+2*g}&WIDTH={N*F}&HEIGHT=4&FORMAT=image/png&LAYERS=SRTM_Color_Index'
    im = Image.open(io.BytesIO(hole(u))).convert('RGB'); p = im.load()
    m = [farben.get(p[x, 2], 0) for x in range(N * F)]
    m = [round(sorted(m[i * F:i * F + F])[F // 2]) for i in range(N)]
    out[v] = {'km': km, 'm': m}
    print(v, 'höchster Punkt', max(m), 'm, Meer', sum(x == 0 for x in m), 'von', N, m[N // 2 - 14:N // 2 + 15])
pathlib.Path(__file__).parent.parent.joinpath('public/profile.js').write_text('// Erzeugt mit tools/profile.py. Höhen in Metern aus der SRTM-Karte von NASA GIBS.\nexport const PROFIL = ' + json.dumps(out, separators=(',', ':')) + ';\n')

# Relief: Quadrat um den Vulkan, Zeilen von Nord nach Süd, Höhen als Bytes (0 bis höchster Punkt)
R, K = 161, 3
for v, (lat, lon, km) in ORTE.items():
    dy = km / 111.2; dx = dy / math.cos(math.radians(lat))
    u = f'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&SRS=EPSG:4326&BBOX={lon-dx},{lat-dy},{lon+dx},{lat+dy}&WIDTH={R*K}&HEIGHT={R*K}&FORMAT=image/png&LAYERS=SRTM_Color_Index'
    im = Image.open(io.BytesIO(hole(u))).convert('RGB')
    g = Image.new('F', im.size); g.putdata([float(farben.get(p, 0)) for p in im.getdata()])
    g = g.resize((R, R), Image.BOX); h = list(g.getdata()); hoch = max(h)
    b = base64.b64encode(bytes(0 if x < .5 else max(1, round(x / hoch * 255)) for x in h)).decode()
    pathlib.Path(__file__).parent.parent.joinpath(f'public/gelaende/{v}.js').write_text(f"// Erzeugt mit tools/profile.py. SRTM-Höhen von NASA GIBS.\nexport default {{ km: {km}, n: {R}, hoch: {round(hoch)}, daten: '{b}' }};\n")
    print(v, round(hoch), 'm', len(b))
