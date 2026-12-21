"""Builds js/data/course-oaks-1..18.js (Forest Oaks Country Club, Greensboro NC) from public data. Same method and shared steps as the other Piedmont courses: parkland.py, course_lib.py.
Usage: python build_oaks.py <source dir> <project dir> [hole ...]    needs numpy scipy opencv-python shapely pyproj;  set PREVIEW=<dir> for check pictures
<source dir>: osm.json (Overpass dump), rel.json (the multipolygons of that dump with their outlines), dem.npy (.5 m, metres: 2024 state lidar ground, NOAA Digital Coast 15636), chm.npy and roof.npy
(1 m: height above ground and roof returns of the 2015 state lidar points, NOAA 6209), nc.png (.2 m state orthophoto, 1 March 2026), naip.png (.5 m USDA NAIP, June 2025). All EPSG:26917 with the north-west corner E0, N1.
oaks.json: "property" = the club's land in the state's public parcel layer (NC OneMap), so out of bounds is the real line; "native" = grass left unmown, seen in the winter photo."""
import sys
from pathlib import Path
from pyproj import Transformer
from shapely.ops import polygonize, linemerge, unary_union
from course_lib import *
from parkland import channels, build_park

SRC, OUT = sys.argv[1], sys.argv[2]; E0, N1, GW, GH, DATUM = 615580, 3984680, 1720, 2440, 210   # u = E-E0 (right), v = N1-N (down), metres; y = elevation - DATUM
COL = ['black', 'blue', 'white', 'yellow', 'red']   # black = the card's Championship tees (18Birdies lists them as Black; the game has a colour and room for that name)
# par, men's stroke index, card yards: the card the club's own site links to (course.bluegolf.com, Forest Oaks CC), total 7198 6859 6308 5717 4857; its three hybrid sets only mix these tees
CARD = [[4, 5, 429, 397, 366, 318, 262], [4, 9, 436, 385, 346, 318, 306], [3, 13, 184, 172, 162, 144, 132], [5, 17, 523, 503, 451, 409, 373], [4, 1, 434, 406, 377, 347, 269], [5, 7, 554, 544, 514, 469, 404], [4, 11, 412, 412, 375, 342, 219], [3, 15, 219, 182, 154, 131, 109], [4, 3, 436, 436, 405, 373, 322],
        [4, 14, 369, 369, 356, 315, 289], [5, 8, 551, 551, 504, 453, 393], [4, 2, 444, 416, 386, 334, 280], [3, 10, 204, 187, 156, 145, 97], [4, 16, 356, 356, 340, 307, 270], [4, 4, 463, 434, 395, 356, 308], [4, 18, 376, 355, 322, 301, 269], [3, 6, 222, 211, 178, 160, 146], [5, 12, 586, 543, 521, 495, 409]]
def pad(u, v, a, b, t=0, k=8): return [(u + a * math.cos(q) * math.cos(t) - b * math.sin(q) * math.sin(t), v + a * math.cos(q) * math.sin(t) + b * math.sin(q) * math.cos(t)) for q in np.linspace(0, 2 * np.pi, k, endpoint=False) + (np.pi / k)]
# tees the map lacks. Raised level pads in the lidar ground, most of them also mown squares in the photos:
PADS = {2: [pad(649.2, 1228.6, 5.2, 3.7, .12)], 6: [pad(1126, 393.5, 5.5, 4.2, .35)], 12: [pad(781, 1811, 3.4, 7)], 14: [pad(565, 1983, 7.5, 4.2, .1)], 16: [pad(636.5, 1448.5, 4, 3.6)], 18: [pad(706.5, 1232, 4.2, 4.2)],
        4: [pad(551, 857, 3.6, 3.6)], 5: [pad(834.5, 555, 3.6, 3.6)]}   # forward tees of 4 and 5: nothing in the ground or the photos, level spots at the card's distance (inferred)
