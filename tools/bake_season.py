"""Packs the seasonal trees into js/data/season-{broad,spring}.js: a sheet of 4 sprites as data URIs. broad serves both fall and winter.

usage: node tools/bake_season.cjs <playwright module> <dir>   then   python tools/bake_season.py <dir> js/data [sheet ...]
The pictures are 2048 px renders of js/data/season-trees.js, 4x oversampled, so twigs thinner than a pixel become part cover. They hold data, not colour, in a
form that lossy WebP keeps well (three values as brightness and two colour differences); Season.SHADE in js/season.js reads them back:
  col   brightness = shade, blue - brightness = which of the tree's two leaf colours, red - brightness = leaf or bark, alpha = cover
  aux   half size: brightness = when this leaf falls (0 last .. 1 first), red and blue - brightness = the normal's x and y
  bare  brightness = shade, alpha = cover of the same tree without its leaves, seen wherever leaves have gone (not for spring)
"""
import sys, io, json, base64
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
IMP, OUT = sys.argv[1:3]; C = 512
def uri(im, q, **k): b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6, **k); return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
img = lambda a, m='RGB': Image.fromarray(np.clip(np.round(a), 0, 255).astype('uint8'), m)
def shrink(a, k): h, w = a.shape[:2]; return a.reshape(h // k, k, w // k, k, -1).mean((1, 3))
def pack(y, u, v): return np.dstack([y + v, y - (.299 * v + .114 * u) / .587, y + u]) * 255                                    # brightness is exactly y
def load(k, i, m): return np.asarray(Image.open(f'{IMP}/{k}_{i}_{m}.png').convert('RGBA'), float) / 255
def small(a, k):                                                                                                              # average of what is there, bled past the edge
    cov = shrink(a[..., 3:], k); d = shrink(a[..., :3] * a[..., 3:], k) / np.maximum(cov, 1e-6); idx = distance_transform_edt(cov[..., 0] < .08, return_indices=True)[1]; return d[tuple(idx)], cov[..., 0]
for sheet in sys.argv[3:] or ['broad', 'spring']:
    meta = json.load(open(f'{IMP}/{sheet}.json')); col, bare, aux = np.zeros((C, 4 * C, 4)), np.zeros((C, 4 * C, 4)), np.zeros((C // 2, 2 * C, 3)); H = C // 2
    for i in range(4):
        a = load(sheet, i, 'data'); k = a.shape[0] // C; d, cov = small(a, k); x = slice(i * C, i * C + C); shade = lambda s: .10 + .72 * np.clip(s, 0, 1.15) / 1.15
        col[:, x, :3] = pack(shade(d[..., 0]), (d[..., 1] - .5) * .20, (d[..., 2] - .5) * .20); col[:, x, 3] = cov * 255
        n, _ = small(load(sheet, i, 'aux'), k * 2); order = n[..., 2] if sheet == 'broad' else np.zeros((H, H)); aux[:, i * H:i * H + H] = pack(.25 + .5 * order, (n[..., 1] - .5) * .44, (n[..., 0] - .5) * .44)
        b, cov = small(load(sheet, i, 'bare'), k); bare[:, x, :3] = shade(gaussian_filter(b[..., :1], (2, 2, 0))) * 255; bare[:, x, 3] = np.where(cov < .035, 0, cov) * 255
    out = {'col': uri(img(col, 'RGBA'), 58, alpha_quality=60), 'aux': uri(img(aux), 70), **({'bare': uri(img(bare, 'RGBA'), 5, alpha_quality=62)} if sheet == 'broad' else {}), 'fit': [[round(v, 3) for v in m['fit']] for m in meta]}
    s = f'(window.SEASON_TEX??={{}}).{sheet}=' + json.dumps(out, separators=(',', ':')) + ';\n'; open(f'{OUT}/season-{sheet}.js', 'w', encoding='utf8').write(s); print(sheet, {k: len(v) // 1024 for k, v in out.items() if k != 'fit'}, len(s) // 1024, 'KB', out['fit'])
