"""Packs the turf and surface textures into js/data/textures.js (data URIs, so the game runs from file://).

usage: python bake_textures.py <polyhaven dir> <out dir>
Surfaces are Poly Haven CC0. bake_coast.py makes the cliff rock (textures-course.js), bake_skies.py the skies and tools/trees the trees.

Everything is WebP except the cliff rock, which bake_coast.py writes. The range and title need only textures.js; course-only maps (COURSE below) live in textures-course.js,
which the game fetches when the course menu opens. Low graphics tiers shrink the maps when they decode them, not here.
"""
import sys, io, os, json, base64
import numpy as np, cv2
from PIL import Image
from scipy.ndimage import gaussian_filter
COURSE = ('rock', 'rockN')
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
    for k, n in (('sand', 'coast_sand_01'), ('concrete', 'clean_asphalt'), ('planks', 'weathered_planks')): o[k] = uri(ph(n, 'Diffuse'), 80); o[k + 'N'] = uri(ph(n, 'nor_gl'), 80)
    return o

PH, d_out = sys.argv[1:3]; old = read(f'{d_out}/textures-course.js', 'TEX_COURSE')   # the rock as bake_coast.py left it (re-encoding the JPEGs made them bigger)
write(d_out, {**turf(), **surfaces(PH), **old})
