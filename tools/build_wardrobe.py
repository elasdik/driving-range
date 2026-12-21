"""Builds js/data/wardrobe.js: clothes for Matt that are not in the default outfit, cut from the same CC0 MakeHuman data
and fitted to the same body as tools/build_character.py (run this again whenever js/data/matt.js was rebuilt).

usage: python build_wardrobe.py <makehuman_repo> <makehuman_system_assets> <blender.exe> <out.js> <work_folder> [piece,piece]
The folds and the quilting are simulated as cloth on his body by Blender (no window, processor only; tools/wardrobe_cloth.py),
then pressed into a normal map and a shade map per piece. With a list of pieces only those are simulated again; the others
come from the work folder. Dependencies: numpy, Pillow, scipy.
"""
import sys, os, io, json, base64, subprocess, pickle
from concurrent.futures import ThreadPoolExecutor
MH, SYS, BLENDER, DEST, WORK = sys.argv[1:6]; ONLY = sys.argv[6].split(',') if len(sys.argv) > 6 and sys.argv[6] else None
HERE_ = os.path.dirname(os.path.abspath(__file__)); os.makedirs(WORK, exist_ok=True)
def half(name, mark):
    """a script of the character build up to a marker line, so its body, skeleton and fitting helpers are shared, not copied"""
    s = open(os.path.join(HERE_, name), encoding='utf8').read(); assert s.count(mark) == 1, f'{name} changed: marker {mark!r} not found once'; return s[:s.index(mark)]
sys.argv = [sys.argv[0], MH, SYS, 'unused.js']; __file__ = os.path.join(HERE_, 'build_character.py')
exec(half('build_character.py', "exec(open(os.path.join(HERE, 'character_parts.py')")); exec(half('character_parts.py', '# ---------------------------------------------------------------- textures'))
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
SC = 1.86 / (base[:13380, 1].max() - shoes['v'][:, 1].min()); FLOOR = shoes['v'][:, 1].min()         # the character build's own scale: metres, feet on y = 0
M_ = lambda v: (v - np.array([0, FLOOR, 0])) * SC
J = {b: (M_(joints[b][0]), M_(joints[b][1])) for b in joints}
now = open(os.path.join(HERE_, '..', 'js', 'data', 'matt.js')).read(); now = json.JSONDecoder().raw_decode(now[now.index('"bones":') + 8:])[0]     # does the game's Matt still have this body?
gap = max(np.abs(np.array(b['head']) - J[b['name']][0]).max() for b in now); print('bones differ from js/data/matt.js by at most', round(gap * 1000, 2), 'mm'); assert gap < .002, 'js/data/matt.js was built from another body: rebuild it first'

# ---------------------------------------------------------------- patterns: quads, split along the uv seams like a sewing pattern
def quads(m):
    f, t = m['f'], m['ft']; assert (f[0::2, 0] == f[1::2, 0]).all() and (f[0::2, 2] == f[1::2, 1]).all(); return np.c_[f[0::2], f[1::2, 2]], np.c_[t[0::2], t[1::2, 2]]
def first(keys):
    """unique rows numbered in order of first appearance (js/wardrobe.js numbers them the same way)"""
    k = keys[:, 0].astype(np.int64) * (1 << 32) + keys[:, 1]; u, at, inv = np.unique(k, return_index=True, return_inverse=True); o = np.argsort(at); r = np.empty(len(o), int); r[o] = np.arange(len(o)); return at[o], r[inv.ravel()]
def pattern(m, keep):
    """vertices split per uv; src: which point in space each one is"""
    q, t = quads(m); q, t = q[keep], t[keep]; at, inv = first(np.c_[q.ravel(), t.ravel()]); vi = q.ravel()[at]; _, src = first(np.c_[vi, vi * 0]); n = src.max() + 1; v = np.zeros((n, 3)); w = np.zeros((n, m['w'].shape[1])); v[src] = M_(m['v'][vi]); w[src] = m['w'][vi]
    return dict(q=inv.reshape(-1, 4), src=src, uv=m['uv'][t.ravel()[at]], v=v, w=w)
def split(q):
    e = np.sort(np.stack([q, np.roll(q, -1, 1)], 2).reshape(-1, 2), 1); at, inv = first(e); return e[at], inv.reshape(-1, 4)
def cut4(q, inv, n, ne): c = n + ne + np.arange(len(q)); return np.stack([np.c_[q[:, i], n + inv[:, i], c, n + inv[:, i - 1]] for i in range(4)], 1).reshape(-1, 4)
def finer(P, smooth=True):
    """one round of subdivision: Catmull-Clark for the shape, plain halves for uv and weights"""
    q, src = P['q'], P['src']; s = src[q]; e, inv = split(q); n = len(src); es, ies = split(s); ns = len(P['v']); v, w = P['v'], P['w']; fp = v[s].mean(1); cnt = np.bincount(ies.ravel(), minlength=len(es))
    ep = v[es].mean(1); nv = v.copy()
    if smooth:
        sf = scatter(ies.ravel(), np.repeat(fp, 4, 0), len(es)); inn = cnt == 2; mid = ep.copy(); ep[inn] = (v[es[inn]].sum(1) + sf[inn]) / 4
        val = np.bincount(s.ravel(), minlength=ns)[:, None]; F_ = scatter(s.ravel(), np.repeat(fp, 4, 0), ns); R_ = scatter(es.T.ravel(), np.r_[mid, mid], ns); dv = np.bincount(es.ravel(), minlength=ns)[:, None]
        nv = (F_ / val + 2 * R_ / dv + (val - 3) * v) / val; B_ = scatter(es[~inn].T.ravel(), np.r_[mid[~inn], mid[~inn]], ns); bc = np.bincount(es[~inn].ravel(), minlength=ns)
        b = bc > 0; nv[b] = v[b] / 2 + B_[b] / 4; b = bc > 2; nv[b] = v[b]
    e_src = np.empty(len(e), int); _, back = split(q); e_src[back.ravel()] = ies.ravel()
    return dict(size=P.get('size'), q=cut4(q, inv, n, len(e)), src=np.r_[src, ns + e_src, ns + len(es) + np.arange(len(q))], uv=np.vstack([P['uv'], P['uv'][e].mean(1), P['uv'][q].mean(1)]), v=np.vstack([nv, ep, fp]), w=np.vstack([w, w[es].mean(1), w[s].mean(1)]))
def scatter(i, x, n): return np.stack([np.bincount(i, x[:, k], n) for k in range(x.shape[1])], 1)
def vnorm(v, s):
    d = np.cross(v[s[:, 2]] - v[s[:, 0]], v[s[:, 3]] - v[s[:, 1]]); n = scatter(s.ravel(), np.repeat(d, 4, 0), len(v)); return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
