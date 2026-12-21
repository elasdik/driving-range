"""Tree skeletons (numpy only): limbs that grow towards the light inside a crown outline (space colonisation), or whorls along a leader for pines.
   A tree = {'branches': [(points n x 3, radii n)], 'anchors': {pos, dir, nrm, size, var, rank, order, ao, bent}, 'h': metres}. y is up here; the builder turns it for Blender."""
import numpy as np
norm = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def noise3(p, seed, f):  # smooth value noise 0..1
    r = np.random.default_rng(seed).random((16, 16, 16)); q = p * f + 100; i = np.floor(q).astype(int); t = q - i; t = t * t * (3 - 2 * t); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): o = o + r[(i[..., 0] + a) % 16, (i[..., 1] + b) % 16, (i[..., 2] + c) % 16] * abs(1 - a - t[..., 0]) * abs(1 - b - t[..., 1]) * abs(1 - c - t[..., 2])
    return o
def colonise(att, trunk, step, infl, kill, up=.15, keep=.35, iters=220, rng=None, side=(0, 0, 0)):
    pos = [np.array(p, float) for p in trunk]; par = [i - 1 for i in range(len(trunk))]; dirs = [norm(trunk[min(i + 1, len(trunk) - 1)] - trunk[max(i - 1, 0)]) for i in range(len(trunk))]
    A = att.copy(); best = np.full(len(A), 1e9); kids = {}; who = np.full(len(A), -1); done = 0
    for _ in range(iters):
        N = np.array(pos[done:]); d = np.linalg.norm(A[:, None] - N[None], axis=2); k = d.argmin(1); m = d[np.arange(len(A)), k]; b = m < best; best[b] = m[b]; who[b] = k[b] + done; done = len(pos)
        live = best > kill; A, best, who = A[live], best[live], who[live]
        if not len(A): break
        near = best < infl
        if not near.any(): near = best <= best.min() + step
        P = np.array(pos); s = np.zeros_like(P); np.add.at(s, who[near], norm(A[near] - P[who[near]])); ids = np.unique(who[near]); new = 0
        for i in ids:
            v = norm(s[i]) + np.array([0, up, 0]) + keep * dirs[i] + np.array(side) + rng.normal(0, .09, 3); v = norm(v); q = pos[i] + v * step
            if any(np.linalg.norm(pos[c] - q) < step * .35 for c in kids.get(i, ())): continue
            kids.setdefault(i, []).append(len(pos)); pos.append(q); par.append(i); dirs.append(v); new += 1
        if not new: break
    return np.array(pos), np.array(par), np.array(dirs)
def skeleton(pos, par, trunk_r, e=2.35, tip=.010):
    n = len(pos); kids = [[] for _ in range(n)]
    for i in range(1, n): kids[par[i]].append(i)
    r = np.zeros(n)
    for i in range(n - 1, -1, -1): r[i] = (sum(r[c] ** e for c in kids[i]) + (tip * .35) ** e) ** (1 / e) if kids[i] else tip
    k = trunk_r / r[0]; r = tip + (r - tip) * (trunk_r - tip) / max(r[0] - tip, 1e-6); br = []; stack = [(0, None)]
    while stack:
        i, src = stack.pop(); pts = [] if src is None else [src]
        while True:
            pts.append(i); c = kids[i]
            if not c: break
            c = sorted(c, key=lambda q: -r[q]); stack.extend((q, i) for q in c[1:]); i = c[0]
        if len(pts) < 2: continue
        P = pos[pts].copy(); R = r[pts].copy();
        if src is not None: R[0] = min(R[0], R[1] * 1.25)
        for _ in range(2): P[1:-1] = .5 * P[1:-1] + .25 * (P[:-2] + P[2:]); R[1:-1] = .5 * R[1:-1] + .25 * (R[:-2] + R[2:])
        if src is None: R *= 1 + .75 * np.exp(-P[:, 1] / (trunk_r * 2.2)); P[0, 1] -= .3  # the foot spreads into the ground
        br.append((P, R))
    return br, r, kids
