"""Builds js/data/course-crooked-1..18.js (Crooked Tree Golf Course, Browns Summit NC) from public data, with the shared steps in parkland.py and course_lib.py.
Usage: python build_crooked.py <source dir> <project dir> [hole ...]    needs numpy scipy opencv-python shapely pyproj;  set PREVIEW=<dir> for check pictures
<source dir>: osm.json (Overpass dump), dem.npy (.5 m, metres: 2024 state lidar ground, NOAA Digital Coast 15636), chm.npy and roof.npy (1 m: height above ground and roof returns of the
2015 state lidar points, NOAA 6209), nc.png (.2 m state orthophoto, winter), naip.png (.5 m USDA NAIP, June 2025). All EPSG:26917 with the north-west corner E0, N1.
The map has only the greens, ponds and streets here. crooked.json holds the rest, in metres right of and below that corner: the club's printed card, tee pads outlined on the lidar ground
('level' lists the few that show in no source: level spots put at the card's distance), bends, fairways and cart paths traced from the two photos, sand, and the course's own parcel line (NC OneMap).
The routing is the numbered map on the club's scorecard; the pads lie at the card's distances from those greens."""
import sys
from pathlib import Path
from pyproj import Transformer
from shapely.ops import unary_union
import course_lib
from course_lib import *
from parkland import channels, build_park

SRC, OUT = sys.argv[1:3]; E0, N1, GW, GH, DATUM = 615740, 4008580, 1820, 2000, 225   # u = E-E0 (right), v = N1-N (down), metres; y = elevation - DATUM
COL = ['blue', 'white', 'gold', 'red']; TR = json.loads(Path(__file__).with_name('crooked.json').read_text())
GREEN_ID = {1: 40, 2: 25, 3: 43, 4: 44, 5: 42, 6: 45, 7: 33, 8: 26, 9: 41, 10: 34, 11: 35, 12: 32, 13: 28, 14: 36, 15: 31, 16: 29, 17: 37, 18: 38}   # the map's way 1150598500 + this
POND_ID = {38823690: 238.63, 38823111: 241.72, 38827327: 235.05, 38823887: None, 38828355: None, 1150598530: None, 1150598527: None, 38823113: None}   # water levels: levelled in the ground model, else the median inside

_T = Transformer.from_crs(4326, 26917, always_xy=True)
def uv(g): e, n = _T.transform([q['lon'] for q in g], [q['lat'] for q in g]); return np.stack([np.array(e) - E0, N1 - np.array(n)], 1)
def round_off(p, k=2):
    """Chaikin corner cutting: the outlines have few points"""
    p = np.array(p, float); p = p[:-1] if np.allclose(p[0], p[-1]) else p
    for _ in range(k): q = np.roll(p, -1, 0); p = np.stack([.75 * p + .25 * q, .25 * p + .75 * q], 1).reshape(-1, 2)
    return p
WIDTH = {'residential': 7.5, 'unclassified': 7.5, 'service': 5, 'path': 1.8, 'footway': 1.8, 'track': 3, 'secondary': 9, 'tertiary': 8, 'trunk': 11}
same = lambda p: np.asarray(p); ring = lambda g: [('outer', np.array(g.exterior.coords))]
shapes = {k: [] for k in 'fairway green tee bunker building road practice'.split()}; greens, pads, holes, ponds = {}, {}, {}, []
for e in json.load(open(SRC + '/osm.json', encoding='utf8'))['elements']:
    if e['type'] != 'way' or len(e.get('geometry') or []) < 2: continue
    t = e.get('tags', {}); i = e['id'] - 1150598500; p = uv(e['geometry'])
    if t.get('golf') == 'green':
        n = next((n for n, k in GREEN_ID.items() if k == i), 0); g = Polygon(round_off(p))
        if n: greens['P', n] = g
        else: shapes['practice'].append(ring(g))
    elif e['id'] in POND_ID: ponds.append((p, POND_ID[e['id']]))
    elif t.get('highway') in WIDTH and 'bridge' not in t: shapes['road'].append((p, WIDTH[t['highway']]))
    elif t.get('building') and len(p) > 3 and Polygon(p).area > 20 and (p.min(0) > 1).all() and (p.max(0) < [GW - 1, GH - 1]).all(): shapes['building'].append([('outer', p)])
