"""Beachwood Golf Club, North Myrtle Beach, SC. Run with <sources> <project> [hole ...].
Coordinates are metres east and south of 711600 E 3745000 N in NAD83/UTM 17N.
Inputs (December 2026)
  map2.osm: © OpenStreetMap contributors, ODbL, /api/0.6/map?bbox=-78.719,33.805,-78.693,33.827
  dem.tif: USGS_1M_17_x71y375_SC_2023Horry_Processing_D24.tif (1 m cells)
  17spt{110,120,130}{430,440}.laz: USGS 3DEP SC_2023Horry_Processing_D24 tiles
  naip.jpg: USDA NAIP via USGSNAIPImagery ImageServer, bands 0,1,2,
    bbox=711600,3743400,713200,3745000, EPSG:26917, 3200 x 3200, JPEG quality 96
Scorecard: https://beachwoodgolf.com/beachwood-golf-club-scorecard/
Routing, incomplete fairway edges and missing tee boxes are estimates from the
card, the club's hole guide, the orthoimage, paths and lidar. No photos at runtime.
"""
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
import laspy
from pyproj import Transformer
from shapely.ops import unary_union
from course_lib import cv2, np, Polygon, Point, LineString, raster, disk, YD
from parkland import build_park

SRC, OUT = Path(sys.argv[1]), sys.argv[2]
E0, N1, SIZE = 711600, 3745000, 1600
COL = ['blue', 'white', 'gold', 'black', 'red']
CARD = [
    [5, 15, 527, 504, 475, 469, 443],
    [4, 11, 366, 344, 326, 275, 270],
    [4, 5, 396, 374, 352, 273, 267],
    [3, 9, 172, 147, 129, 111, 88],
    [4, 3, 391, 371, 333, 292, 247],
    [4, 1, 402, 387, 369, 295, 287],
    [4, 17, 343, 324, 304, 276, 264],
    [3, 7, 187, 169, 152, 130, 125],
    [5, 13, 546, 510, 494, 474, 404],
    [4, 18, 328, 305, 294, 245, 237],
    [4, 2, 404, 352, 335, 321, 297],
    [4, 16, 360, 341, 319, 304, 251],
    [4, 14, 397, 377, 357, 339, 272],
    [5, 4, 575, 549, 523, 465, 455],
    [3, 8, 199, 180, 159, 152, 147],
    [4, 12, 386, 361, 339, 317, 286],
    [5, 10, 488, 463, 438, 406, 395],
    [3, 6, 224, 193, 180, 107, 101],
]
# Green ID suffix, tee ID suffixes, first direction and any doglegs.
layout = [
    (984, [23], [(1206, 1064), (974, 1160)]),
    (983, [22, 21, 20], [(696, 1343)]),
    (993, [9, 219, 10], [(510, 964), (451, 762)]),
    (995, [27, 26, 28], [(365, 705)]),
    (998, [8, 7], [(309, 495), (461, 362)]),
    (996, [6, 5], [(706, 360)]),
    (992, [226, 225], [(442, 624)]),
    (986, [25, 24], [(628, 1034)]),
    (985, [18, 19, 229], [(705, 1233)]),
    (981, [17], [(1228, 882), (1086, 756)]),
    (982, [55, 54], [(944, 822)]),
    (994, [2], [(619, 867), (571, 696)]),
    (997, [3, 4], [(431, 546)]),
    (991, [11], [(790, 450), (588, 565), (621, 731)]),
    (989, [], [(722, 749)]),
    (990, [15, 16], [(1029, 659), (822, 606)]),
    (988, [13, 14, 12], [(671, 592), (888, 510)]),
    (987, [0, 1], [(1091, 665)]),
]

root = ET.parse(SRC / 'map2.osm').getroot()
project = Transformer.from_crs(4326, 26917, always_xy=True)
nodes = {}
for a in root.iter('node'):
    x, y = project.transform(float(a.get('lon')), float(a.get('lat')))
    nodes[a.get('id')] = (x - E0, N1 - y)
ways, tags = {}, {}
for w in root.iter('way'):
    i = int(w.get('id'))
    ways[i] = np.array([nodes[z.get('ref')] for z in w.iter('nd')])
    tags[i] = {a.get('k'): a.get('v') for a in w.iter('tag')}
land = Polygon(ways[1103541760])
shapes = {k: [] for k in ('green', 'tee', 'practice', 'fairway', 'bunker', 'road', 'building')}
def add(kind, p):
    shapes[kind].append([('outer', np.asarray(p))])
def outline(kind, poly):
    add(kind, poly.exterior.coords)

water, bridges = [], []
for i, tag in tags.items():
    p = ways[i]
    golf = tag.get('golf')
    if tag.get('highway') in ('primary', 'secondary', 'residential', 'service'):
        shapes['road'].append((p, 11 if tag['highway'] == 'primary' else 5))
    if tag.get('building') and len(p) > 3:
        add('building', p)
    if not land.buffer(3).contains(Point(p.mean(0))):
        continue
    if golf == 'bunker':
        add('bunker', p)
    elif golf == 'cartpath':
        shapes['road'].append((p, 2.3))
        if tag.get('bridge') == 'yes':
            bridges.append((p[0], p[-1]))
    elif golf in ('water_hazard', 'lateral_water_hazard') or tag.get('natural') == 'water':
        water.append(Polygon(p).buffer(0))
