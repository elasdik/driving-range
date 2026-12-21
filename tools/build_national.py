"""Builds js/data/course-national-1..18.js (Greensboro National Golf Club, Summerfield NC) from public data, with the shared steps of the Bryan Park courses: parkland.py, course_lib.py.
Usage: python build_national.py <source dir> <project dir> [hole ...]    needs numpy scipy opencv-python shapely pyproj;  set PREVIEW=<dir> for check pictures
<source dir>: osm.json and rels.json (Overpass, out geom: everything in the window, and the outlines of the fairway relations), dem.npy (.5 m, metres: 2024 state lidar ground, NOAA Digital Coast 15636),
chm.npy and roof.npy (1 m: height above ground and roof returns of the 2015 state lidar points, NOAA 6209), nc.png (.2 m state orthophoto, winter), naip.png (.5 m USDA NAIP, June 2025). All EPSG:26917 with the north-west corner E0, N1.
The map has every hole line, tee, green, fairway, bunker, pond and nearly every path. national.json holds what it lacks: creek beds traced through the lidar, and two pieces of unmown ground."""
import sys
from pathlib import Path
from pyproj import Transformer
from shapely.ops import unary_union
from course_lib import *
from parkland import channels, build_park

SRC, OUT = sys.argv[1], sys.argv[2]; E0, N1, GW, GH, DATUM = 604420, 4014320, 2120, 2220, 210   # u = E-E0 (right), v = N1-N (down), metres; y = elevation - DATUM
COL = ['blue', 'white', 'gold', 'red']; TRACE = json.loads(Path(__file__).with_name('national.json').read_text())
# par, stroke index, card yards: 6902 6345 5714 4813 (golfpass, 18birdies and opengolfapi agree). The mapped tees measure within about 3 yards of it; the older 6806 card is 40 yards out on the 12th and 17th
CARD = [[4, 17, 373, 348, 328, 283], [4, 3, 402, 371, 308, 294], [5, 9, 582, 553, 524, 476], [3, 13, 171, 155, 138, 126], [4, 1, 420, 396, 368, 324], [5, 7, 497, 467, 436, 307], [4, 15, 381, 351, 317, 252], [3, 11, 168, 146, 121, 106], [4, 5, 428, 396, 365, 234],
        [4, 6, 384, 361, 330, 288], [3, 4, 197, 172, 137, 101], [4, 12, 420, 377, 311, 283], [4, 2, 433, 401, 366, 313], [4, 8, 380, 347, 312, 272], [5, 10, 548, 517, 488, 451], [3, 16, 185, 161, 140, 69], [4, 18, 379, 335, 258, 222], [5, 14, 554, 491, 467, 412]]
ell = lambda u, v, a, b, t=0: [(u + a * math.cos(q) * math.cos(t) - b * math.sin(q) * math.sin(t), v + a * math.cos(q) * math.sin(t) + b * math.sin(q) * math.cos(t)) for q in np.linspace(0, 2 * np.pi, 17)]
PADS = {2: [ell(903.5, 957, 6, 4.5, .7)], 6: [ell(811, 1717, 4.6, 4.6)]}   # tees the map lacks: a level pad in the lidar ground (2 gold), a mown ring in the summer photo (6 red)
BEND = {3: {1: (568, 996)}, 6: {1: (809, 1682)}, 18: {1: (1246, 1055)}}   # corners of the map's hole lines that cut the inside of the fairway: moved to its middle on 6 and 18, into its outer half on 3 (only there do all four tees fit the card)
NOTEE = [(780, 1729), (1401, 655), (1385, 638)]      # a mapped ring by the 6th where neither photo shows a tee; the driving range
LEVEL = {1196544229: 226.33, 1196567074: 223.11, 1198467677: 238.46, 1198467678: 230.1, 1196544228: 236.24, 1196381567: None, 1196766263: None, 1196788046: None, 1026820203: None, 1196795225: None}   # ponds; the big ones are levelled in the ground model
WETLAND = [1196567072, 1196567073, 38825757, 38829066]                # marsh: unmown
CLUB = [(1363, 724), (1424, 656), (1030, 690), (1058, 722), (1473, 312)]   # clubhouse, range hut, maintenance, pool: not somebody's home
PAVED = [[(1385, 706), (1440, 657), (1452, 662), (1461, 682), (1476, 704), (1476, 712), (1424, 745), (1408, 744), (1393, 722)], [(1480, 292), (1494, 300), (1504, 325), (1513, 328), (1534, 360), (1521, 368), (1500, 337), (1493, 326)], [(1440, 283), (1452, 273), (1477, 298), (1462, 313), (1450, 308)], [(1043, 703), (1060, 692), (1066, 712), (1040, 722), (1030, 722)]]   # car parks, pool deck, yard
WEDGE = [(1085, 735), (1190, 640), (1217, 680), (1217, 718), (1205, 740), (1140, 775), (1094, 792)]   # wood between the 1st and the 10th
CLEARED = [(1286, 1228), (1378, 1220), (1380, 1275), (1286, 1290)]       # felled between the summer photo and the newer winter one
WINDOW = {3: (135, 110, 70), 7: (150, 170, 70), 8: (190, 170, 100), 9: (140, 110, 90), 17: (180, 130, 80), 18: (160, 90, 100)}   # wider where the lakes lie beside or behind: side, past the green, behind the tee