assert len(greens) == 18
ponds.append((np.array(TR['farmpond'], float), None)); shapes['practice'].append([('outer', round_off(TR['rangetee']))]); shapes['road'] += [(np.array(p, float), 2.4) for p in TR['paths']]
collar = unary_union([g.buffer(1) for g in greens.values()])
for n in range(1, 19):
    k = str(n); pads[n] = [Polygon(p).buffer(.5) for p in TR['pads'][k]]; shapes['green'].append(ring(greens['P', n])); shapes['tee'] += [ring(g) for g in pads[n]]; shapes['fairway'] += [[('outer', round_off(p))] for p in TR['fairways'].get(k, [])]
    holes[n] = np.array([pads[n][0].centroid.coords[0], *TR['bends'][k], greens['P', n].centroid.coords[0]])
    for p in TR['sand'][k] if k in TR['sand'] else []: g = Polygon(round_off(p, 1)).buffer(0).difference(collar); shapes['bunker'] += [ring(q) for q in getattr(g, 'geoms', [g]) if q.area > 2]
LAND = Polygon(TR['property']); own = raster([ring(LAND)], GW, GH, same, 1, 2)
for k in ('tee', 'bunker', 'green', 'fairway'): own[cv2.dilate(raster(shapes[k], GW, GH, same, 1, 2), disk(5)) > .1] = 1   # the tax line runs a stride inside a tee and a bunker

