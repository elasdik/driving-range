"""Builds js/data/course-gillespie-1..18.js (Gillespie Golf Course, Greensboro NC) from public data. Format and shared steps: course_lib.py.
Usage: python build_gillespie.py <source dir> <project dir> [hole ...]    needs numpy scipy opencv-python shapely pyproj;  set PREVIEW=<dir> for check pictures
<source dir>: osm.json (Overpass dump), dem.npy (.5 m, metres: 2024 state lidar ground, NOAA Digital Coast 15636), chm.npy and roof.npy (1 m: height above ground and roof returns of the
2015 state lidar points, NOAA 6209), nc.png (.2 m state orthophoto, winter 2022), naip.png (.5 m USGS NAIP, summer). All EPSG:26917 with the north-west corner E0, N1.
18 holes share 9 greens, so the ground, greens and pins are shaped once for the whole course and every hole only turns them into its own frame."""
import sys
from pyproj import Transformer
from shapely.geometry import box
from course_lib import *

SRC, OUT = sys.argv[1], sys.argv[2]; E0, N1, GW, GH, DATUM = 609150, 3990650, 1300, 1600, 210   # u = E-E0 (right), v = N1-N (down), metres; y = elevation - DATUM
COL = ['blue', 'white', 'gold', 'red']
# par, stroke index, card yards. Yards: Stymie / 18Birdies / GolfPass card, total 6445 6212 5100 5017 (13 white is 320 so the card adds up to its printed 6212; one site shows 316).
CARD = [[4, 17, 339, 315, 259, 254], [4, 5, 386, 372, 274, 270], [5, 3, 517, 506, 431, 423], [3, 15, 176, 164, 154, 149], [4, 11, 395, 383, 291, 282], [4, 13, 368, 360, 262, 260], [4, 7, 372, 359, 304, 301], [3, 9, 209, 192, 139, 135], [5, 1, 560, 542, 393, 389],
        [4, 14, 309, 301, 261, 257], [4, 12, 407, 375, 289, 285], [4, 4, 401, 390, 360, 355], [4, 18, 338, 320, 236, 231], [4, 8, 370, 362, 331, 326], [4, 10, 349, 342, 310, 305], [4, 6, 318, 311, 282, 278], [3, 16, 144, 138, 132, 129], [5, 2, 487, 480, 392, 388]]
# tee pads (u, v) traced from the 2024 lidar ground, where the built-up boxes are plain to see, and given to holes by the card distances. '2f' has no visible pad: placed by distance.
PADS = {'1': [(409, 697), (424, 692), (431, 703), (441, 722), (428, 729), (421, 722)], '1f': [(456, 759), (459, 757), (463, 764), (460, 766)], '10': [(403, 742), (408, 738), (418, 750), (414, 755)], '10f': [(437, 766), (445, 764), (447, 777), (439, 779)],
        '2': [(593, 858), (607, 858), (620, 868), (616, 877), (603, 871), (592, 866)], '2f': [(676, 911), (681, 907), (687, 914), (682, 918)], '11': [(601, 820), (606, 816), (612, 826), (608, 830)], '11b': [(612, 831), (616, 828), (625, 837), (620, 841)], '11c': [(625, 843), (630, 840), (638, 850), (633, 854)], '11f': [(680, 893), (684, 890), (690, 899), (686, 903)],
        '3': [(853, 942), (858, 940), (877, 944), (874, 957), (866, 955), (855, 949)], '3f': [(783, 925), (788, 922), (797, 930), (793, 934)], '12': [(799, 851), (803, 845), (820, 854), (816, 862)], '12f': [(773, 842), (776, 838.5), (786, 843), (783, 848)],
        '4': [(689.5, 512), (697, 512), (696, 532), (693, 542), (689.5, 542)], '13': [(655, 650), (668, 650), (675, 692), (659, 692), (656, 675)], '13f': [(679, 585), (687, 585), (687, 599), (679, 599)],
        '5': [(738, 406), (751, 408), (751, 433), (738, 434)], '5f': [(744, 509), (749, 509), (749, 519), (744, 519)], '14': [(792, 433), (801, 434), (797, 446), (795, 457), (789, 455)], '14f': [(797, 476), (808, 474), (808, 490), (796, 490)],
        '6': [(874, 723), (884, 723), (890, 735), (878, 749), (871, 748)], '6f': [(915, 815), (921, 813), (922, 821), (916, 823)], '15': [(853, 764), (858, 761), (867, 771), (862, 776)], '15f': [(880, 790), (886, 787), (892, 796), (887, 800)],
        '7': [(926, 1035), (936, 1043), (926, 1061), (916, 1054)], '7f': [(889, 1092), (894, 1088), (897.5, 1092), (892, 1097)], '16': [(884, 1073), (889, 1073), (888, 1085), (883, 1085)], '16f': [(867, 1105), (870, 1100), (872, 1102), (869, 1107)],
        '8': [(714, 1228), (719, 1215), (726, 1211), (735, 1215), (730, 1228), (720, 1238)], '8f': [(750, 1174), (756, 1171), (760, 1178), (753, 1183)], '17': [(719, 1168), (730, 1153), (736, 1152), (735, 1159), (725, 1172)],
        '9': [(695, 1010), (706, 1008), (725, 1015), (724, 1029), (697, 1030)], '18': [(643, 1014), (655, 1013), (654, 1020), (645, 1021)], '18f': [(556, 1014), (559, 1012.5), (568, 1018), (565, 1022)]}
