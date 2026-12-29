"""Builds js/data/course-pebble-*.js from public data: OpenStreetMap shapes, USGS 1 m lidar ground, USGS lidar first returns (real trees and roofs), USGS aerial colour. Shared parts are in course_lib.py.
Usage: python build_course.py <source dir> <project dir> [hole ...|far]    needs numpy scipy opencv-python shapely pyproj
<source dir> holds osm.json, dem.npy (ground), top.npy (highest return), naip.png (.5 m), mid.npy / far.npy + naip_mid.jpg / naip_far.jpg (surroundings). All share one UTM grid (EPSG:26910)."""
import sys
from pyproj import Transformer
from course_lib import *

SRC, OUT = sys.argv[1], sys.argv[2]; SEA = 1.14
E0, N1 = 593383, 4048382                       # north-west corner of dem.npy; u = E-E0 (right), v = N1-N (down), metres
COL = ['blue', 'gold', 'white', 'green', 'red']
# tee boxes that belong to each hole (end of the OSM id); the box and the spot in it are picked to match the card
TEES = {1: '58460 58461 58458', 2: '57125 57126 57127 83178 57129', 3: '57131 57132 57133 57134 57135', 4: '57137 57138 57139 57140', 5: '53199 31460 31461 57141',
        6: '65018 65017 48715', 7: '51387 51388', 8: '50763 50759 60714 60715', 9: '50764 50760 50766 40211',
        10: '50019 50021 50017 50012', 11: '50010 50016 40207', 12: '50018 50015 red12',
        13: '65025 65026 65027 40208', 14: '50761 10953 40212', 15: '72441 72438 72437 72436 red15',
        16: '72440 72439 40214', 17: '58465 58457', 18: '58453 48720'}
PIER = (1190, 1225, 1080, 1155)                # u0 u1 v0 v1: a pier is not a rock
# ---------- shapes ----------
_T = Transformer.from_crs(4326, 26910, always_xy=True)
def uv(g): e, n = _T.transform([q['lon'] for q in g], [q['lat'] for q in g]); return np.stack([np.array(e) - E0, N1 - np.array(n)], 1)
def rings(e):
    """[(outer|inner, pts)] with open multipolygon members stitched together"""
    if e['type'] == 'way': return [('outer', uv(e['geometry']))]
    out = []
    for role in ('outer', 'inner'):
        segs = [uv(m['geometry']) for m in e['members'] if m['type'] == 'way' and m['role'] == role and m.get('geometry')]
        while segs:
            s = segs.pop(0)
            while np.hypot(*(s[0] - s[-1])) > .05:
                k = next(((i, r) for i, t in enumerate(segs) for r in (0, 1) if np.hypot(*(t[-r] - s[-1])) < .05), None)
                if not k: break
                t = segs.pop(k[0]); s = np.vstack([s, (t[::-1] if k[1] else t)[1:]])
            out.append((role, s))
    return out
osm = json.load(open(SRC + '/osm.json', encoding='utf8'))['elements']
shapes = {k: [] for k in 'fairway green tee bunker rough isle beach pond building road'.split()}; holes = {}; teebox = {}
WIDTH = {'residential': 6.5, 'unclassified': 6.5, 'service': 4.2, 'path': 1.6}
for e in osm:
    t = e.get('tags', {}); g = t.get('golf', '')
    if e['type'] == 'node' or (e['type'] == 'way' and len(e.get('geometry') or []) < 2): continue
    if g == 'hole':
        if 'dist:blue' in t and int(t['ref']) in TEES: holes[int(t['ref'])] = (t, uv(e['geometry']))
        continue
    if g == 'cartpath' or t.get('highway') in WIDTH:
        if e['type'] == 'way': shapes['road'].append((uv(e['geometry']), 2.6 if g == 'cartpath' else WIDTH[t['highway']]))
        continue
    r = rings(e)
    if any(len(p) < 3 for _, p in r): continue
    area = Polygon(r[0][1]).area
    if t.get('building'): shapes['building'].append(r) if area > 25 and e['type'] == 'way' and not (1975 < r[0][1][0][0] < 2100 and r[0][1][0][1] > 1600) else None   # (skips a sea rock tagged as a house)
    elif g == 'bunker': shapes['bunker'].append(r)
    elif g in ('fairway', 'green', 'tee'): shapes[g].append(r)
    elif g == 'rough': shapes['isle' if area < 600 else 'rough'].append(r)
    elif t.get('natural') in ('sand', 'beach'): shapes['beach'].append(r)
    if g == 'tee': teebox[str(e['id'])[-5:]] = Polygon(r[0][1])