# centre of the mown fairway where the map's hole line cuts the corner
LINE = {4: [(675, 892), (740, 843), (785, 800)], 6: [(1215, 483), (1290, 613)], 11: [(800, 1378), (776, 1445), (768, 1545)], 12: [(767, 1885), (778, 1955)], 14: [(429, 1957)], 15: [(546, 1656.5), (556.5, 1615), (552, 1560)], 16: [(505, 1324), (405, 1270)]}
SHIFT = (.6, 1.1)                         # the map's golf features lie that far west and north of the ground: measured on 18 greens and 57 bunkers against the winter photo, and on the bunkers' hollows in the lidar
FIT = {1: (0.2, 1.2, -0.8), 2: (0, 0.6, -0.4), 3: (0.4, 1.4, -0.4), 4: (0.4, 1.6, -0.4), 5: (0.2, 1, 0), 6: (0.4, 1.6, 0), 7: (0.2, 1.2, -0.8), 8: (0.6, 1.4, 0), 9: (0.8, 0.6, -0.4), 10: (0.4, 1.2, -0.8), 11: (0.2, 1.8, -0.4), 12: (1, 0.4, -1.2), 13: (1.4, 1.4, -0.8), 14: (1.2, 1.4, -1.2), 15: (0.6, 1.4, -0.8), 16: (1.4, 1.2, -1.2), 17: (0.2, 1.2, -0.8), 18: (0.2, 1.6, -0.4)}   # the same for each green: metres right, down, and wider (the map draws the collar's edge) to sit on the edge of the putting surface in the photo
FILLED = 790214169                        # behind the 3rd green: sand in the photo of June 2025, grass in the one of March 2026
GRASSED = {FILLED, 790024628, 790024666, 790214131, 790214132, 790214133}   # mapped as bunkers, plain grass or planting in both photos
RANGE = 790024673                         # the practice ground's long tee line: mown turf, not a tee of any hole
TRACK = [[(811.5, 570), (800, 573), (788, 578), (781, 584)], [(714, 700), (716, 655), (727, 640), (738, 618), (748, 597), (753, 582)]]   # lanes by the greenkeepers' sand bays
PAVED = [[(946, 757), (961, 759), (1000, 789), (1007, 814), (988, 858), (935, 863), (965, 845), (952, 820), (948, 800), (930, 770)], [(1031, 778), (1061, 766), (1064, 845), (1025, 845)], [(1069, 774), (1135, 774), (1135, 849), (1065, 849)],
         [(882, 762), (907, 762), (917, 782), (915, 803), (896, 816), (871, 799), (873, 782)], [(657, 924), (719, 916), (761, 920), (769, 995), (748, 1007), (694, 1007), (650, 960)], [(722, 642), (737, 654), (760, 600), (747, 591)], [(774, 567), (786, 556), (794, 563), (782, 577)]]   # car parks, tennis courts, pool deck, maintenance yard, sand bays, an old slab
BRIDGE = [((737.6, 1936.8), (748.4, 1925.6))]                     # footbridge over the 12th's creek, end to end
CREEKS = {'outflow': 0, 'brook': 0}       # what the lidar shows of the 12th's creek below the cart path (the map has it 10 m too far east), and the brook that joins it through the wood
STREAMS = {'outflow': [(797, 1988), (800, 1970), (806, 1940), (811, 1915), (817, 1897), (821, 1888), (835, 1884), (850, 1880), (862, 1874)], 'brook': [(675, 2043.5), (698.8, 2031.2), (699, 2023), (739, 2000), (748, 1996.5), (754, 1991.8)]}
trace = json.loads(Path(__file__).with_name('oaks.json').read_text())

# ---------- shapes ----------
_T = Transformer.from_crs(4326, 26917, always_xy=True)
def uv(g): e, n = _T.transform([q['lon'] for q in g], [q['lat'] for q in g]); return np.stack([np.array(e) - E0, N1 - np.array(n)], 1)
def round_off(p, k=2):
    """Chaikin corner cutting: the map's outlines have few points"""
    p = p[:-1] if np.allclose(p[0], p[-1]) else p
    for _ in range(k): q = np.roll(p, -1, 0); p = np.stack([.75 * p + .25 * q, .25 * p + .75 * q], 1).reshape(-1, 2)
    return p
