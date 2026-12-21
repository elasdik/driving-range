"""Pine Knolls Golf Club, Kernersville NC. Run with the same arguments as build_champions.py: <source dir> <project dir> [hole ...], PREVIEW=<dir> for check pictures.
<source dir>, EPSG:26917, north-west corner E0,N1: osm.json (OpenStreetMap ways: streets and houses; the map has this course's greens and tees but no holes, fairways, bunkers or paths),
dem.npy (.5 m) and chm.npy, roof.npy (1 m) gridded from the USGS 3DEP lidar NC_Phase4_Forsyth_2017 (agrees with the state model DEM03: median 0.00, sd .09 m), nc.png (.2 m NC OneMap winter photo, early 2026), naip.png (.5 m USDA NAIP, summer 2025).
pine.json: the card on the club's site (pineknollsgolfclub.com, 12/2026) and outlines traced from the photos and the lidar, in metres right of and below the corner.
Since the lidar flight the 6th green has moved about 17 m towards the pond, the 16th has been reshaped and the ditch behind it filled: the heights there are estimates, everything else is surveyed ground."""
import sys
from pathlib import Path
from pyproj import Transformer
import course_lib
from course_lib import *
from parkland import channels, build_park

SRC, OUT = sys.argv[1:3]; E0, N1, GW, GH, DATUM = 582920, 4005820, 1820, 2420, 225
COL = ['blue', 'white', 'gold', 'red']; T = json.loads(Path(__file__).with_name('pine.json').read_text()); CARD = T['card']
WINDOW = {4: (150, 130, 70), 6: (150, 190, 70), 12: (150, 110, 80)}   # wider where a lake lies beside or behind: side, past the green, behind the tee
# ---------- shapes ----------
_T = Transformer.from_crs(4326, 26917, always_xy=True); same = lambda p: np.asarray(p)
def uv(g): e, n = _T.transform([q['lon'] for q in g], [q['lat'] for q in g]); return np.stack([np.array(e) - E0, N1 - np.array(n)], 1)
def round_off(p, k=2):
    """Chaikin corner cutting: hand-traced outlines have few points"""
    p = np.array(p, float)
    for _ in range(k): q = np.roll(p, -1, 0); p = np.stack([.75 * p + .25 * q, .25 * p + .75 * q], 1).reshape(-1, 2)
    return p
WIDTH = {'residential': 7.5, 'unclassified': 7.5, 'service': 4.5, 'secondary': 14, 'primary': 14, 'tertiary': 11}
shapes = {k: [] for k in 'fairway green tee bunker building road practice'.split()}; streets = []
for e in json.load(open(SRC + '/osm.json', encoding='utf8'))['elements']:
    t = e.get('tags', {})
    if e['type'] != 'way' or len(e.get('geometry') or []) < 2: continue
    p = uv(e['geometry'])
    if t.get('highway') in WIDTH: w = WIDTH[t['highway']]; shapes['road'].append((p, w)); w > 5 and streets.append((p, w + 4))
    elif t.get('building') and len(p) > 3 and Polygon(p).area > 20 and p.min() > 1 and (p.max(0) < [GW - 1, GH - 1]).all(): shapes['building'].append([('outer', p)])
add = lambda kind, p: shapes[kind].append([('outer', np.array(p, float))])
greens, pads, holes = {}, {}, {}
for n in range(1, 19):
    k = str(n); greens['P', n] = g = Polygon(T['greens'][k]).buffer(0); add('green', g.exterior.coords); pads[n] = [Polygon(p).buffer(.3) for p in T['pads'][k]]
    for p in pads[n]: add('tee', p.exterior.coords)
    for p in T['fairways'][k]: add('fairway', round_off(p))
    if k in T['sand']: add('bunker', T['sand'][k])
    holes[n] = np.array([pads[n][0].centroid.coords[0], *T['bends'].get(k, []), g.centroid.coords[0]])
[add('practice', p) for p in [T['greens']['19'], *T['practice']]]; [add('tee', p) for p in T['spare']]; shapes['road'] += [(np.array(p, float), 2.4) for p in T['paths']]
lakes = {k: (y, np.array(p, float)) for k, (y, p) in T['lakes'].items()}
# club land traced round the holes: the outline on the map takes in some four hundred house lots
own = raster([[('outer', np.array(p, float))] for p in T['own']] + [[('outer', p)] for _, p in lakes.values()], GW, GH, same, 1, 2); own[roads(streets, GW, GH, same, 1, 2) > .3] = 0
for k in ('tee', 'bunker', 'green', 'fairway'): own[cv2.dilate(raster(shapes[k], GW, GH, same, 1, 2), disk(5)) > .1] = 1

