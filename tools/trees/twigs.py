"""Leaf clusters as real 3D twigs, about a metre tall: stem along +y from the origin, face towards +z, inside x -.5...5, y 0..1.
   A twig = dict of arrays: v (n x 3), f (triangles), uv, ord (when the leaf falls), hue, mask (1 leaf, 0 wood), n (crown-side normal or None)."""
import numpy as np
norm = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
class Mesh:
    def __init__(s): s.v, s.f, s.uv, s.o, s.h, s.m = [], [], [], [], [], []; s.n = 0
    def add(s, v, f, uv, o, h, m): k = len(v); s.v.append(v); s.f.append(np.asarray(f) + s.n); s.uv.append(uv); s.o.append(np.full(k, o)); s.h.append(np.full(k, h)); s.m.append(np.full(k, m)); s.n += k
    def out(s): c = np.concatenate; return {'v': c(s.v), 'f': c(s.f), 'uv': c(s.uv), 'ord': c(s.o), 'hue': c(s.h), 'mask': c(s.m)}
def tube(M, P, R, sides=5, o=0, h=.5, mask=0, vs=1.):
    P = np.asarray(P, float); T = norm(np.gradient(P, axis=0)); a = np.array([0, 0, 1.]) if abs(T[0][2]) < .9 else np.array([1., 0, 0]); V, U, F = [], [], []; L = 0; pn = None
    for i, (p, t, r) in enumerate(zip(P, T, R)):
        u = norm(np.cross(t, a)); a = norm(np.cross(u, t)); L += 0 if i == 0 else np.linalg.norm(p - P[i - 1])
        for k in range(sides + 1): q = 2 * np.pi * k / sides; V.append(p + (np.cos(q) * u + np.sin(q) * a) * r); U.append([k / sides, L * vs])
        if i:
            for k in range(sides): b = i * (sides + 1) + k; c = b - sides - 1; F += [[c, c + 1, b], [b, c + 1, b + 1]]
    M.add(np.array(V), F, np.array(U), o, h, mask)
def curve(a, d, L, bend, n, rng, wob=.06):  # a shoot: start, direction, length, pull (vector)
    P = [np.array(a, float)]; d = norm(np.array(d, float))
    for _ in range(n): d = norm(d + np.array(bend) / n + rng.normal(0, wob, 3)); P.append(P[-1] + d * L / n)
    return np.array(P)
def basis(y, z): y = norm(y); x = norm(np.cross(y, z)); return np.stack([x, y, np.cross(x, y)], 1)
def broad(seed, leaves, ll=.145, shoots=8, gap=.062, spread=.95, tilt=.55, droop=.35, curl=.25, petiole=.12, long=.34):
    """leaves: list of dicts {v: flat leaf vertices (x, y), f, uv}. ll: leaf length"""
    rng = np.random.default_rng(seed); M = Mesh(); main = curve([0, 0, 0], [0, 1, 0], .80, [rng.normal(0, .12), 0, .05], 10, rng, .035); tube(M, main, np.linspace(.011, .004, 11), 5); axes = [(main, .20)]
    for i in range(shoots):
        t = .10 + .80 * (i + rng.random() * .5) / shoots; k = int(t * 10); s = 1 if i % 2 else -1; e = np.array([s * spread, .75 + .3 * t, rng.normal(0, .35)]); L = long * (1.15 - .75 * abs(t - .38) * 1.4) * rng.uniform(.8, 1.15); c = curve(main[k], e, L, [0, .35, -.1], 6, rng); tube(M, c, np.linspace(.0055, .0025, 7), 4); axes.append((c, .16))
        if L > .2:
            for q in (-1, 1): c2 = curve(c[3], norm(c[4] - c[3]) + np.array([q * .6 * (c[4] - c[3])[1] / L * 4, -q * .6 * (c[4] - c[3])[0] / L * 4, rng.normal(0, .3)]), L * .5, [0, .2, -.1], 4, rng); tube(M, c2, np.linspace(.0035, .002, 5), 3); axes.append((c2, .1))
    for c, t0 in axes:
        seg = np.linalg.norm(np.diff(c, axis=0), axis=1); cum = np.concatenate([[0], np.cumsum(seg)]); L = cum[-1]; n = max(3, int(L / gap)); sd = 1 if rng.random() < .5 else -1
        for i in range(n + 1):
            last = i == n; u = L * (t0 + (1 - t0) * i / n); j = min(len(seg) - 1, np.searchsorted(cum, u) - 1); j = max(j, 0); p = c[j] + (c[j + 1] - c[j]) * (u - cum[j]) / seg[j]; ax = norm(c[j + 1] - c[j]); side = norm(np.cross(ax, [0, 0, 1])); sd = -sd
            d = ax if last else norm(ax * rng.uniform(.35, .9) + side * sd * rng.uniform(.7, 1.) + np.array([0, 0, rng.normal(.05, .28)])); face = norm(np.array([0, .25, 1]) + rng.normal(0, tilt, 3)); B = basis(d, face); q = leaves[rng.integers(len(leaves))]; s = ll * rng.uniform(.68, 1.18) * (1 - .12 * last)
            x, y = q['v'][:, 0], q['v'][:, 1]; fold = rng.uniform(.10, .45); dr = droop * rng.uniform(.3, 1.6); cu = curl * rng.normal(0, 1); z = fold * np.abs(x) - dr * y * y * .6 + cu * x * y; st = p + d * s * petiole; W = st + (np.stack([x, y * (1 - .15 * dr * y), z], 1) * s) @ B.T; o = rng.random(); hue = rng.random()
            tube(M, np.array([p, st]), [.0014, .0012], 3, o, hue, 1); M.add(W, q['f'], q['uv'], o, hue, 1)
    return M.out()
