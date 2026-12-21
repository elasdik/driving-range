"""Shared pieces of the golf course builders (build_course.py and others): shape rasters, ground shaping, trees, pins, colour, and the file format read by js/course.js.
Grids: heights sit on 1 m nodes (first node on the window edge X0,Z0; W+1 by D+1 of them), surface types on .5 m cells. x right, z down the array, green towards -z."""
import json, zlib, base64, math, os
import numpy as np, cv2
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
from shapely.geometry import Polygon, LineString, Point

YD = .9144
ROUGH, FAIR, GREEN, TEE, SAND, PATH, WATER, HEAVY, BEACH, ROCK, FRINGE, OB = range(12)
RES, SS = .5, 4                                # type cell size, supersampling
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
b64 = lambda a: base64.b64encode(zlib.compress(a.tobytes(), 9)).decode()
disk = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)); morph = lambda m, op, r: cv2.morphologyEx(m.astype(np.uint8), op, disk(r)) > 0
sd = lambda m, res: (nd.distance_transform_edt(m) - nd.distance_transform_edt(~m)) * res if m.any() else np.full(m.shape, -99.)   # signed distance in metres, + inside

def raster(items, w, h, tf, res, ss=SS):
    """coverage 0..1 of polygons on a w*h grid; items = [[('outer'|'inner', points)]], tf maps points to metres from the grid's corner"""
    a = np.zeros((h * ss, w * ss), np.uint8); k = ss / res
    for r in items:
        b = np.zeros_like(a) if len(r) > 1 else a
        for role, p in sorted(r, key=lambda q: q[0] == 'inner'): cv2.fillPoly(b, [np.round((tf(p) * k - .5) * 256).astype(np.int32)], 0 if role == 'inner' else 1, shift=8)
        if b is not a: a |= b
    return a.reshape(h, ss, w, ss).mean((1, 3)).astype('f4')
def roads(items, w, h, tf, res, ss=SS):
    """same for [(points, width in metres)]"""
    a = np.zeros((h * ss, w * ss), np.uint8); k = ss / res
    for p, wd in items: cv2.polylines(a, [np.round((tf(p) * k - .5) * 256).astype(np.int32)], False, 1, max(1, round(wd * k)), shift=8)
    return a.reshape(h, ss, w, ss).mean((1, 3)).astype('f4')

def poisson(S, R, ease, w=None):
    """re-solve S inside mask R with its slope s changed to ease(s), keeping the surroundings fixed; w = how strictly, per node"""
    w = np.ones(S.shape) if w is None else w
    idx = -np.ones(S.shape, int); idx[R] = np.arange(R.sum()); n = R.sum(); gy, gx = np.diff(S, axis=0), np.diff(S, axis=1); I, J, V, B = [], [], [], np.zeros(n); D = np.zeros(n)
    cy = np.pad((gx[:, :-1] + gx[:, 1:]) / 2, ((0, 0), (1, 1)), 'edge'); cx = np.pad((gy[:-1] + gy[1:]) / 2, ((1, 1), (0, 0)), 'edge'); s = np.maximum(np.hypot(cx, cy), 1e-6); k = ease(s) / s
    for g, a, b, ka in ((gy, (slice(0, -1), slice(None)), (slice(1, None), slice(None)), np.minimum(k[:-1], k[1:])), (gx, (slice(None), slice(0, -1)), (slice(None), slice(1, None)), np.minimum(k[:, :-1], k[:, 1:]))):
        t = g * ka; ia, ib, sa, sb = idx[a], idx[b], S[a], S[b]; we = np.sqrt(w[a] * w[b])
        for p, q, sq, sg in ((ia, ib, sb, -1), (ib, ia, sa, 1)):
            m = p >= 0; np.add.at(D, p[m], we[m]); np.add.at(B, p[m], sg * (t * we)[m]); o = m & (q < 0); np.add.at(B, p[o], (sq * we)[o]); i = m & (q >= 0); I.append(p[i]); J.append(q[i]); V.append(-we[i])
    I.append(np.arange(n)); J.append(np.arange(n)); V.append(D); A = coo_matrix((np.concatenate(V), (np.concatenate(I), np.concatenate(J))), (n, n)).tocsr(); r = S.copy(); r[R] = spsolve(A, B); return r