def even(v, s, it, amt=.5, mask=None):
    """smooths positions or weights over the mesh; points on an open edge only along that edge"""
    es, inv = split(s); cnt = np.bincount(inv.ravel(), minlength=len(es)); b = np.zeros(len(v), bool); b[es[cnt == 1]] = True; i, j = np.r_[es, es[:, ::-1]].T; rim = np.r_[cnt, cnt] == 1; k = rim | ~b[i]; A = csr_matrix((np.ones(k.sum()), (i[k], j[k])), (len(v), len(v))); deg = np.maximum(np.asarray(A.sum(1)), 1)
    a = amt * (np.asarray(A.sum(1)) > 0) * (1 if mask is None else mask[:, None])
    for _ in range(it): v = v + (A @ v / deg - v) * a
    return v

s2 = clo('clothes', 'male_casualsuit02'); qy = s2['v'][quads(s2)[0]].mean(1)[:, 1]; part = components(s2)[quads(s2)[0][:, 0]]; hi = part == part[np.argmax(qy)]
TOP, LEGS = pattern(s2, hi), pattern(s2, ~hi)
island = lambda P: components({'v': P['uv'], 'f': np.r_[P['q'][:, :3], P['q'][:, [0, 2, 3]]]})
# pattern pieces moved close together, so the picture is spent on cloth: size is width and height in uv units before scaling to 1
def pack(P, place, size):
    il = island(P); uv = P['uv'].copy(); ids = sorted(np.unique(il), key=lambda i: tuple(P['v'][P['src'][il == i]].mean(0).round(1)[[0, 2]]))
    for i, (x, y) in zip(ids, place): k = il == i; uv[k] += np.array([x, y]) - uv[k].min(0)
    P['uv'] = uv / size; P['size'] = size[1] / size[0]
for P, it in ((TOP, 10), (LEGS, 5)): P['w'] = even(P['w'], P['src'][P['q']], it, .6)
# below the waist a top moves with exactly what is under it, so the trousers never come through its hem
HIP_IT = 14
up_ = lambda y, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((y - a) / (b - a), 0, 1))
LEGS['w'] = even(LEGS['w'], LEGS['src'][LEGS['q']], HIP_IT, .6, up_(LEGS['v'][:, 1], .86, .97)); lt_, li_ = cKDTree(LEGS['v']).query(TOP['v'], k=6); lw_ = 1 / (lt_ + .01) ** 2; lw_ = (LEGS['w'][li_] * (lw_ / lw_.sum(1, keepdims=True))[..., None]).sum(1)
k_ = (1 - up_(TOP['v'][:, 1], 1.03, 1.17)) * (np.abs(TOP['v'][:, 0]) < .27); TOP['w'] = even(TOP['w'] * (1 - k_[:, None]) + lw_ * k_[:, None], TOP['src'][TOP['q']], 4, .5)
wh = lambda P: [np.ptp(P['uv'][island(P) == i], axis=0).round(3).tolist() + P['v'][P['src'][island(P) == i]].mean(0).round(2).tolist() for i in np.unique(island(P))]; print('panels', wh(TOP), wh(LEGS))
G_ = .012; pack(TOP, [(G_, .39), (G_, G_), (.345, G_), (.345, .39)], np.array([.70, .745])); pack(LEGS, [(G_, G_), (.385, G_)], np.array([.76, .585]))
body_f = bf[isb]; bodyv = M_(base); bt = cKDTree(bodyv[np.unique(body_f)]); bn = np.zeros_like(base); [np.add.at(bn, body_f[:, c], np.cross(base[body_f[:, 1]] - base[body_f[:, 0]], base[body_f[:, 2]] - base[body_f[:, 0]])) for c in range(3)]; bn /= np.maximum(np.linalg.norm(bn, axis=1, keepdims=True), 1e-9); bnu = bn[np.unique(body_f)]; bvu = bodyv[np.unique(body_f)]
def out_of_body(v, d):
    """pushes points to at least d (metres) outside the skin"""
    dist, i = bt.query(v, k=4); w_ = 1 / (dist + 1e-4); w_ /= w_.sum(1, keepdims=True); q_ = (bvu[i] * w_[..., None]).sum(1); n_ = (bnu[i] * w_[..., None]).sum(1); n_ /= np.linalg.norm(n_, axis=1, keepdims=True); h = ((v - q_) * n_).sum(1); return v + n_ * np.clip(d - h, 0, None)[:, None]
def along(p, side):
    """distance down the arm from the shoulder, following the elbow (metres), and the wrist's distance"""
    a, b, c = (J[f'{n}.{side}'][0] for n in ('upperarm01', 'lowerarm01', 'wrist')); u, f = b - a, c - b; lu, lf = np.linalg.norm(u), np.linalg.norm(f); u, f = u / lu, f / lf; m = u + f; m /= np.linalg.norm(m); s = (p - b) @ m; k = np.clip(s / .04 + .5, 0, 1); return ((p - a) @ u) * (1 - k) + (lu + (p - b) @ f) * k, lu + lf
print('top', len(TOP['v']), 'points', len(TOP['q']), 'quads; legs', len(LEGS['v']), len(LEGS['q']))

# ---------------------------------------------------------------- cloth
def levels(P, n, smooth=True):
    out = [P]
    for _ in range(n): out.append(finer(out[-1], smooth))
    return out
def sleeve_uv(P, il):
    ids, k = np.unique(il, return_inverse=True); return np.array([np.abs(P['v'][P['src'][il == i]][:, 0]).max() > .3 for i in ids])[k]
def region(P):
    """per point: is it on a sleeve, on an open edge, on a seam"""
    il = island(P); s = P['src'][P['q']]; wide = sleeve_uv(P, il); arm = np.zeros(len(P['v'])); arm[P['src'][wide]] = 1; body_ = np.zeros(len(P['v'])); body_[P['src'][~wide]] = 1
    es, inv = split(s); cnt = np.bincount(inv.ravel(), minlength=len(es)); rim = np.zeros(len(P['v']), bool); rim[es[cnt == 1]] = True; seam = np.bincount(P['src'], minlength=len(P['v'])) > 1
    return dict(arm=arm * (1 - body_) > 0, hole=(arm * body_) > 0, rim=rim, seam=seam, s=s)
JOBS = {}
def cloth(name, group=None, **job):
    """group: a number per quad; pieces that only meet along pinned seams are simulated on their own, side by side"""
    for k in [None] if group is None else np.unique(group):
        j = dict(job); idx = np.arange(len(job['v']))
        if k is not None:
            q = job['q'][group == k]; idx, inv = np.unique(q, return_inverse=True); j.update(q=inv.reshape(-1, 4), **{n: np.asarray(job[n])[idx] for n in ('v', 'pin', 'slack') if job.get(n) is not None})
        f = os.path.join(WORK, name + ('' if k is None else f'.{k}')); pickle.dump(j, open(f + '.pkl', 'wb')); JOBS.setdefault(name, []).append((f, idx, len(job['v'])))
