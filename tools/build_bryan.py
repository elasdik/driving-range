"""Builds js/data/course-bryan-1..18.js (the Players Course at Bryan Park, Browns Summit NC) from public data. Format and shared steps: course_lib.py; same method as build_gillespie.py.
Usage: python build_bryan.py <source dir> <project dir> [hole ...]    needs numpy scipy opencv-python shapely pyproj;  set PREVIEW=<dir> for check pictures
<source dir>: osm.json (Overpass dump), dem.npy (.5 m, metres: 2024 state lidar ground, NOAA Digital Coast 15636), chm.npy and roof.npy (1 m: height above ground and roof returns of the
2015 state lidar points, NOAA 6209), nc.png (.2 m state orthophoto, winter), naip.png (.5 m USGS NAIP, summer). All EPSG:26917 with the north-west corner E0, N1.
The Champions Course next door is scenery: its greens, bunkers and tees are real turf too, its fairways were traced by eye from the summer photo."""
import sys
from pyproj import Transformer
from shapely import contains_xy
from shapely.geometry import box
from shapely.ops import unary_union
import course_lib
from course_lib import *

SRC, OUT = sys.argv[1], sys.argv[2]; E0, N1, GW, GH, DATUM = 612750, 4005620, 1850, 2200, 210   # u = E-E0 (right), v = N1-N (down), metres; y = elevation - DATUM
COL = ['blue', 'white', 'gold', 'red']
# par, stroke index, card yards: the club's own card (bryanpark.com/players-course, printed 2/23), total 7018 6501 5928 5337. "All yardages measured to center of green."
CARD = [[4, 1, 451, 419, 387, 335], [5, 13, 488, 460, 418, 390], [3, 11, 206, 169, 138, 129], [5, 5, 533, 510, 466, 436], [3, 9, 201, 167, 134, 105], [4, 15, 386, 363, 340, 279], [4, 7, 389, 362, 331, 302], [4, 17, 381, 362, 347, 332], [4, 3, 439, 414, 369, 336],
        [4, 16, 415, 373, 335, 293], [3, 10, 188, 176, 155, 145], [5, 18, 540, 493, 455, 411], [4, 2, 424, 390, 357, 319], [5, 6, 550, 494, 461, 431], [4, 14, 410, 396, 362, 324], [4, 12, 392, 357, 323, 276], [3, 8, 185, 179, 162, 146], [4, 4, 440, 417, 388, 348]]
ell = lambda u, v, a, b, t=0: [(u + a * math.cos(q) * math.cos(t) - b * math.sin(q) * math.sin(t), v + a * math.cos(q) * math.sin(t) + b * math.sin(q) * math.cos(t)) for q in np.linspace(0, 2 * np.pi, 17)]
PADS = {1: [ell(962.9, 1274.3, 5, 5)], 4: [ell(748, 1615, 4.6, 5)], 10: [[(962.9, 792.9), (977.1, 797.1), (972.9, 806.4), (959.3, 801.4)]], 7: [ell(379.3, 888.6, 5.2, 5), ell(311.7, 837, 4.6, 5.4)], 14: [ell(663.3, 396.6, 7.5, 5, .5)]}   # tees the map lacks, plain in the lidar ground; they fit the card
GRASSED = [(1210, 912), (1222, 920), (1318, 766)]      # no sand: two mapped bunkers behind 18 that both photos show as grass, and a concrete pad by the Champions 10th
# Champions fairways: (u, v, half width) down the middle, read off the summer photo
CHAMP = [[(1055, 1432, 14), (1055, 1390, 16), (1053, 1340, 18), (1040, 1290, 19), (1022, 1250, 18), (1010, 1215, 17), (997, 1185, 13)], [(747, 1422, 13), (737, 1450, 17), (731, 1480, 20), (718, 1530, 17), (700, 1570, 15), (685, 1610, 13), (676, 1632, 9)],
         [(676, 1297, 15), (700, 1268, 17), (735, 1230, 16), (770, 1190, 16), (800, 1155, 15), (825, 1135, 10)], [(955, 1768, 14), (985, 1725, 16), (1003, 1695, 16), (1025, 1668, 14), (1050, 1645, 14), (1075, 1625, 13), (1093, 1611, 8)],
         [(1207, 781, 10), (1228, 762, 13), (1252, 745, 14), (1280, 732, 14), (1310, 725, 12)], [(1240, 486, 13), (1222, 455, 16), (1193, 405, 15), (1160, 350, 14), (1127, 305, 14), (1110, 281, 9)],
         [(610, 312, 6), (590, 303, 11), (570, 285, 13), (562, 255, 13), (561, 215, 13), (566, 180, 14), (564, 140, 13), (565, 120, 9)], [(515, 1540, 16), (500, 1510, 17), (480, 1482, 16), (440, 1478, 14), (400, 1458, 14), (365, 1445, 12), (340, 1435, 9)],
         [(415, 1590, 13), (432, 1620, 16), (455, 1650, 16), (485, 1685, 14), (512, 1720, 13), (545, 1757, 12), (560, 1775, 9)], [(90, 890, 11), (133, 910, 13), (170, 922, 13), (210, 925, 13), (250, 912, 12), (283, 901, 9)],
         [(163, 1060, 12), (200, 1095, 13), (235, 1135, 13), (262, 1180, 12), (285, 1220, 9)], [(200, 1290, 13), (170, 1240, 14), (130, 1190, 14), (80, 1140, 13), (40, 1110, 10)], [(410, 1145, 14), (418, 1190, 16), (430, 1240, 15), (442, 1290, 14), (460, 1340, 12), (470, 1365, 8)]]