for i in (1579647529, 1579648999):
    add('practice', ways[i])
for i in (214, 218, 220, 221, 222, 223, 227, 228, 230):
    add('fairway', ways[1580339000 + i])
for i in (56, 52, 50):
    add('fairway', ways[1580606000 + i])

# Fairway outlines missing from the map, sampled along each mowing line.
# Each triple is east, south, half width. Smooth the transitions between samples.
corridors = [
    [(591, 748, 13), (570, 700, 16), (528, 644, 15), (487, 600, 9)],
    [(522, 530, 16), (600, 505, 20), (680, 461, 19), (745, 413, 10)],
    [(709, 490, 12), (628, 539, 20), (586, 569, 23), (583, 637, 16),
     (606, 710, 22), (639, 757, 19), (718, 793, 11)],
    [(806, 713, 10), (851, 698, 14), (895, 700, 10)],
    [(912, 633, 11), (844, 612, 21), (799, 612, 20), (705, 646, 11)],
    [(770, 539, 17), (857, 511, 22), (927, 518, 20), (1018, 550, 14), (1080, 606, 11)],
]
for row in corridors:
    discs = [Point(x, y).buffer(r) for x, y, r in row]
    swath = unary_union([a.union(b).convex_hull for a, b in zip(discs, discs[1:])])
    outline('fairway', swath.buffer(9).buffer(-9).simplify(.35))

holes, greens, pads = {}, {}, {}
for n, (green, tees, line) in enumerate(layout, 1):
    gp = greens['P', n] = Polygon(ways[1579648000 + green])
    outline('green', gp)
    L = holes[n] = np.array([*line, gp.centroid.coords[0]])
    pads[n] = [Polygon(ways[(1580339000 if t > 200 else 1580606000 if t >= 54 else 1579649000) + t]) for t in tees]
    rest = np.linalg.norm(np.diff(L[1:], axis=0), axis=1).sum()
    for yd in CARD[n - 1][2:]:
        # Keep the actual rectangles wherever a safe spot on one fits the card.
        reach = yd * YD - rest
        if any(abs(q.distance(Point(L[1])) - reach) < 1 or
               q.distance(Point(L[1])) <= reach <= max(np.linalg.norm(np.array(q.exterior.coords) - L[1], axis=1))
               for q in pads[n]):
            continue
        # Forward positions follow the banks on 6 and 18. The back tee
        # on 11 sits to the south of the preceding green.
        aim = {(6, 295): (623, 415), (6, 287): (616, 418), (11, 404): (984, 818),
               (18, 107): (1181, 731), (18, 101): (1185, 735)}.get((n, yd), L[0])
        d = aim - L[1]
        d /= np.linalg.norm(d)
        p = L[1] + d * reach
        pad = LineString([p - d * 4, p + d * 4]).buffer(3.6, cap_style=2)
        assert not any(w.intersects(pad) for w in water), (n, yd, p)
        pads[n].append(pad)
    for q in pads[n]:
        outline('tee', q)

# Ground, crowns and roofs. Each classified return is measured above the 1 m DEM.
ground = cv2.imread(str(SRC / 'dem.tif'), -1)[5006:6606, 1606:3206].copy()
dem = cv2.resize(ground, (3200, 3200), interpolation=cv2.INTER_CUBIC)
chm, roof = np.zeros_like(ground), np.zeros_like(ground)
for e in (110, 120, 130):
    for north in (430, 440):
        with laspy.open(SRC / f'17spt{e}{north}.laz') as tile:
            for p in tile.chunk_iterator(500000):
                code = np.asarray(p.classification)
                u = np.floor(np.asarray(p.x) - E0).astype(int)
                v = np.floor(N1 - np.asarray(p.y)).astype(int)
                inside = (u >= 0) & (u < SIZE) & (v >= 0) & (v < SIZE)
                for a, keep in [(chm, (code == 4) | (code == 5)), (roof, code == 6)]:
                    k = inside & keep
                    at = v[k], u[k]
                    np.maximum.at(a, at, np.asarray(p.z)[k] - ground[at])
naip = cv2.cvtColor(cv2.imread(str(SRC / 'naip.jpg')), cv2.COLOR_BGR2RGB)
nc = cv2.resize(naip, (SIZE, SIZE), interpolation=cv2.INTER_AREA)
rgb1 = nc.astype('f4')
# NAIP is leaf-on. Use the darker crowns for the evergreen estimate.
nc = nc[:, :, ::-1].copy()
chm[cv2.dilate(raster(shapes['green'] + shapes['tee'], SIZE, SIZE, np.asarray, 1, 2), disk(3)) > .1] = 0
wet = np.zeros(dem.shape, bool)
level = np.full(dem.shape, np.nan, 'f4')
ponds = []
for poly in water:
    mask = raster([[('outer', np.array(poly.exterior.coords))]], 3200, 3200, np.asarray, .5, 2) > .5
    y = float(np.median(dem[mask]))
    wet |= mask
    level[mask] = y
    ponds.append((poly.buffer(1.2).simplify(.3), y))
build_park('beachwood', (E0, N1, SIZE, SIZE, 0), (150, 170, 1280, 1280),
           OUT, sys.argv[3:] or range(1, 19), CARD, COL, holes, pads, greens, shapes,
           dem, chm, roof, nc, naip, rgb1, wet, level, ponds, land, [], bridges, [], {})
