"""Shared Piedmont course pipeline. Shapes are in metres east and south of the survey corner.
Each builder supplies its own mapped features, water surfaces and reference photography."""
import sys
from pyproj import Transformer
from shapely import contains_xy
from shapely.geometry import box
from shapely.ops import unary_union
import course_lib
from course_lib import *
def near_sd(m, res, _sd=sd):
    """signed distance worked out only round the shape: exact near it, a flat -12 m further away"""
    if not m.any(): return np.full(m.shape, -99.)
    r, c = np.nonzero(m.any(1))[0], np.nonzero(m.any(0))[0]; k = int(12 / res); sl = (slice(max(0, r[0] - k), r[-1] + k + 1), slice(max(0, c[0] - k), c[-1] + k + 1)); out = np.full(m.shape, -12.); out[sl] = np.maximum(_sd(m[sl], res), -12); return out
course_lib.sd = near_sd
same = lambda p: np.asarray(p); at = lambda a, u, v, o=1: nd.map_coordinates(a, [np.asarray(v) - .5, np.asarray(u) - .5], order=o, mode='nearest')

def channels(streams, CREEKS, D5, wet, level, dem, PONDS, POOL=0):
    for i, far in CREEKS.items(): # the water lies in the channel the lidar shows
        p = streams[i]
        if D5(*p[0])[0] < D5(*p[-1])[0]: p = p[::-1]
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; k = np.arange(0, min(s[-1], far or 9e9), 2.); c = np.stack([np.interp(k, s, p[:, j]) for j in (0, 1)], 1); R = 5
        for _ in range(2): # slide the line into the bottom of the channel
            d = np.gradient(c, axis=0); d /= np.hypot(*d.T)[:, None] + 1e-9; nrm = np.stack([-d[:, 1], d[:, 0]], 1); o = np.arange(-R, R + .1, .5); z = D5(*(c[:, None] + nrm[:, None] * o[None, :, None]).transpose(2, 0, 1)); z = nd.gaussian_filter(z, (1, 1)) + .004 * o ** 2; c = c + nrm * nd.gaussian_filter1d(nd.median_filter(o[z.argmin(1)], 5), 1.5)[:, None]; R = 3
        d = np.gradient(c, axis=0); d /= np.hypot(*d.T)[:, None]; nrm = np.stack([-d[:, 1], d[:, 0]], 1); bed = np.min([D5(*(c + nrm * a).T) for a in (-.5, 0, .5)], 0); y = np.minimum.accumulate(nd.gaussian_filter1d(np.minimum.accumulate(nd.median_filter(bed, 7)), 3) + .07); y = np.maximum(y, POOL)
        o = np.arange(0, 2.1, .25); side = [np.array([next((a for a, h in zip(o, D5(*(c[i] + sg * nrm[i] * o[:, None]).T)) if h > y[i] + .3), o[-1]) for i in range(len(c))]) for sg in (1, -1)]; side = [nd.maximum_filter1d(w, 5) + .5 for w in side]
        for i in range(0, len(c) - 1, 4):
            j = min(i + 4, len(c) - 1); ya = float(y[i:j + 1].mean()); pg = np.array([c[i] + nrm[i] * side[0][i], c[j] + nrm[j] * side[0][j], c[j] - nrm[j] * side[1][j], c[i] - nrm[i] * side[1][i]]); PONDS.append((Polygon(pg).buffer(0), ya)); a = np.zeros(wet.shape, np.uint8); cv2.fillPoly(a, [(pg * 2 - .5).round().astype(np.int32)], 1); m = np.zeros_like(a); cv2.polylines(m, [(c[i:j + 1] * 2 - .5).round().astype(np.int32)], False, 1, 1); q = a > 0
            q &= ~wet; w = q & ((dem < ya + .02) | ((m > 0) & (dem < ya + .6))); wet |= w; level[q] = np.fmin(level[q], ya)

