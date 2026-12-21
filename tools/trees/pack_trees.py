"""Packs the baked trees for js/trees.js:  venv python pack_trees.py <src> <bake dir> <out dir> [regions]
   trees-<region>.js       pictures of every shape from four sides (the other four are their mirror images), each channel its own grey WebP
   trees-<region>-near.js  leaf cards and limbs of every shape, the leaf clusters and the bark
   trees-<region>-palm.js  just the palms' models, for small tiers
   trees-<region>-bare.js  fall and winter: which leaf falls when, and the bare tree underneath"""
import sys, os, io, json, base64, zlib, numpy as np; from PIL import Image; from scipy import ndimage as ND
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import treegen as T
src, bake, out, *want = sys.argv[1:]
REG = {
    'piedmont': dict(cell=(184, 336), cols=8, trees='oak1 oak2 oak3 map1 map2 pop1 pop2 small lob1 lob2 lob3 shr1'.split(), twigs='oakA oakB oakC mapA mapB mapC rouA rouB rouC lobA lobB lobC'.split(), twig=(320, 4), bark='bark_brown_02 trident_maple_bark jolcham_oak_bark_01 pine_bark'.split(), bare=True),
    'coast': dict(cell=(320, 256), cols=8, trees='cyp1 cyp2 cyp3 mon1 mon2 mon3 scr1 scr2'.split(), twigs='cypA cypB cypC monA monB monC scrA scrB scrC'.split(), twig=(320, 3), bark='chinese_cedar_bark pine_bark trident_maple_bark'.split(), bare=False),
    'range': dict(cell=(224, 252), cols=8, trees='liv1 liv2 sla1 sla2 hw1 hw2 shr2 pmt1 palm'.split(), twigs='livA livB moss lobA lobB oakA oakB mapA frA frB frC fanA frD'.split(), twig=(320, 4), bark='bark_brown_02 trident_maple_bark pine_bark palm_tree_bark'.split(), bare=True),
}
Q = dict(shade=44, alpha=42, nx=40, ny=40, hue=35, mask=40, ord=40, bare=40)
def webp(a, q): b = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(b, 'WEBP', quality=q, method=6); return b.getvalue()
b64 = lambda b: base64.b64encode(b).decode()
uri = lambda b: 'data:image/webp;base64,' + b64(b)
def load(p, size):  # area average down to the cell, weighted by cover
    d = {k: v.astype(np.float32) for k, v in np.load(p).items()}; al = d.pop('alpha'); r = lambda a: np.asarray(Image.fromarray(a).resize(size, Image.BOX)); A = r(al); return {'alpha': A, **{k: r(np.nan_to_num(v) * al) / np.maximum(A, 1e-4) for k, v in d.items()}}
def fill(v, a):  # colours run on past the outline, so nothing dark is filtered in from outside
    o, w = v * (a > .15), (a > .15).astype(np.float32)
    for s in (1.2, 3, 8, 24): V, X = ND.gaussian_filter(o * (w > 0), s), ND.gaussian_filter((w > 0).astype(np.float32), s); m = (w == 0) & (X > .02); o = np.where(m, V / np.maximum(X, 1e-4), o); w = np.where(m, 1, w)
    return np.where(w > 0, o, v[a > .5].mean() if (a > .5).any() else 0)