USE = {n: [k for k in PADS if k.rstrip('fbc') == str(n)] for n in range(1, 19)}; USE[9].append('18f')
BRIDGE = [((441.7, 904.2), (438, 919.8)), ((561.7, 969.4), (560.3, 979.8)), ((903.4, 1056), (896.1, 1069.9))]   # the timber cart bridges over the creek, end to end
PAVED = [[(405, 586), (446, 578), (452, 590), (446, 655), (399, 655), (399, 640)], [(470, 716), (560, 716), (566, 735), (596, 770), (580, 778), (548, 748), (470, 746)]]   # car park, greenkeepers' yard

# ---------- shapes ----------
_T = Transformer.from_crs(4326, 26917, always_xy=True)
def uv(g): e, n = _T.transform([q['lon'] for q in g], [q['lat'] for q in g]); return np.stack([np.array(e) - E0, N1 - np.array(n)], 1)
def round_off(p):
    """Chaikin corner cutting: the map's fairways have few points"""
    p = p[:-1] if np.allclose(p[0], p[-1]) else p
    for _ in range(3): q = np.roll(p, -1, 0); p = np.stack([.75 * p + .25 * q, .25 * p + .75 * q], 1).reshape(-1, 2)
    return p
WIDTH = {'residential': 7.5, 'unclassified': 7.5, 'service': 5, 'path': 1.8, 'footway': 1.8, 'secondary': 14, 'primary': 14, 'tertiary': 11, 'motorway': 11, 'trunk': 11, 'motorway_link': 6, 'primary_link': 6}
shapes = {k: [] for k in 'fairway green tee bunker building wood road'.split()}; holes = {}; streams = []; ponds_osm = []; LAND = None
for e in json.load(open(SRC + '/osm.json', encoding='utf8'))['elements']:
    t = e.get('tags', {}); g = t.get('golf', '')
    if e['type'] != 'way' or len(e.get('geometry') or []) < 2: continue
    p = uv(e['geometry'])
    if p[:, 0].max() < -50 or p[:, 0].min() > GW + 50 or p[:, 1].max() < -50 or p[:, 1].min() > GH + 50: continue
    if g == 'hole': holes[int(t['ref'])] = p
    elif g == 'cartpath' or t.get('highway') in WIDTH:
        if 'bridge' not in t or g != 'cartpath': shapes['road'].append((p, 2.4 if g == 'cartpath' else WIDTH[t['highway']]))
    elif t.get('waterway') == 'stream' and 'tunnel' not in t: streams.append((p, 'Mile Run' in t.get('name', '')))
    elif t.get('leisure') == 'golf_course': LAND = Polygon(p)
    elif len(p) < 4: continue
    elif t.get('building'): shapes['building'].append([('outer', p)]) if Polygon(p).area > 20 else None
    elif g == 'bunker': shapes['bunker'].append([('outer', p)])
    elif g == 'fairway': shapes['fairway'].append([('outer', round_off(p))])
    elif g == 'green': shapes['green'].append(p)
    elif t.get('natural') == 'wood': shapes['wood'].append([('outer', p)])
    elif t.get('natural') == 'water': ponds_osm.append(p)