def build_park(course, survey, bounds, OUT, numbers, CARD, COL, holes, pads, greens, shapes,
               dem, chm, roof, nc, naip, rgb1, wet, level, PONDS, LAND, PAVED, BRIDGE, NATIVE, WINDOW, *, boundary=None, origin='blue', arches=None, markers=None, protect_fringe=False, region_name='piedmont', tree_points=None):
    E0, N1, GW, GH, DATUM = survey
    U0, V0, CW, CH = bounds
    D5 = lambda u, v, o=1: nd.map_coordinates(dem, [np.atleast_1d(v)*2-.5, np.atleast_1d(u)*2-.5], order=o, mode='nearest')
    wet = nd.binary_closing(wet, iterations=1) & ~np.isnan(level); level = level[tuple(nd.distance_transform_edt(np.isnan(level), return_distances=False, return_indices=True))]; dwet = sd(wet, .5)   # signed distance, + in the water

    # ---------- one ground for all holes, on 1 m nodes ----------
    cov = {k: raster(shapes[k], CW * 2, CH * 2, lambda p: p - [U0, V0], RES) for k in ('fairway', 'green', 'tee', 'bunker')}
    nv, nu = np.mgrid[0:GH + 1, 0:GW + 1].astype(float); H = D5(nu, nv, 3) - DATUM; w = (slice(V0, V0 + CH + 1), slice(U0, U0 + CW + 1)); dn = nd.map_coordinates(dwet, [nv * 2 - .5, nu * 2 - .5], order=1, mode='nearest'); H = H + (nd.gaussian_filter(H, .6) - H) * (dn < -4)
    H[w], S0 = shape_ground(H[w], cov, 0, 0, protect_fringe=protect_fringe or course == 'augusta')
    # A new putting surface covers the former bunker on the third. Soften its old lip.
    if course == 'meadowlands':
        g = greens['P',3].centroid
        weight = sm(-3,0,S0['green']) * (np.hypot(nu[w]-g.x,nv[w]-g.y)<30)
        region = H[w]
        region += weight * (region[int(g.y)-V0,int(g.x)-U0] - region) * .18
    far0 = {k: np.full(H.shape, -99.) for k in S0}
    for k in S0: far0[k][w] = S0[k]
    ln = nd.map_coordinates(level, [nv * 2 - .5, nu * 2 - .5], order=0, mode='nearest') - DATUM; H = np.where(dn > -.5, np.maximum(np.minimum(H, ln - .08 - .3 * sm(-.5, 1.5, dn) - .8 * sm(1, 8, dn)), ln - 1.4), H)
    sl = np.hypot(*np.gradient(nd.gaussian_filter(H, .7)))
    def spread_pins(poly):
        """four pins like find_pins, but spread over the green first (varied locations for each round): clear of the edge, on the gentlest ground that still keeps them apart"""
        best = (0,)
        for edge, ms in ((4, .025), (4, .028), (3.7, .031), (3.4, .034), (3.2, .037), (3, .04)):
            u0, v0, u1, v1 = poly.bounds; ins = poly.buffer(-edge); c = np.array([(u, v, nd.map_coordinates(sl, [[v, v, v, v + 1, v - 1], [u, u + 1, u - 1, u, u]], order=1).max()) for u in np.arange(u0, u1, .5) for v in np.arange(v0, v1, .5) if ins.contains(Point(u, v))]).reshape(-1, 3); c = c[c[:, 2] < ms]
            if len(c) < 4: continue
            p = [c[np.argmin(np.hypot(*(c[:, :2] - np.array(poly.centroid.coords[0])).T) + 120 * c[:, 2])]]
            while len(p) < 4: p.append(c[np.argmax(np.min([np.hypot(*(c[:, :2] - q[:2]).T) for q in p], 0) - 60 * c[:, 2])])
            gap = min(np.hypot(*(a[:2] - b[:2])) for i, a in enumerate(p) for b in p[:i])
            if gap > best[0] + .7: best = gap, p
            if gap > 7: break
        return best[1]
    PINS = {n: spread_pins(greens['P', n]) for n in holes}
    del sl

    # ---------- trees, roofs ----------
    osm_b = raster(shapes['building'], GW, GH, same, 1, 2) > .4
    # On split sites like Reynolds the two nines occupy separate parcels.
    near = unary_union([LineString(L).buffer(230) for L in holes.values()])
    zone = raster([[('outer', np.array(p.exterior.coords))] for p in getattr(near, 'geoms', [near])], GW, GH, same, 1, 1) > .5
    lb, nb = nd.label(morph(roof > 1, cv2.MORPH_CLOSE, 2) & zone & ~cv2.dilate(osm_b.astype(np.uint8), disk(3)).astype(bool))
    for i, sl in enumerate(nd.find_objects(lb), 1): # roofs the map lacks, from lidar roof returns
        m = morph(lb[sl] == i, cv2.MORPH_OPEN, 1); ar = m.sum()
        if ar < 45: continue
        k = max(cv2.findContours(np.pad(m, 1).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=cv2.contourArea); b = cv2.boxPoints(cv2.minAreaRect(k)); q = b if ar > .72 * cv2.contourArea(b) else cv2.approxPolyDP(k, 1.6, True)[:, 0]
        q = q - 1 + [sl[1].start + .5, sl[0].start + .5]; print('roof', q.mean(0).round(), ar); shapes['building'].append([('outer', np.vstack([q, q[:1]]))]) if len(q) > 2 else None
    bld = raster(shapes['building'], GW, GH, same, 1, 2) > .4; dw1 = cv2.resize(dwet.astype('f4'), (GW, GH), interpolation=cv2.INTER_AREA); cm = np.where(morph(bld, cv2.MORPH_DILATE, 2) | (dw1 > 1.5) | ~zone, 0, chm); cm = np.where(cv2.dilate(nd.binary_opening(cm > 2, np.ones((3, 3))).astype(np.uint8), disk(1)) > 0, cm, 0)   # no lidar comes back from open water: its cells were filled from the shore
    def crowns():
        """tree tops with one point per crown (big oaks have several local tops); kind from the winter photo, where only evergreens are green"""
        T = find_trees(cm); T = T[np.argsort(-T[:, 2])]; keep = []; f = nd.gaussian_filter(nc.astype('f4'), (2, 2, 0)); ev = cv2.resize(((f[..., 1] > f[..., 2] * 1.0) & (f.max(2) < 125)).astype('f4'), (GW, GH), interpolation=cv2.INTER_AREA); lum = nd.gaussian_filter(rgb1.mean(2), 1.2) if course == 'bryan' else cv2.resize(nc.mean(2).astype('f4'), (GW,GH), interpolation=cv2.INTER_AREA); gone = 0; own = {}; tops = []
        for t in T: # (looked up in 8 m squares)
            k = int(t[0] // 8), int(t[1] // 8); c = [q for a in (-1, 0, 1) for b in (-1, 0, 1) for q in own.get((k[0] + a, k[1] + b), ())]
            if not c or np.hypot(*(np.array(c) - t[:2]).T).min() > 1 + .11 * t[2]: own.setdefault(k, []).append(t[:2]); tops.append(tuple(t))
        cs = nd.gaussian_filter(nd.median_filter(cm, 3), 1); full = np.zeros((GH, GW), np.uint8); block = lambda u, v, h: cv2.circle(full, (int(u), int(v)), round(2.4 + .2 * h), 1, -1)
        for t in tops: block(*t[:3])
        jv, ju = np.nonzero((cs > 5) & (cs > .8 * nd.maximum_filter(cs, footprint=disk(4))))
        for k in np.argsort(-cs[jv, ju]): # hedges and closed canopy have no separate tops: fill the gaps
            v, u = jv[k], ju[k]
            if not full[v, u]: h = cs[v, u]; block(u, v, h); tops.append((u + .5, v + .5, h, .2 * h))
        gwv, gwu = np.gradient(dwet)
        for u, v, h, r in tops:
            k = min(GH * 2 - 1, int(v * 2)), min(GW * 2 - 1, int(u * 2)); w = dwet[k] + 1.3
            if w > 0: q = math.hypot(gwu[k], gwv[k]) + 1e-6; u, v = u - gwu[k] / q * w, v - gwv[k] / q * w   # stems stand on the bank, not in the water
            i, j = int(v), int(u); q = int(max(1, min(3, r * .6))); sl = (slice(max(0, i - q), i + q + 1), slice(max(0, j - q), j + q + 1))
            if np.percentile(lum[sl], 25) > (118 if course == 'bryan' else 139): gone += 1; continue    # felled since the lidar flight
            g = ev[sl].mean(); keep.append((u, v, min(h, 38), min(7, .3 * h, max(r, .13 * h)), 2 if h < 3 else 1 if g > .5 else 3))
        print('trees', len(keep), 'of them pine', sum(k[4] == 1 for k in keep), 'felled', gone); return np.array(keep)
    TREES = crowns() if tree_points is None else tree_points
    lum1 = rgb1.mean(2); shade = cv2.dilate(((chm > 1.2) & (dw1 < 1.5)).astype(np.uint8), disk(3)) > 0   # crowns and the shadows round them
    own = raster([[('outer', np.array(LAND.exterior.coords))]], GW, GH, same, 1, 2) if boundary is None else boundary
    dense = morph(nd.gaussian_filter((cm > 3).astype('f4'), 4) > .55, cv2.MORPH_OPEN, 8); lw, _ = nd.label(dense); dense &= np.bincount(lw.ravel())[lw] > 1800   # real woods only: under the single trees the grass is mown
    thick = nd.gaussian_filter((dense | (raster([[('outer', np.array(p, float))] for p in NATIVE], GW, GH, same, 1, 2) > .5) | (dw1 > -1.8)).astype('f4'), 1)   # woods, unmown grass and the fringe of the water

    def choose(T, C, line, X0, Z0, tees, most=700):
        """like pick_trees, but dense woods are thinned from 25 m off the line of play: the first row always stays"""
        if not len(T): return []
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
    polys = lambda g: [q for q in getattr(g, 'geoms', [g]) if q.geom_type == 'Polygon' and q.area > .5]

    def build(n):
        par, hcp, *yd = CARD[n - 1]; gp = greens['P', n]; gc = np.array(gp.centroid.coords[0]); L = holes[n].copy(); L[-1] = gc; yards = dict(zip(COL, yd)); spots = {}
        for c in COL: # the spot on a real pad that matches the card, then the most central one
            if markers is not None:
                spots[c] = markers[n][c]
                continue
            best = (9e9,)
            for b in pads[n]:
                u0, v0, u1, v1 = b.bounds; inner = next(b.buffer(-e) for e in (1.3, .9, .5, 0) if b.buffer(-e).area > 3)
                for u in np.arange(u0, u1, .4):
                    for v in np.arange(v0, v1, .4):
                        if inner.contains(Point(u, v)): best = min(best, (max(0, abs(path_len(np.array([u, v]), L) / YD - yards[c]) - .7) + .045 * np.hypot(u - b.centroid.x, v - b.centroid.y), u, v))
            spots[c] = np.array(best[1:])
        L[0] = o = spots[origin]; d = gc - o; rot = math.atan2(d[0], -d[1]); cs, sn = math.cos(rot), math.sin(rot)
        loc = lambda p: (lambda q: np.stack([q[..., 0] * cs + q[..., 1] * sn, -q[..., 0] * sn + q[..., 1] * cs], -1))(np.asarray(p, float) - o); back_uv = lambda x, z: (o[0] + x * cs - z * sn, o[1] + x * sn + z * cs)
        line = loc(L); line = line[[0] + [i for i in range(1, len(line)) if i == len(line) - 1 or np.hypot(*(line[i] - line[0])) > 25 and np.hypot(*(line[i] - line[-1])) > 18]]
        side, past, back = WINDOW.get(n, (135, 100, 70)); X0, X1 = math.floor(line[:, 0].min() - side), math.ceil(line[:, 0].max() + side); Z0, Z1 = math.floor(line[:, 1].min() - past), math.ceil(line[:, 1].max() + back); W, D = X1 - X0, Z1 - Z0
        tf = lambda p: loc(p) - [X0, Z0]; tw, th = round(W / RES), round(D / RES); win = box(X0, Z0, X1, Z1)
        xs, zs = np.meshgrid(np.arange(W + 1.) + X0, np.arange(D + 1.) + Z0); U, V = back_uv(xs, zs); Hs = nd.map_coordinates(H, [V, U], order=3, mode='nearest'); S = {k: nd.map_coordinates(a, [V, U], order=1, mode='nearest') for k, a in far0.items()}
        # ----- surface types on .5 m cells -----
        cx, cz = np.meshgrid((np.arange(tw) + .5) * RES + X0, (np.arange(th) + .5) * RES + Z0); CU, CV = back_uv(cx, cz); cov = {k: raster(shapes[k], tw, th, tf, RES) for k in ('fairway', 'green', 'tee', 'bunker', 'practice')}; a5 = lambda a: nd.map_coordinates(a, [CV * 2 - .5, CU * 2 - .5], order=1, mode='nearest'); in_ = at(own, CU, CV) >= .5
        C = np.where(at(thick, CU, CV) > .5, HEAVY, ROUGH).astype(np.uint8); C[cov['fairway'] >= .5] = FAIR; C[~in_] = OB
        C[roads(shapes['road'], tw, th, tf, RES) >= .5] = PATH; C[raster([[('outer', np.array(p, float))] for p in PAVED], tw, th, tf, RES) >= .5] = PATH; C[~in_] = OB; C[cov['practice'] >= .5] = FRINGE; C[cov['tee'] >= .5] = TEE; gd = sd(cov['green'] >= .5, RES); C[gd > -1.4] = FRINGE; C[cov['green'] >= .5] = GREEN; C[cov['bunker'] >= .5] = SAND
        for a, b in BRIDGE: C[(C == PATH) & (raster([[('outer', np.array(LineString([a, b]).buffer(2, cap_style=2).exterior.coords))]], tw, th, tf, RES, 2) > .1)] = HEAVY
        hcell = nd.map_coordinates(Hs, [cz - Z0, cx - X0], order=1); C[(a5(dwet) > -.6) & (hcell < nd.map_coordinates(level, [CV * 2 - .5, CU * 2 - .5], order=0, mode='nearest') - DATUM)] = WATER
        ponds = sorted([dict(p=[[round(float(a), 1), round(float(b), 1)] for a, b in np.array(q.exterior.coords)[:-1]], y=round(y - DATUM, 2)) for g, y in PONDS for q in polys(Polygon(loc(g.exterior.coords)).buffer(0).intersection(win))], key=lambda q: q['y'])   # where creek pieces overlap the lower level counts
        held = np.zeros(C.shape, bool); top = np.full(C.shape, -99., 'f4') # the surface js/course.js will find there (first outline that holds the spot): no water where the bed would stick out of it
        for q in reversed(ponds): g = Polygon(q['p']).buffer(0); top[contains_xy(g.buffer(.05), cx, cz)] = q['y']; held |= contains_xy(g.buffer(-.05), cx, cz)   # (a cell right on an edge could go either way: it must pass both)
        C[(C == WATER) & (~held | (hcell > top + .05) | (hcell < top - 1.47))] = HEAVY
        coast = region_name == 'coast'
        if coast:
            # The ocean shader draws the tidal surface. Inland pools alone
            # use the elevated pond meshes and their own splash heights.
            ponds = [q for q in ponds if q['y'] > .05]
            edge = (hcell < 3.3) & np.isin(C, (ROUGH, HEAVY, OB, FAIR))
            slope = np.hypot(*np.gradient(hcell, RES))
            C[edge & (slope > .31)] = ROCK
            C[edge & (slope <= .31) & (hcell < 2.35)] = BEACH
        # ----- trees, buildings, bridges -----
        T = np.column_stack([loc(TREES[:, :2]), TREES[:, 2:4], TREES[:, :2], TREES[:, 4]]); T = T[(T[:, 0] > X0) & (T[:, 0] < X1) & (T[:, 1] > Z0) & (T[:, 1] < Z1)]; trees = [[round(T[i, 0], 1), round(T[i, 1], 1), round(T[i, 2], 1), int(T[i, 6]), round(T[i, 3], 1)] for i in choose(T, C, line, X0, Z0, [loc(p) for p in spots.values()])]; trees = [t for t in trees if C[int((t[1] - Z0) / RES), int((t[0] - X0) / RES)] in (ROUGH, HEAVY, OB)]   # (positions are rounded)
        inwin = lambda p, m: X0 + m < p[:, 0].min() and p[:, 0].max() < X1 - m and Z0 + m < p[:, 1].min() and p[:, 1].max() < Z1 - m; bl = []
        for r in shapes['building']:
            p = loc(r[0][1]); q = r[0][1]; cut = Polygon(p).buffer(0).intersection(box(X0 + 2, Z0 + 2, X1 - 2, Z1 - 2))
            if cut.area < 15: continue
            u0, v0 = np.floor(q.min(0)).astype(int); u1, v1 = np.ceil(q.max(0)).astype(int); m = raster([r], u1 - u0, v1 - v0, lambda a: a - [u0, v0], 1) > .6; k = chm[v0:v1, u0:u1][m]; h = float(np.clip(np.percentile(k, 60) if len(k) else 4, 2.8, 12)); bl += [dict(p=[[round(a, 1), round(b, 1)] for a, b in np.array(g.simplify(.5).exterior.coords)[:-1]], h=round(h, 1)) for g in getattr(cut, 'geoms', [cut]) if g.area >= 15]
        rd = lambda a: [round(float(v), 2) for v in a]
        bridges = []
        for i, (a, b) in enumerate(BRIDGE):
            if not inwin(loc([a, b]), 2):
                continue
            bridge = dict(a=rd(loc(a)), b=rd(loc(b)), ya=round(float(D5(*a)[0]) - DATUM + .12, 2),
                          yb=round(float(D5(*b)[0]) - DATUM + .12, 2), w=3)
            if arches and i in arches:
                bridge['rise'] = arches[i]
            bridges.append(bridge)
        # ----- soft ground colour -----
        mx, mz = np.meshgrid(np.arange(W) + .5 + X0, np.arange(D) + .5 + Z0); MU, MV = back_uv(mx, mz); ct = nd.map_coordinates(C, [(mz - Z0) / RES - .5, (mx - X0) / RES - .5], order=0, mode='nearest')
        mac = macro(np.stack([at(rgb1[..., k], MU, MV) for k in range(3)], -1), (at(shade.astype("f4"), MU, MV) < .5) & (at(bld.astype('f4'), MU, MV) < .1) & ~np.isin(ct, (WATER, PATH, SAND)) & (at(lum1, MU, MV) > 90))
        f = f'{OUT}/js/data/course-{course}-{n}.js'; gl = loc(gc); pins = [loc(p[:2]) for p in PINS[n]]
        data = pack(f, f'{course}-{n}', X0, Z0, Hs, C, S, mac, sea=coast, region=region_name, ponds=ponds, bridges=bridges, trees=trees, buildings=bl, geo=dict(e=round(float(E0 + o[0]), 2), n=round(float(N1 - o[1]), 2), rot=round(rot, 6)),
            hole=dict(n=n, par=par, hcp=hcp, yards=yards, tees={c: rd(loc(spots[c])) for c in COL}, line=[rd(p) for p in line], green=dict(cx=round(float(gl[0]), 2), cz=round(float(gl[1]), 2), r=round(math.sqrt(gp.area / math.pi), 1)), pins=[rd(p) for p in pins]))
        out = [int(((C == k) & ~in_).sum()) for k in (FAIR, GREEN, TEE, SAND)]; on = (S['green'] > 0) & (np.hypot(xs - gl[0], zs - gl[1]) < 30); gs = np.hypot(*np.gradient(Hs))
        print(n, f'{W}x{D} {os.path.getsize(f) // 1024} KB (H {len(data["H"]) // 1024} codes {len(data["codes"]) // 1024} macro {len(data["macro"]["rgb"]) // 1024}) trees {len(trees)} bld {len(bl)} ponds {len(ponds)} bridges {len(bridges)}', 'card-measured', {c: round(yards[c] - path_len(spots[c], L) / YD, 1) for c in COL}, 'green slope %.3f max %.3f drop %.2f' % (gs[on].mean(), gs[on].max(), np.ptp(Hs[on])), 'pins', [round(float(p[2]), 3) for p in PINS[n]], 'tee %.1f green %.1f' % (Hs[-Z0, -X0], Hs[int(gl[1] - Z0), int(gl[0] - X0)]), 'cells over the border', out, flush=True)
        if os.environ.get('PREVIEW'): preview(f'{os.environ["PREVIEW"]}/{course}{n}.png', data, Hs, C, lambda x, z: (lambda u, v: cv2.remap(naip, (u * 2 - .5).astype('f4'), (v * 2 - .5).astype('f4'), cv2.INTER_LINEAR))(*back_uv(x, z)))

    for n in numbers: build(int(n))
