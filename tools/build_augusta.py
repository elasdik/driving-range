"""Augusta National Golf Club, Augusta, GA. Run with <sources> <project> [hole ...].
The survey frame uses metres east and south of 404100 E, 3708000 N in EPSG:26917.
December 2026 inputs:
  map.osm: © OpenStreetMap contributors, ODbL. /api/0.6/map?bbox=-82.034,33.493,-82.010,33.514
  dem.tif: USGS_1M_17_x40y371_GA_Statewide_2018_B18_DRRA.tif
  lidar/e{1284,1285}n{1253,1254}.laz: USGS LPC GA_Statewide_2018_B18_DRRA, EPSG:6350.
  naip.jpg: USDA NAIP via USGSNAIPImagery, bands 0,1,2, 3600 x 3600 at 0.5 m,
    bbox=404100,3706200,405900,3708000, EPSG:26917, JPEG quality 96.
Yards from the 2026 Masters media guide and members' card. Some tee edges and the
creek levels are estimates. Recent tee extensions postdate the elevation survey.
"""
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

import laspy
from pyproj import Transformer
from shapely.geometry import box

from course_lib import cv2, np, Polygon, Point, LineString, raster, disk, YD
from parkland import build_park

SRC, OUT = Path(sys.argv[1]), sys.argv[2]
E0, N1, SIZE = 404100, 3708000, 1800
COL = ['blue', 'white']
CARD = [
    [4, 9, 445, 365],
    [5, 1, 585, 515],
    [4, 13, 350, 340],
    [3, 15, 240, 170],
    [4, 5, 495, 400],
    [3, 17, 180, 165],
    [4, 11, 450, 330],
    [5, 3, 570, 480],
    [4, 7, 460, 395],
    [4, 6, 495, 450],
    [4, 8, 520, 400],
    [3, 16, 155, 145],
    [5, 4, 545, 455],
    [4, 12, 440, 380],
    [5, 2, 550, 475],
    [3, 18, 170, 145],
    [4, 14, 450, 370],
    [4, 10, 465, 385],
]

# The par-three course next door has a second set of hole numbers.
root = ET.parse(SRC / 'map.osm').getroot()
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
land = Polygon(ways[871993734]).buffer(0)
holes = {int(t['ref']): ways[i].copy() for i, t in tags.items() if t.get('golf') == 'hole' and t.get('name')}
assert sorted(holes) == list(range(1, 19))
shapes = {k: [] for k in ('green', 'tee', 'practice', 'fairway', 'bunker', 'road', 'building')}


def outline(p):
    return [('outer', np.asarray(p))]


# The fairways are multipolygons with cutouts for sand and putting surfaces.
for r in root.iter('relation'):
    t = {a.get('k'): a.get('v') for a in r.iter('tag')}
    if t.get('golf') == 'fairway' and 'ref' in t:
        shapes['fairway'].append([(m.get('role'), ways[int(m.get('ref'))]) for m in r.iter('member')])
shapes['fairway'].append(outline(ways[931227723]))  # the drive on 13
# The stone spans across Rae's Creek, then the short path by the 13th green.
bridges = [(ways[i][0], ways[i][-1]) for i in (1023504755, 1023504758, 1023974256)]
targets = []
for i, t in tags.items():
    p = ways[i]
    if p.min() < 2 or p.max() > SIZE - 2 or not land.contains(Point(p.mean(0))):
        continue
    kind = t.get('golf')
    if kind == 'bunker':
        shapes['bunker'].append(outline(p))
    if kind == 'green':
        targets.append(Polygon(p).buffer(0))
    if t.get('building') and len(p) > 3:
        shapes['building'].append(outline(p))
    if 'bridge' not in t and (kind in ('cartpath', 'path') or t.get('highway') in ('service', 'residential')):
        shapes['road'].append((p, 2.2 if kind else 4.5))

# Championship and members' tee polygons, in hole order. Extend a pad only
# when the measured route doesn't reach the corresponding card yardage.
boxes = [
    [854913171, 930470826], [929947602, 854913183], [854922126], [888602096, 854940640],
    [856563270, 856563269], [854940653], [854949688, 854949689], [856563256, 855188613],
    [929947603, 930478521], [1051174283, 855188619], [1051174284, 930478522],
    [855657865, 870798504], [855657870, 855657871], [855658987, 927280474],
    [856563240, 856563239], [927272792], [856563254, 856563255], [927280471, 930478523],
]
greens, pads = {}, {}
for n, line in holes.items():
    green = greens['P', n] = min(targets, key=lambda q: q.centroid.distance(Point(line[-1])))
    assert green.centroid.distance(Point(line[-1])) < 4
    line[-1] = green.centroid.coords[0]
    shapes['green'].append(outline(green.exterior.coords))
    if CARD[n - 1][0] == 3:
        line = holes[n] = line[[0, -1]]
    rest = np.linalg.norm(np.diff(line[1:], axis=0), axis=1).sum()
    pads[n] = [Polygon(ways[i]) for i in boxes[n - 1]]
    for j, yards in enumerate(CARD[n - 1][2:]):
        pad = pads[n][min(j, len(pads[n]) - 1)]
        d = np.array(pad.centroid.coords[0]) - line[1]
        d /= np.linalg.norm(d)
        tee = line[1] + d * (yards * YD - rest)
        if not pad.buffer(-1.5).contains(Point(tee)):
            extension = LineString([tee - d * 3, tee + d * 3]).buffer(3.4, cap_style=2)
            pads[n].append(extension)
    shapes['tee'].extend(outline(q.exterior.coords) for q in pads[n])