nc = cv2.imread(SRC + '/nc.png'); naip = cv2.cvtColor(cv2.imread(SRC + '/naip.png'), cv2.COLOR_BGR2RGB); rgb1 = cv2.resize(naip, (GW, GH), interpolation=cv2.INTER_AREA).astype('f4'); chm = np.load(SRC + '/chm.npy'); roof = np.load(SRC + '/roof.npy')
dem = np.load(SRC + '/dem.npy'); wet = np.zeros((GH * 2, GW * 2), bool); level = np.full(wet.shape, np.nan, 'f4'); PONDS = []
D5 = lambda u, v, o=1: nd.map_coordinates(dem, [np.atleast_1d(v) * 2 - .5, np.atleast_1d(u) * 2 - .5], order=o, mode='nearest')
for p, y in ponds:
    a = raster([[('outer', p)]], GW * 2, GH * 2, same, .5, 2) > .5; g = Polygon(p).buffer(1.2).simplify(.3)
    if y is None: y = float(np.median(dem[a]))
    else: # levelled in the ground model, which draws a better shore than the map
        l, _ = nd.label((np.abs(dem - y) < .04) & (cv2.dilate(a.astype(np.uint8), disk(12)) > 0)); a = morph(l == np.bincount(l[l > 0]).argmax(), cv2.MORPH_CLOSE, 2); k = max(cv2.findContours(cv2.dilate(a.astype(np.uint8), disk(3)), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len); g = Polygon((k[:, 0] + .5) / 2).simplify(.4).buffer(0)
    wet |= a; level[a] = y; PONDS.append((g, y)); print('pond', p.mean(0).round(), '%.0f m2 level %.2f' % (a.sum() / 4, y), 'spread %.2f' % np.ptp(np.percentile(dem[a], [2, 98])))
streams = {k: np.array(p, float) for k, p in TR['streams'].items()}; channels(streams, {k: 0 for k in streams}, D5, wet, level, dem, PONDS)
BRIDGE = [tuple(map(tuple, b)) for b in TR['bridges']]
for p in TR['paths']: # a deck where a cart path crosses the creek
    path = LineString(p); x = path.intersection(LineString(streams['creek']))
    for q in getattr(x, 'geoms', [x]):
        if q.geom_type == 'Point' and not q.is_empty: s = path.project(q); BRIDGE.append(tuple(path.interpolate(max(0, s + d)).coords[0] for d in (-5, 5)))
print('bridges', np.round(BRIDGE, 1).tolist())

# a tree still stands if either photo is dark at or beside it: tall crowns lean several metres in both pictures, and bare oaks over straw would pass for felled ones
dark = lambda im, k, r: nd.minimum_filter(cv2.resize(cv2.GaussianBlur(im, (0, 0), k).astype('f4').mean(2), (GW, GH), interpolation=cv2.INTER_AREA), footprint=disk(r))
def grow():
    """the lidar flight was in 2015 and many trees between the holes were saplings: each lone one that either photo still shows gets ten years of growth, which gives the crowns seen in the 2025 photo"""
    alive = (dark(nc, 3, 5) < 135) | (dark(naip, 1.5, 5) < 95); l, _ = nd.label(chm > 1.3, np.ones((3, 3))); k = 0
    for i, s in enumerate(nd.find_objects(l), 1):
        a = l[s] == i; z = np.where(a, chm[s], 0); top = z.max(); ar = a.sum()
        if max(a.shape) > 11 or ar < 2 or not 2 < top < 24 or top > 9 and ar < 5 or not own[s][a].all(): continue   # woods, power lines, poles, the neighbours' trees
        v, u = np.nonzero(a); c = z[a]; u = (u * c).sum() / c.sum() + s[1].start + .5; v = (v * c).sum() / c.sum() + s[0].start + .5
        if not alive[int(v), int(u)]: continue
        h = top + 6 * (1 - top / 25); y, x = np.mgrid[int(v) - 9:int(v) + 10, int(u) - 9:int(u) + 10]; d = np.hypot(x + .5 - u, y + .5 - v) / (.33 * h); w = (slice(int(v) - 9, int(v) + 10), slice(int(u) - 9, int(u) + 10)); chm[w] = np.maximum(chm[w], np.where(d < 1, h * (1 - .4 * d * d), 0)); k += 1
    print('young trees grown on', k)
grow()
live = cv2.resize(((chm > 2) & ((dark(nc, 4, 4) < 125) | (dark(naip, 2, 4) < 92))).astype(np.uint8), nc.shape[1::-1], interpolation=cv2.INTER_NEAREST) > 0; lum = nc.astype('f4').mean(2); live &= lum > 115; nc[live] = (nc[live] * (115 / lum[live])[:, None]).astype(np.uint8)
for r in shapes['building']: # trees over the roof: the farmhouse by the 17th is 3.7 m tall in the lidar's building points, not 10
    p = r[0][1]; u, v = np.floor(p.min(0)).astype(int); w, h = np.ceil(p.max(0)).astype(int) - [u, v]; m = raster([r], w, h, lambda a: a - [u, v], 1) > .4
    if m.any() and np.percentile(chm[v:v + h, u:u + w][m], 60) > 9: chm[v:v + h, u:u + w][m] = 3.8
l, _ = nd.label(morph(roof > 1, cv2.MORPH_CLOSE, 2))
for u, v, h in ((1439, 947, 2.9), (518, 582, 3.7), (827, 474, 4.5), (1218, 1264, 5.6)): # the same for four roofs the map lacks, with the height of their building points
    assert l[v, u]; chm[cv2.dilate((l == l[v, u]).astype(np.uint8), disk(2)) > 0] = h
build_park('crooked', (E0, N1, GW, GH, DATUM), (480, 470, 860, 1060), OUT, sys.argv[3:] or range(1, 19), TR['card'], COL, holes, pads, greens, shapes, dem, chm, roof, nc, naip, rgb1,
           wet, level, PONDS, LAND, [np.array(p) for p in TR['paved']], BRIDGE, [np.array(p) for p in TR['native']], {}, boundary=own)