def shape_ground(raw, cov, X0, Z0, land=True, *, protect_fringe=False):
    """lidar heights on the nodes + coverage rasters {fairway, green, tee, bunker} -> (playable heights, signed distances on the nodes).
    Fairways lightly smoothed, greens smooth with the steepest parts eased, tees flat, bunkers real hollows."""
    hh, hw = raw.shape; zs, xs = np.mgrid[0:hh, 0:hw].astype(float); land = np.ones(raw.shape, bool) if land is True else land
    node = lambda a: nd.map_coordinates(a, [zs / RES - .5, xs / RES - .5], order=1, mode='nearest'); S = {k: node(sd(cov[k] >= .5, RES)) for k in ('fairway', 'green', 'tee', 'bunker')}
    inb = S['bunker'] > -.8; full = poisson(nd.gaussian_filter(raw, .5), inb, lambda s: s * 0) if inb.any() else raw.copy()           # ground as if the bunkers were filled in
    steep = np.hypot(*np.gradient(full)) > .5; sg = S['green']; flat = np.maximum(1 - nd.gaussian_filter(nd.maximum_filter(steep, 5).astype(float), 1.2), sm(-5, -2.5, sg)); H = full + (nd.gaussian_filter(full, .8) - full) * flat
    H += (nd.gaussian_filter(full, 1.8) - H) * sm(-2, 2, S['fairway']) * flat
    H += (nd.gaussian_filter(full, 2.2) - H) * sm(-5, -1, sg) * flat; R = (sg > -8) & land & ~(steep & (sg < -4)); on = sg > -1.6
    if R.any(): H = poisson(H, R, lambda s: np.where(on, np.minimum(np.where(s < .022, s, .022 + (s - .022) * .4), .046), np.minimum(s, .6)), np.where(on, 30, 1))   # real tilt and tiers kept, the steepest parts eased so a putt can stop (Pebble's true 1st and 8th average 6 %)
    lt, nt = nd.label(cov['tee'] >= .5)
    for i in range(1, nt + 1):
        s = node(sd(lt == i, RES)); m = s > 0
        if m.sum() < 6: continue
        A = np.stack([xs[m], zs[m], np.ones(m.sum())], 1); c = np.linalg.lstsq(A, H[m], rcond=None)[0]; mx, mz, mh = xs[m].mean(), zs[m].mean(), H[m].mean(); k = min(1, .008 / max(1e-6, math.hypot(c[0], c[1])))
        H += (mh + k * (c[0] * (xs - mx) + c[1] * (zs - mz)) - H) * sm(-2.6, -.3, s)
    lidar = np.clip(nd.gaussian_filter(full - raw, .6), 0, 2.2); lb, nb = nd.label(cov['bunker'] >= .5); bowl = np.zeros_like(raw)
    for i in range(1, nb + 1):
        s = node(sd(lb == i, RES)); rm = s.max()
        if rm < .3: continue
        have = np.percentile(lidar[s > 0], 80); want = np.clip(.35 + .13 * rm, .5, 1.0); bowl = np.maximum(bowl, np.where(s > -.4, np.maximum(lidar, max(want, have * .9) * sm(-.3, min(2.4, rm * .8 + .3), s)), 0) * sm(-.4, .3, s))
    if protect_fringe:
        # A deep bunker within one grid cell of a green can pull the interpolated
        # putting surface down at the edge. Keep the lip on the sand side.
        bowl *= sm(.65, 2.8, -sg)
    return H - bowl, S

def find_trees(chm):
    """[[column, row, height, crown radius]] from 1 m canopy heights: local maxima of the smoothed canopy, crown radius where it falls away"""
    GH, GW = chm.shape; c = nd.median_filter(chm, 3); s = nd.gaussian_filter(c, 1.1); peak = (s == nd.maximum_filter(s, footprint=disk(2))) & (s > 1.6); out = []; ang = np.linspace(0, 2 * np.pi, 12, endpoint=False)
    for v, u in zip(*np.nonzero(peak)):
        h = chm[max(0, v - 1):v + 2, max(0, u - 1):u + 2].max(); ref = s[v, u]; rr = []
        if h < 2.2: continue
        for a in ang:
            for r in np.arange(1, 8.1, .5):
                y, x = int(round(v + math.sin(a) * r)), int(round(u + math.cos(a) * r))
                if not (0 <= y < GH and 0 <= x < GW) or s[y, x] < ref * .55 or s[y, x] > ref * 1.05: break
            rr.append(r)
        out.append((u + .5, v + .5, float(h), float(np.clip(np.mean(rr), .8, 7))))
    return np.array(out).reshape(-1, 4)