def simulate(workers=8):
    def go(f):
        r = subprocess.run([BLENDER, '-b', '--factory-startup', '-P', os.path.join(HERE_, 'wardrobe_cloth.py'), '--', f + '.pkl', f + '.npy'], capture_output=True, text=True); assert 'cloth done' in r.stdout, r.stdout[-1500:] + r.stderr[-1500:]; print(os.path.basename(f), [l for l in r.stdout.splitlines() if l.startswith('seconds')][0])
    todo = [f for n, l in JOBS.items() for f, _, _ in l if not (ONLY and not any(n.startswith(x) for x in ONLY) and os.path.exists(f + '.npy'))]; todo.sort(key=lambda f: -os.path.getsize(f + '.pkl'))
    with ThreadPoolExecutor(workers) as ex: list(ex.map(go, todo))
    out = {}
    for n, l in JOBS.items():
        v = np.zeros((l[0][2], 3)); c = np.zeros((l[0][2], 1))
        for f, idx, _ in l: v[idx] += np.load(f + '.npy'); c[idx] += 1
        out[n] = v / np.maximum(c, 1)
    return out

rng = np.random.default_rng(7)
def ripple(v, s, rms, it=10):
    """a soft unevenness, so left and right do not fold alike"""
    n = even(rng.normal(0, 1, v.shape), s, it, .7); return v + n * rms / n.std()
hemY = TOP['v'][:, 1].min()
def arms(P, v):
    """sleeve points of each side"""
    R = region(P); return [(s, R['arm'] & (v[:, 0] * sd > 0)) for s, sd in (('L', 1), ('R', -1))]
def rings(P, m):
    """rows counted from the open end that lies in m"""
    es, _ = split(P['src'][P['q']]); d = np.full(len(P['v']), 999); R = region(P); d[R['rim'] & m] = 0
    for k in range(40): a = d[es].min(1) + 1; [np.minimum.at(d, es[:, i], a) for i in (0, 1)]
    return d
def drop(P, gone):
    """leaves out quads, renumbering what stays in order of appearance"""
    q = P['q'][~gone]; at, inv = first(np.c_[q.ravel(), q.ravel() * 0]); vi = q.ravel()[at]; sa, src = first(np.c_[P['src'][vi], vi * 0]); keep = P['src'][vi][sa]; return dict(size=P['size'], q=inv.reshape(-1, 4), src=src, uv=P['uv'][vi], v=P['v'][keep], w=P['w'][keep])
def sleeves(P, end, cut=None):
    """sleeves end this far down the arm (share of shoulder to wrist); cut: rows of the pattern left off"""
    if cut:
        d = np.minimum(rings(P, region(P)['arm']), 999); s = P['src'][P['q']]; wide = sleeve_uv(P, island(P))[P['q'][:, 0]]; P = drop(P, wide & (d[s].max(1) <= cut))
    v = P['v'].copy(); R = region(P)
    for s, m in arms(P, v):
        t, L = along(v[m], s); a, b, c = (J[f'{n}.{s}'][0] for n in ('upperarm01', 'lowerarm01', 'wrist')); lu = np.linalg.norm(b - a); rim = R['rim'][m]; tm = t[rim].mean(); want = np.where(t > 0, t * (end * L / tm), t); want = np.where(rim, end * L, want); mv = want - t; far = t > lu
        v[m] += np.where(far[:, None], (c - b) / np.linalg.norm(c - b), (b - a) / lu) * mv[:, None]
    P['v'] = v; return P

# where the stitching runs: height on the body, turning into the pattern's own upright over the chest so the rows wrap the shoulders evenly
def quilt(P, v, R, step):
    v = v.copy(); f = v[:, 1] - hemY; up = np.zeros_like(v); up[:, 1] = 1; il = island(P)
    for i in np.unique(il):
        k = il == i; p = P['src'][k]
        if np.abs(v[p][:, 0]).max() > .3: continue
        lo = (v[p][:, 1] < 1.36) & (np.abs(v[p][:, 0]) < .12); c = np.polyfit(P['uv'][k][lo, 1], v[p][lo, 1] - hemY, 1); w = np.clip((v[p][:, 1] - 1.36) / .10, 0, 1); f[p] = np.where(R['hole'][p] | R['arm'][p], f[p], (v[p][:, 1] - hemY) * (1 - w) + np.polyval(c, P['uv'][k][:, 1]) * w)
    for s, m in arms(P, v):
        t, _ = along(v[m], s); f[m] = t; a, b, c = (J[f'{k}.{s}'][0] for k in ('upperarm01', 'lowerarm01', 'wrist')); k = (t > np.linalg.norm(b - a))[:, None]; up[m] = np.where(k, (c - b) / np.linalg.norm(c - b), (b - a) / np.linalg.norm(b - a))
    n = vnorm(v, R['s']); g = up - (up * n).sum(1, keepdims=True) * n; sl = np.linalg.norm(g, axis=1); g /= np.maximum(sl, .2)[:, None]; row = np.round(f / step); d = (row * step - f) / np.maximum(sl, .2); near = np.abs(d) < .0032; v[near] += g[near] * d[near, None]; return v, near, f

suit = np.r_[body_f, shoes['f'] + len(bodyv)]; suitv = np.vstack([bodyv, M_(shoes['v'])])        # what the cloth falls on: body and shoes
def padded(pad): h = suitv.copy(); h[:len(bodyv)] += bn * (pad * (1 - up_(bodyv[:, 1], 1.10, 1.18)) * (np.abs(bodyv[:, 0]) < .30) * (bodyv[:, 1] > .6))[:, None]; return h      # and for a top: the hips with trousers on
SETS = dict(knit=dict(quality=6, mass=.25, tension_stiffness=14, compression_stiffness=10, shear_stiffness=6, bending_stiffness=.35, air_damping=2, tension_damping=8, compression_damping=8, shear_damping=8),
            nylon=dict(quality=6, mass=.10, tension_stiffness=18, compression_stiffness=14, shear_stiffness=8, bending_stiffness=.04, air_damping=3, tension_damping=6, compression_damping=6, shear_damping=6),
            twill=dict(quality=6, mass=.30, tension_stiffness=20, compression_stiffness=16, shear_stiffness=10, bending_stiffness=.8, air_damping=2, tension_damping=10, compression_damping=10, shear_damping=10))
def drape(name, P, ease, kind, slack, frames=24, gravity=1, pin=None, n=2, smooth=5, hip=.013, pad=.0115):
    """lets the garment hang on the body"""
    G = levels(P, n)[-1]; R = region(G); y = G['v'][:, 1]; e = ease + (hip * np.clip((1.16 - y) / .10, 0, 1) if hip else 0); v = even(out_of_body(G['v'], e), R['s'], smooth, .5); v = out_of_body(v, e * .8); v = ripple(v, R['s'], .0012); g = pin(G, v, R) if pin else (R['rim'] & (v[:, 1] > 1.45)).astype(float)
    cloth(name, v=v, q=R['s'], pin=g, frames=frames, gravity=gravity, body=(padded(pad) if hip else suitv, suit), gap=.004, set={**SETS[kind], 'shrink_min': -slack}); return dict(G, name=name, rest=v)