# ---------- shapes ----------
_T = Transformer.from_crs(4326, 26917, always_xy=True)
def uv(g): e, n = _T.transform([q['lon'] for q in g], [q['lat'] for q in g]); return np.stack([np.array(e) - E0, N1 - np.array(n)], 1)
def round_off(p, k=1):
    """Chaikin corner cutting"""
    p = p[:-1] if np.allclose(p[0], p[-1]) else p
    for _ in range(k): q = np.roll(p, -1, 0); p = np.stack([.75 * p + .25 * q, .25 * p + .75 * q], 1).reshape(-1, 2)
    return p
WIDTH = {'residential': 7.5, 'unclassified': 7.5, 'service': 5, 'path': 2.4, 'footway': 1.8, 'track': 3, 'secondary': 14, 'primary': 14, 'tertiary': 11}
same = lambda p: np.asarray(p); ring = lambda p: [('outer', np.array(p, float))]
shapes = {k: [] for k in 'fairway green tee bunker building road practice'.split()}; holes = {}; tees = []; greens_osm = []; ponds = {}; NATIVE = [np.array(p, float) for p in TRACE['native']]; BRIDGE = []; LAND = None
for e in json.load(open(SRC + '/osm.json', encoding='utf8'))['elements']:
    t = e.get('tags', {}); g = t.get('golf', '')
    if e['type'] != 'way' or len(e.get('geometry') or []) < 2: continue
    p = uv(e['geometry'])
    if p[:, 0].max() < -50 or p[:, 0].min() > GW + 50 or p[:, 1].max() < -50 or p[:, 1].min() > GH + 50: continue
    if e['id'] in LEVEL: ponds[e['id']] = p
    if e['id'] in WETLAND: NATIVE.append(p)
    if t.get('bridge'): BRIDGE.append(p[[0, -1]])
    if g == 'hole': holes[int(t['ref'])] = p
    elif t.get('highway') in WIDTH: shapes['road'].append((p, 3.4 if t.get('service') == 'driveway' else WIDTH[t['highway']]))
    elif t.get('leisure') == 'golf_course': LAND = Polygon(p).buffer(0)
    elif len(p) < 4: continue
    elif t.get('building'): shapes['building'].append(ring(p)) if Polygon(p).area > 20 else None
    elif g == 'bunker': shapes['bunker'].append(ring(round_off(p)))
    elif g == 'fairway': shapes['fairway'].append(ring(round_off(p)))
    elif g == 'green': greens_osm.append(p)
    elif g == 'tee' and np.hypot(*(p.mean(0) - NOTEE[0])) > 5: tees.append(p)
for e in json.load(open(SRC + '/rels.json', encoding='utf8'))['elements']:
    if e['tags']['golf'] == 'fairway': shapes['fairway'] += [ring(round_off(uv(m['geometry']))) for m in e['members'] if m['role'] == 'outer']
