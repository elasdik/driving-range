"""Builds js/data/matt.js: a skinned, dressed 3D golfer from MakeHuman CC0 data.

usage: python build_character.py <makehuman_repo> <makehuman_system_assets> <out.js>
No photograph is used here: the likeness comes from parametric age / build / face morphs.
"""
import sys, os, io, json, base64
from collections import defaultdict
import numpy as np
from PIL import Image, ImageFilter, ImageOps

MH, SYS, OUT = sys.argv[1:4]
DATA = os.path.join(MH, 'makehuman', 'data')
TG = os.path.join(DATA, 'targets')

# ---------------------------------------------------------------- base mesh
def load_obj(path):
    v, vt, f, ft, g = [], [], [], [], []
    group = ''
    for line in open(path, encoding='utf8'):
        p = line.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': group = p[1]
        elif p[0] == 'f':
            c = [q.split('/') for q in p[1:]]
            a = [int(q[0]) - 1 for q in c]; b = [int(q[1]) - 1 if len(q) > 1 and q[1] else 0 for q in c]
            for i in range(1, len(a) - 1):
                f.append([a[0], a[i], a[i + 1]]); ft.append([b[0], b[i], b[i + 1]]); g.append(group)
    return np.array(v), np.array(vt) if vt else np.zeros((1, 2)), np.array(f), np.array(ft), np.array(g)

base, buv, bf, bft, bg = load_obj(os.path.join(DATA, '3dobjs', 'base.obj'))

def target(name):
    d = np.zeros_like(base)
    for line in open(os.path.join(TG, name + '.target'), encoding='utf8'):
        p = line.split()
        if len(p) == 4 and not p[0].startswith('#'): d[int(p[0])] = [float(x) for x in p[1:]]
    return d

AGE, HEAVY, TALL = 0.82, 0.42, 0.36          # old vs young, heavy vs average, tall vs average
for age, wa in (('old', AGE), ('young', 1 - AGE)):
    base += wa * target(f'macrodetails/caucasian-male-{age}')
    for wt, ww in (('maxweight', HEAVY), ('averageweight', 1 - HEAVY)):
        base += wa * ww * target(f'macrodetails/universal-male-{age}-averagemuscle-{wt}')
        base += wa * ww * TALL * target(f'macrodetails/height/male-{age}-averagemuscle-{wt}-maxheight')
EX = 'expression/units/caucasian/'
FACE = {  # long oval head, high forehead, full cheeks, broad nose and chin, kind brow
    'head/head-oval': .45, 'head/head-fat-incr': .42, 'head/head-age-incr': .75, 'head/head-scale-vert-decr': .25, 'head/head-scale-horiz-incr': .15,
    'forehead/forehead-scale-vert-decr': .15, 'forehead/forehead-trans-backward': .15,
    'cheek/l-cheek-volume-incr': .55, 'cheek/r-cheek-volume-incr': .55, 'cheek/l-cheek-bones-incr': .25, 'cheek/r-cheek-bones-incr': .25,
    'chin/chin-width-incr': .30, 'chin/chin-height-incr': .15, 'chin/chin-prominent-incr': .10,
    'nose/nose-scale-horiz-incr': .35, 'nose/nose-point-width-incr': .55, 'nose/nose-volume-incr': .35, 'nose/nose-point-down': .15,
    'ears/l-ear-scale-incr': .4, 'ears/r-ear-scale-incr': .4, 'ears/l-ear-lobe-incr': .4, 'ears/r-ear-lobe-incr': .4,
    'neck/neck-double-incr': .55, 'mouth/mouth-scale-horiz-incr': .40, 'mouth/mouth-upperlip-height-decr': .3, 'mouth/mouth-angles-up': .3,
    'eyebrows/eyebrows-angle-up': .7, 'eyebrows/eyebrows-trans-up': .25,
    'eyes/l-eye-bag-incr': .35, 'eyes/r-eye-bag-incr': .35, 'eyes/l-eye-scale-decr': .15, 'eyes/r-eye-scale-decr': .15,
    'stomach/stomach-pregnant-incr': .10,
    EX + 'eyebrows-left-inner-up': .45, EX + 'eyebrows-right-inner-up': .45, EX + 'eyebrows-left-extern-up': .5, EX + 'eyebrows-right-extern-up': .5,
}
for k, w in FACE.items(): base += w * target(k)
smile = sum(w * target(EX + k) for k, w in {'mouth-corner-puller': 1.5, 'mouth-parling': .62, 'mouth-retraction': .45, 'mouth-elevation': .8, 'eye-left-slit': .45, 'eye-right-slit': .45}.items())
blink = target(EX + 'eye-left-closure') + target(EX + 'eye-right-closure')