def thin(P, R, tol):  # drop points a straight line explains
    keep = [0]; i = 0; n = len(P)
    while i < n - 1:
        j = min(n - 1, i + 6)
        while j > i + 1:
            t = np.linspace(0, 1, j - i + 1)[:, None]; L = P[i] * (1 - t) + P[j] * t
            if np.abs(L - P[i:j + 1]).max() < tol + R[i] * .12: break
            j -= 1
        keep.append(j); i = j
    return P[keep], R[keep]
def occlusion(p, size, tau=.42, nd=56):
    """share of the sky each leaf cluster sees through all the others, and the average direction it is open to"""
    k = np.arange(nd) + .5; y = 1 - 2 * k / nd; a = np.pi * (1 + 5 ** .5) * k; q = np.sqrt(1 - y * y); D = np.stack([np.cos(a) * q, y, np.sin(a) * q], 1); w = np.where(y > 0, .55 + .45 * y, .30 + .12 * y)
    n = len(p); ao = np.zeros(n); bent = np.zeros((n, 3)); rho = size * .5
    for s in range(0, n, 200):
        v = p[None] - p[s:s + 200, None]; d2 = (v ** 2).sum(2)
        for j in range(nd):
            t = v @ D[j]; perp = d2 - t * t; f = np.where(t > rho * .4, np.exp(-perp / (rho ** 2) * 1.3), 0) * tau; V = np.exp(-f.sum(1)); ao[s:s + 200] += V * w[j]; bent[s:s + 200] += (V * w[j])[:, None] * D[j]
    return ao / w.sum(), norm(bent)
def finish(br, anchors, h, seed, nvar=3, size=1.0, jitter=.22, face_up=.45):
    rng = np.random.default_rng(seed + 99); pos, d = anchors; n = len(pos); perm = rng.permutation(n); pos, d = pos[perm], norm(d[perm])
    c = np.array([0, pos[:, 1].mean(), 0]); out = norm((pos - c) * [1, .7, 1]); nr = out * .55 + np.array([0, face_up, 0]) + rng.normal(0, .42, (n, 3)); nr = norm(nr - (nr * d).sum(1, keepdims=True) * d)
    sz = size * (1 + rng.uniform(-jitter, jitter, n)); ao, bent = occlusion(pos + d * sz[:, None] * .35, sz); hh = (pos[:, 1] - pos[:, 1].min()) / np.ptp(pos[:, 1]); rad = np.hypot(pos[:, 0], pos[:, 2]); o = .55 * rng.random(n) + .25 * hh + .25 * rad / rad.max(); order = o.argsort().argsort() / n
    return {'h': h, 'branches': br, 'anchors': {'pos': pos, 'dir': d, 'nrm': nr, 'size': sz, 'var': rng.integers(0, nvar, n), 'order': order, 'ao': ao, 'bent': bent}}
def tips(pos, par, dirs, kids, r, rmax, n, rng, spread=.25, c=None, outward=.5, up=.25):
    """where leaf clusters sit: every twig end, and along the thin wood until there are n"""
    leafy = np.array([i for i in range(len(pos)) if r[i] < rmax and i > 3]); ends = np.array([i for i in leafy if not kids[i]]); rest = np.setdiff1d(leafy, ends); rng.shuffle(rest); ids = np.concatenate([ends, rest])[:n]; more = rng.choice(leafy, max(0, n - len(ids))); ids = np.concatenate([ids, more]).astype(int)
    p = pos[ids] + rng.normal(0, spread * .5, (len(ids), 3)); o = norm((pos[ids] - (c if c is not None else np.array([0, pos[ids][:, 1].mean(), 0]))) * [1, .6, 1]); return p, norm(dirs[ids] * .7 + o * outward + np.array([0, up, 0]) + rng.normal(0, .38, (len(ids), 3)))

def crown_points(n, h, R, base, wide, low, seed, lobes=.38, f=.33, shell=.55):
    """points in the crown the ball meets (js/obstacles.js crown()), clumped so the outline has lobes and gaps"""
    rng = np.random.default_rng(seed); o = []
    while len(o) < n:
        t = rng.random(n * 4); r = np.where(t < wide, low + (1 - low) * np.sin(np.minimum(t / wide, 1) * np.pi / 2), np.sqrt(np.maximum(0, 1 - ((t - wide) / (1 - wide)) ** 2))); a = rng.random(n * 4) * 6.2832; q = rng.random(n * 4) ** shell; keep = rng.random(n * 4) < r * r
        p = np.stack([np.cos(a) * r * q * R, (base + (1 - base) * t) * h, np.sin(a) * r * q * R], 1)[keep]; g = noise3(p, seed, f * 20 / h); p = p[g > lobes]; o += list(p)
    return np.array(o[:n])