# the map has no rough outline for the 4th: traced from the aerial (half-metre steps from u,v = 1000,700)
shapes['rough'].append([('outer', np.array([(205, 545), (300, 572), (390, 595), (480, 618), (560, 630), (630, 640), (700, 680), (760, 712), (820, 765), (852, 795), (835, 825), (812, 850), (790, 850), (755, 835), (700, 822), (650, 812), (600, 785), (540, 758), (480, 728), (440, 703), (425, 680), (390, 665), (340, 645), (300, 628), (230, 608), (205, 600)]) / 2 + [1000, 700])])
greens = [Polygon(r[0][1]) for r in shapes['green']]

# The OSM extract lacks two forward pads. Place them at the card distance
# on open grass, shifting the one on 15 clear of the trees along the line.
for n, shift in [(12, 0), (15, -10)]:
    tags, points = holes[n]
    route = points.copy()
    route[-1] = min(greens, key=lambda g: g.distance(Point(route[-1]))).centroid.coords[0]
    line = LineString(route)
    forward = (route[1] - route[0]) / np.linalg.norm(route[1] - route[0])
    side = np.array([forward[1], -forward[0]])
    center = np.array(line.interpolate(-int(tags['dist:red'].split()[0]) * YD).coords[0]) + side * shift
    pad = center + np.array([[-3,-4], [3,-4], [3,4], [-3,4]]) @ np.stack([side, forward])
    shapes['tee'].append([('outer', pad)])
    teebox['red' + str(n)] = Polygon(pad)

# Extend the short forward pad on 17 along the line to the green so the
# 142-yard red and 148-yard green markers have their own teeing spots.
direction = np.diff(holes[17][1], axis=0)[0]
pad = np.array(teebox['58457'].exterior.coords)
extended = Polygon(np.vstack([pad, pad + direction * 7 / np.linalg.norm(direction)])).convex_hull
teebox['58457'] = extended
shapes['tee'].append([('outer', np.array(extended.exterior.coords))])

at = lambda a, u, v, o=1: nd.map_coordinates(a, [v - .5, u - .5], order=o, mode='nearest')

# ---------- whole-area layers at 1 m ----------
dem = np.load(SRC + '/dem.npy'); top = np.load(SRC + '/top.npy'); GH, GW = dem.shape; same = lambda p: p
lab, _ = nd.label(dem < SEA + .03); sea = lab == np.bincount(lab[lab > 0]).argmax()
naip = cv2.cvtColor(cv2.imread(SRC + '/naip.png'), cv2.COLOR_BGR2RGB); rgb1 = cv2.resize(naip, (GW, GH), interpolation=cv2.INTER_AREA).astype('f4')
stack = np.where(sea & (top > SEA + 1.1) & (top < SEA + 12), top - SEA, 0); stack[PIER[2]:PIER[3], PIER[0]:PIER[1]] = 0; stack = nd.median_filter(stack, 3); stack = np.where(nd.binary_opening(stack > 0, iterations=1), stack, 0)
g1 = lambda k: raster(shapes[k], GW, GH, same, 1, 2) > .5
bld = g1('building'); golf = g1('rough') | g1('fairway') | g1('green') | g1('tee') | g1('bunker')
dsea = nd.distance_transform_edt(~sea); 
inside = (morph(golf | sea, cv2.MORPH_CLOSE, 34) & ~cv2.dilate(bld.astype(np.uint8), disk(14)).astype(bool)) | morph(golf, cv2.MORPH_DILATE, 5)
lb0, nb0 = nd.label(~inside); inside |= np.isin(lb0, np.setdiff1d(np.arange(1, nb0 + 1), lb0[bld]))   # gaps without houses are course ground too
inside = nd.gaussian_filter(inside.astype('f4'), 3)    # soft mask, .5 = boundary between course land and private land
dg = nd.gaussian_filter(dem, 1); slope = np.hypot(*np.gradient(dg)); val = nd.gaussian_filter(rgb1.max(2), 1.5); sat = nd.gaussian_filter((rgb1.max(2) - rgb1.min(2)) / (rgb1.max(2) + 1), 1.5)
rough_tex = nd.gaussian_filter(np.abs(rgb1.mean(2) - nd.gaussian_filter(rgb1.mean(2), 2)), 2)
shore = (dsea < 70) & (dem < 14) & ~sea
bpoly = raster(shapes['beach'], GW, GH, same, 1, 2) > .5
beachy = shore & (slope < .55) & ((bpoly & (val > 125)) | ((val > 165) & (sat < .2) & (dem < 7))); beachy = morph(morph(beachy, cv2.MORPH_OPEN, 2), cv2.MORPH_CLOSE, 3); beachy = nd.gaussian_filter(beachy.astype('f4'), 1)
rocky = shore & ~(beachy > .5) & ((slope > .7) | (dem < 4) | ((sat < .16) & (dem < 9) & (dsea < 25))); rocky = nd.gaussian_filter(morph(rocky, cv2.MORPH_CLOSE, 2).astype('f4'), 1)
chm = np.where(top > -90, top - nd.maximum_filter(dem, 3), 0); chm[(slope > .55) & (dsea < 40)] = 0; chm[sea | morph(bld, cv2.MORPH_DILATE, 2)] = 0; chm = np.clip(chm, 0, 34)