def needles(seed, L=.17, shoots=7, count=2300, width=.0042, spread=.95, tuft=.55, bend=.45, stiff=.5, long=.42):
    """a pine branch end: needles in bundles standing off the last part of every shoot"""
    rng = np.random.default_rng(seed); M = Mesh(); main = curve([0, 0, 0], [0, 1, 0], .74, [rng.normal(0, .15), .1, .1], 10, rng, .04); tube(M, main, np.linspace(.013, .006, 11), 6); ax = [main[4:]]
    for i in range(shoots):
        t = .12 + .72 * (i + rng.random() * .4) / shoots; k = int(t * 10); a = i * 2.4 + rng.random(); e = np.array([np.cos(a) * spread, .85, np.sin(a) * spread * .7]); c = curve(main[k], e, long * (1.1 - .7 * t) * rng.uniform(.8, 1.2), [0, .9 * bend, 0], 7, rng); tube(M, c, np.linspace(.007, .004, 8), 5); ax.append(c[int(7 * (1 - tuft)):])
    W = [np.linalg.norm(np.diff(c, axis=0), axis=1).sum() + .04 for c in ax]; W = np.array(W) / sum(W); V, F, U, O, H = [], [], [], [], []; n = 0
    for c, w in zip(ax, W):
        o0 = rng.random()
        for _ in range(int(count * w)):
            u = 1 - rng.random() ** 1.3; u *= len(c) - 1; j = min(int(u), len(c) - 2); p = c[j] + (c[j + 1] - c[j]) * (u - j); t = norm(c[j + 1] - c[j]); g = rng.normal(0, 1, 3); g = norm(g - (g @ t) * t); f = rng.uniform(.45, 1.1) * (1 - .3 * u / (len(c) - 1)); d = norm(t * stiff * 1.6 + g * f); l = L * rng.uniform(.72, 1.12); s = norm(np.cross(d, rng.normal(0, 1, 3))) * width * .5; dr = np.array([0, -1, 0]) * l * rng.uniform(.02, .22)
            a, b, e = p, p + d * l * .55 + dr * .25, p + d * l + dr; V += [a - s, a + s, b - s, b + s, e]; F += [[n, n + 1, n + 2], [n + 1, n + 3, n + 2], [n + 2, n + 3, n + 4]]; U += [[.5, .5]] * 5; O += [o0] * 5; H += [rng.random()] * 5; n += 5
    M.v.append(np.array(V)); M.f.append(np.array(F) + M.n); M.uv.append(np.array(U)); M.o.append(np.array(O)); M.h.append(np.array(H)); M.m.append(np.ones(n)); M.n += n; return M.out()