def broadleaf(seed, h, w, base=.25, wide=.5, low=.7, n=1500, size=1.2, trunk=.018, lean=.02, fork=1, lobes=.40, natt=2600, up=.12, face_up=.45, nvar=3):
    """w: crown width as a share of the height"""
    rng = np.random.default_rng(seed); R = w * h / 2; s = h / 46; top = h * (base + .30 * (1 - base)); m = int(top / s); y = np.linspace(0, top, m); az = rng.random() * 6.28; wob = np.cumsum(rng.normal(0, .010, (m, 2)), 0) * h * .12
    tr = np.stack([np.cos(az) * lean * h * (y / h) ** 1.5 + wob[:, 0], y, np.sin(az) * lean * h * (y / h) ** 1.5 + wob[:, 1]], 1); tr -= tr[0]
    att = crown_points(natt, h * .97, R * .93, base, wide, low, seed, lobes); pos, par, dirs = colonise(att, tr, s, h * .22, s * 1.75, up=up, rng=rng); br, r, kids = skeleton(pos, par, trunk * h)
    return finish(br, tips(pos, par, dirs, kids, r, .012 + trunk * h * .10, n, rng), h, seed, nvar, size, face_up=face_up)
def bent_limb(a, d, L, n, rng, rise=0., wob=.05):
    P = [np.array(a, float)]; d = norm(np.array(d, float))
    for i in range(n): d = norm(d + np.array([0, rise / n, 0]) + rng.normal(0, wob, 3)); P.append(P[-1] + d * L / n)
    return np.array(P)
def pine(seed, h, w, base=.5, n1=40, gap=.55, size=1.0, n=1150, trunk=.0135, peak=.28, flat=0., elev=(-.10, .85), rise=.35, stubs=6, sec=.36, sway=.012, round_=.62, up=.55, nvar=3):
    """leader with limbs all the way round, side shoots on the limbs, needles at the ends. peak: where in the crown it is widest, flat: how level the top is"""
    rng = np.random.default_rng(seed); R = w * h / 2; m = 16; wob = np.cumsum(rng.normal(0, sway, (m + 1, 2)), 0) * h * .25; y = np.linspace(0, h * .97, m + 1); tr = np.stack([wob[:, 0], y, wob[:, 1]], 1); tr -= tr[0]; tr[:, 1] = y; rt = trunk * h * (1 - .93 * (y / y[-1]) ** 1.15) + .012; rt = rt * (1 + .7 * np.exp(-y / (trunk * h * 2.2))); tr0 = tr.copy(); tr0[0, 1] -= .3
    at = lambda q: np.array([np.interp(q * h, y, tr[:, k]) for k in range(3)]); br = [(tr0, rt)]; P, D = [], []
    for i in range(n1):
        t = (i + rng.random() * 1.6) / n1; t = min(t, 1); q = base + (.955 - base) * t; a = i * 2.39996 + rng.normal(0, .35); prof = np.interp(t, [0, peak, peak + (1 - peak) * .55, 1], [round_, 1, .82 + .15 * flat, .22 + .6 * flat]); L = R * prof * rng.uniform(.68, 1.08); e = elev[0] + (elev[1] - elev[0]) * t ** 1.6 + rng.normal(0, .10); o = at(q); c = bent_limb(o, [np.cos(a) * np.cos(e), np.sin(e), np.sin(a) * np.cos(e)], L, 9, rng, rise, .055); r0 = np.interp(q * h, y, rt) * .42 + .006; r0 = min(r0, .012 + L * .016); br.append((c, np.linspace(r0, .010, 10))); P.append(c[-1]); D.append(c[-1] - c[-2]); k = 0; u = .26
        while u < .97:
            j = min(int(u * 9), 8); p = c[j] + (c[j + 1] - c[j]) * (u * 9 - j); T = norm(c[j + 1] - c[j]); sd = norm(np.cross(T, [0, 1, 0])) * (1 if k % 2 else -1); d = norm(T * .75 + sd * .85 + np.array([0, .22, 0]) + rng.normal(0, .16, 3)); l = max(.45, L * sec * (1.1 - .75 * u)) * rng.uniform(.7, 1.15); s = bent_limb(p, d, l, 5, rng, rise * 1.2, .07); br.append((s, np.linspace(.016, .008, 6))); P.append(s[-1]); D.append(s[-1] - s[-2])
            for z in np.arange(.42, l, .42): f = z / l * 5; j2 = min(int(f), 4); pp = s[j2] + (s[j2 + 1] - s[j2]) * (f - j2); T2 = norm(s[j2 + 1] - s[j2]); P.append(pp); D.append(T2 * .7 + norm(np.cross(T2, [0, 1, 0])) * rng.choice([-1, 1]) * .8 + np.array([0, .3, 0]))
            u += gap / L * rng.uniform(.75, 1.3); k += 1
    for i in range(stubs): q = rng.uniform(base * .62, base); a = rng.random() * 6.28; c = bent_limb(at(q), [np.cos(a), rng.uniform(-.35, .15), np.sin(a)], rng.uniform(.5, .22 * R + .8), 4, rng, 0, .12); br.append((c, np.linspace(.022, .006, 5)))
    P, D = np.array(P), norm(np.array(D)); ids = rng.permutation(len(P)); ids = ids[:n] if len(P) >= n else np.concatenate([ids, rng.choice(len(P), n - len(P))]); p = P[ids] + rng.normal(0, .07, (len(ids), 3)); d = norm(D[ids] + np.array([0, up * .5, 0]) + rng.normal(0, .22, (len(ids), 3)))
    p = np.concatenate([p, tr[-1:]]); d = np.concatenate([d, [[0, 1, 0]]]); return finish(br, (p - d * size * .45, d), h, seed, nvar, size, .16, .25)