# Champions cart paths, which the map lacks: traced from the asphalt that stands out grey in the straw of the winter photo
TRACK = [[(847, 1062), (830, 1070), (808, 1095), (792, 1130), (760, 1160), (720, 1188), (685, 1205), (668, 1225), (652, 1255), (642, 1285), (630, 1296), (610, 1335), (590, 1363), (570, 1385), (550, 1407), (525, 1405), (505, 1390), (500, 1360)], [(642, 1288), (648, 1320), (658, 1350), (640, 1376), (585, 1377)],
         [(775, 1020), (773, 1045), (755, 1075), (730, 1123), (707, 1160)], [(780, 455), (778, 420), (788, 385), (783, 352), (820, 342), (834, 339)], [(783, 352), (765, 340)], [(786, 387), (740, 385), (700, 365), (640, 345), (590, 332), (540, 315)],
         [(194, 603), (212, 565), (213, 500), (216, 450), (235, 430), (240, 415), (265, 405), (300, 408), (390, 418), (420, 420)], [(1235, 797), (1255, 798), (1295, 800), (1320, 775), (1355, 755), (1390, 760), (1425, 742), (1445, 720), (1450, 705)], [(1138, 816), (1168, 826)],
         [(1060, 285), (1075, 293), (1098, 303), (1104, 325), (1112, 355), (1125, 375), (1140, 392), (1155, 413), (1170, 430), (1178, 455), (1187, 470), (1200, 478), (1212, 490), (1228, 508), (1250, 514), (1260, 521)], [(866, 333), (885, 320), (887, 305), (900, 303), (925, 318), (950, 320)],
         [(210, 1075), (240, 1100), (268, 1128), (283, 1165), (290, 1200), (300, 1210)], [(337, 1245), (335, 1270), (320, 1290), (318, 1330), (312, 1365)], [(460, 1150), (467, 1180), (465, 1230)], [(275, 1420), (285, 1442), (320, 1487), (360, 1520), (425, 1560), (490, 1625), (520, 1680), (553, 1727), (570, 1750), (590, 1775), (612, 1810), (615, 1850), (590, 1870), (585, 1892), (600, 1900), (650, 1925), (685, 1945), (690, 1960)],
         [(975, 1125), (1005, 1140), (1015, 1165)], [(993, 1668), (965, 1715), (945, 1735), (930, 1760)], [(888, 1825), (872, 1872)], [(338, 895), (347, 880), (358, 888), (367, 900)], [(0, 882), (25, 887), (65, 915), (80, 940), (105, 965)], [(25, 885), (30, 850), (22, 830)]]
