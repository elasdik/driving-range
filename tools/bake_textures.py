"""Packs the tree atlas, turf, surface and sky textures into js/data/textures.js (data URIs, so the game runs from file://).

usage: python bake_textures.py <dir with imp_*_{color,normal}.png> <polyhaven dir> <out dir>
Tree renders come from js/flora.js plus Poly Haven CC0 models; skies and surfaces are Poly Haven CC0.
"""
import sys, io, os, json, base64
import numpy as np, cv2
from PIL import Image, ImageFilter
from scipy.ndimage import distance_transform_edt, gaussian_filter
IMP, PH, OUT = sys.argv[1:4]; rng = np.random.default_rng(7); out = {}
def uri(im, fmt='JPEG', q=88, sub=2):
    b = io.BytesIO(); im.save(b, fmt, quality=q, **({'subsampling': sub} if fmt == 'JPEG' else {})); return f'data:image/{fmt.lower()};base64,' + base64.b64encode(b.getvalue()).decode()
img = lambda a, m='RGB': Image.fromarray(np.clip(a, 0, 255).astype('uint8'), m)

# --- tree atlas 4 x 2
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
out['trees'] = uri(img(col, 'RGBA'), 'WEBP', 84); out['treesN'] = uri(img(nor), 'WEBP', 82)

# --- mown turf, drawn blade by blade and tileable: rgb = colour, plus a normal map
N = 1024; im = np.full((N, N, 3), (30, 44, 14), np.uint8); ht = np.zeros((N, N), np.uint8)
for layer in range(5):
    for _ in range(7000):
        x, y = rng.integers(0, N, 2); a = rng.uniform(0, 6.28); L = rng.uniform(16, 38); b = .50 + .12 * layer + rng.uniform(-.14, .14); yl = rng.random(); c = (np.array([88, 118, 38]) * (1 - yl * .5) + np.array([128, 138, 62]) * yl * .5) * b * 1.05
        if rng.random() < .03: c = np.array([158, 146, 96]) * b
        p2 = (int(x + np.cos(a) * L), int(y + np.sin(a) * L)); th = int(rng.integers(1, 4))
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if -60 < x + ox < N + 60 and -60 < y + oy < N + 60: cv2.line(im, (int(x + ox), int(y + oy)), (p2[0] + ox, p2[1] + oy), tuple(float(q) for q in c), th, cv2.LINE_AA); cv2.line(ht, (int(x + ox), int(y + oy)), (p2[0] + ox, p2[1] + oy), 60 + layer * 40 + int(rng.integers(0, 30)), th, cv2.LINE_AA)
print('turf mean linear', ((im / 255.) ** 2.2).reshape(-1, 3).mean(0).round(4)); out['turf'] = uri(Image.fromarray(im), 'JPEG', 84)
hf = gaussian_filter(ht.astype(float), .9, mode='wrap') / 255; gx = (np.roll(hf, -1, 1) - np.roll(hf, 1, 1)) * 2.2; gy = (np.roll(hf, -1, 0) - np.roll(hf, 1, 0)) * 2.2; n = np.dstack([-gx, gy, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True); out['turfN'] = uri(img(n * 127.5 + 127.5), 'JPEG', 84)

# --- surfaces
def ph(n, m, sz=512): return Image.open(f'{PH}/tex/{n}_{m}.jpg').convert('RGB').resize((sz, sz), Image.LANCZOS)
out['bark'] = uri(ph('palm_tree_bark', 'Diffuse')); out['barkN'] = uri(ph('palm_tree_bark', 'nor_gl'))
out['sand'] = uri(ph('coast_sand_01', 'Diffuse')); out['sandN'] = uri(ph('coast_sand_01', 'nor_gl')); out['concrete'] = uri(ph('clean_asphalt', 'Diffuse')); out['concreteN'] = uri(ph('clean_asphalt', 'nor_gl')); out['planks'] = uri(ph('weathered_planks', 'Diffuse')); out['planksN'] = uri(ph('weathered_planks', 'nor_gl'))
open(f'{OUT}/textures.js', 'w').write('window.TEX=' + json.dumps(out, separators=(',', ':')) + ';\n')

# --- skies: upper hemisphere, value = x/(1+x) with x = radiance * k, stored as sRGB-ish gamma jpeg; decoded in js/world.js
for key, f in {'afternoon': 'kloofendal_48d_partly_cloudy_puresky', 'golden': 'wasteland_clouds_puresky', 'sunset': 'kloppenheim_06_puresky'}.items():
    a = cv2.imread(f'{PH}/{f}_8k.hdr', -1)[:, :, ::-1].astype(float); H, W = a.shape[:2]; L = a.mean(2); s = cv2.GaussianBlur(L, (0, 0), 12); y, x = np.unravel_index(s[:int(H * .52)].argmax(), s[:int(H * .52)].shape)
    up = a[:int(H * .5) + 64]; k = .55 / np.median(up[int(H * .25):int(H * .5)].mean(2)); t = np.clip(up * k, 0, 60); t = t / (1 + t); t = np.clip(t, 0, 1) ** (1 / 2.2) * 255 + rng.uniform(-.5, .5, t.shape)
    g3 = t.mean(2, keepdims=True); t = g3 + (t - g3) * .86; hz = up[int(H * .485):int(H * .5)].reshape(-1, 3).mean(0) * k; meta = dict(rows=up.shape[0] / H, sunU=float(x / W), sunEl=float(90 - y / H * 180), horizon=[float(v) for v in hz])
    big = img(t)
    for tag, im_, ql in (('', big.resize((W // 2, big.size[1] // 2), Image.LANCZOS), 84), ('-hd', big, 87)):
        u_ = uri(im_, 'JPEG', ql, 0); open(f'{OUT}/sky-{key}{tag}.js', 'w').write(f'SKIES["{key}{tag}"]=' + json.dumps(dict(img=u_, **meta), separators=(',', ':')) + ';\n'); print(key + tag, len(u_) // 1024, 'KB')
print({k: len(v) // 1024 for k, v in out.items()})
