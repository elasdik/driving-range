"""Meadowlands Golf Club, Wallburg NC. Run with the same arguments as build_bryan.py.
Input tiles in EPSG:26917. USGS 3DEP Davidson 2017 ground at 0.5 m and canopy/roofs at 1 m,
NC OneMap winter orthophoto at 0.2 m, NAIP at 0.5 m and OpenStreetMap ways with geometry.
meadowlands.json contains the club's 06/24 card and digitized outlines in metres from the
NW corner. Fairway edges are approximate. The 2026 green expansions and relocated eighth
are estimates from renovation images, not surveyed contours.
"""
from pathlib import Path
from parkland import channels, build_park
import sys
from pyproj import Transformer
from shapely import contains_xy
from shapely.geometry import box
from shapely.ops import unary_union
import course_lib
from course_lib import *

SRC, OUT = sys.argv[1:3]
E0, N1, GW, GH, DATUM = 575210, 3985660, 1700, 1800, 230
COL = ['black','blue','white','yellow','red']
trace = json.loads(Path(__file__).with_name('meadowlands.json').read_text())
CARD = trace['card']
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

PONDS, BRIDGE = [], []
lakes = {41136671:242.5, 41193294:254.9, 1357797426:238.3, 41135916:None}
creeks = {41115987:0, 963665680:280, 963665692:430, 963665681:0, 41098113:0}
streets, cart = [], []
for e in json.load(open(SRC+'/osm.json',encoding='utf8'))['elements']:
    if e['type']!='way' or len(e.get('geometry') or []) < 2: continue
    p = uv(e['geometry'])
    t, i = e.get('tags',{}), e['id']
    if t.get('leisure')=='golf_course': LAND = Polygon(p).buffer(0)
    if i in lakes: ponds_osm.append((p,lakes[i]))
    if i in creeks: streams[i] = p
    if t.get('golf')=='cartpath':
        cart.append(LineString(p))
        shapes['road'].append((p,2.5))
    elif t.get('highway') in WIDTH:
        width = WIDTH[t['highway']]
        shapes['road'].append((p,width))
        if t['highway'] in ('residential','primary','secondary','tertiary'): streets.append((p,width+5))
    if t.get('building') and len(p)>3 and Polygon(p).area>20 and (p.min(0)>1).all() and (p.max(0)<[GW-1,GH-1]).all():
        shapes['building'].append([('outer',p)])
def add(kind,poly):
    shapes[kind].append([('outer',np.array(poly.exterior.coords))])
greens, pads, holes, limits = {}, {}, {}, []
for n in range(1,19):
    k = str(n)
    green = greens['P',n] = Polygon(round_off(np.array(trace['greens'][k],float),3))
    add('green',green)
    fair = Polygon(round_off(np.array(trace['fairways'][k],float))).buffer(0)
    add('fairway',fair)
    pads[n] = [Polygon(a).buffer(.7) for a in trace['pads'][k]]
    for a in pads[n]: add('tee',a)
    path = np.array([pads[n][0].centroid.coords[0], *trace['bends'][k],green.centroid.coords[0]])
    holes[n] = path
    # The OSM perimeter surrounds housing. Cut back to the corridors and the roads.
    limits += [LineString(path).buffer(51),fair.buffer(31),green.buffer(27),*[a.buffer(24) for a in pads[n]]]
collars = unary_union([g.buffer(2.5) for g in greens.values()])
for sand in trace['sand'].values():
    for a in sand:
        if len(a)<3: continue
        # Preserve a grass collar between the expanded greens and old sand outlines.
        remaining=Polygon(round_off(np.array(a,float))).buffer(0).difference(collars)
        for p in getattr(remaining,'geoms',[remaining]):
            if p.area>2: add('bunker',p)
add('practice',Point(1197,610).buffer(13))
own = raster([[('outer',np.array(a.exterior.coords))] for a in limits], GW,GH,same,1,2)
own *= raster([[('outer',np.array(LAND.buffer(5).exterior.coords))]],GW,GH,same,1,2)
own[roads(streets,GW,GH,same,1,2)>.3]=0
for k in ('tee','bunker','green','fairway'):
    own[cv2.dilate(raster(shapes[k],GW,GH,same,1,2),disk(6))>.1]=1
nc = cv2.imread(SRC + '/nc.png'); naip = cv2.cvtColor(cv2.imread(SRC + '/naip.png'), cv2.COLOR_BGR2RGB); rgb1 = cv2.resize(naip, (GW, GH), interpolation=cv2.INTER_AREA).astype('f4')
chm = np.load(SRC + '/chm.npy'); roof = np.load(SRC + '/roof.npy')
dem = np.load(SRC + '/dem.npy'); wet = np.zeros((GH * 2, GW * 2), bool); level = np.full(wet.shape, np.nan, 'f4'); PONDS = []
# Blend a new, gently tiered putting terrace over the former bunker at eight.
v,u=np.mgrid[1080:1190:.5,846:951:.5]+.25
sl=(slice(2160,2380),slice(1692,1902))
z=dem[sl]
r=np.hypot(u-898,v-1137)
grade=np.median(z[(r>16)&(r<24)])+.35+.012*(u-898)-.01*(v-1137)+.10*np.tanh((v-1135)/4)
z[:]=z+(grade-z)*(1-sm(15,26,r))
# Trees cleared from the new green complexes.
chm[cv2.dilate(raster(shapes['green'],GW,GH,same,1,2),disk(5))>.1]=0
D5 = lambda u, v, o=1: nd.map_coordinates(dem, [np.atleast_1d(v) * 2 - .5, np.atleast_1d(u) * 2 - .5], order=o, mode='nearest')

for p,y in ponds_osm:
    mask=raster([[('outer',p)]],GW*2,GH*2,same,.5,2)>.5
    if y is None: y=float(np.median(dem[mask]))
    wet[mask]=True
    level[mask]=y
    PONDS.append((Polygon(p).buffer(1.2).simplify(.4),y))
channels(streams,creeks,D5,wet,level,dem,PONDS)
# Timber decks at cart path crossings.
for path in cart:
    for stream in streams.values():
        x=path.intersection(LineString(stream))
        for q in getattr(x,'geoms',[x]):
            if q.is_empty or q.geom_type!='Point':continue
            s=path.project(q)
            if any(np.linalg.norm(np.mean(b,0)-q.coords[0])<10 for b in BRIDGE):continue
            a,b=[path.interpolate(max(0,s+d)).coords[0] for d in (-6,6)]
            if np.linalg.norm(np.subtract(a,b))>5:BRIDGE.append((a,b))
print('Bridges',BRIDGE)
build_park('meadowlands', (E0,N1,GW,GH,DATUM), (30,80,1600,1645), OUT, sys.argv[3:] or range(1,19),
           CARD, COL, holes, pads, greens, shapes, dem, chm, roof, nc, naip, rgb1,
           wet, level, PONDS, LAND, [], BRIDGE, [], {}, boundary=own)