NATIVE = [[(218, 443), (228, 422), (270, 417), (312, 443), (284, 448), (263, 480), (268, 512), (297, 533), (265, 548), (239, 564), (215, 559), (220, 496)], [(720, 507), (741, 517), (734, 541), (710, 546)], [(1485, 627), (1506, 638), (1480, 665), (1461, 655)]]   # unmown grass
PAVED = [[(610, 985), (640, 1000), (690, 975), (732, 950), (728, 935), (690, 915), (655, 930)], [(1100, 1000), (1150, 1000), (1265, 1115), (1330, 1112), (1332, 1145), (1230, 1145), (1100, 1040)]]   # maintenance yard, car park
BRIDGE = [((208.1, 567.7), (194, 604.1)), ((458.3, 362.8), (433.6, 390.9)), ((867.2, 332.9), (832.7, 338.9)), ((126.6, 721.4), (97.8, 735.4)), ((284.2, 639.5), (293.9, 622.8))]   # cart bridges over the lake's coves, end to end
LAKE, POOL = 211.91, 217.9                # the 2024 ground model holds Lake Townsend at 211.91 m, 6 m below its own banks; the 2015 water returns and both photos put it at the full-pool shoreline
BROWN = [(510, 1788), (520, 1784), (540, 1783), (550, 1788), (560, 1797), (566, 1812), (567, 1822), (558, 1827), (545, 1826), (530, 1822), (518, 1828), (509, 1815), (508, 1800)]   # a pond the map lacks
CREEKS = {38740798: 0, 38711246: 0, 38759570: 170, 38791489: 0, 38791955: 0, 1197554054: 0}   # the mapped streams that have a real channel in the lidar and water in the winter photo: way id -> metres to use (0 = all)
WINDOW = {7: (135, 165, 70), 12: (135, 175, 70)}   # wider where the lake lies behind the green: side, past the green, behind the tee

from parkland import channels, build_park
# ---------- shapes ----------
_T = Transformer.from_crs(4326, 26917, always_xy=True)
def uv(g): e, n = _T.transform([q['lon'] for q in g], [q['lat'] for q in g]); return np.stack([np.array(e) - E0, N1 - np.array(n)], 1)
def round_off(p, k=2):
    """Chaikin corner cutting: the map's outlines have few points"""
    p = p[:-1] if np.allclose(p[0], p[-1]) else p
    for _ in range(k): q = np.roll(p, -1, 0); p = np.stack([.75 * p + .25 * q, .25 * p + .75 * q], 1).reshape(-1, 2)
    return p
WIDTH = {'residential': 7.5, 'unclassified': 7.5, 'service': 5, 'path': 1.8, 'footway': 1.8, 'track': 3, 'secondary': 14, 'primary': 14, 'tertiary': 11}
same = lambda p: np.asarray(p); at = lambda a, u, v, o=1: nd.map_coordinates(a, [np.asarray(v) - .5, np.asarray(u) - .5], order=o, mode='nearest')
shapes = {k: [] for k in 'fairway green tee bunker building road practice'.split()}; lines = {}; tees = []; greens_osm = []; streams = {}; ponds_osm = []; LAND = None
for e in json.load(open(SRC + '/osm.json', encoding='utf8'))['elements']:
    t = e.get('tags', {}); g = t.get('golf', '')
    if e['type'] == 'relation' and g == 'fairway': shapes['fairway'].append([(m['role'], round_off(uv(m['geometry']))) for m in e['members'] if m.get('geometry')]); continue
    if e['type'] != 'way' or len(e.get('geometry') or []) < 2: continue
    p = uv(e['geometry'])
    if e['id'] in CREEKS: streams[e['id']] = p
    if p[:, 0].max() < -50 or p[:, 0].min() > GW + 50 or p[:, 1].max() < -50 or p[:, 1].min() > GH + 50: continue
    if g == 'hole': lines[t['name'][0], int(t['ref'])] = p
    elif g == 'cartpath': shapes['road'].append((p, 2.5))
    elif t.get('highway') in WIDTH and 'bridge' not in t: shapes['road'].append((p, WIDTH[t['highway']]))
    elif t.get('leisure') == 'golf_course': LAND = Polygon(p)
    elif len(p) < 4: continue
    elif t.get('building'): shapes['building'].append([('outer', p)]) if Polygon(p).area > 20 else None
    elif g == 'bunker': shapes['bunker'].append([('outer', round_off(p, 1))]) if min(np.hypot(*(p.mean(0) - q)) for q in GRASSED) > 9 else print('grassed-over bunker left out', p.mean(0).round())
    elif g == 'fairway': shapes['fairway'].append([('outer', round_off(p))])
    elif g == 'green': greens_osm.append(p)
    elif g == 'tee': tees.append(p)
    elif t.get('natural') == 'water' and g == 'water_hazard' or e['id'] == 38830399: ponds_osm.append(p)