def pick_trees(T, C, line, X0, Z0, most=500):
    """indices of the trees [x, z, height, radius, ...] to keep: off every playing surface, all of those by the hole, the ones far behind it thinned out to at most `most`"""
    th, tw = C.shape; play = sd(np.isin(C, (FAIR, GREEN, TEE, SAND, FRINGE)), RES); wet = sd(np.isin(C, (PATH, WATER)), RES); i = np.clip(((T[:, 1] - Z0) / RES).astype(int), 0, th - 1), np.clip(((T[:, 0] - X0) / RES).astype(int), 0, tw - 1)
    ok = (T[:, 0] > X0 + 1) & (T[:, 0] < X0 + tw * RES - 1) & (T[:, 1] > Z0 + 1) & (T[:, 1] < Z0 + th * RES - 1) & (play[i] < -2.2) & (wet[i] < -.7); ls = LineString(line); dl = np.array([ls.distance(Point(q[0], q[1])) for q in T]); order = [k for k in np.argsort(-T[:, 2] + (dl > 70) * 4) if ok[k]]; far = .03
    while True:
        pick = []; pp = np.zeros((0, 2))
        for k in order:
            if len(pp) and np.hypot(*(pp - T[k, :2]).T).min() < 1.5 + .45 * T[k, 3] + far * max(0, dl[k] - 45): continue
            pick.append(k); pp = np.vstack([pp, T[k, :2]])
        if len(pick) <= most: return pick
        far *= 1.25

def find_pins(poly, H, X0, Z0):
    """four spread out pins [x, z, slope] on a green (local shapely polygon): the gentlest, most central spots that still keep 4.5 m apart"""
    gy, gx = np.gradient(nd.gaussian_filter(H, .7)); sl = np.hypot(gx, gy); c0 = np.array(poly.centroid.coords[0]); pins = None
    for edge, ms in ((3.8, .025), (3.6, .03), (3.3, .033), (3, .036), (3, .042), (2.6, .05)):
        ins = poly.buffer(-edge)
        if ins.is_empty: continue
        bx0, bz0, bx1, bz1 = ins.bounds; cand = np.array([(x, z, max(sl[int(round(z + b - Z0)), int(round(x + a - X0))] for a, b in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)))) for x in np.arange(bx0, bx1, .5) for z in np.arange(bz0, bz1, .5) if ins.contains(Point(x, z))]).reshape(-1, 3); cand = cand[cand[:, 2] < ms]
        if not len(cand): continue
        pins = [cand[np.argmin(np.hypot(*(cand[:, :2] - c0).T) + 120 * cand[:, 2])]]
        while len(pins) < 4: pins.append(cand[np.argmax(np.min([np.hypot(*(cand[:, :2] - p[:2]).T) for p in pins], 0) - 60 * cand[:, 2])])
        if min(np.hypot(*(p[:2] - q[:2])) for i, p in enumerate(pins) for q in pins[:i]) > 4.5: break
    return pins

def macro(img, use):
    """soft ground colour, 4 m a pixel: img (D, W, 3) aerial colour on 1 m cells, use = which cells show plain open ground (no trees, shadows, roofs, sand, water); gaps fill from around them"""
    use = nd.minimum_filter(use.astype('f4'), 3); D, W = use.shape; out = np.zeros((D, W, 3), 'f4')
    for k in range(3):
        acc = np.zeros((D, W)); wgt = np.zeros((D, W))
        for s, q in ((3, 1), (9, .02), (30, .0002)): acc += q * nd.gaussian_filter(img[..., k] * use, s); wgt += q * nd.gaussian_filter(use, s)
        out[..., k] = (acc + 1e-5 * img[..., k][use > 0].mean()) / (wgt + 1e-5)
    return np.clip(cv2.resize(out, (math.ceil(W / 4), math.ceil(D / 4)), interpolation=cv2.INTER_AREA), 0, 255).round().astype(np.uint8)