def plates(seed, h, w, n=8, lean=(.10, 0), n_cards=1900, size=.95, trunk=.024, low=.52, thick=.055, plate=.24, natt=2600, up=.03, fork=.24, side=(.05, 0, 0), nvar=3, tall=0.):
    """Monterey cypress: limbs that rise from a low fork and flatten into tables of foliage streaming away from the sea wind (+x)"""
    rng = np.random.default_rng(seed); R = w * h / 2; s = h / 44; m = max(4, int(fork * h / s)); y = np.linspace(0, fork * h, m); tr = np.stack([lean[0] * h * (y / (fork * h)) ** 1.4 * .6, y, lean[1] * h * (y / (fork * h)) * .6], 1); C = []
    for i in range(n):
        t = (i + .5) / n; a = i * 2.39996 + rng.random() * .9; rr = R * (1 - .72 * t ** 1.8) * rng.uniform(.45, .80) * (0 if i == n - 1 else 1); pr = plate * w * h * rng.uniform(.8, 1.2) * (1 - .15 * t); C.append((np.array([np.cos(a) * rr + lean[0] * h * (.6 + 1.1 * t), h * (low + (.93 - low) * t ** .85) + rng.normal(0, .012 * h), np.sin(a) * rr * .85 + lean[1] * h]), pr, h * thick * rng.uniform(.8, 1.3) * (1 + tall)))
    att = []; W_ = np.array([c[1] ** 2 for c in C]); W_ /= W_.sum()
    for (c, r, th), k in zip(C, W_):
        q = rng.normal(0, 1, (int(natt * k) + 8, 3)); q = norm(q) * rng.random((len(q), 1)) ** .4; q[:, 1] = np.abs(q[:, 1]) * 1.35 - .35; q[:, 1] -= .5 * (q[:, 0] ** 2 + q[:, 2] ** 2); att.append(c + q * [r * 1.15, th * 1.5, r])
    pos, par, dirs = colonise(np.concatenate(att), tr, s, h * .30, s * 1.7, up=up, rng=rng, side=side); br, r, kids = skeleton(pos, par, trunk * h, tip=.012); an = tips(pos, par, dirs, kids, r, .014 + trunk * h * .09, n_cards, rng, .30, None, .35, .42); return finish(br, an, h, seed, nvar, size, .24, .62)