WIDTH = {'residential': 7.5, 'service': 5, 'footway': 1.8, 'track': 3, 'tertiary': 11}; same = lambda p: np.asarray(p)
shapes = {k: [] for k in 'fairway green tee bunker building road practice'.split()}; lines = {}; tees = []; greens_osm = []; ponds_osm = []; sand = []
rel = json.load(open(SRC + '/rel.json', encoding='utf8')); skip = {e['id'] for e in rel}
for e in rel + [e for e in json.load(open(SRC + '/osm.json', encoding='utf8'))['elements'] if e['id'] not in skip]:
    t = e.get('tags', {}); g = t.get('golf', ''); off = np.array(SHIFT) * (g != '' or t.get('natural') == 'water'); parts = [(m['role'], uv(m['geometry']) + off) for m in e.get('members', [])] or [('outer', uv(e['geometry']) + off)]; p = parts[0][1]
    if p[:, 0].max() < -50 or p[:, 0].min() > GW + 50 or p[:, 1].max() < -50 or p[:, 1].min() > GH + 50: continue
    if g == 'hole': lines[int(t['ref'])] = p
    elif g == 'cartpath': shapes['road'].append((p, 2.5))
    elif t.get('highway') in WIDTH: shapes['road'].append((p, WIDTH[t['highway']]))
    elif t.get('natural') == 'water': ponds_osm.append(max(polygonize(linemerge([q for _, q in parts])), key=lambda a: a.area) if len(parts) > 1 else Polygon(p).buffer(0))
    elif len(p) < 4 or g == 'rough': continue
    elif t.get('building'): shapes['building'].append([('outer', p)]) if Polygon(p).area > 20 and (p.min(0) > 1).all() and (p.max(0) < [GW - 1, GH - 1]).all() else None
    elif e['id'] == FILLED: hollow = Polygon(p).buffer(1.2)
    elif g == 'bunker': sand += [Polygon(round_off(p, 1)).buffer(0).buffer(-.4)] if e['id'] not in GRASSED else []
    elif g == 'fairway': shapes['fairway'].append([(r, round_off(q)) for r, q in parts])
    elif g == 'green': greens_osm.append(p)
    elif g == 'tee': tees.append(p) if e['id'] != RANGE else shapes['fairway'].append([('outer', p)])
shapes['bunker'] = [[('outer', np.array(q.exterior.coords))] + [('inner', np.array(i.coords)) for i in q.interiors] for g in sand for q in getattr(g, 'geoms', [g])]
shapes['road'] += [(np.array(p, float), 3) for p in TRACK]
holes = {n: np.vstack([L[:1], np.array(LINE[n], float), L[-1:]]) if n in LINE else L for n, L in lines.items()}
greens = {}
for p in greens_osm:   # (half of the greens are painted pale in the winter photo, so the Champions' search by colour does not work here)
    c = np.array(Polygon(p).centroid.coords[0]); n = min(lines, key=lambda n: np.hypot(*(lines[n][-1] - c)))
    if np.hypot(*(lines[n][-1] - c)) > 15: shapes['practice'].append([('outer', p)]); print('practice green', c.round())
    else: x, y, b = FIT[n]; greens['P', n] = Polygon(round_off(p, 1) - SHIFT + [x, y]).buffer(0).buffer(b)
assert len(greens) == 18; shapes['practice'].append([('outer', np.array(pad(803.7, 1268.7, 6.5, 6.5, 0, 24)))]); shapes['green'] = [[('outer', np.array(g.exterior.coords))] for g in greens.values()]
# every tee belongs to the hole whose first leg it stands on
pads = {n: [Polygon(p) for p in PADS.get(n, [])] for n in range(1, 19)}
for p in tees:
    c = np.array(Polygon(p).centroid.coords[0]); far = lambda L: (np.hypot(*(L[0] + (L[1] - L[0]) / np.hypot(*(L[1] - L[0])) * np.arange(-30, 200, 4)[:, None] - c).T) + .15 * np.maximum(np.arange(-30, 200, 4), 0)).min(); pads[min(holes, key=lambda n: far(holes[n]))].append(Polygon(p))
shapes['tee'] = [[('outer', p)] for p in tees] + [[('outer', np.array(p, float))] for v in PADS.values() for p in v]
print('tees', {n: len(v) for n, v in pads.items()}, 'bunkers', len(shapes['bunker']), 'fairways', len(shapes['fairway']))
nc = cv2.imread(SRC + '/nc.png'); naip = cv2.cvtColor(cv2.imread(SRC + '/naip.png'), cv2.COLOR_BGR2RGB); rgb1 = cv2.resize(naip, (GW, GH), interpolation=cv2.INTER_AREA).astype('f4'); chm = np.load(SRC + '/chm.npy'); roof = np.load(SRC + '/roof.npy')
own = raster([[('outer', np.array(r, float))] for r in trace['property']], GW, GH, same, 1, 2)
for k in ('tee', 'bunker', 'green', 'fairway'): own[cv2.dilate(raster(shapes[k], GW, GH, same, 1, 2), disk(3)) > .1] = 1   # one tee touches the line