def spray(seed, levels=(12, 9, 7), r=.0062, spread=.80, plume=.65):
    """Monterey cypress: branchlets divided three times into cords of scale leaves"""
    rng = np.random.default_rng(seed); M = Mesh()
    def go(a, d, L, lv, o, h):
        leafy = lv >= 2; c = curve(a, d, L, [0, .35, .06], 5 if lv < 3 else 3, rng, .05 if lv < 3 else .08); n = len(c); tube(M, c, np.linspace(r * (2.2, 1.35, 1.15, 1.0)[lv], r * (.7, .8, .8, .55)[lv], n), 5 if lv < 2 else 4, o, h, 1 if leafy else 0)
        if lv == len(levels): return
        for i in range(levels[lv]):
            t = (.12 if lv else .10) + .88 * (i + rng.random() * .6) / levels[lv]; k = min(n - 2, int(t * (n - 1))); p = c[k] + (c[k + 1] - c[k]) * (t * (n - 1) - k); T = norm(c[k + 1] - c[k]); g = rng.normal(0, 1, 3) * [1, 1, plume]; g = norm(g - (g @ T) * T); s = 1 if i % 2 else -1; sd = norm(np.cross(T, [0, 0, 1])) * s; q = norm(T * .95 + (sd * .75 + g * .45) * spread); go(p, q, L * (.52, .46, .40)[lv] * (1.12 - .75 * t) * rng.uniform(.75, 1.2), lv + 1, rng.random() if lv == 0 else o, rng.random() if lv < 2 else h)
    go([0, 0, 0], [0, 1, 0], .86, 0, .5, .5); return M.out()

def blades(M, P, D, L, w, rng, droop=.3, fold=.0, seg=3, hue=None, o=None):
    """flat pointed leaflets: start points, directions, lengths, half widths"""
    V, F, O, H = [], [], [], []; n = 0
    for p, d, l, wd in zip(P, D, L, w):
        d = norm(np.asarray(d, float)); s = np.cross(d, [0, 0, 1.]); s = norm(s + rng.normal(0, .25, 3)); h = rng.random() if hue is None else hue; oo = rng.random() if o is None else o
        for i in range(seg + 1): t = i / seg; k = wd * (1 if 0 < i < seg else .55 if i == 0 else .06); c = p + d * l * t + np.array([0, -1, -.25]) * l * droop * t * t; V += [c - s * k, c + s * k]; O += [oo] * 2; H += [h] * 2
        for i in range(seg): b = n + i * 2; F += [[b, b + 1, b + 2], [b + 1, b + 3, b + 2]]
        n += 2 * seg + 2
    M.add(np.array(V), F, np.full((n, 2), .5), 0, 0, 1); M.o[-1] = np.array(O); M.h[-1] = np.array(H)
def frond(seed, part, pairs=17, L=.47, dead=False):
    """a third of a palm frond: rib along +y with leaflets that lean forward and hang a little. part 0 foot, 1 middle, 2 tip"""
    rng = np.random.default_rng(seed); M = Mesh(); top = 1.0 if part < 2 else .80; tube(M, [[0, 0, 0], [0, top / 2, .004], [0, top, 0]], [(.022, .014, .009)[part], (.018, .011, .006)[part], (.014, .009, .003)[part]], 5, .5, .5, 1); P, D, Q, W = [], [], [], []
    for i in range(pairs):
        t = (i + .5) / pairs
        if part == 0 and t < .28: continue
        for s in (-1, 1): y = top * (t + rng.normal(0, .006)); k = min(1, (t - .15) * 2) if part == 0 else 1 if part == 1 else 1 - .55 * t; P.append([0, y, 0]); D.append([s * rng.uniform(.75, .95), .52 + (.5 * t if part == 2 else 0), rng.uniform(-.55, .10)]); Q.append(L * k * rng.uniform(.88, 1.1)); W.append(.0150)
    blades(M, P, D, Q, W, rng, .62); t = M.out()
    if dead: t['mask'][:] = 0  # dry fronds take the trunk's colour
    return t
def fan(seed, n=26, L=.52):
    """saw palmetto: a stalk and a fan of stiff blades"""
    rng = np.random.default_rng(seed); M = Mesh(); tube(M, [[0, 0, 0], [0, .22, .01], [0, .46, 0]], [.010, .008, .007], 4, .5, .5, 1); a = np.linspace(-1.9, 1.9, n) + rng.normal(0, .03, n); blades(M, [[0, .46, 0]] * n, [[np.sin(q), np.cos(q), rng.uniform(-.05, .35)] for q in a], L * (1 - .22 * np.abs(a) / 1.9) * rng.uniform(.9, 1.06, n), [.017] * n, rng, .10); return M.out()
def moss(seed, strands=46):
    """Spanish moss: grey strands hanging along +y. Counts as wood, so it keeps the bark's grey"""
    rng = np.random.default_rng(seed); M = Mesh()
    for _ in range(strands): x, z = rng.normal(0, .10, 2); l = rng.uniform(.35, .98) * np.exp(-(x / .2) ** 2 * .7); c = curve([x, 0, z], [rng.normal(0, .15), 1, rng.normal(0, .15)], l, [-x * 1.5, .5, -z], 9, rng, .20); tube(M, c, np.linspace(.0065, .003, 10), 3, .5, .5, 0)
    return M.out()