TREES = find_trees(chm)

def path_len(p, L):
    """distance from p along the rest of the centreline L"""
    for j in range(1, len(L)):
        if j < len(L) - 1 and np.dot(L[j] - p, L[j + 1] - L[j]) < 12: continue
        return sum(np.hypot(*d) for d in np.diff(np.vstack([p, L[j:]]), axis=0))

def build(n):
    t, L = holes[n]; L = L.copy(); gp = min(greens, key=lambda g: g.distance(Point(L[-1]))); L[-1] = np.array(gp.centroid.coords[0]); yards = {c: int(t['dist:' + c].split()[0]) for c in COL}
    spots = {}
    for c in COL: # best spot: matches the card, then most central in its box
        best = None
        for k in TEES[n].split():
            b = teebox[k]; u0, v0, u1, v1 = b.bounds; inner = b.buffer(-1.6) if not b.buffer(-1.6).is_empty else b.buffer(-.8)
            for u in np.arange(u0, u1, .4):
                for v in np.arange(v0, v1, .4):
                    if inner.contains(Point(u, v)): s = abs(path_len(np.array([u, v]), L) / YD - yards[c]) + .25 * np.hypot(u - b.centroid.x, v - b.centroid.y) * .3; best = min(best or (9e9,), (s, u, v))
        spots[c] = np.array(best[1:])
    L[0] = spots['blue']; o = L[0]; d = L[-1] - o; rot = math.atan2(d[0], -d[1]); cs, sn = math.cos(rot), math.sin(rot)
    loc = lambda p: (lambda q: np.stack([q[..., 0] * cs + q[..., 1] * sn, -q[..., 0] * sn + q[..., 1] * cs], -1))(np.asarray(p) - o)
    line = loc(L); line = line[[0] + [i for i in range(1, len(line)) if i == len(line) - 1 or np.hypot(*(line[i] - line[0])) > 25 and np.hypot(*(line[i] - line[-1])) > 14]]
    side, past, back = (170, 130, 80) if n == 7 else (140, 100, 75)
    X0, X1 = math.floor(line[:, 0].min() - side), math.ceil(line[:, 0].max() + side); Z0, Z1 = math.floor(line[:, 1].min() - past), math.ceil(line[:, 1].max() + back); W, D = X1 - X0, Z1 - Z0
    tf = lambda p: loc(p) - [X0, Z0]; tw, th = round(W / RES), round(D / RES); back_uv = lambda x, z: (o[0] + x * cs - z * sn, o[1] + x * sn + z * cs)
    cov = {k: raster(shapes[k], tw, th, tf, RES) for k in 'fairway green tee bunker rough isle'.split()}; cov['road'] = roads(shapes['road'], tw, th, tf, RES); cov['rough'] = nd.grey_closing(cov['rough'], 5)   # heals slivers between neighbouring rough outlines
    # ----- heights on 1 m nodes -----
    hw, hh = W + 1, D + 1; xs, zs = np.meshgrid(np.arange(hw) + X0, np.arange(hh) + Z0); U, V = back_uv(xs, zs)
    raw = nd.map_coordinates(dem, [V - .5, U - .5], order=3, mode='nearest') - SEA; land = at(dem, U, V) - SEA > .05; stk = at(stack, U, V); Hs, S = shape_ground(raw, cov, X0, Z0, land); sg = S['green']
    Hs = np.where(stk > .3, np.maximum(stk, .2), Hs); land = land | (stk > .6)
    dw = nd.distance_transform_edt(~land); Hs = np.where(land, np.maximum(Hs, .12), -.12 - 3 * (1 - np.exp(-dw / 11))); e = np.abs(Hs) < 1.2; near = nd.binary_dilation(~land, iterations=2) & nd.binary_dilation(land, iterations=2) & (S['fairway'] < -3) & (sg < -3); Hs = np.where(near & e, nd.gaussian_filter(Hs, .9), Hs)
    # ----- surface types on .5 m cells -----
    cx, cz = np.meshgrid((np.arange(tw) + .5) * RES + X0, (np.arange(th) + .5) * RES + Z0); CU, CV = back_uv(cx, cz); hcell = nd.map_coordinates(Hs, [cz - Z0, cx - X0], order=1)
    C = np.where(at(inside, CU, CV) > .5, HEAVY, OB).astype(np.uint8); coast = at(dsea.astype('f4'), CU, CV) < 90
    C[(at(rocky, CU, CV) > .5) & coast] = ROCK; C[(at(beachy, CU, CV) > .5) & coast] = BEACH
    C[(cov['rough'] >= .5) & ~((at(slope, CU, CV) > .9) & (at(dsea.astype('f4'), CU, CV) < 25))] = ROUGH; C[cov['fairway'] >= .5] = FAIR; C[cov['isle'] >= .5] = ROUGH; C[cov['road'] >= .5] = PATH; C[cov['tee'] >= .5] = TEE
    gd = sd(cov['green'] >= .5, RES); C[gd > -1.3] = FRINGE; C[cov['green'] >= .5] = GREEN; C[cov['bunker'] >= .5] = SAND
    C[(at(stack, CU, CV) > .5)] = ROCK; C[hcell <= 0] = WATER
    # ----- pins -----
    gl = loc(gp.centroid.coords[0]); pins = find_pins(Polygon(loc(np.array(gp.exterior.coords))), Hs, X0, Z0)
    T = np.column_stack([loc(TREES[:, :2]), TREES[:, 2:], TREES[:, :2]]); T = T[(T[:, 0] > X0) & (T[:, 0] < X1) & (T[:, 1] > Z0) & (T[:, 1] < Z1)]; trees = []
    for i in pick_trees(T, C, line, X0, Z0):
        x, z, h, r, u, v = T[i]; ds = dsea[int(v), int(u)]; rnd = math.sin(u * 12.9898 + v * 78.233) * 43758.5453 % 1; trees.append([round(x, 1), round(z, 1), round(h, 1), 2 if h < 3.6 else 0 if rnd > (ds - 120) / 320 else 1, round(r, 1)])   # cypress by the sea, pine inland
    # ----- buildings -----
    bl = []
    for r in shapes['building']:
        p = loc(r[0][1]); c = p.mean(0)
        if not (X0 + 2 < p[:, 0].min() and p[:, 0].max() < X1 - 2 and Z0 + 2 < p[:, 1].min() and p[:, 1].max() < Z1 - 2): continue
        u, v = r[0][1].mean(0); u0, v0 = np.floor(r[0][1].min(0)).astype(int); u1, v1 = np.ceil(r[0][1].max(0)).astype(int)
        m = raster([r], u1 - u0, v1 - v0, lambda q: q - [u0, v0], 1) > .6; q = (top - dem)[v0:v1, u0:u1][m]; h = float(np.clip(np.percentile(q, 60) if len(q) else 4.5, 3, 11)); bl.append(dict(p=[[round(a, 1), round(b, 1)] for a, b in np.array(Polygon(p).simplify(.5).exterior.coords)[:-1]], h=round(h, 1)))
    # ----- soft ground colour -----
    mx, mz = np.meshgrid(np.arange(W) + .5 + X0, np.arange(D) + .5 + Z0); MU, MV = back_uv(mx, mz); cm = nd.map_coordinates(C, [(mz - Z0) / RES - .5, (mx - X0) / RES - .5], order=0, mode='nearest')
    col = np.stack([at(rgb1[..., k], MU, MV) for k in range(3)], -1); made = (cm == OB) & ((col[..., 2] > col[..., 1] * .97) | (col.mean(2) > 150))   # paving, pools and drives on private land
    mac = macro(col, ~made & (at(chm, MU, MV) < 1.2) & (at(bld.astype('f4'), MU, MV) < .1) & ~np.isin(cm, (WATER, PATH, SAND)) & (col.mean(2) > 52))
    rd = lambda a: [round(float(v), 2) for v in a]; f = f'{OUT}/js/data/course-pebble-{n}.js'
    data = pack(f, f'pebble-{n}', X0, Z0, Hs, C, S, mac, sea=True, region='coast', ponds=[], trees=trees, buildings=bl, geo=dict(e=round(float(E0 + o[0]), 2), n=round(float(N1 - o[1]), 2), rot=round(rot, 6)),
        hole=dict(n=n, par=int(t['par']), hcp=int(t['handicap:men']), yards=yards, tees={c: rd(loc(spots[c])) for c in COL}, line=[rd(p) for p in line], green=dict(cx=round(float(gl[0]), 2), cz=round(float(gl[1]), 2), r=round(math.sqrt(gp.area / math.pi), 1)), pins=[rd(p[:2]) for p in pins]))
    own = (sg > 0) & (np.hypot(xs - gl[0], zs - gl[1]) < 30); gs = np.hypot(*np.gradient(Hs)); print(n, f'{W}x{D}', f'{os.path.getsize(f) // 1024} KB (H {len(data["H"]) // 1024} codes {len(data["codes"]) // 1024} macro {len(data["macro"]["rgb"]) // 1024})', 'trees', len(trees), 'bld', len(bl), 'measured', {c: round(path_len(spots[c], L) / YD) for c in COL}, 'green slope mean %.3f max %.3f drop %.2f' % (gs[own].mean(), gs[own].max(), np.ptp(Hs[own])), 'pin slopes', [round(float(p[2]), 3) for p in pins], 'elev tee %.1f green %.1f' % (Hs[-Z0, -X0], Hs[int(gl[1] - Z0), int(gl[0] - X0)]), flush=True)
    if os.environ.get('PREVIEW'): preview(f'{os.environ["PREVIEW"]}/hole{n}.png', data, Hs, C, lambda x, z: (lambda u, v: cv2.remap(naip, (u * 2 - .5).astype('f4'), (v * 2 - .5).astype('f4'), cv2.INTER_LINEAR))(*back_uv(x, z)))