# ---------------------------------------------------------------- skeleton
rig = json.load(open(os.path.join(DATA, 'rigs', 'default.mhskel'), encoding='utf8'))
jp = lambda n: base[rig['joints'][n]].mean(0)
KEEP = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head', 'jaw', 'eye.L', 'eye.R']
for s in 'LR':
    KEEP += [f'{b}.{s}' for b in ('clavicle', 'shoulder01', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist')]
    KEEP += [f'finger{i}-{j}.{s}' for i in range(1, 6) for j in range(1, 4)]
    KEEP += [f'{b}.{s}' for b in ('pelvis', 'upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'foot', 'toe1-1')]
B = rig['bones']
def kept(b):
    if b and b.startswith('toe') and b[-1] in 'LR': return 'toe1-1.' + b[-1]
    while b and b not in KEEP: b = B[b]['parent']
    return b
def parent(b): return kept(B[b]['parent']) if B[b]['parent'] else None
order = []
def visit(b):
    if b in order: return
    if parent(b): visit(parent(b))
    order.append(b)
for b in KEEP: visit(b)
BI = {b: i for i, b in enumerate(order)}
W = np.zeros((len(base), len(order)))
for b, l in json.load(open(os.path.join(DATA, 'rigs', 'default_weights.mhw'), encoding='utf8'))['weights'].items():
    for v, w in l: W[v, BI[kept(b)]] += w
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)

# ---------------------------------------------------------------- clothes / hair fitting
def load_clo(path):
    d = os.path.dirname(path); idx, wt, off, dele = [], [], [], []; sc = {}; mode = ''; obj = None
    for line in open(path, encoding='utf8'):
        p = line.split()
        if not p or p[0].startswith('#'): continue
        if p[0] == 'obj_file': obj = p[1]
        elif p[0].endswith('_scale'): sc[p[0][0]] = (int(p[1]), int(p[2]), float(p[3]))
        elif p[0] == 'verts': mode = 'v'
        elif p[0] == 'delete_verts': mode = 'd'
        elif mode == 'v' and p[0].isdigit():
            if len(p) == 1: idx.append([int(p[0])] * 3); wt.append([1, 0, 0]); off.append([0, 0, 0])
            else: idx.append([int(x) for x in p[:3]]); wt.append([float(x) for x in p[3:6]]); off.append([float(x) for x in p[6:9]])
        elif mode == 'd':
            q = line.replace('-', ' - ').split(); i = 0
            while i < len(q):
                if i + 2 < len(q) and q[i + 1] == '-': dele += range(int(q[i]), int(q[i + 2]) + 1); i += 3
                else: dele.append(int(q[i])); i += 1
    idx, wt, off = np.array(idx), np.array(wt), np.array(off)
    s = np.array([abs(base[sc[a][0], k] - base[sc[a][1], k]) / sc[a][2] for k, a in enumerate('xyz')])
    _, uv, f, ft, _ = load_obj(os.path.join(d, obj))
    fit = lambda b: (b[idx] * wt[:, :, None]).sum(1)
    w = (W[idx] * wt[:, :, None]).sum(1); w = np.clip(w, 0, None); w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    return dict(v=fit(base) + off * s, uv=uv, f=f, ft=ft, w=w, smile=fit(smile), blink=fit(blink), dele=np.array(dele, int))

def clo(kind, name): return load_clo(os.path.join(SYS, kind, name, name + '.mhclo'))

def flat(m):
    """One vertex per (position, uv) pair."""
    key = {}; tri = np.zeros_like(m['f']); vi, ti = [], []
    for a in range(len(m['f'])):
        for c in range(3):
            k = (m['f'][a, c], m['ft'][a, c])
            if k not in key: key[k] = len(vi); vi.append(k[0]); ti.append(k[1])
            tri[a, c] = key[k]
    vi = np.array(vi); return dict(p=m['v'][vi], uv=m['uv'][ti], w=m['w'][vi], smile=m['smile'][vi], blink=m['blink'][vi], f=tri, src=vi)

def normals(p, f, src):
    n = np.zeros((src.max() + 1, 3)); fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    for c in range(3): np.add.at(n, src[f[:, c]], fn)
    n = n[src]; return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

def clip(m, dist):
    """Keep the part of mesh m where dist(position) > 0, cutting triangles cleanly."""
    v, uv, w, sm, bl = (list(m[k]) for k in ('v', 'uv', 'w', 'smile', 'blink')); d = list(dist(m['v'])); F, T = [], []; ce, ct = {}, {}; rim = []
    def cut(a, b, ta, tb):
        t = d[a] / (d[a] - d[b]); k = (min(a, b), max(a, b))
        if k not in ce:
            ce[k] = len(v); rim.append(len(v))
            for L in (v, w, sm, bl): L.append(L[a] + (L[b] - L[a]) * t)
            d.append(0)
        kt = (min(ta, tb), max(ta, tb))
        if kt not in ct: ct[kt] = len(uv); uv.append(uv[ta] + (uv[tb] - uv[ta]) * t)
        return ce[k], ct[kt]
    for f, ft in zip(m['f'], m['ft']):
        ins = [d[i] > 0 for i in f]
        if all(ins): F.append(list(f)); T.append(list(ft)); continue
        if not any(ins): continue
        poly = []
        for i in range(3):
            a, b, ta, tb = f[i], f[(i + 1) % 3], ft[i], ft[(i + 1) % 3]
            if d[a] > 0: poly.append((a, ta))
            if (d[a] > 0) != (d[b] > 0): poly.append(cut(a, b, ta, tb))
        for i in range(1, len(poly) - 1): F.append([poly[0][0], poly[i][0], poly[i + 1][0]]); T.append([poly[0][1], poly[i][1], poly[i + 1][1]])
    return dict(v=np.array(v), uv=np.array(uv), w=np.array(w), smile=np.array(sm), blink=np.array(bl), f=np.array(F), ft=np.array(T), dele=m['dele'])

def components(m):
    par = list(range(len(m['v'])))
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for a, b, c in m['f']: par[find(a)] = find(b); par[find(b)] = find(c)
    return np.array([find(i) for i in range(len(par))])

def sub(m, keep): return {**m, 'f': m['f'][keep], 'ft': m['ft'][keep]}

HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, 'character_parts.py'), encoding='utf8').read())