shapes['road'] += [(np.array(p, float), 2.5) for p in TRACK]; ponds_osm.append(np.array(BROWN, float)); holes = {n: lines['P', n] for n in range(1, 19)}
nc = cv2.imread(SRC + '/nc.png'); naip = cv2.cvtColor(cv2.imread(SRC + '/naip.png'), cv2.COLOR_BGR2RGB); rgb1 = cv2.resize(naip, (GW, GH), interpolation=cv2.INTER_AREA).astype('f4')

def putting_surface(p):
    """outline of the bentgrass itself, dark green in the straw-coloured turf of the winter photo; it fits the green sizes drawn on the card within a metre, a little better than the map does"""
    c = p.mean(0); u0, v0 = (c - 30).astype(int)
    if u0 < 0: return p
    f = nd.gaussian_filter(nc[v0 * 5:(v0 + 60) * 5, u0 * 5:(u0 + 60) * 5].astype('f4'), (1.5, 1.5, 0)); m = (f[..., 1] > f[..., 2] * .965) & (f[..., 1] < 152) & (f[..., 1] > 72); a = np.zeros(m.shape, np.uint8); cv2.fillPoly(a, [((p - [u0, v0]) * 5).round().astype(int)], 1)
    m = morph(m & (cv2.dilate(a, disk(17)) > 0), cv2.MORPH_OPEN, 10); l, n = nd.label(m)
    if not n: return p
    m = nd.binary_fill_holes(l == np.bincount(l[l > 0]).argmax()); b = nd.gaussian_filter(m.astype('f4'), 6) > .5; k = max(cv2.findContours(b.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[::6, 0]; return (k + .5) / 5 + [u0, v0]
greens = {}
for p in greens_osm:
    c = p.mean(0); k = min(lines, key=lambda k: np.hypot(*(lines[k][-1] - c)))
    if np.hypot(*(lines[k][-1] - c)) > 15 or k in greens: shapes['practice'].append([('outer', p)]); continue
    o = Polygon(p).buffer(0); q = Polygon(putting_surface(p)).buffer(0); same_ = q.intersection(o).area / q.union(o).area
    greens[k] = q; print('green', *k, 'photo %.0f m2 map %.0f overlap %.2f' % (q.area, o.area, same_), end='; ')
print('\nmissing greens', [k for k in lines if k not in greens], 'practice', [tuple(r[0][1].mean(0).round().astype(int).tolist()) for r in shapes['practice']])
shapes['practice'].append([('outer', np.array(ell(674, 711, 9, 4.5)))]); shapes['green'] = [[('outer', np.array(g.exterior.coords))] for g in greens.values()]
# every tee belongs to the hole whose first leg it stands on
pads = {n: [Polygon(p) for p in PADS.get(n, [])] for n in range(1, 19)}
for p in tees:
    c = np.array(Polygon(p).centroid.coords[0]); leg = {k: L[0] + (L[1] - L[0]) / np.hypot(*(L[1] - L[0])) * np.arange(0, 150, 5)[:, None] for k, L in lines.items()}; k = min(lines, key=lambda k: (np.hypot(*(leg[k] - c).T) + .15 * np.arange(0, 150, 5)).min())
    if k[0] == 'P': pads[k[1]].append(Polygon(p))
shapes['tee'] = [[('outer', p)] for p in tees] + [[('outer', np.array(p, float))] for v in PADS.values() for p in v]
def corridor(p): p = np.array(p, float); s = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]; k = np.arange(0, s[-1], 3.); u, v, w = (nd.gaussian_filter1d(np.interp(k, s, p[:, i]), 4, mode='nearest') for i in range(3)); return unary_union([Point(a, b).buffer(c) for a, b, c in zip(u, v, w)])
shapes['fairway'] += [[('outer', np.array(corridor(p).simplify(.2).exterior.coords))] for p in CHAMP]
chm = np.load(SRC + '/chm.npy'); roof = np.load(SRC + '/roof.npy')
def sand():
    """Champions bunkers are not on the map, but their white sand is the brightest ground in the winter photo"""
    im = cv2.resize(nc, (GW * 2, GH * 2), interpolation=cv2.INTER_AREA); m = morph((im.min(2) > 168) & (cv2.resize(chm, (GW * 2, GH * 2)) < 2.5), cv2.MORPH_OPEN, 1); known = raster(shapes['bunker'], GW * 2, GH * 2, same, .5, 1) > 0; near = unary_union([LineString(L).buffer(45) for k, L in lines.items() if k[0] == 'C']); l, n = nd.label(m); out = []
    for i, sl in enumerate(nd.find_objects(l), 1):
        b = l[sl] == i; a = b.sum() / 4
        if not 14 < a < 700 or (known[sl] & b).any(): continue
        k = max(cv2.findContours(np.pad(nd.binary_fill_holes(b), 3).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[:, 0]; p = (k - 3 + [sl[1].start + .5, sl[0].start + .5]) / 2; g = Polygon(p).buffer(0)
        if near.contains(g.centroid) and g.area > .5 * g.convex_hull.area and not g.buffer(-1.6).is_empty and min(LineString(t).distance(g.centroid) for t in TRACK) > 5 and min(np.hypot(g.centroid.x - a, g.centroid.y - b) for a, b in GRASSED) > 9: out.append([('outer', np.array(getattr(g.buffer(.3).simplify(.15).exterior, 'coords')))])
    return out
s = sand(); shapes['bunker'] += s; print('bunkers on the map', len(shapes['bunker']) - len(s), 'Champions bunkers from the photo', len(s))
LAND = unary_union([LAND] + [g.buffer(12) for g in [greens['P', n] for n in range(1, 19)] + sum(pads.values(), [])]); LAND = max(getattr(LAND, 'geoms', [LAND]), key=lambda g: g.area)

# ---------- water ----------
dem = np.load(SRC + '/dem.npy'); wet = np.zeros((GH * 2, GW * 2), bool); level = np.full(wet.shape, np.nan, 'f4'); PONDS = []; vv, uu = np.mgrid[0:GH * 2, 0:GW * 2] / 2 + .25
flat = np.abs(dem - LAKE) < .03; l, _ = nd.label(flat); lake = np.isin(l, np.nonzero(np.bincount(l.ravel()) > 400)[0]) & flat; l, _ = nd.label(lake | (dem < POOL - .05)); lake = np.isin(l, np.unique(l[lake])); lake = morph(lake, cv2.MORPH_OPEN, 1)   # with the half-way cells along the step and the low heads of the coves
print('lake %.0f m2, bank 2 m out %.2f .. %.2f' % (lake.sum() / 4, *np.percentile(dem[(cv2.dilate(lake.astype(np.uint8), disk(5)) > 0) & ~(cv2.dilate(lake.astype(np.uint8), disk(3)) > 0)], [5, 50])))
dem[lake | (cv2.dilate(lake.astype(np.uint8), disk(8)).astype(bool) & (dem < POOL))] = POOL - .1; wet |= lake; level[lake] = POOL
for k in cv2.findContours(cv2.dilate(lake.astype(np.uint8), disk(4)), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]: PONDS.append((Polygon((k[:, 0] + .5) / 2).simplify(.5).buffer(0), POOL))
D5 = lambda u, v, o=1: nd.map_coordinates(dem, [np.atleast_1d(v) * 2 - .5, np.atleast_1d(u) * 2 - .5], order=o, mode='nearest')
channels(streams, CREEKS, D5, wet, level, dem, PONDS, POOL)
for p in ponds_osm:
    g = Polygon(p).buffer(0); a = raster([[('outer', p)]], GW * 2, GH * 2, same, .5, 2) > .5; v, n = np.unique(dem[a].round(2), return_counts=True); ya = float(v[n.argmax()]) if n.max() > .3 * a.sum() else float(np.percentile(dem[a], 30)) + .05
    if a.sum() > 5e4: # the big ponds are levelled in the ground model, a better outline than the map's
        l, _ = nd.label((np.abs(dem - ya) < .04) & (cv2.dilate(a.astype(np.uint8), disk(8)) > 0)); a = l == np.bincount(l[l > 0]).argmax(); a = morph(a, cv2.MORPH_CLOSE, 2); k = max(cv2.findContours(cv2.dilate(a.astype(np.uint8), disk(4)), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len); g = Polygon((k[:, 0] + .5) / 2).simplify(.4).buffer(0)
    else: g = g.buffer(1.5).simplify(.3)
    PONDS.append((g, ya)); wet |= a; level[a] = ya; print('pond', p.mean(0).round(), '%.0f m2 level %.2f' % (a.sum() / 4, ya), 'inside spread %.2f' % np.ptp(np.percentile(dem[a], [2, 98])))

build_park('bryan', (E0, N1, GW, GH, DATUM), (90,180,1550,1830), OUT, sys.argv[3:] or range(1,19),
           CARD, COL, holes, pads, greens, shapes, dem, chm, roof, nc, naip, rgb1,
           wet, level, PONDS, LAND, PAVED, BRIDGE, NATIVE, WINDOW)