for n, k in BEND.items():
    for i, p in k.items(): holes[n][i] = p
greens = {}
for p in greens_osm:
    c = p.mean(0); k = min(holes, key=lambda k: np.hypot(*(holes[k][-1] - c)))
    if np.hypot(*(holes[k][-1] - c)) < 15 and k not in greens: greens[k] = Polygon(round_off(p)).buffer(0)
    else: shapes['practice'].append(ring(p))
assert len(greens) == 18 and len(holes) == 18; shapes['green'] = [ring(g.exterior.coords) for g in greens.values()]
# every tee belongs to the hole whose first leg it stands on
pads = {n: [Polygon(p) for p in PADS.get(n, [])] for n in range(1, 19)}; o = np.arange(-60, 220, 5)
leg = {k: L[0] + (L[1] - L[0]) / np.hypot(*(L[1] - L[0])) * o[:, None] for k, L in holes.items()}
for p in tees:
    c = np.array(Polygon(p).centroid.coords[0])
    if min(np.hypot(*(c - q)) for q in NOTEE) > 12: pads[min(holes, key=lambda k: (np.hypot(*(leg[k] - c).T) + .1 * np.abs(o)).min())].append(Polygon(p))
shapes['tee'] = [ring(p) for p in tees] + [ring(p) for v in PADS.values() for p in v]
nc = cv2.imread(SRC + '/nc.png'); naip = cv2.cvtColor(cv2.imread(SRC + '/naip.png'), cv2.COLOR_BGR2RGB); rgb1 = cv2.resize(naip, (GW, GH), interpolation=cv2.INTER_AREA).astype('f4'); chm = np.load(SRC + '/chm.npy'); roof = np.load(SRC + '/roof.npy'); dem = np.load(SRC + '/dem.npy')
D5 = lambda u, v, o=1: nd.map_coordinates(dem, [np.atleast_1d(v) * 2 - .5, np.atleast_1d(u) * 2 - .5], order=o, mode='nearest')

# ---------- out of bounds: beyond the property, and the house lots between the holes, which the map's outline takes in ----------
turf = [Polygon(r[0][1]).buffer(0) for k in ('fairway', 'green') for r in shapes[k]]; allpads = sum(pads.values(), [])
LAND = unary_union([LAND, Polygon(WEDGE), Polygon(NATIVE[0])] + [g.buffer(14) for g in turf + allpads] + [LineString(L).buffer(30) for L in holes.values()]).buffer(30).buffer(-30); LAND = Polygon(max(getattr(LAND, 'geoms', [LAND]), key=lambda g: g.area).exterior)
m = (raster(shapes['building'], GW, GH, same, 1, 1) > 0) | morph(roof > 1, cv2.MORPH_OPEN, 1); l, _ = nd.label(nd.binary_closing(m, iterations=2)); a = np.bincount(l.ravel()); a[0] = 0
for u, v in CLUB: a[np.unique(l[v - 14:v + 15, u - 14:u + 15])] = 0
lots = morph(cv2.dilate((a[l] > 80).astype(np.uint8), disk(24)) > 0, cv2.MORPH_CLOSE, 32)
play = unary_union([g.buffer(18) for g in turf] + [g.buffer(12) for g in allpads] + [LineString(L).buffer(24) for L in holes.values()]); r1 = lambda g: raster([ring(q.exterior.coords) for q in getattr(g, 'geoms', [g])], GW, GH, same, 1, 2)
lots = morph(lots & (r1(play) < .5) & (roads([(p, 6) for p, w in shapes['road'] if w == 2.4 or w == 2.5], GW, GH, same, 1, 1) < .5), cv2.MORPH_OPEN, 5) & (roads(shapes['road'], GW, GH, same, 1, 1) < .5); own = np.where(lots, 0, r1(LAND)).astype('f4'); print('property %.0f ha, house lots inside it %.0f ha' % (LAND.area / 1e4, (lots & (r1(LAND) > .5)).sum() / 1e4))