# ---------- water ----------
dem = np.load(SRC + '/dem.npy'); wet = np.zeros((GH * 2, GW * 2), bool); level = np.full(wet.shape, np.nan, 'f4'); PONDS = []; play = unary_union([LineString(L) for L in holes.values()])
a, b = (int(k) * 2 - 6 for k in hollow.bounds[:2]); w = slice(b, b + 80), slice(a, a + 100); dem[w] = poisson(dem[w].astype(float), raster([[('outer', np.array(hollow.exterior.coords))]], 100, 80, lambda p: p - [a / 2, b / 2], .5) > .3, lambda s: s * 0)   # levelled with the bank round it
D5 = lambda u, v, o=1: nd.map_coordinates(dem, [np.atleast_1d(v) * 2 - .5, np.atleast_1d(u) * 2 - .5], order=o, mode='nearest')
for g in ponds_osm:
    if g.distance(play) > 330: continue
    a = raster([[('outer', np.array(g.exterior.coords))]], GW * 2, GH * 2, same, .5, 2) > .5; ya = round(float(np.median(dem[a])) + .03, 2)   # the ground model bridges the small ponds from bank to bank, a few cm uneven: one level for each
    m = cv2.dilate(a.astype(np.uint8), disk(6)) > 0; m &= dem < ya + .06; l, _ = nd.label(m | (a & (dem < ya + .4))); m = l == np.bincount(l[a & (l > 0)]).argmax(); m = nd.binary_fill_holes(morph(morph(m, cv2.MORPH_OPEN, 2), cv2.MORPH_CLOSE, 2) | (a & (dem < ya + .5)))
    k = max(cv2.findContours(cv2.dilate(m.astype(np.uint8), disk(3)), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len); PONDS.append((Polygon((k[:, 0] + .5) / 2).simplify(.3).buffer(0), ya)); wet |= m; level[m] = ya; print('pond', np.array(g.centroid.coords[0]).round(), 'map %.0f m2 ground %.0f m2 level %.2f' % (a.sum() / 4, m.sum() / 4, ya))
channels({k: np.array(p, float) for k, p in STREAMS.items()}, CREEKS, D5, wet, level, dem, PONDS)

# the ground's soft tint must come from grass alone: streets, drives, roofs and tree shadows of the house lots would show as blue and brown pools in winter turf
grass = ((rgb1[..., 1] - rgb1[..., 2] > 14) & (rgb1.mean(2) > 106)).astype('f4'); grass = nd.minimum_filter(grass, 3); tint = sum(q * np.stack([nd.gaussian_filter(rgb1[..., k] * grass, s) for k in range(3)] + [nd.gaussian_filter(grass, s)], -1) for s, q in ((4, 1), (14, .02), (50, .0002))); rgb1 = np.where(grass[..., None] > 0, rgb1, tint[..., :3] / (tint[..., 3:] + 1e-9))
# crowns that hang over a roof would make a tower of the house: the middle roof here is 5.3 m high, only one in twenty over 7.8 m
chm[((raster(shapes['building'], GW, GH, same, 1, 2) > .4) | morph(roof > 1, cv2.MORPH_CLOSE, 2)) & (chm > 8)] = 5.3
# a crown that is still dark in the summer photo stands: bare lone oaks over straw would else pass for felled trees in the winter one
lum = nc.astype('f4').mean(2); live = cv2.resize((cv2.GaussianBlur(naip, (0, 0), 2).mean(2) < 95).astype(np.uint8), lum.shape[::-1], interpolation=cv2.INTER_NEAREST) > 0; live &= lum > 115; nc[live] = (nc[live] * (115 / lum[live])[:, None]).astype(np.uint8)
build_park('oaks', (E0, N1, GW, GH, DATUM), (270, 250, 1150, 1940), OUT, sys.argv[3:] or range(1, 19),
           CARD, COL, holes, pads, greens, shapes, dem, chm, roof, nc, naip, rgb1,
           wet, level, PONDS, None, PAVED, BRIDGE, trace['native'], {}, boundary=own, origin='black')