OUT = {}
if True:                                                           # the puffy jacket (and the vest, which is its body)
    P = sleeves(TOP, .965); G = levels(P, 3)[-1]; R = region(G); v = even(out_of_body(G['v'], .013), R['s'], 6, .5); v, near, f = quilt(G, v, R, .0575); mid = (np.abs(v[:, 0]) < .0035) & (v[:, 2] > .05) & ~R['arm']; v = np.where(near[:, None], v, ripple(v, R['s'], .00025, 4))
    pin = near | R['hole'] | R['rim'] | mid | (R['seam'] & ~R['arm']); il = island(G)[G['q'][:, 0]]; OUT['puff'] = dict(G, name='puff', rest=v)
    cloth('puff', group=il, v=v, q=R['s'], pin=pin.astype(float), frames=14, gravity=0, set=dict(quality=4, mass=.15, tension_stiffness=12, compression_stiffness=6, shear_stiffness=4, bending_stiffness=.12, air_damping=4, use_pressure=True, uniform_pressure_force=8., shrink_min=-.065))
OUT['zip'] = drape('zip', sleeves(TOP, .81), .009, 'knit', .035)
OUT['tee'] = drape('tee', sleeves(TOP, .38, 8), .008, 'knit', .035)
def shorter(P, k): v = P['v'].copy(); lo = v[:, 1] < 1.12; v[lo, 1] = 1.12 - (1.12 - v[lo, 1]) * k; return dict(P, v=v)
OUT['wind'] = drape('wind', shorter(sleeves(TOP, .965), .76), .014, 'nylon', .07, hip=.022, pad=.0205)
def leg(hem, wide, front=.0):
    """trouser legs: hem height above the ground, and how much wider than the plain pattern at the bottom"""
    P = {**LEGS}; v = P['v'].copy(); kn = J['lowerleg01.L'][0][1]; lo = v[:, 1].min()
    for s, sd in (('L', 1), ('R', -1)):
        m = (v[:, 0] * sd > 0) & (v[:, 1] < kn); t = (kn - v[m, 1]) / (kn - lo); a, b = J[f'lowerleg01.{s}'][0], J[f'foot.{s}'][0]; ax = a + (b - a) * t[:, None]; r = v[m] - ax; r[:, 1] = 0; v[m, 1] = kn - t * (kn - hem); v[m] += r * (wide * np.clip(t, 0, 1) ** 1.5)[:, None]; v[m, 2] += .012 * t ** 2
    P['v'] = v; return P
def waist(G, v, R): return np.maximum(np.clip((v[:, 1] - .90) / .06, 0, 1), R['rim'] * .35 * (v[:, 1] < .5))
OUT['pants'] = drape('pants', leg(.072, .17), .007, 'twill', .012, pin=waist, hip=0)
OUT['jog'] = drape('jog', leg(.118, -.12), .006, 'knit', .04, pin=waist, hip=0)
# ---- simulate
DONE = simulate()

# ---------------------------------------------------------------- collars, cuffs, hems and zips: a profile swept along an open edge
bw = W[:, [BI[b] for b in ('head', 'jaw', 'eye.L', 'eye.R', 'neck03')]].sum(1); kb = np.unique(body_f); kb = kb[bw[kb] < .5]; nt = cKDTree(bodyv[kb])
def at_gap(v, gap, tree=nt, pts=bodyv[kb], nor=bn[kb]):
    """moves points in or out until they stand this far off the skin"""
    for _ in range(2):
        dist, i = tree.query(v, k=6); w_ = 1 / (dist + 1e-3); w_ /= w_.sum(1, keepdims=True); q_ = (pts[i] * w_[..., None]).sum(1); n_ = (nor[i] * w_[..., None]).sum(1); n_ /= np.linalg.norm(n_, axis=1, keepdims=True); v = v + n_ * (gap - ((v - q_) * n_).sum(1))[:, None]
    return v
def around(x, k=1, it=4):
    for _ in range(it): x = (np.roll(x, k, 0) + 2 * x + np.roll(x, -k, 0)) / 4
    return x
def loops(v, s, w):
    """every open edge as an ordered ring: points, which way is out of the cloth, which way the cloth would go on, weights"""
    es, inv = split(s); cnt = np.bincount(inv.ravel(), minlength=len(es)); q_, i_ = np.where(cnt[inv] == 1); nxt = {s[a, b]: s[a, (b + 1) % 4] for a, b in zip(q_, i_)}; n = vnorm(v, s); inner = even(v, s, 1, 1.); out = []
    nb = {}; [nb.setdefault(a, []).append(b) for e in es[cnt == 2] for a, b in (e, e[::-1])]
    while nxt:
        a = next(iter(nxt)); r = []
        while a in nxt: r.append(a); a = nxt.pop(a)
        r = np.array(r); P = v[r]; go = P - np.array([v[nb[a]].mean(0) if a in nb else v[a] for a in r]); d = np.roll(P, -1, 0) - np.roll(P, 1, 0); d /= np.linalg.norm(d, axis=1, keepdims=True); N = around(n[r]); N -= (N * d).sum(1, keepdims=True) * d; N /= np.linalg.norm(N, axis=1, keepdims=True); go = around(go); X = np.cross(d, N); X *= np.sign((X * go).sum(1).mean()); out.append(dict(i=r, p=P, n=N, t=X, w=w[r], c=P.mean(0)))
    return out
class Trim:
    """parts: 0 second colour (ribbing, binding), 1 main colour, 2 lining, 3 zip tape, 4 zip teeth and pull"""
    def __init__(self): self.v, self.uv, self.w, self.part, self.f, self.n = [], [], [], [], [], 0
    def grid(self, rows, W_, part, uv=None, closed=True, flip=False):
        rows = np.array(rows); r, c = rows.shape[:2]; W_ = np.broadcast_to(W_, (r, c, W_.shape[-1])) if W_.ndim == 2 else W_
        if closed: rows = np.concatenate([rows, rows[:, :1]], 1); W_ = np.concatenate([W_, W_[:, :1]], 1); c += 1
        if uv is None: a = np.r_[0, np.cumsum(np.linalg.norm(np.diff(rows[0], axis=0), axis=1))]; b = np.r_[0, np.cumsum(np.linalg.norm(np.diff(rows, axis=0), axis=2).mean(1))]; uv = np.stack(np.meshgrid(a, b), 2)
        i = np.arange((r - 1) * c).reshape(r - 1, c)[:, :-1].ravel(); q = np.c_[i, i + 1, i + c + 1, i + c]; q = q[:, ::-1] if flip else q
        self.v.append(rows.reshape(-1, 3)); self.uv.append(np.asarray(uv).reshape(-1, 2)); self.w.append(W_.reshape(-1, W_.shape[-1])); self.part.append(np.broadcast_to(np.asarray(part), (r,)).repeat(c)); self.f.append(q + self.n); self.n += r * c
    def done(self): return {k: np.concatenate(getattr(self, k)) for k in ('v', 'uv', 'w', 'part', 'f')}