# ---------- water ----------
wet = np.zeros((GH * 2, GW * 2), bool); level = np.full(wet.shape, np.nan, 'f4'); PONDS = []
for i, p in ponds.items():
    g = Polygon(p).buffer(0); a = raster([ring(p)], GW * 2, GH * 2, same, .5, 2) > .5; ya = LEVEL[i] or float(np.percentile(dem[a], 30)) + .05
    if LEVEL[i]: # levelled in the ground model, a better outline than the map's (one survey tile holds the north of the lower pond 6 cm lower)
        l, _ = nd.label((dem < ya + .04) & (cv2.dilate(a.astype(np.uint8), disk(8)) > 0)); a = morph(l == np.bincount(l[l > 0]).argmax(), cv2.MORPH_CLOSE, 2); k = max(cv2.findContours(cv2.dilate(a.astype(np.uint8), disk(4)), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len); g = Polygon((k[:, 0] + .5) / 2).simplify(.4).buffer(0)
    else: a = morph(a & (dem < ya + .25), cv2.MORPH_OPEN, 1); g = g.buffer(1.5).simplify(.3)
    PONDS.append((g, ya)); wet |= a; level[a] = ya; print('pond', i, p.mean(0).round(), '%.0f m2 level %.2f' % (a.sum() / 4, ya), 'inside spread %.2f' % np.ptp(np.percentile(dem[a], [2, 98])))
channels({k: np.array(p, float) for k, p in TRACE['creeks'].items()}, {k: 0 for k in TRACE['creeks']}, D5, wet, level, dem, PONDS)
def bank(a, b):
    """bridge end a moved outwards (at most 4 m) until it stands on the bank"""
    k = (a - b) / np.hypot(*(a - b)); s = np.arange(0, 4.1, .25); z = D5(*(a + k * s[:, None]).T); return a + k * s[np.argmax(z > z.max() - .25)]
BRIDGE = [(tuple(bank(a, b)), tuple(bank(b, a))) for a, b in BRIDGE]

# the 2015 flight was leafless and left holes in the woods: closed up where both photos show canopy, at 85 % of the height of the trees around (inferred; mown grass, marsh and lone trees keep what the lidar saw)
blur = lambda a, s: cv2.GaussianBlur(a.astype('f4'), (0, 0), s); a = blur(rgb1, 1.2); crown = (a.mean(2) < 113) & (a[..., 1] > a[..., 0] * 1.03) & (a[..., 1] > a[..., 2] * 1.12) & (blur(cv2.resize(nc, (GW, GH), interpolation=cv2.INTER_AREA).mean(2), 1.5) < 124); crown = morph(morph(crown, cv2.MORPH_OPEN, 2), cv2.MORPH_CLOSE, 1)
a = nd.grey_closing(chm, (3, 3)); t = a > 5; chm = np.where(crown, np.where(t, a, np.maximum(a, np.clip(.85 * blur(np.where(t, a, 0), 9) / (blur(t, 9) + .02), 0, 20))), chm)

# a crown that is still dark in the summer photo stands: bare lone oaks over straw would else pass for felled trees in the winter one. But the gully below the 13th green was cleared after that summer
lum = nc.astype('f4').mean(2); live = cv2.resize((cv2.GaussianBlur(naip, (0, 0), 2).mean(2) < 95).astype(np.uint8), lum.shape[::-1], interpolation=cv2.INTER_NEAREST) > 0; live &= lum > 115; cv2.fillPoly(k := live.astype(np.uint8), [np.array(CLEARED) * 5], 0); live = k > 0; nc[live] = (nc[live] * (115 / lum[live])[:, None]).astype(np.uint8)
chm[raster([ring(CLEARED)], GW, GH, same, 1, 1) > 0] *= .02
build_park('national', (E0, N1, GW, GH, DATUM), (270, 330, 1570, 1590), OUT, sys.argv[3:] or range(1, 19), CARD, COL, holes, pads, {('P', n): g for n, g in greens.items()}, shapes, dem, chm, roof, nc, naip, rgb1,
           wet, level, PONDS, LAND, PAVED, BRIDGE, NATIVE, WINDOW, boundary=own)