code = {'shade': lambda v: np.sqrt(np.clip(v / 1.6, 0, 1)), 'nx': lambda v: v * .5 + .5, 'ny': lambda v: v * .5 + .5, 'hue': lambda v: v, 'mask': lambda v: v, 'ord': lambda v: v}
HALF = {'nx', 'ny', 'hue', 'mask', 'ord'}
def mosaic(files, size, cols, bare):
    rows = -(-len(files) // cols); w, h = size; full = lambda: np.zeros((rows * h, cols * w), np.float32); M = {}
    top = {f: 1 for f in files}
    for f in files: d = load(f'{bake}/{f}.npz', size); q = (d['alpha'] > .5) & (d['mask'] > .5); top[f] = np.percentile(d['shade'][q], 93) if q.sum() > 50 else np.percentile(d['shade'][d['alpha'] > .5], 90)
    group = lambda f: f.rsplit('_', 1)[0] if f[:4] == 'tree' else f; mean = {}; [mean.setdefault(group(f), []).append(v) for f, v in top.items()]
    for i, f in enumerate(files):
        d = load(f'{bake}/{f}.npz', size); d['shade'] = (np.maximum(d['shade'], 0) / np.mean(mean[group(f)])) ** .72; d['alpha'] = np.clip(d['alpha'], 0, 1); y, x = i // cols * h, i % cols * w
        for k in ('alpha', 'shade', 'nx', 'ny', 'hue', 'mask') + (('ord',) if bare else ()): M.setdefault(k, full())[y:y + h, x:x + w] = d['alpha'] if k == 'alpha' else code[k](fill(d[k], d['alpha']))
        if bare: p = f'{bake}/{f}_bare.npz'; M.setdefault('bare', full())[y:y + h, x:x + w] = load(p, size)['alpha'] if os.path.exists(p) else 0
    R = {}
    for k, a in M.items(): f = 4 if k == 'hue' else 2 if k in HALF else 1; R[k] = webp(np.asarray(Image.fromarray(a).resize((a.shape[1] // f, a.shape[0] // f), Image.BOX)), Q[k])
    return R, rows
def save(name, region, o): p = f'{out}/{name}.js'; s = f"((window.TREE_PACK ??= {{}}).{region} ??= {{}}).{name.split('-')[2] if name.count('-') > 1 else 'far'} = {json.dumps(o, separators=(',', ':'))};\n"; open(p, 'w').write(s); print(name, len(s) // 1000, 'KB')
i8 = lambda v: np.clip(np.round(v * 127), -127, 127).astype(np.int8).tobytes(); u8 = lambda v: np.clip(np.round(v * 255), 0, 255).astype(np.uint8).tobytes()
def u16(v): v = np.clip(np.round(v * 65535), 0, 65535).astype(np.uint16); return (v & 255).astype(np.uint8).tobytes() + (v >> 8).astype(np.uint8).tobytes()
def shape(name, twigs, spec):
    """limbs then cards, every column by itself; lengths as a share of the tree's height"""
    g = np.load(f'{bake}/tree_{name}_geo.npz'); a = {k[2:]: g[k] for k in g.files if k.startswith('a_')}; tip = a['pos'] + a['dir'] * a['size'][:, None] * .9; top = float(np.percentile(tip[:, 1], 99.7)); S = 1.25 * top; br = []
    for i in range(int(g['n'])): b = g[f'b{i}'].astype(float); p, r = T.thin(b[:, :3], b[:, 3], .035 if b[0, 3] > .05 else .06); br.append((p, r))
    br.sort(key=lambda b: -b[1][0]); P = np.concatenate([p for p, _ in br]); R = np.concatenate([r for _, r in br]); n = len(a['pos']); d = a['dir']; ref = np.where(np.abs(d[:, 1:2]) < .9, [[0, 1., 0]], [[1., 0, 0]]); X = T.norm(np.cross(d, ref)); Y = np.cross(X, d); ang = (np.arctan2((a['nrm'] * Y).sum(1), (a['nrm'] * X).sum(1)) / (2 * np.pi)) % 1; off = lambda v: v / S * .5 + .5 * np.array([1, 0, 1])
    raw = np.array([len(p) for p, _ in br], np.uint8).tobytes() + b''.join(u16(off(P + [0, .3, 0])[:, k]) for k in range(3)) + u8(np.sqrt(R / top / .05)) + b''.join(u16(off(a['pos'] + [0, .3, 0])[:, k]) for k in range(3)) + b''.join(i8(d[:, k]) for k in range(3)) + u8(ang * .996) + u8(a['size'] / top / .12) + a['var'].astype(np.uint8).tobytes() + u8(a['order']) + u8(np.clip(a['ao'] / np.percentile(a['ao'], 95), 0, 1)) + b''.join(i8(a['bent'][:, k]) for k in range(3))
    x0, x1, y0, y1 = g['frame']; o = {'n': n, 'b': len(br), 'p': len(P), 'W': round(float((x1 - x0) / top), 4), 'H': round(float((y1 - y0) / top), 4), 'y': round(float(y0 / top), 4), 'sink': round(.3 / top, 5), 'w': round(float(2 * np.percentile(np.hypot(tip[:, 0], tip[:, 2]), 97) / top), 4), 'bark': spec['bark'], 'tw': spec['tw']}; z = zlib.compress(raw, 9); return o, z
import species as SP
for r in want or REG:
    q = REG[r]; meta, geo = {}, {}
    for i, k in enumerate(q['trees']): s = SP.TREES[k]; meta[k], z = shape(k, None, {'bark': q['bark'].index(s['bark']), 'tw': [q['twigs'].index(t) for t in s['twigs']]}); geo[k] = b64(z)
    F, rows = mosaic([f'tree_{k}_{v}' for k in q['trees'] for v in range(4)], q['cell'], q['cols'], q['bare']); print(r, 'far', {k: len(v) // 1000 for k, v in F.items()}, 'geo KB', sum(map(len, geo.values())) // 1000)
    size, cols = q['twig']; N, trows = mosaic([f'twig_{t}' for t in q['twigs']], (size, size), cols, q['bare']); print(r, 'near', {k: len(v) // 1000 for k, v in N.items()})
    bw, bh, pad = 256, 512, 8; ims, nrm, mean = [], [], []
    for b in q['bark']:
        c = Image.open(f'{src}/bark/{b}_diff.jpg').convert('RGB'); n = Image.open(f'{src}/bark/{b}_nor.jpg').convert('RGB'); W, H = c.size; inner = bw - 2 * pad; c, n = (np.asarray(v.resize((inner, bh), Image.LANCZOS)).astype(np.float32) / 255 for v in (c, n)); lin = c ** 2.2; m = lin.reshape(-1, 3).mean(0); g = float(m @ [.21, .72, .07]); k = 0 if 'palm' in b else .4; mean.append([round(float(v * (1 - k) + g * k), 4) for v in m]); c = np.clip(lin / m * .22, 0, 1) ** (1 / 2.2); ims.append(np.pad(c, ((0, 0), (pad, pad), (0, 0)), 'wrap')); nrm.append(np.pad(n, ((0, 0), (pad, pad), (0, 0)), 'wrap'))
    half = lambda a: np.asarray(Image.fromarray(a).resize((a.shape[1] // 2, a.shape[0] // 2), Image.BOX)); sheet = lambda c, n: {'bark': webp(c, 58), 'bnx': webp(half(n[..., 0].copy()), 60)}; BK = sheet(np.concatenate(ims, 1), np.concatenate(nrm, 1)); print(r, 'bark', {k: len(v) // 1000 for k, v in BK.items()})
    sel = lambda D, ks: {k: uri(D[k]) for k in ks if k in D}; main = ('alpha', 'shade', 'nx', 'ny', 'hue', 'mask'); extra = ('ord', 'bare'); os.makedirs(out, exist_ok=True)
    save(f'trees-{r}', r, {'cell': q['cell'], 'cols': q['cols'], 'rows': rows, 'names': q['trees'], 'shapes': meta, 'barks': mean, 'img': sel(F, main)}); save(f'trees-{r}-near', r, {'cols': cols, 'rows': trows, 'barks': len(q['bark']), 'geo': geo, 'img': sel(N, main) | {k: uri(v) for k, v in BK.items()}})
    if q['bare']: save(f'trees-{r}-bare', r, {'far': sel(F, extra), 'near': sel(N, extra)})
    if 'palm' in q['trees']:  # the palms alone, for tiers that show every other tree as a picture
        N, _ = mosaic([f'twig_{q["twigs"][k]}' for k in meta['palm']['tw']], (size, size), 4, False); b = meta['palm']['bark']; save(f'trees-{r}-palm', r, {'cols': 4, 'rows': 1, 'barks': 1, 'shapes': {'palm': {'bark': 0, 'tw': [0, 1, 2, 3]}}, 'geo': {'palm': geo['palm']}, 'img': sel(N, main) | {k: uri(v) for k, v in sheet(ims[b], nrm[b]).items()}})
