"""Packs the tree atlas, turf and surface textures into js/data/textures.js (data URIs, so the game runs from file://).

usage: python bake_textures.py <dir with imp_*_{color,normal}.png> <polyhaven dir> <out dir>    full bake
       python bake_textures.py --pack <polyhaven dir> <out dir>                                re-encode: keeps the baked tree and course
                                                                                               atlases, redraws turf, re-reads surfaces
Tree renders come from js/flora.js plus Poly Haven CC0 models; surfaces are Poly Haven CC0.
Run bake_coast.py afterwards for the course trees and cliff rock (they go to textures-course.js); skies come from bake_skies.py.

Everything is WebP except the cliff rock, which bake_coast.py writes. The range and title need only textures.js; course-only maps (COURSE below) live in textures-course.js,
which the game fetches when the course menu opens. Low graphics tiers shrink the maps when they decode them, not here.
"""
import sys, io, os, json, base64
import numpy as np, cv2
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
COURSE = ('coast', 'coastN', 'rock', 'rockN')
def uri(im, q=85): b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6); return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
img = lambda a, m='RGB': Image.fromarray(np.clip(a, 0, 255).astype('uint8'), m)
def read(f, name):
    if not os.path.exists(f): return {}
    s = open(f, encoding='utf8').read(); return json.loads(s[s.index('{'):s.rindex('}') + 1])