def far():
    """surrounding country: level 0 the course's neighbourhood, level 1 the bay and the hills. Geographic, row 0 north."""
    ce, cn, lv = 594700, 4047250, []
    for nm, half, px, step in (('mid', 2400, 10, .2), ('far', 17000, 100, 1)):
        a = np.load(f'{SRC}/{nm}.npy') - SEA; ln, w = a > .25, a.shape[0]; l, k = nd.label(~ln); big = np.isin(l, [i for i, c in enumerate(np.bincount(l.ravel())) if i and c > 60]); a = np.where(big, 0, np.maximum(a, step)); q = np.round(a / step).astype(np.int32)
        im = cv2.cvtColor(cv2.imread(f'{SRC}/naip_{nm}.jpg'), cv2.COLOR_BGR2RGB).astype('f4')
        if nm == 'mid': # the close view is hazier than the wide one: match their tones where they overlap, so no seam shows
            wide = cv2.cvtColor(cv2.imread(f'{SRC}/naip_far.jpg'), cv2.COLOR_BGR2RGB).astype('f4'); m, o = cv2.resize(ln.astype('f4'), (192, 192)) > .99, 680 - 96; A, B = cv2.resize(im, (192, 192), interpolation=cv2.INTER_AREA)[m], nd.gaussian_filter(wide, (1, 1, 0))[o:o + 192, o:o + 192][m]; im = np.clip((im - A.mean(0)) * np.clip(B.std(0) / A.std(0), .7, 1.5) + B.mean(0), 0, 255).astype('f4')
        cw = w // 2; k = im.shape[0] / cw; wt = cv2.resize(ln.astype('f4'), (im.shape[1], im.shape[0]), interpolation=cv2.INTER_NEAREST); s = k * .6; num = np.stack([nd.gaussian_filter(im[..., c] * wt, s) + .001 * nd.gaussian_filter(im[..., c] * wt, s * 8) for c in range(3)], -1); den = nd.gaussian_filter(wt, s) + .001 * nd.gaussian_filter(wt, s * 8)
        c = cv2.resize(num / np.maximum(den, 1e-6)[..., None], (cw, cw), interpolation=cv2.INTER_AREA); c = np.where(cv2.resize(nd.gaussian_filter(ln.astype('f4'), 1), (cw, cw))[..., None] > .01, c, 100); c = (np.clip(c, 0, 255) / 4).round().astype(np.int16)   # 6 bits a channel, half resolution
        lv.append(dict(e0=ce - half, n0=cn + half, res=px, w=w, h=w, q=step, H=second_diff(q), cw=cw, rgb=b64(np.diff(c, axis=1, prepend=0).astype(np.uint8).transpose(2, 0, 1)))); print(nm, len(lv[-1]['H']) // 1024, len(lv[-1]['rgb']) // 1024)
    f = f'{OUT}/js/data/course-pebble-far.js'; open(f, 'w', newline='\n').write("(globalThis.COURSE_DATA ??= {})['pebble-far'] = %s;\n" % json.dumps(dict(levels=lv), separators=(',', ':'))); print('far', os.path.getsize(f) // 1024, 'KB')

for a in sys.argv[3:] or [*map(str, TEES), 'far']: far() if a == 'far' else build(int(a))