def shrub(seed, h, w, n=420, size=.62, low=.55, lobes=.40, natt=900, face_up=.5, nvar=3, trunk=.012):
    """many stems from the ground under a dome of leaves"""
    rng = np.random.default_rng(seed); R = w * h / 2; att = crown_points(natt, h * .93, R * .9, .06, .35, low, seed, lobes, 6 / 20, .6); att[:, 1] *= 1 - .35 * (np.hypot(att[:, 0], att[:, 2]) / R) ** 2; s = h / 16; tr = np.array([[0, 0, 0], [0, s * .6, 0]], float); pos, par, dirs = colonise(att, tr, s, max(h, R) * .8, s * 1.4, up=.12, rng=rng); br, r, kids = skeleton(pos, par, trunk * h, tip=.006); return finish(br, tips(pos, par, dirs, kids, r, 9, n, rng, .10, np.array([0, 0, 0]), .7, .3), h, seed, nvar, size, face_up=face_up)
def with_moss(t, var, seed, n=130, size=1.5):
    rng = np.random.default_rng(seed); a = t['anchors']; low = np.argsort(a['pos'][:, 1] - .25 * np.hypot(a['pos'][:, 0], a['pos'][:, 2]))[:int(len(a['pos']) * .55)]; i = rng.choice(low, n, False); N = len(a['pos']); at = np.sort(rng.integers(0, N, n)); new = dict(pos=a['pos'][i] - [0, .1, 0], dir=norm(np.array([0, -1, 0]) + rng.normal(0, .06, (n, 3))), nrm=norm(rng.normal(0, 1, (n, 3)) * [1, .1, 1]), size=size * rng.uniform(.5, 1.15, n), var=np.full(n, var), order=np.zeros(n), ao=np.clip(a['ao'][i] * 1.1, 0, 1), bent=a['bent'][i]); t['anchors'] = {k: np.insert(a[k], at, new[k], 0) for k in a}; return t
def palm(seed, h, fronds=26, L=2.9, trunk=.0165):
    """ringed trunk with a slight lean and arching fronds, each three cards long: foot, middle, tip"""
    rng = np.random.default_rng(seed); top = h - 1.35; y = np.linspace(0, top, 9); az = rng.random() * 6.28; le = .035 * h; tr = np.stack([np.cos(az) * le * (y / h) ** 2, y, np.sin(az) * le * (y / h) ** 2], 1); rt = trunk * h * (1 - .22 * y / top + .05 * np.sin(y * 1.3)) * (1 + .45 * np.exp(-y / .45)); rt[-1] *= 1.15; tr[0, 1] -= .3; P, D, N, S, V = [], [], [], [], []; c0 = tr[-1]
    for i in range(fronds):
        t = i / (fronds - 1); a = i * 2.39996 + rng.normal(0, .15); e = 1.30 - 1.60 * t + rng.normal(0, .07); d = np.array([np.cos(a) * np.cos(e), np.sin(e), np.sin(a) * np.cos(e)]); p = c0 + np.array([0, .05, 0]) + d * .10; l = L * rng.uniform(.9, 1.08) / 3; bend = .52 + .26 * rng.random()
        for k in range(3): up = np.array([0, 1, 0]); n = norm(up - d * d[1]); P.append(p); D.append(d); N.append(n); S.append(l * 1.0); V.append(k); p = p + d * l * .97; d = norm(d + np.array([0, -bend * (1 + .5 * k), 0]))
    for i in range(9):  # last year's fronds hang down round the trunk
        a = i * .698 + rng.normal(0, .2); d = norm(np.array([np.cos(a) * .42, -1, np.sin(a) * .42])); p = c0 + np.array([np.cos(a), -.5, np.sin(a)]) * .12; l = L * rng.uniform(.55, .8) / 2
        for k in range(2): P.append(p); D.append(d); N.append(norm(np.array([np.cos(a), .4, np.sin(a)]))); S.append(l); V.append(3); p = p + d * l * .9; d = norm(d + np.array([-.12 * np.cos(a), 0, -.12 * np.sin(a)]))
    P, D, N, S = map(np.array, (P, D, N, S)); ao, bent = occlusion(P + D * S[:, None] * .5, S * .8, .25); n = len(P); return {'h': h, 'branches': [(tr, rt)], 'anchors': dict(pos=P, dir=norm(D), nrm=N, size=S, var=np.array(V), order=np.zeros(n), ao=ao, bent=norm(bent + [0, .6, 0]))}