def turn(L): """does the ring run so that rows added along t face outwards?"""; d = np.roll(L['p'], -1, 0) - L['p']; return (np.cross(d, L['t']) * L['n']).sum(1).mean() < 0
def sweep(T_, L, prof, part): T_.grid([L['p'] + L['t'] * a + L['n'] * b for a, b in prof], L['w'], part, flip=turn(L))
HEMMED = [(-.006, .0003), (-.001, .0011), (.0012, .0004), (.0012, -.0016), (-.001, -.0028), (-.022, -.0036)]
BOUND = [(-.004, .0002), (-.0032, .0024), (.002, .0034), (.0075, .0028), (.0105, .0006), (.0100, -.0022), (.004, -.0040), (-.010, -.0046)]
def cuff(T_, L, long, gap, part=0):
    """knitted or elastic band that closes round the limb"""
    P, t = L['p'], L['t']; k0 = P - t * .003 + L['n'] * .0004; rows = [k0]
    for a in np.linspace(.002, long, 7): u = min(1, a / (long * .35)); q = at_gap(P + t * a, gap, bt, bvu, bnu); q = around(q, 1, 3); rows.append((P + t * a + L['n'] * .0006) * (1 - u) + q * u)
    rows += [rows[-1] + t * .0016 - L['n'] * .0016, rows[-1] + t * .0004 - L['n'] * .0036, rows[-3] - L['n'] * .0036]; T_.grid(rows, L['w'], part, flip=turn(L))
nk = [J['neck01'][0], J['head'][0]]; UPN = (nk[1] - nk[0]) / np.linalg.norm(nk[1] - nk[0]); wn = {b: np.eye(len(order))[BI[b]] for b in ('neck01', 'neck02', 'spine01')}
def collar(T_, L, high, gap, lean=.35, part=0, inside=2, dip=.35, pad=0):
    """stand-up collar: rises along the neck from the neckline, folds over at the top and lines the inside"""
    P = L['p']; front = np.clip((P[:, 2] - P[:, 2].mean()) / np.ptp(P[:, 2]) * 2, 0, 1); H = high * (1 - dip * front ** 1.5); d0 = np.einsum('ij,ij->i', P - bvu[bt.query(P)[1]], bnu[bt.query(P)[1]]); rows, ws = [], []
    def at(u, off): q = P + UPN * (H * u)[:, None]; g = d0 * (1 - u) ** 2 + gap * (1 - (1 - u) ** 2); return around(at_gap(q, g + off), 1, 3)
    out = [at(u, pad * abs(np.sin(u * 2 * np.pi)) ** .6) for u in (.06, .22, .42, .62, .82, .96)]; ins = [at(u, -.0032) for u in (.96, .7, .4, .1)]; o0 = P - L['t'] * .004 + L['n'] * .0005; o1 = P + L['n'] * .0009
    rows = [o0, o1] + out + [(out[-1] + ins[0]) / 2 + UPN * .0022] + ins; us = [0, 0, .06, .22, .42, .62, .82, .96, 1, .96, .7, .4, .1]; W_ = np.stack([L['w'] * (1 - lean * u) + (wn['neck01'] * .6 + wn['neck02'] * .4) * lean * u for u in us]); f = turn(L)
    T_.grid(rows[:9], W_[:9], part, flip=f); T_.grid(rows[8:], W_[8:], inside, flip=f); T_.face = dict(rows=rows[:9], w=W_[:9]); return T_
def zipper(T_, v, s, w, low, L=None, rest=None, wide=.0085):
    """coil zip down the middle of the chest, from the top of the collar (if there is one) to height low, with its pull"""
    n = even(vnorm(v, s), s, 3); m = np.where((np.abs(rest[:, 0]) < .002) & (rest[:, 2] > .05) & (v[:, 1] > low - .012))[0]; m = m[np.argsort(-v[m, 1])]; P, N, Wz = v[m], n[m], w[m]
    if L is not None:
        k = np.argmax(L['p'][:, 2] - 9 * np.abs(L['p'][:, 0])); R_ = T_.face['rows'][2:8]; C_ = np.array([r[k] for r in R_])[::-1]; cn = np.array([np.cross(r[(k + 1) % len(r)] - r[k - 1], UPN) for r in R_])[::-1]; cn /= np.linalg.norm(cn, axis=1, keepdims=True); cn *= np.sign(cn[:, 2:3]); P, N, Wz = np.r_[C_, P[1:]], np.r_[cn, N[1:]], np.r_[np.array([x[k] for x in T_.face['w'][2:8]])[::-1], Wz[1:]]
    a = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; g = np.linspace(0, a[-1], max(8, int(a[-1] / .012))); at = lambda x: np.stack([np.interp(g, a, x[:, k]) for k in range(x.shape[1])], 1); P, N, Wz = at(P), at(N), at(Wz); N = np.r_[N[:1], (N[:-2] + N[1:-1] + N[2:]) / 3, N[-1:]] * [.4, 1, 1]; N /= np.linalg.norm(N, axis=1, keepdims=True); X_ = np.array([1., 0, 0])
    for pr, part in (([(-wide, .0002), (-wide * .96, .0014), (-.0030, .0016)], 3), ([(-.0030, .0014), (-.0024, .0027), (0, .0031), (.0024, .0027), (.0030, .0014)], 4), ([(.0030, .0016), (wide * .96, .0014), (wide, .0002)], 3)):
        T_.grid([P + X_ * x + N * z for x, z in pr], Wz, part, uv=np.stack(np.meshgrid(g, [x for x, _ in pr]), 2), closed=False, flip=True)
    p, n_, d = P[1], N[1], P[2] - P[1]; d /= np.linalg.norm(d)                    # slider and pull tab
    def lump(c, hx, hy, hz):
        u = np.linspace(0, 2 * np.pi, 13); sq = lambda a_: np.sign(a_) * np.abs(a_) ** .5; rows = [[c + (X_ * hx * sq(np.cos(a_)) + d * hy * sq(np.sin(a_))) * k + n_ * z for a_ in u] for k, z in ((1, -hz), (1, hz * .5), (.82, hz), (0, hz))]; T_.grid(rows, np.repeat(Wz[1:2], 13, 0), 4, uv=np.full((4, 13, 2), -1.), closed=False)
    lump(p + n_ * .0042, .0044, .0058, .0020); lump(p + n_ * .0066 + d * .016, .0028, .0125, .0009)