def unuri(u): return Image.open(io.BytesIO(base64.b64decode(u.split(',', 1)[1])))
def write(out, d):
    rng_ = {k: v for k, v in d.items() if k not in COURSE}; crs = {k: v for k, v in d.items() if k in COURSE}
    open(f'{d_out}/textures.js', 'w', encoding='utf8').write('window.TEX=' + json.dumps(rng_, separators=(',', ':')) + ';\n')
    if crs: open(f'{d_out}/textures-course.js', 'w', encoding='utf8').write('window.TEX_COURSE=' + json.dumps(crs, separators=(',', ':')) + ';\n')
    print({k: len(v) * 3 // 4 // 1024 for k, v in d.items()}, 'KB')

def atlas(IMP):
    """tree atlas 4 x 2; normals are soft, so half the size"""
    cells = ['island_tree_01', 'island_tree_02', 'p_pine_3', 'p_pine_8', 'p_pine_13', 'p_palm_5', 'searsia_lucida', 'p_palmetto_2']; C = 640
    col, nor = np.zeros((2 * C, 4 * C, 4)), np.zeros((2 * C, 4 * C, 3))
    for i, n in enumerate(cells):
        a = np.asarray(Image.open(f'{IMP}/imp_{n}_color.png').convert('RGBA'), float); k = np.asarray(Image.open(f'{IMP}/imp_{n}_normal.png').convert('RGBA'), float)
        idx = distance_transform_edt(a[..., 3] < 128, return_indices=True)[1]; rgb = a[..., :3][tuple(idx)]; nr = k[..., :3][tuple(idx)]          # bleed edges
        if n.startswith('island'): rgb = rgb * [.80, .92, .85]
        h, w = a.shape[:2]; yy, xx = np.mgrid[0:h, 0:w] / h; solid = a[..., 3] > 128; ys, xs = np.where(solid); cx, cy = xs.mean() / w, np.percentile(ys, 35) / h
        d = np.dstack([(xx - cx) * 2.4, -(yy - cy) * 2.4, np.full_like(xx, .75)]); d /= np.linalg.norm(d, axis=2, keepdims=True)              # round the canopy so it shades as a volume
        nn = (nr / 127.5 - 1) * .55 + d * .75; nn /= np.linalg.norm(nn, axis=2, keepdims=True)
        f = lambda x, m: np.asarray(img(x, m).resize((C, C), Image.LANCZOS), float); y, x = i // 4 * C, i % 4 * C
        col[y:y + C, x:x + C, :3] = f(rgb, 'RGB'); col[y:y + C, x:x + C, 3] = f(a[..., 3], 'L'); nor[y:y + C, x:x + C] = f(nn * 127.5 + 127.5, 'RGB')
    return {'trees': uri(img(col, 'RGBA'), 84), 'treesN': uri(img(nor).resize((2 * C, C), Image.LANCZOS), 82)}

def turf():
    """mown turf, drawn blade by blade and tileable: rgb = colour, plus a normal map"""
    N = 1024; im = np.full((N, N, 3), (30, 44, 14), np.uint8); ht = np.zeros((N, N), np.uint8); r = np.random.default_rng(7)
    for layer in range(5):
        for _ in range(7000):
            x, y = r.integers(0, N, 2); a = r.uniform(0, 6.28); L = r.uniform(16, 38); b = .50 + .12 * layer + r.uniform(-.14, .14); yl = r.random(); c = (np.array([88, 118, 38]) * (1 - yl * .5) + np.array([128, 138, 62]) * yl * .5) * b * 1.05
            if r.random() < .03: c = np.array([158, 146, 96]) * b
            p2 = (int(x + np.cos(a) * L), int(y + np.sin(a) * L)); th = int(r.integers(1, 4))
            for ox in (-N, 0, N):
                for oy in (-N, 0, N):
                    if -60 < x + ox < N + 60 and -60 < y + oy < N + 60: cv2.line(im, (int(x + ox), int(y + oy)), (p2[0] + ox, p2[1] + oy), tuple(float(q) for q in c), th, cv2.LINE_AA); cv2.line(ht, (int(x + ox), int(y + oy)), (p2[0] + ox, p2[1] + oy), 60 + layer * 40 + int(r.integers(0, 30)), th, cv2.LINE_AA)
    print('turf mean linear', ((im / 255.) ** 2.2).reshape(-1, 3).mean(0).round(4))
    hf = gaussian_filter(ht.astype(float), .9, mode='wrap') / 255; gx = (np.roll(hf, -1, 1) - np.roll(hf, 1, 1)) * 2.2; gy = (np.roll(hf, -1, 0) - np.roll(hf, 1, 0)) * 2.2; n = np.dstack([-gx, gy, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return {'turf': uri(Image.fromarray(im), 78), 'turfN': uri(img(n * 127.5 + 127.5), 75)}   # as close to the drawing as the old JPEGs (33 / 28.5 dB), 0.2 MB less

def surfaces(PH):
    def ph(n, m, sz=512): return Image.open(f'{PH}/tex/{n}_{m}.jpg').convert('RGB').resize((sz, sz), Image.LANCZOS)
    o = {}
    for k, n in (('bark', 'palm_tree_bark'), ('sand', 'coast_sand_01'), ('concrete', 'clean_asphalt'), ('planks', 'weathered_planks')): o[k] = uri(ph(n, 'Diffuse'), 80); o[k + 'N'] = uri(ph(n, 'nor_gl'), 80)
    return o

if sys.argv[1] == '--pack':
    PH, d_out = sys.argv[2:4]; old = {**read(f'{d_out}/textures.js', 'TEX'), **read(f'{d_out}/textures-course.js', 'TEX_COURSE')}; out = {}
    out['trees'] = old['trees'] if old['trees'].startswith('data:image/webp') else uri(unuri(old['trees']).convert('RGBA'), 84)
    tn = unuri(old['treesN']).convert('RGB'); out['treesN'] = uri(tn.resize((1280, 640), Image.LANCZOS), 82) if tn.size[0] > 1280 else old['treesN']
    out.update(turf()); out.update(surfaces(PH))
    out.update({k: old[k] for k in COURSE if k in old})               # course maps as bake_coast.py left them (re-encoding the rock JPEGs made them bigger)
    write(d_out, out)
else:
    IMP, PH, d_out = sys.argv[1:4]; old = read(f'{d_out}/textures-course.js', 'TEX_COURSE'); out = {**atlas(IMP), **turf(), **surfaces(PH), **old}; write(d_out, out)