shapes['tee'] = [[('outer', np.array(p, float))] for p in PADS.values()]; same = lambda p: np.asarray(p); at = lambda a, u, v, o=1: nd.map_coordinates(a, [np.asarray(v) - .5, np.asarray(u) - .5], order=o, mode='nearest')
nc = cv2.imread(SRC + '/nc.png'); naip = cv2.cvtColor(cv2.imread(SRC + '/naip.png'), cv2.COLOR_BGR2RGB); rgb1 = cv2.resize(naip, (GW, GH), interpolation=cv2.INTER_AREA).astype('f4')

def putting_surface(p):
    """outline of the bentgrass itself: in the winter photo it is dark green in straw-coloured turf (the map outlines include the collar)"""
    c = p.mean(0); u0, v0 = (c - 24).astype(int); f = nd.gaussian_filter(nc[v0 * 5:(v0 + 48) * 5, u0 * 5:(u0 + 48) * 5].astype('f4'), (1.5, 1.5, 0)); m = (f[..., 1] > f[..., 2] * 1.035) & (f[..., 1] < 140); a = np.zeros(m.shape, np.uint8); cv2.fillPoly(a, [((p - [u0, v0]) * 5).round().astype(int)], 1)
    m = morph(m & (cv2.dilate(a, disk(3)) > 0), cv2.MORPH_OPEN, 8); l, n = nd.label(m); m = l == np.bincount(l[l > 0]).argmax(); h = cv2.convexHull(np.argwhere(m)[:, ::-1].astype(np.int32)); b = np.zeros_like(a); cv2.fillPoly(b, [h], 1); b = nd.gaussian_filter(b.astype('f4'), 5) > .5
    k = max(cv2.findContours(b.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[::6, 0]; return (k + .5) / 5 + [u0, v0]
holes[18][1:3] = [(536, 1008), (460, 963)]   # a driver's line round the corner, so both tees sit on their pad
holes[12][1] = (683, 806)                              # the lidar shows the mown gap between the big oaks here: the tee shot goes through it
holes[15][1] = (980, 903)                              # clear of the edge of the wood
greens = {}
for p in shapes['green']:
    q = putting_surface(p); n = min(range(1, 10), key=lambda n: np.hypot(*(holes[n][-1] - q.mean(0)))); greens[n] = Polygon(q).buffer(.35); print('green', n, 'area %.0f m2 (map outline %.0f)' % (greens[n].area, Polygon(p).area))
shapes['green'] = [[('outer', np.array(g.exterior.coords))] for g in greens.values()]
def practice():
    """the practice greens by the clubhouse and the short-game area: same winter green, kept as short grass so they never count as the hole's green"""
    u0, v0, u1, v1 = 425, 460, 590, 725; f = nd.gaussian_filter(nc[v0 * 5:v1 * 5, u0 * 5:u1 * 5].astype('f4'), (1.5, 1.5, 0)); m = morph((f[..., 1] > f[..., 2] * 1.035) & (f[..., 1] < 150) & (f[..., 1] > 75), cv2.MORPH_OPEN, 7)
    for k in cv2.findContours(m.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]:
        h = cv2.convexHull(k); a = cv2.contourArea(k) / 25
        if 70 < a < 420 and a * 25 > .86 * cv2.contourArea(h): yield [('outer', (k[::6, 0] + .5) / 5 + [u0, v0])]
shapes['practice'] = list(practice()); print('practice greens', [tuple(p[0][1].mean(0).round().astype(int).tolist()) for p in shapes['practice']])

# ---------- creek and ditches: water lies in the channel the lidar shows ----------
dem = np.load(SRC + '/dem.npy'); D5 = lambda u, v, o=1: nd.map_coordinates(dem, [np.atleast_1d(v) * 2 - .5, np.atleast_1d(u) * 2 - .5], order=o, mode='nearest')
wet = np.zeros((GH * 2, GW * 2), bool); level = np.full(wet.shape, np.nan, 'f4'); PONDS = []; vv, uu = np.mgrid[0:GH * 2, 0:GW * 2] / 2 + .25
for p, big in streams:
    if D5(*p[0])[0] < D5(*p[-1])[0]: p = p[::-1]
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; k = np.arange(0, s[-1], 2.); c = np.stack([np.interp(k, s, p[:, i]) for i in (0, 1)], 1); R = 7 if big else 3
    if len(c) < 6: continue
    for _ in range(2): # slide the line into the bottom of the channel
        d = np.gradient(c, axis=0); d /= np.hypot(*d.T)[:, None] + 1e-9; nrm = np.stack([-d[:, 1], d[:, 0]], 1); o = np.arange(-R, R + .1, .5); z = D5(*(c[:, None] + nrm[:, None] * o[None, :, None]).transpose(2, 0, 1)); z = nd.gaussian_filter(z, (1, 1)) + .004 * o ** 2; c = c + nrm * nd.gaussian_filter1d(nd.median_filter(o[z.argmin(1)], 5), 1.5)[:, None]; R = 3
    ok = (c[:, 0] > 2) & (c[:, 0] < GW - 2) & (c[:, 1] > 2) & (c[:, 1] < GH - 2); c = c[ok]
    if len(c) < 6: continue
    d = np.gradient(c, axis=0); d /= np.hypot(*d.T)[:, None]; nrm = np.stack([-d[:, 1], d[:, 0]], 1); bed = np.min([D5(*(c + nrm * a).T) for a in (-.5, 0, .5)], 0); y = nd.gaussian_filter1d(np.minimum.accumulate(nd.median_filter(bed, 7)), 3) + (.16 if big else .07); y = np.minimum.accumulate(y)
    o = np.arange(0, 6.6 if big else 2.1, .25); side = [np.array([next((a for a, h in zip(o, D5(*(c[i] + sg * nrm[i] * o[:, None]).T)) if h > y[i] + .3), o[-1]) for i in range(len(c))]) for sg in (1, -1)]; side = [nd.maximum_filter1d(w, 5) + .5 for w in side]
    for i in range(0, len(c) - 1, 4):
        j = min(i + 4, len(c) - 1); ya = float(y[i:j + 1].mean()); pg = np.array([c[i] + nrm[i] * side[0][i], c[j] + nrm[j] * side[0][j], c[j] - nrm[j] * side[1][j], c[i] - nrm[i] * side[1][i]]); PONDS.append((pg, ya))
        u0, v0 = np.maximum(np.floor(pg.min(0)).astype(int) * 2 - 2, 0); u1, v1 = np.ceil(pg.max(0)).astype(int) * 2 + 2; a = np.zeros((v1 - v0, u1 - u0), np.uint8); cv2.fillPoly(a, [((pg * 2) - [u0, v0] - .5).round().astype(np.int32)], 1); sl = (slice(v0, v1), slice(u0, u1)); a = a[:wet[sl].shape[0], :wet[sl].shape[1]] > 0
        m = np.zeros_like(a, np.uint8); cv2.polylines(m, [((c[i:j + 1] * 2) - [u0, v0] - .5).round().astype(np.int32)], False, 1, 6 if big else 1); m = (m > 0) & (big | (D5(uu[sl], vv[sl]) < ya + .6))   # the creek runs on under its bridges, where the lidar ground is patched
        wet[sl] |= a & ((D5(uu[sl], vv[sl]) < ya + .02) | m); level[sl] = np.where(a, np.fmin(level[sl], ya), level[sl])
for p in ponds_osm:
    g = Polygon(p)
    if not LAND.buffer(30).contains(g.centroid): continue
    a = raster([[('outer', p)]], GW * 2, GH * 2, same, .5, 2) > .5; ya = float(np.percentile(dem[a], 30)) + .05; PONDS.append((np.array(g.buffer(2).simplify(.4).exterior.coords)[:-1], ya)); wet |= a; level[a] = ya; print('pond', p.mean(0).round(), 'level %.2f' % ya, 'bank spread %.2f' % np.ptp(dem[a]))
wet = nd.binary_closing(wet, iterations=1) & ~np.isnan(level); print('water pieces', len(PONDS), 'area %.0f m2' % (wet.sum() / 4))
level = level[tuple(nd.distance_transform_edt(np.isnan(level), return_distances=False, return_indices=True))]; dwet = sd(wet, .5)   # signed distance, + in the water

# ---------- one ground for all holes, on 1 m nodes ----------
U0, V0, CW, CH = 300, 330, 750, 1000; cov = {k: raster(shapes[k], CW * 2, CH * 2, lambda p: p - [U0, V0], RES) for k in ('fairway', 'green', 'tee', 'bunker')}
nv, nu = np.mgrid[0:GH + 1, 0:GW + 1].astype(float); H = D5(nu, nv, 3) - DATUM; w = (slice(V0, V0 + CH + 1), slice(U0, U0 + CW + 1)); H = H + (nd.gaussian_filter(H, .6) - H) * (nd.map_coordinates(dwet, [nv * 2 - .5, nu * 2 - .5], order=1, mode='nearest') < -4)
H[w], S0 = shape_ground(H[w], cov, 0, 0); far0 = {k: np.full(H.shape, -99.) for k in S0}
for k in S0: far0[k][w] = S0[k]
dn = nd.map_coordinates(dwet, [nv * 2 - .5, nu * 2 - .5], order=1, mode='nearest'); ln = nd.map_coordinates(level, [nv * 2 - .5, nu * 2 - .5], order=1, mode='nearest') - DATUM; H = np.where(dn > -.5, np.minimum(H, ln - .08 - .3 * sm(-.5, 1.5, dn)), H)
PINS = {n: find_pins(g, H, 0, 0) for n, g in greens.items()}

# ---------- trees, roofs ----------
chm = np.load(SRC + '/chm.npy'); roof = np.load(SRC + '/roof.npy'); osm_b = raster(shapes['building'], GW, GH, same, 1, 2) > .4
lb, nb = nd.label(morph(roof > 1, cv2.MORPH_CLOSE, 2) & ~cv2.dilate(osm_b.astype(np.uint8), disk(3)).astype(bool))
for i, sl in enumerate(nd.find_objects(lb), 1): # roofs the map lacks, from lidar roof returns
    m = morph(lb[sl] == i, cv2.MORPH_OPEN, 1); ar = m.sum()
    if ar < 45: continue
    k = max(cv2.findContours(np.pad(m, 1).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=cv2.contourArea); b = cv2.boxPoints(cv2.minAreaRect(k)); q = b if ar > .72 * cv2.contourArea(b) else cv2.approxPolyDP(k, 1.6, True)[:, 0]
    q = q - 1 + [sl[1].start + .5, sl[0].start + .5]; shapes['building'].append([('outer', np.vstack([q, q[:1]]))]) if len(q) > 2 else None
bld = raster(shapes['building'], GW, GH, same, 1, 2) > .4; cm = np.where(morph(bld, cv2.MORPH_DILATE, 2), 0, chm); cm = np.where(cv2.dilate(nd.binary_opening(cm > 2, np.ones((3, 3))).astype(np.uint8), disk(1)) > 0, cm, 0)
def crowns():
    """tree tops with one point per crown (big oaks have several local tops); kind from the winter photo, where only evergreens are green"""
    T = find_trees(cm); T = T[np.argsort(-T[:, 2])]; keep = []; f = nd.gaussian_filter(nc.astype('f4'), (2, 2, 0)); ev = cv2.resize(((f[..., 1] > f[..., 2] * 1.0) & (f.max(2) < 125)).astype('f4'), (GW, GH), interpolation=cv2.INTER_AREA); lum = nd.gaussian_filter(rgb1.mean(2), 1.2); gone = 0
    tops = [t for k, t in enumerate(T) if not k or np.hypot(*(T[:k, :2] - t[:2]).T).min() > 1 + .11 * t[2]]; cs = nd.gaussian_filter(nd.median_filter(cm, 3), 1); full = np.zeros((GH, GW), np.uint8)
    block = lambda u, v, h: cv2.circle(full, (int(u), int(v)), round(2.4 + .2 * h), 1, -1)
    for t in tops: block(*t[:3])
    jv, ju = np.nonzero((cs > 5) & (cs > .8 * nd.maximum_filter(cs, footprint=disk(4))))
    for k in np.argsort(-cs[jv, ju]): # hedges and closed canopy have no separate tops: fill the gaps
        v, u = jv[k], ju[k]
        if not full[v, u]: h = cs[v, u]; block(u, v, h); tops.append((u + .5, v + .5, h, .2 * h))
    gwv, gwu = np.gradient(dwet)
    for u, v, h, r in tops:
        k = min(GH * 2 - 1, int(v * 2)), min(GW * 2 - 1, int(u * 2)); w = dwet[k] + 1.3
        if w > 0: q = math.hypot(gwu[k], gwv[k]) + 1e-6; u, v = u - gwu[k] / q * w, v - gwv[k] / q * w   # stems stand on the bank, not in the creek
        i, j = int(v), int(u); q = int(max(1, min(3, r * .6))); sl = (slice(max(0, i - q), i + q + 1), slice(max(0, j - q), j + q + 1))
        if LAND.contains(Point(u, v)) and np.percentile(lum[sl], 25) > 118: gone += 1; continue    # felled since the lidar flight
        g = ev[sl].mean(); keep.append((u, v, h, min(7, .3 * h, max(r, .13 * h)), 2 if h < 3 else 1 if g > .5 else 3))
    print('trees', len(keep), 'of them pine', sum(k[4] == 1 for k in keep), 'felled', gone); return np.array(keep)
TREES = crowns(); lum1 = rgb1.mean(2); shade = cv2.dilate((chm > 1.2).astype(np.uint8), disk(3)) > 0   # crowns and the shadows round them
canopy = nd.gaussian_filter((cm > 3).astype('f4'), 4) > .55; wood = raster(shapes['wood'], GW, GH, same, 1, 2) > .5; own = raster([[('outer', np.array(LAND.exterior.coords))]], GW, GH, same, 1, 2)
dense = morph(canopy | (wood & (nd.uniform_filter((cm > 3).astype('f4'), 9) > .3)), cv2.MORPH_OPEN, 8); lw, _ = nd.label(dense); dense &= np.bincount(lw.ravel())[lw] > 1800   # real woods only: under the single trees the grass is mown
thick = nd.gaussian_filter((dense | (cv2.resize(dwet.astype('f4'), (GW, GH), interpolation=cv2.INTER_AREA) > -2.2)).astype('f4'), 1)   # woods and the tall grass on the creek banks

def choose(T, C, line, X0, Z0, tees, most=700):
    """like pick_trees, but dense woods are thinned from 25 m off the line of play: the first row always stays"""
    th, tw = C.shape; play = sd(np.isin(C, (FAIR, GREEN, TEE, SAND, FRINGE)), RES); path = sd(C == PATH, RES); i = np.clip(((T[:, 1] - Z0) / RES).astype(int), 0, th - 1), np.clip(((T[:, 0] - X0) / RES).astype(int), 0, tw - 1)
    ok = (T[:, 0] > X0 + 1) & (T[:, 0] < X0 + tw * RES - 1) & (T[:, 1] > Z0 + 1) & (T[:, 1] < Z0 + th * RES - 1) & (play[i] < -2) & (path[i] < -.7) & (sd(C == WATER, RES)[i] < -.3); ls = LineString(line); shots = [LineString([t, min(line[1:], key=lambda q: abs(np.hypot(*(q - t)) - 170))]) for t in tees] if len(line) > 2 else [ls]; ok &= np.array([min(g.distance(Point(q[0], q[1])) for g in shots) > 3 for q in T]); dl = np.array([ls.distance(Point(q[0], q[1])) for q in T]); order = [k for k in np.argsort(-T[:, 2] + (dl > 60) * 5) if ok[k]]; far = .02
    while True:
        pick = []
        for k in order:
            if not pick or np.hypot(*(T[pick, :2] - T[k, :2]).T).min() > 1.6 + .4 * T[k, 3] + far * max(0, dl[k] - 25): pick.append(k)
        if len(pick) <= most: return pick
        far *= 1.25

def path_len(p, L):
    """distance from p along the rest of the centreline L"""
    for j in range(1, len(L)):
        if j < len(L) - 1 and np.dot(L[j] - p, L[j + 1] - L[j]) < 12: continue
        return sum(np.hypot(*d) for d in np.diff(np.vstack([p, L[j:]]), axis=0))

def build(n):
    par, hcp, *yd = CARD[n - 1]; gn = (n - 1) % 9 + 1; gp = greens[gn]; gc = np.array(gp.centroid.coords[0]); L = holes[n].copy(); L[-1] = gc; yards = dict(zip(COL, yd)); spots = {}
    for c in COL: # the spot on a real pad that matches the card, then the most central one
        best = (9e9,)
        for k in USE[n]:
            b = Polygon(PADS[k]); u0, v0, u1, v1 = b.bounds; inner = next(b.buffer(-e) for e in (1.3, .9, .5, 0) if b.buffer(-e).area > 3)
            for u in np.arange(u0, u1, .4):
                for v in np.arange(v0, v1, .4):
                    if inner.contains(Point(u, v)): best = min(best, (max(0, abs(path_len(np.array([u, v]), L) / YD - yards[c]) - .7) + .045 * np.hypot(u - b.centroid.x, v - b.centroid.y), u, v))
        spots[c] = np.array(best[1:])
    L[0] = o = spots['blue']; d = gc - o; rot = math.atan2(d[0], -d[1]); cs, sn = math.cos(rot), math.sin(rot)
    loc = lambda p: (lambda q: np.stack([q[..., 0] * cs + q[..., 1] * sn, -q[..., 0] * sn + q[..., 1] * cs], -1))(np.asarray(p, float) - o); back_uv = lambda x, z: (o[0] + x * cs - z * sn, o[1] + x * sn + z * cs)
    line = loc(L); line = line[[0] + [i for i in range(1, len(line)) if i == len(line) - 1 or np.hypot(*(line[i] - line[0])) > 25 and np.hypot(*(line[i] - line[-1])) > 18]]
    side, past, back = 135, 100, 70; X0, X1 = math.floor(line[:, 0].min() - side), math.ceil(line[:, 0].max() + side); Z0, Z1 = math.floor(line[:, 1].min() - past), math.ceil(line[:, 1].max() + back); W, D = X1 - X0, Z1 - Z0
    tf = lambda p: loc(p) - [X0, Z0]; tw, th = round(W / RES), round(D / RES)
    xs, zs = np.meshgrid(np.arange(W + 1.) + X0, np.arange(D + 1.) + Z0); U, V = back_uv(xs, zs); Hs = nd.map_coordinates(H, [V, U], order=3, mode='nearest'); S = {k: nd.map_coordinates(a, [V, U], order=1, mode='nearest') for k, a in far0.items()}
    # ----- surface types on .5 m cells -----
    cx, cz = np.meshgrid((np.arange(tw) + .5) * RES + X0, (np.arange(th) + .5) * RES + Z0); CU, CV = back_uv(cx, cz); cov = {k: raster(shapes[k], tw, th, tf, RES) for k in ('fairway', 'green', 'tee', 'bunker', 'building', 'practice')}; a5 = lambda a: nd.map_coordinates(a, [CV * 2 - .5, CU * 2 - .5], order=1, mode='nearest')
    C = np.where(at(thick, CU, CV) > .5, HEAVY, ROUGH).astype(np.uint8); C[cov['fairway'] >= .5] = FAIR; C[at(own, CU, CV) < .5] = OB
    C[roads(shapes['road'], tw, th, tf, RES) >= .5] = PATH; C[raster([[('outer', np.array(p, float))] for p in PAVED], tw, th, tf, RES) >= .5] = PATH; C[at(own, CU, CV) < .5] = OB; C[cov['practice'] >= .5] = FRINGE; C[cov['tee'] >= .5] = TEE; gd = sd(cov['green'] >= .5, RES); C[gd > -1.4] = FRINGE; C[cov['green'] >= .5] = GREEN; C[cov['bunker'] >= .5] = SAND
    for a, b in BRIDGE: C[(C == PATH) & (raster([[('outer', np.array(LineString([a, b]).buffer(2, cap_style=2).exterior.coords))]], tw, th, tf, RES, 2) > .1)] = HEAVY
    hcell = nd.map_coordinates(Hs, [cz - Z0, cx - X0], order=1); C[(a5(dwet) > -.6) & (hcell < a5(level) - DATUM)] = WATER
    # ----- trees, buildings, water, bridges -----
    T = np.column_stack([loc(TREES[:, :2]), TREES[:, 2:4], TREES[:, :2], TREES[:, 4]]); T = T[(T[:, 0] > X0) & (T[:, 0] < X1) & (T[:, 1] > Z0) & (T[:, 1] < Z1)]; trees = [[round(T[i, 0], 1), round(T[i, 1], 1), round(T[i, 2], 1), int(T[i, 6]), round(T[i, 3], 1)] for i in choose(T, C, line, X0, Z0, [loc(p) for p in spots.values()])]; trees = [t for t in trees if C[int((t[1] - Z0) / RES), int((t[0] - X0) / RES)] in (ROUGH, HEAVY, OB)]   # (positions are rounded)
    inwin = lambda p, m: X0 + m < p[:, 0].min() and p[:, 0].max() < X1 - m and Z0 + m < p[:, 1].min() and p[:, 1].max() < Z1 - m; bl = []
    for r in shapes['building']:
        p = loc(r[0][1]); q = r[0][1]; cut = Polygon(p).buffer(0).intersection(box(X0 + 2, Z0 + 2, X1 - 2, Z1 - 2))
        if cut.area < 15: continue
        u0, v0 = np.floor(q.min(0)).astype(int); u1, v1 = np.ceil(q.max(0)).astype(int); m = raster([r], u1 - u0, v1 - v0, lambda a: a - [u0, v0], 1) > .6; k = chm[v0:v1, u0:u1][m]; h = float(np.clip(np.percentile(k, 60) if len(k) else 4, 2.8, 12)); bl += [dict(p=[[round(a, 1), round(b, 1)] for a, b in np.array(g.simplify(.5).exterior.coords)[:-1]], h=round(h, 1)) for g in getattr(cut, 'geoms', [cut]) if g.area >= 15]
    ponds = [dict(p=[[round(float(a), 1), round(float(b), 1)] for a, b in loc(p)], y=round(y - DATUM, 2)) for p, y in PONDS if X0 < loc(p)[:, 0].max() and loc(p)[:, 0].min() < X1 and Z0 < loc(p)[:, 1].max() and loc(p)[:, 1].min() < Z1]
    rd = lambda a: [round(float(v), 2) for v in a]; bridges = [dict(a=rd(loc(a)), b=rd(loc(b)), ya=round(float(D5(*a)[0]) - DATUM + .12, 2), yb=round(float(D5(*b)[0]) - DATUM + .12, 2), w=3) for a, b in BRIDGE if inwin(loc([a, b]), 2)]
    # ----- soft ground colour -----
    mx, mz = np.meshgrid(np.arange(W) + .5 + X0, np.arange(D) + .5 + Z0); MU, MV = back_uv(mx, mz); ct = nd.map_coordinates(C, [(mz - Z0) / RES - .5, (mx - X0) / RES - .5], order=0, mode='nearest')
    mac = macro(np.stack([at(rgb1[..., k], MU, MV) for k in range(3)], -1), (at(shade.astype("f4"), MU, MV) < .5) & (at(bld.astype('f4'), MU, MV) < .1) & ~np.isin(ct, (WATER, PATH, SAND)) & (at(lum1, MU, MV) > 90))
    f = f'{OUT}/js/data/course-gillespie-{n}.js'; gl = loc(gc); pins = [loc(p[:2]) for p in PINS[gn]]
    data = pack(f, f'gillespie-{n}', X0, Z0, Hs, C, S, mac, sea=False, region='piedmont', ponds=ponds, bridges=bridges, trees=trees, buildings=bl, geo=dict(e=round(float(E0 + o[0]), 2), n=round(float(N1 - o[1]), 2), rot=round(rot, 6)),
        hole=dict(n=n, par=par, hcp=hcp, yards=yards, tees={c: rd(loc(spots[c])) for c in COL}, line=[rd(p) for p in line], green=dict(cx=round(float(gl[0]), 2), cz=round(float(gl[1]), 2), r=round(math.sqrt(gp.area / math.pi), 1)), pins=[rd(p) for p in pins]))
    out = [k for k in (FAIR, GREEN, TEE, SAND) if ((C == k) & (at(own, CU, CV) < .5)).any()]; on = (S['green'] > 0) & (np.hypot(xs - gl[0], zs - gl[1]) < 30); gs = np.hypot(*np.gradient(Hs))
    print(n, f'{W}x{D} {os.path.getsize(f) // 1024} KB (H {len(data["H"]) // 1024} codes {len(data["codes"]) // 1024} macro {len(data["macro"]["rgb"]) // 1024}) trees {len(trees)} bld {len(bl)} ponds {len(ponds)} bridges {len(bridges)}', 'card-measured', {c: round(yards[c] - path_len(spots[c], L) / YD, 1) for c in COL}, 'green slope %.3f max %.3f drop %.2f' % (gs[on].mean(), gs[on].max(), np.ptp(Hs[on])), 'pins', [round(float(p[2]), 3) for p in PINS[gn]], 'tee %.1f green %.1f' % (Hs[-Z0, -X0], Hs[int(gl[1] - Z0), int(gl[0] - X0)]), 'types over the border', out, flush=True)
    if os.environ.get('PREVIEW'): preview(f'{os.environ["PREVIEW"]}/g{n}.png', data, Hs, C, lambda x, z: (lambda u, v: cv2.remap(naip, (u * 2 - .5).astype('f4'), (v * 2 - .5).astype('f4'), cv2.INTER_LINEAR))(*back_uv(x, z)))

for a in sys.argv[3:] or range(1, 19): build(int(a))