# ---------------------------------------------------------------- press the folds into pictures
def raster(uv, tri, w, h):
    """which triangle covers each pixel, and where in it"""
    t = np.stack([uv[tri][..., 0] * w, (1 - uv[tri][..., 1]) * h], 2); lo = np.floor(t.min(1)).astype(int); size = (np.ceil(t.max(1)).astype(int) - lo).max(1); at = np.full(h * w, -1); bc = np.zeros((h * w, 3)); e1, e2 = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]; det = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]
    for k0, k1 in ((0, 4), (4, 8), (8, 16), (16, 32), (32, 64), (64, 256)):
        for g in np.array_split(np.where((size > k0) & (size <= k1) & (np.abs(det) > 1e-9))[0], max(1, len(size) * k1 * k1 // 12000000)):
            if not len(g): continue
            o = np.stack(np.meshgrid(np.arange(k1), np.arange(k1)), 2).reshape(-1, 2); p = lo[g][:, None] + o; r = p + .5 - t[g][:, :1]; b = (r[..., 0] * e2[g, 1][:, None] - r[..., 1] * e2[g, 0][:, None]) / det[g][:, None]; c = (r[..., 1] * e1[g, 0][:, None] - r[..., 0] * e1[g, 1][:, None]) / det[g][:, None]; ok = (b >= -1e-3) & (c >= -1e-3) & (b + c <= 1.001) & (p >= 0).all(2) & (p[..., 0] < w) & (p[..., 1] < h); i, j = np.where(ok); px = p[i, j, 1] * w + p[i, j, 0]; at[px] = g[i]; bc[px] = np.c_[1 - b[i, j] - c[i, j], b[i, j], c[i, j]]
    return at.reshape(h, w), bc.reshape(h, w, 3)
def bleed(im, ok, it=6):
    """grow the panels past their edges, so mip levels do not pick up the gaps"""
    im = im.copy(); ok = ok.copy()
    for k in range(it):
        a = np.zeros_like(im); c = np.zeros(ok.shape)
        for d in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)): sh = np.roll(ok, d, (0, 1)); a += np.roll(im, d, (0, 1)) * sh[..., None]; c += sh
        new = ~ok & (c > 0); im[new] = a[new] / c[new][:, None]; ok |= new
    im[~ok] = im[ok].mean(0) if ok.any() else 0; return im
def reach(v, s, seeds, limit=.05):
    """distance over the cloth from a set of points (metres)"""
    e, _ = split(s); d = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1); x = np.r_[e, np.c_[s[:, 0], s[:, 2]], np.c_[s[:, 1], s[:, 3]]]; d = np.r_[d, np.linalg.norm(v[s[:, 0]] - v[s[:, 2]], axis=1), np.linalg.norm(v[s[:, 1]] - v[s[:, 3]], axis=1)]; A = csr_matrix((d, (x[:, 0], x[:, 1])), (len(v), len(v))); r = dijkstra(A, directed=False, indices=np.where(seeds)[0], limit=limit, min_only=True); return np.where(np.isfinite(r), r, limit)