# ---------- survey, and what has changed since the 2017 flight ----------
nc = cv2.imread(SRC + '/nc.png'); naip = cv2.cvtColor(cv2.imread(SRC + '/naip.png'), cv2.COLOR_BGR2RGB); rgb1 = cv2.resize(naip, (GW, GH), interpolation=cv2.INTER_AREA).astype('f4')
dem = np.load(SRC + '/dem.npy'); chm = np.load(SRC + '/chm.npy'); roof = np.load(SRC + '/roof.npy')
def regrade(poly, grade, blend, collar=1.5):
    """put the surface grade(u, v) inside poly and run it out into the old ground over `blend` metres"""
    u0, v0, u1, v1 = [int(a) for a in poly.buffer(blend + 6).bounds]; sl = slice(v0 * 2, v1 * 2), slice(u0 * 2, u1 * 2); v, u = np.mgrid[v0:v1:.5, u0:u1:.5] + .25; m = raster([[('outer', np.array(poly.exterior.coords) - [u0, v0])]], (u1 - u0) * 2, (v1 - v0) * 2, same, .5, 2) > .5
    z = dem[sl]; z += (grade(u, v) - z) * (1 - sm(collar, collar + blend, nd.distance_transform_edt(~m) * .5))
ditch = LineString([(611, 1411), (621, 1415), (634, 1418), (645, 1422), (654, 1428)]).buffer(6); u0, v0, u1, v1 = 590, 1390, 680, 1450; m = raster([[('outer', np.array(ditch.exterior.coords) - [u0, v0])]], (u1 - u0) * 2, (v1 - v0) * 2, same, .5, 2) > .5; sl = slice(v0 * 2, v1 * 2), slice(u0 * 2, u1 * 2); w = (~m).astype(float); z = dem[sl]; z[m] = (nd.gaussian_filter(z * w, 8) / nd.gaussian_filter(w, 8))[m]   # the filled ditch
regrade(greens['P', 6], lambda u, v: 239.98 - .013 * (u - 950) - .006 * (v - 568) - .06 * np.tanh((u - 951) / 3), 6)          # moved green: flush with the old one on its east side, a little higher at the back
regrade(greens['P', 16], lambda u, v: 238.52 + .021 * (u - 631) - .009 * (v - 1448), 7)                                       # reshaped green: the old side slope, eased, carried on to the new north end
regrade(Polygon(T['pads']['12'][2]), lambda u, v: 0 * u + 244.72, .5, .5)                                                     # the walled tee box on the dam, level with its crest
chm[cv2.dilate(raster(shapes['green'] + shapes['tee'], GW, GH, same, 1, 2), disk(3)) > .1] = 0                                # no crown right over a tee or a green
# a crown that is still dark in the summer photo stands: bare lone oaks over straw would else pass for felled trees in the winter one
lum = nc.astype('f4').mean(2); live = cv2.resize((cv2.GaussianBlur(naip, (0, 0), 2).mean(2) < 95).astype(np.uint8), lum.shape[::-1], interpolation=cv2.INTER_NEAREST) > 0; live &= lum > 115; nc[live] = (nc[live] * (115 / lum[live])[:, None]).astype(np.uint8)

# ---------- water ----------
wet = np.zeros((GH * 2, GW * 2), bool); level = np.full(wet.shape, np.nan, 'f4'); PONDS = []
for y, p in lakes.values(): m = raster([[('outer', p)]], GW * 2, GH * 2, same, .5, 2) > .5; wet |= m; level[m] = y; PONDS.append((Polygon(p).buffer(1.2).simplify(.3), y))   # lake levels: median of the lidar's water returns
D5 = lambda u, v, o=1: nd.map_coordinates(dem, [np.atleast_1d(v) * 2 - .5, np.atleast_1d(u) * 2 - .5], order=o, mode='nearest')
streams = {k: np.array(p, float) for k, p in T['creeks'].items()}
channels(streams, {k: 0 for k in streams if k != 'sixth'}, D5, wet, level, dem, PONDS); channels(streams, {'sixth': 0}, D5, wet, level, dem, PONDS, lakes['north'][0])   # that one runs into the lake
build_park('pine', (E0, N1, GW, GH, DATUM), (350, 340, 1010, 1690), OUT, sys.argv[3:] or range(1, 19),
           CARD, COL, holes, pads, greens, shapes, dem, chm, roof, nc, naip, rgb1, wet, level, PONDS, None, T['paved'], T['bridges'], [], WINDOW, boundary=own)