def second_diff(q):
    """int grid -> low bytes then high bytes of each cell minus its prediction from the left, upper and upper-left neighbours"""
    p = np.pad(q.astype(np.int32), ((1, 0), (1, 0))); d = (p[1:, 1:] - p[:-1, 1:] - p[1:, :-1] + p[:-1, :-1]).astype(np.int32).astype(np.uint32) & 0xffff; return b64(np.concatenate([(d & 255).astype(np.uint8).ravel(), (d >> 8).astype(np.uint8).ravel()]))
def pack(path, key, X0, Z0, H, C, S, mac=None, **rest):
    """write one hole. S = signed distances from shape_ground: full 2 mm precision on greens and tees, 5 mm on fairways and bunkers, 2 cm elsewhere. rest = hole, trees, buildings, geo, sea, ponds, region"""
    base = float(np.floor((H.min() + H.max()) / 2)); q = np.round((H - base) / .002); best = (S['green'] > -5) | (S['tee'] > -3); q = np.where(best, q, np.where((S['fairway'] > -2) | (S['bunker'] > -2), np.round(q / 2.5) * 2.5, np.round(q / 10) * 10)).round(); assert np.abs(q).max() < 32767
    cd = C.copy(); cd[1:] ^= C[:-1]; hh, hw = H.shape; th, tw = C.shape
    data = dict(id=key, X0=X0, Z0=Z0, W=hw - 1, D=hh - 1, hres=1, hw=hw, hh=hh, base=base, q=.002, H=second_diff(q), res=RES, tw=tw, th=th, codes=b64(cd), **rest)
    if mac is not None: data['macro'] = dict(w=mac.shape[1], h=mac.shape[0], rgb=b64(np.diff(mac.astype(np.int16), axis=1, prepend=0).astype(np.uint8)))
    with open(path, 'w', encoding='utf8', newline='\n') as f: f.write("(globalThis.COURSE_DATA ??= {})['%s'] = %s;\n" % (key, json.dumps(data, separators=(',', ':'), ensure_ascii=False)))
    return data

def preview(path, data, H, C, photo=None):
    """top-down check picture: types over hillshade, beside photo(x, z) -> rgb of the same ground"""
    X0, Z0, W, D = data['X0'], data['Z0'], data['W'], data['D']; k = 4; PAL = np.array([[88, 120, 60], [110, 160, 72], [150, 205, 110], [130, 180, 95], [232, 220, 180], [120, 120, 125], [40, 90, 130], [150, 135, 85], [215, 205, 180], [110, 100, 92], [125, 180, 85], [95, 85, 95]], 'f4')
    img = cv2.resize(PAL[C], (W * k, D * k), interpolation=cv2.INTER_NEAREST); gy, gx = np.gradient(H); sh = cv2.resize(np.clip(1 + (gx - gy) * .8, .35, 1.5).astype('f4'), (W * k, D * k)); img = np.clip(img * sh[..., None], 0, 255).astype(np.uint8); P = lambda p: (int((p[0] - X0) * k), int((p[1] - Z0) * k)); ims = [img]
    if photo: x, z = np.meshgrid((np.arange(W * k) + .5) / k + X0, (np.arange(D * k) + .5) / k + Z0); ims.append(np.ascontiguousarray(photo(x, z)))
    for t in data['trees']: cv2.circle(img, P(t), max(2, int(t[4] * k)), [(20, 70, 30), (30, 95, 40), (90, 120, 40), (60, 140, 60)][t[3]], 1 if t[3] == 2 else 2); [cv2.circle(i, P(t), 2, (255, 255, 0), -1) for i in ims[1:]]
    for b in data['buildings']: cv2.polylines(img, [np.array([P(p) for p in b['p']])], True, (200, 60, 40), 2)
    for im in ims:
        cv2.polylines(im, [np.array([P(p) for p in data['hole']['line']])], False, (255, 255, 255), 1)
        for c, p in data['hole']['tees'].items(): cv2.circle(im, P(p), 5, dict(blue=(40, 90, 255), gold=(255, 200, 0), white=(255, 255, 255), green=(0, 200, 0)).get(c, (255, 0, 0)), -1)
        for p in data['hole']['pins']: cv2.circle(im, P(p), 4, (255, 0, 0), -1)
    cv2.imwrite(path, cv2.cvtColor(np.hstack(ims), cv2.COLOR_RGB2BGR))