tris = lambda q: np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
def webp(a, q): b = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255).round().astype('uint8'), 'RGB' if a.ndim == 3 else 'L').save(b, 'WEBP', quality=q, method=6, **({'use_sharp_yuv': True} if a.ndim == 3 else {})); return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
def bake(lowG, lowv, hiG, hiv, ao, width, relief, q=80):
    """normal map of the simulated cloth over the game mesh, and how much light gets into each fold. relief(field) -> height in metres of the stitching"""
    w = width; h = int(round(width * lowG['size'] / 4) * 4); ls, hs = lowG['src'][lowG['q']], hiG['src'][hiG['q']]; ln, hn = vnorm(lowv, ls), vnorm(hiv, hs); lt, ht = tris(lowG['q']), tris(hiG['q']); la, lb = raster(lowG['uv'], lt, w, h); ha, hb = raster(hiG['uv'], ht, w, h); ok = (la >= 0) & (ha >= 0); a, b = la[ok], ha[ok]; mix = lambda x, G, t, at, bc: (x[G['src'][t[at]]] * bc[..., None]).sum(1)
    P, U = lowv[lowG['src'][lt]], lowG['uv'][lt]; e = np.stack([P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]], 1); du = np.stack([U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]], 1); g = np.einsum('nec,nek->nck', np.linalg.solve(np.einsum('nij,nkj->nik', e, e) + np.eye(2) * 1e-12, du), e); GU, GV = g[:, 0], g[:, 1]; mu, mv = 1 / np.median(np.linalg.norm(GU, axis=1)), 1 / np.median(np.linalg.norm(GV, axis=1))
    N, H_ = mix(ln, lowG, lt, a, lb[ok]), mix(hn, hiG, ht, b, hb[ok]); N /= np.linalg.norm(N, axis=1, keepdims=True); H_ /= np.linalg.norm(H_, axis=1, keepdims=True); T_ = GU[a] - (GU[a] * N).sum(1, keepdims=True) * N; T_ /= np.linalg.norm(T_, axis=1, keepdims=True); B_ = GV[a] - (GV[a] * N).sum(1, keepdims=True) * N; B_ /= np.linalg.norm(B_, axis=1, keepdims=True)
    nx, ny, nz = (H_ * T_).sum(1), (H_ * B_).sum(1), np.maximum((H_ * N).sum(1), .25); F_ = {k: np.zeros((h, w)) for k in hiG['fields']}
    for k, x in hiG['fields'].items(): F_[k][ok] = (x[hiG['src'][ht[b]]] * hb[ok]).sum(1) if len(x) == len(hiv) else (x[ht[b]] * hb[ok]).sum(1)
    yy, xx = np.mgrid[0:h, 0:w]; F_.update(x=xx / w * mu, y=(h - 1 - yy) / h * mv); rel, dark = relief(F_); rel = np.where(ok, rel, 0); gy, gx = np.gradient(gaussian_filter(rel, .6)); near = ok & np.roll(ok, 1, 0) & np.roll(ok, -1, 0) & np.roll(ok, 1, 1) & np.roll(ok, -1, 1); gx = np.where(near, gx, 0) / (mu / w); gy = np.where(near, -gy, 0) / (mv / h)
    im = np.zeros((h, w, 3)); im[ok] = np.c_[nx / nz - gx[ok], ny / nz - gy[ok], np.ones(len(nx))]; im /= np.maximum(np.linalg.norm(im, axis=2, keepdims=True), 1e-9); im = bleed(im, ok); im /= np.maximum(np.linalg.norm(im, axis=2, keepdims=True), 1e-9)
    cav = np.zeros(len(hiv)); hm = np.linalg.norm(hiv[hs[:, 0]] - hiv[hs[:, 1]], axis=1).mean()
    for it, k in ((6, 1.), (40, 1.)): sm = even(hiv, hs, it); cav += k * np.clip(((sm - hiv) * hn).sum(1) / (hm * it ** .5 * .55), -.35, 1)
    sh = np.zeros((h, w, 1)); sh[ok, 0] = np.clip(1 - .30 * mix(cav[:, None], hiG, ht, b, hb[ok])[:, 0], .35, 1.08) * (.42 + .58 * mix(ao[:, None], hiG, ht, b, hb[ok])[:, 0]) * dark[ok]; sh = bleed(sh, ok)[..., 0]; sh = np.asarray(Image.fromarray((np.clip(sh / 1.08, 0, 1) * 255).astype('uint8')).resize((w // 2, h // 2), Image.LANCZOS)) / 255
    return dict(n=webp(im * .5 + .5, q), s=webp(sh, 78), m=[round(float(mu), 4), round(float(mv), 4)], px=[w, h])
def light(jobs):
    """how open each point is to the sky: rays from Blender, one process per piece"""
    def go(n):
        f = os.path.join(WORK, 'ao_' + n); r = jobs[n]
        if not (ONLY and not any(n.startswith(x) for x in ONLY) and os.path.exists(f + '.npy')): pickle.dump(dict(mode='ao', v=r[0], q=r[1], n=r[2], body=(suitv, suit)), open(f + '.pkl', 'wb')); o = subprocess.run([BLENDER, '-b', '--factory-startup', '-P', os.path.join(HERE_, 'wardrobe_cloth.py'), '--', f + '.pkl', f + '.npy'], capture_output=True, text=True); assert 'cloth done' in o.stdout, o.stdout[-900:] + o.stderr[-900:]
        return n, np.load(f + '.npy')
    with ThreadPoolExecutor(6) as ex: return dict(ex.map(go, jobs))

stitch = lambda d, at, x, w_=.0009: np.exp(-((d - at) / w_) ** 2) * (np.sin(x / .0034 * 2 * np.pi) > -.45)
groove = lambda d, w_: np.exp(-(d / w_) ** 2)
def sewn(F):
    """seams between the panels, and the double row of stitching above a hem"""
    a = F['x'] + F['y']; rel = -.0007 * groove(F['seam'], .0011) + .00035 * (stitch(F['seam'], .0042, a)); hem_ = stitch(F['rim'], .0185, F['x']) + stitch(F['rim'], .0235, F['x']); rel += .00035 * hem_ - .0004 * groove(F['rim'] - .021, .0008); return rel, 1 - .28 * groove(F['seam'], .0013) - .10 * hem_ - .06 * stitch(F['seam'], .0042, a)
def quilted(F):
    d = np.abs(F['row']); t = stitch(d, 0, F['x'], .0008); return -.0010 * groove(d, .0012) + .0004 * t - .0006 * groove(F['seam'], .0012), 1 - .30 * groove(d, .0016) + .12 * t - .25 * groove(F['seam'], .0014)
def tailored(F):
    side = groove(F['side'], .0010); fold = np.exp(-(np.abs(F['crease']) / .0035)) * np.clip((.86 - F['h']) / .15, 0, 1); hem_ = stitch(F['rim'], .030, F['x'], .0007); return -.0006 * groove(F['seam'], .0011) - .0006 * side + .0009 * fold + .0002 * hem_, 1 - .25 * groove(F['seam'], .0013) - .25 * side - .06 * hem_
def tracked(F): side = groove(np.abs(F['side']) - .012, .0009); return -.0006 * groove(F['seam'], .0011) - .0004 * side, 1 - .25 * groove(F['seam'], .0013) - .15 * side
def fields(G, v, extra=()):
    R = region(G); out = dict(rim=reach(v, R['s'], R['rim']), seam=reach(v, R['s'], R['seam'] & ~(R['rim']), .02))
    if 'side' in extra:                                # outer seam and pressed crease, from the leg's own middle line
        z, x = np.zeros(len(v)), np.zeros(len(v))
        for s, sd in (('L', 1), ('R', -1)): m = v[:, 0] * sd > 0; ys = [J[f'{b}.{s}'][0] for b in ('foot', 'lowerleg01', 'upperleg01')]; z[m] = np.interp(v[m, 1], [q[1] for q in ys], [q[2] for q in ys]); x[m] = np.interp(v[m, 1], [q[1] for q in ys], [q[0] for q in ys])
        sd = np.sign(v[:, 0]); out['side'] = np.where((v[:, 0] - x) * sd > .02, v[:, 2] - z, .05); out['crease'] = np.where(np.abs(v[:, 2] - z) > .02, v[:, 0] - x, .05); out['h'] = v[:, 1]
    return out

HI, LOW, TRIMS, NECK = {}, {}, {}, {}
for n, G in OUT.items():
    if n == 'puff':
        P1 = levels(sleeves(TOP, .965), 2)[-1]; low = DONE[n][:len(P1['v'])]; HI[n] = (dict(G, fields=dict(fields(G, G['rest']), row=None)), DONE[n]); LOW[n] = (P1, low, 2); f = quilt(G, G['rest'], region(G), .0575)[2]; HI[n][0]['fields']['row'] = (f - np.round(f / .0575) * .0575)
    else: H_ = finer(dict(G, v=DONE[n])); base0 = {'zip': lambda: sleeves(TOP, .81), 'tee': lambda: sleeves(TOP, .38, 8), 'wind': lambda: sleeves(TOP, .965), 'pants': lambda: LEGS, 'jog': lambda: LEGS}[n](); P1 = levels(base0, 1)[-1]; HI[n] = (dict(H_, fields=fields(H_, H_['v'], ('side',) if n in ('pants', 'jog') else ())), H_['v']); LOW[n] = (P1, even(DONE[n], region(G)['s'], 1)[:len(P1['v'])], 1)
AO = light({n: (DONE[n], G['src'][G['q']], vnorm(DONE[n], G['src'][G['q']])) for n, G in OUT.items() if n != 'puff'} | {'puff': (LOW['puff'][1], LOW['puff'][0]['src'][LOW['puff'][0]['q']], vnorm(LOW['puff'][1], LOW['puff'][0]['src'][LOW['puff'][0]['q']]))})
def spread(x, P): Q_ = dict(P, v=x[:, None].repeat(3, 1)); return finer(Q_, False)['v'][:, 0]        # one level finer
STYLE = dict(puff=(1024, quilted, 80), zip=(768, sewn, 80), tee=(768, sewn, 80), wind=(896, sewn, 80), pants=(768, tailored, 80), jog=(768, tracked, 78)); BAKED = {}
def press(n): P1, low, _ = LOW[n]; G, hv = HI[n]; w, st, q = STYLE[n]; return n, bake(P1, low, G, hv, spread(AO[n], P1 if n == 'puff' else OUT[n]), w, st, q)
with ThreadPoolExecutor(6) as ex: BAKED = dict(ex.map(press, OUT))
print({n: [len(b['n']) // 1024, len(b['s']) // 1024, b['m'], b['px']] for n, b in BAKED.items()})

side_of = lambda L: 'neck' if L['c'][1] > 1.42 and abs(L['c'][0]) < .05 else 'hem' if abs(L['c'][0]) < .05 else 'end'
for n, (P1, low, lvl) in LOW.items():
    T_ = Trim(); k = len(levels(TOP, 1)[-1]['v']); C1 = P1 if lvl == 1 else levels(sleeves(TOP, .965), 1)[-1]; cv = low[:len(C1['v'])]; cs = C1['src'][C1['q']]; R_ = {}; [R_.setdefault(side_of(L), []).append(L) for L in loops(cv, cs, C1['w'])]
    if 'neck' in R_: NECK[n] = [round(float(x), 4) for x in np.polyfit(R_['neck'][0]['p'][:, 2], R_['neck'][0]['p'][:, 1], 1)]       # height of the neckline: slope towards the front, and level
    if n in ('zip', 'wind', 'puff'):
        L = R_['neck'][0]; collar(T_, L, *dict(zip=(.047, .0085), wind=(.052, .013), puff=(.054, .016))[n], part=1 if n == 'puff' else 0, pad=.006 if n == 'puff' else 0); zipper(T_, cv, cs, C1['w'], cv[:, 1].min() if n != 'zip' else L['p'][:, 1].min() - .155, L, C1['v'])
    if n == 'tee': L = R_['neck'][0]; rows = [L['p'] - L['t'] * .004 + L['n'] * .0004, L['p'] + L['n'] * .0014] + [at_gap(L['p'] + (L['t'] * .55 + UPN * .45) * a, g_) for a, g_ in ((.006, .0062), (.012, .0052), (.018, .0042), (.0195, .0026), (.018, .0014))]; T_.grid(rows, L['w'], 0, flip=turn(L))
    if n in ('pants', 'jog'):                          # above the waistband: a close-fitting inner waist, so nothing gapes when the polo rides up in the finish
        L = R_.pop('hem')[0]; bwu = W[np.unique(body_f)]; hs = np.r_[-.004, 0, np.linspace(.012, .085, 6)]; rows = [L['p'] + np.array([0, h, 0]) - L['n'] * .0004 for h in hs[:2]] + [around(at_gap(L['p'] + np.array([0, h, 0]), .003, bt, bvu, bnu), 1, 2) for h in hs[2:]]; k = np.clip(hs / .05, 0, 1); T_.grid(rows, np.stack([L['w'] * (1 - a) + around(bwu[bt.query(r)[1]], 1, 4) * a for r, a in zip(rows, k)]), 1, flip=turn(L))
    for L in R_.get('hem', []): sweep(T_, L, BOUND if n in ('puff', 'wind') else HEMMED, 0 if n in ('puff', 'wind') else 1)
    for L in R_.get('end', []):
        if n == 'jog': cuff(T_, L, .044, .0045)
        elif n == 'wind': cuff(T_, L, .024, .0045)
        elif n == 'zip': cuff(T_, L, .030, .0040, 1)
        elif n == 'puff': sweep(T_, L, BOUND, 0)
        elif L['c'][1] < 1.3 or n == 'tee': sweep(T_, L, HEMMED, 1)
    TRIMS[n] = T_.done(); print(n, 'edges', {k: len(x) for k, x in R_.items()}, 'trim', len(TRIMS[n]['v']))
C1 = levels(sleeves(TOP, .965), 1)[-1]; gone = sleeve_uv(C1, island(C1))[C1['q'][:, 0]]; vest = dict(q=C1['q'][~gone]); cv = LOW['puff'][1].copy(); vs = C1['src'][vest['q']]; T_ = Trim()       # the vest: the jacket's body, its armholes drawn in off the shoulders and bound
PV = LOW['puff'][0]; gv = sleeve_uv(PV, island(PV))[PV['q'][:, 0]]; vq = PV['src'][PV['q'][~gv]]; moved = np.zeros(len(cv), bool)
for L in loops(cv, vq, PV['w']):
    if side_of(L) != 'end': continue
    seeds = np.zeros(len(cv), bool); seeds[L['i']] = True; d_ = reach(cv, vq, seeds, .10); m = (d_ < .0999) & np.isin(np.arange(len(cv)), vq); k_ = cKDTree(L['p']).query(cv[m])[1]; gap0 = np.einsum('ij,ij->i', cv[m] - bvu[bt.query(cv[m])[1]], bnu[bt.query(cv[m])[1]]); go = around(-L['t'], 1, 12); go /= np.linalg.norm(go, axis=1, keepdims=True); q_ = cv[m] + go[k_] * (.032 * (1 - d_[m] / .10) ** 1.2)[:, None]; cv[m] = at_gap(q_, np.clip(gap0, .010, .04), bt, bvu, bnu); moved |= m
s_ = even(cv, vq, 3, .5); cv[moved] = s_[moved]; VEST = (np.where(moved)[0], cv[moved])
for L in loops(cv, vs, C1['w']):
    if side_of(L) == 'end': sweep(T_, L, BOUND, 0)
ARMHOLE = T_.done(); pickle.dump(dict(LOW=LOW, TRIMS=TRIMS, ARMHOLE=ARMHOLE, BAKED=BAKED, HI={k: (v[0]['src'][v[0]['q']], v[1]) for k, v in HI.items()}), open(os.path.join(WORK, 'pieces.pkl'), 'wb'))

# ---------------------------------------------------------------- export
b64 = lambda a, t: base64.b64encode(np.ascontiguousarray(a, t).tobytes()).decode()
def q16(a): m_ = float(np.abs(a).max()) or 1.; return [round(m_, 6), b64(np.round(a / m_ * 32767), '<i2')]
def skin4(w):
    j = np.argsort(-w, 1)[:, :4]; x = np.take_along_axis(w, j, 1); x = x / x.sum(1, keepdims=True) * 255; q = np.floor(x); r = (255 - q.sum(1)).astype(int); o = np.argsort(-(x - q), 1)
    for k in range(4): q[np.arange(len(q)), o[:, k]] += r > k                     # bytes that add up to 255 exactly
    return dict(j=b64(j, 'u1'), w=b64(q, 'u1'))
def cut_(P): return dict(q=b64(P['q'], '<u2'), src=b64(P['src'], '<u2'), uv=b64(np.round(np.clip(P['uv'], 0, 1) * 65535), '<u2'), **skin4(P['w']))
def trim_(t): return dict(p=q16(t['v']), uv=q16(np.c_[t['uv'], t['uv'][:, :1] * 0]), part=b64(t['part'], 'u1'), f=b64(t['f'], '<u2'), **skin4(t['w']))
cuts = dict(top=cut_(TOP), tee=cut_(sleeves(TOP, .38, 8)), legs=cut_(LEGS)); sleeve_quads = sleeve_uv(TOP, island(TOP))[TOP['q'][:, 0]]; cuts['top']['arm'] = b64(sleeve_quads, 'u1')
pieces = {n: dict(cut='tee' if n == 'tee' else 'legs' if n in ('pants', 'jog') else 'top', lvl=lvl, p=q16(low), n=BAKED[n]['n'], s=BAKED[n]['s'], m=BAKED[n]['m'], trim=trim_(TRIMS[n]), **({'neck': NECK[n]} if n in NECK else {})) for n, (P1, low, lvl) in LOW.items()}
out = dict(v=1, bones=order, cuts=cuts, pieces=pieces, armhole=trim_(ARMHOLE), vest=dict(i=b64(VEST[0], '<u2'), p=q16(VEST[1]))); os.makedirs(os.path.dirname(os.path.abspath(DEST)), exist_ok=True); open(DEST + '.new', 'w').write('window.WARDROBE_DATA=' + json.dumps(out, separators=(',', ':')) + ';\n'); os.replace(DEST + '.new', DEST)
import gzip; raw = open(DEST, 'rb').read(); print(DEST, len(raw) // 1024, 'KB,', len(gzip.compress(raw, 6)) // 1024, 'KB compressed', {n: len(json.dumps(p)) // 1024 for n, p in pieces.items()}, {n: len(json.dumps(p)) // 1024 for n, p in cuts.items()})
