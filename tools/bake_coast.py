"""Adds the course sprites (renders of tools/trees.js) and cliff rock (Poly Haven CC0) to an existing js/data/textures.js.

usage: python bake_coast.py <dir with imp_*_{color,normal}.png> <dir with polyhaven jpgs> js/data/textures-course.js
"""
import sys, io, json, base64
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
IMP, PH, F = sys.argv[1:4]; s = open(F, encoding='utf8').read() if __import__('os').path.exists(F) else 'window.TEX_COURSE={}'; pre = s[:s.index('{')]; out = json.loads(s[s.index('{'):s.rindex('}') + 1])
def uri(im, fmt, q): b = io.BytesIO(); im.save(b, fmt, quality=q, **({'subsampling': 2} if fmt == 'JPEG' else {'method': 6})); return f'data:image/{fmt.lower()};base64,' + base64.b64encode(b.getvalue()).decode()
img = lambda a, m='RGB': Image.fromarray(np.clip(a, 0, 255).astype('uint8'), m)
# --- sprites 4 x 2; normals are soft, so half the size
cells = ['cypA', 'cypB', 'mpine', 'scrub', 'oak', 'maple', 'lobA', 'lobB']; C = 512; col, nor = np.zeros((2 * C, 4 * C, 4)), np.zeros((C, 2 * C, 3))
for i, n in enumerate(cells):
    a = np.asarray(Image.open(f'{IMP}/imp_{n}_color.png').convert('RGBA'), float); k = np.asarray(Image.open(f'{IMP}/imp_{n}_normal.png').convert('RGBA'), float)
    idx = distance_transform_edt(a[..., 3] < 128, return_indices=True)[1]; rgb = a[..., :3][tuple(idx)]; nr = k[..., :3][tuple(idx)]
    rgb = rgb * ([.97, 1.06, .72] if n in ('oak', 'maple') else [1, 1.04, .84])                       # sky light greys them, so start greener
    h, w = a.shape[:2]; yy, xx = np.mgrid[0:h, 0:w] / h; ys, xs = np.where(a[..., 3] > 128); cx, cy, ry = xs.mean() / w, (ys.min() + (ys.max() - ys.min()) * .42) / h, (ys.max() - ys.min()) / h * .5; rx = max(.1, (np.percentile(xs, 98) - np.percentile(xs, 2)) / w / 2)
    d = np.dstack([(xx - cx) / rx, -(yy - cy) / ry, np.full_like(xx, .7)]); d /= np.linalg.norm(d, axis=2, keepdims=True); nn = (nr / 127.5 - 1) * .7 + d * .6; nn /= np.linalg.norm(nn, axis=2, keepdims=True)   # puffs keep their own light side, the crown reads as one volume
    f = lambda x, m, z: np.asarray(img(x, m).resize((z, z), Image.LANCZOS), float); y, x, H = i // 4 * C, i % 4 * C, C // 2
    col[y:y + C, x:x + C, :3] = f(rgb, 'RGB', C); col[y:y + C, x:x + C, 3] = f(a[..., 3], 'L', C); nor[y // 2:y // 2 + H, x // 2:x // 2 + H] = f(nn * 127.5 + 127.5, 'RGB', H)
out['coast'] = uri(img(col, 'RGBA'), 'WEBP', 72); out['coastN'] = uri(img(nor), 'WEBP', 80)
# --- cliff rock, half the colour taken out
ph = lambda n, m: Image.open(f'{PH}/{n}_{m}.jpg').convert('RGB').resize((512, 512), Image.LANCZOS)
a = np.asarray(ph('rock_face_03', 'Diffuse'), float); g = a.mean(2, keepdims=True); a = g + (a - g) * .55; print('rock linear', ((a / 255) ** 2.2).mean().round(4)); out['rock'] = uri(img(a), 'JPEG', 74); out['rockN'] = uri(ph('rock_face_03', 'nor_gl'), 'JPEG', 72)
open(F, 'w', encoding='utf8').write(pre + json.dumps(out, separators=(',', ':')) + ';\n'); print({k: len(v) // 1024 for k, v in out.items()})