# Public lidar is in Conus Albers. Map classified returns to the UTM terrain.
ground = cv2.imread(str(SRC / 'dem.tif'), -1)[2006:3806, 4106:5906].copy()
dem = cv2.resize(ground, (2 * SIZE, 2 * SIZE), interpolation=cv2.INTER_CUBIC)
chm, roof = np.zeros_like(ground), np.zeros_like(ground)
utm = Transformer.from_crs(6350, 26917, always_xy=True)
for tile in ('e1284n1253', 'e1284n1254', 'e1285n1253', 'e1285n1254'):
    with laspy.open(SRC / 'lidar' / (tile + '.laz')) as lidar:
        for p in lidar.chunk_iterator(500000):
            code = np.asarray(p.classification)
            keep = (code == 4) | (code == 5) | (code == 6)
            x, y = utm.transform(np.asarray(p.x)[keep], np.asarray(p.y)[keep])
            u, v = np.floor(x - E0).astype(int), np.floor(N1 - y).astype(int)
            inside = (u >= 0) & (u < SIZE) & (v >= 0) & (v < SIZE)
            for dst, kind in [(chm, code[keep] != 6), (roof, code[keep] == 6)]:
                k = inside & kind
                ix = v[k], u[k]
                np.maximum.at(dst, ix, np.asarray(p.z)[keep][k] - ground[ix])
# Clear the lines of play from the newer back tees, including the chute on 13.
corridors = [outline(LineString(line[:2]).buffer(9).exterior.coords) for line in holes.values()]
clear = raster(shapes['green'] + shapes['tee'] + corridors, SIZE, SIZE, np.asarray, 1, 2)
chm[cv2.dilate(clear, disk(2)) > .1] = 0
# The lidar classifies the stone decks as roofs. Keep the two crossings
# clear of inferred buildings so the arches and the creek remain visible.
for a, b in bridges:
    cv2.line(roof, tuple(np.int32(a)), tuple(np.int32(b)), 0, 12)
naip = cv2.cvtColor(cv2.imread(str(SRC / 'naip.jpg')), cv2.COLOR_BGR2RGB)
rgb = cv2.resize(naip, (SIZE, SIZE), interpolation=cv2.INTER_AREA)
nc, rgb1 = rgb[:, :, ::-1].copy(), rgb.astype('f4')

# Separate pond levels. Rae's Creek falls east past the 11th green, while
# the narrow tributary beside 13 descends nearly seven metres to join it.
level = np.full(dem.shape, np.nan, 'f4')
ponds = []


def water(poly, height):
    for q in getattr(poly, 'geoms', [poly]):
        if q.geom_type != 'Polygon' or q.area < .3:
            continue
        rim = np.int32(np.array(q.exterior.coords) * 2)
        cv2.fillPoly(level, [rim], float(height))
        ponds.append((q.buffer(.85).simplify(.25), float(height)))


for i, y in [(1381010973, 49.29), (1381010974, 63.49), (1381011854, 62.99)]:
    water(Polygon(ways[i]).buffer(0), y)
for i, steps in [
    (1381013284, [(630, 49.85), (700, 49.24), (775, 49.03), (953, 49.03),
                  (991, 47.07), (1055, 46.75), (1210, 46.48)]),
    (855657877, [(622, 56.88), (683, 55.55), (740, 53.72), (795, 52.30), (838, 49.55)]),
]:
    creek = Polygon(ways[i]).buffer(0)
    for x in range(int(creek.bounds[0]), int(creek.bounds[2]) + 1, 8):
        y = np.interp(x + 4, *np.array(steps).T)
        water(creek.intersection(box(x, 1000, x + 8, 1500)), y)
wet = np.isfinite(level)
build_park('augusta', (E0, N1, SIZE, SIZE, 0), (240, 210, 1090, 1360),
           OUT, sys.argv[3:] or range(1, 19), CARD, COL, holes, pads, greens, shapes,
           dem, chm, roof, nc, naip, rgb1, wet, level, ponds, land, [], bridges, [], {},
           arches={0: .85, 1: .65})
